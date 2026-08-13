import { mkdirSync } from 'node:fs';
import {
  DisconnectReason,
  makeWASocket,
  fetchLatestBaileysVersion,
  jidNormalizedUser,
  useMultiFileAuthState,
  type WAMessage,
  type WASocket,
} from '@whiskeysockets/baileys';
import qrcode from 'qrcode-terminal';
import { z } from 'zod';
import { env } from '../config/env.js';
import { childLogger } from '../shared/logger.js';
import type { IncomingMessage, MessageSender } from './types.js';

const log = childLogger('whatsapp.connection');

const RECONNECT_BASE_MS = 2_000;
const RECONNECT_MAX_MS = 60_000;

/** Baileys tira errores estilo Boom; el codigo llega anidado y sin tipar. */
const disconnectErrorSchema = z.object({
  output: z.object({ statusCode: z.number() }),
});

function readStatusCode(error: unknown): number | undefined {
  const parsed = disconnectErrorSchema.safeParse(error);
  return parsed.success ? parsed.data.output.statusCode : undefined;
}

export type ConnectionStatus = 'starting' | 'waiting-qr' | 'connected' | 'reconnecting' | 'logged-out';

export type WhatsappConnectionDeps = {
  onMessage: (message: IncomingMessage) => Promise<void>;
  onStatusChange?: (status: ConnectionStatus, detail?: string) => void;
  /** Muestra el QR en la terminal. En el bot normal se muestra igual: sin QR no hay sesion. */
  onQr?: (qr: string) => void;
};

export type WhatsappConnection = MessageSender & {
  start: () => Promise<void>;
  stop: () => Promise<void>;
  getStatus: () => ConnectionStatus;
};

/** Extrae el texto plano de los tipos de mensaje que el bot entiende. */
function extractText(message: WAMessage): string | null {
  const content = message.message;
  if (!content) {
    return null;
  }
  const text =
    content.conversation ??
    content.extendedTextMessage?.text ??
    content.imageMessage?.caption ??
    content.videoMessage?.caption ??
    content.ephemeralMessage?.message?.conversation ??
    content.ephemeralMessage?.message?.extendedTextMessage?.text ??
    null;
  return typeof text === 'string' && text.trim().length > 0 ? text : null;
}

export function createWhatsappConnection(deps: WhatsappConnectionDeps): WhatsappConnection {
  let socket: WASocket | null = null;
  let status: ConnectionStatus = 'starting';
  let reconnectAttempts = 0;
  let stopping = false;
  let reconnectTimer: NodeJS.Timeout | null = null;

  function setStatus(next: ConnectionStatus, detail?: string): void {
    status = next;
    deps.onStatusChange?.(next, detail);
  }

  function scheduleReconnect(reason: string): void {
    if (stopping) {
      return;
    }
    reconnectAttempts += 1;
    const delay = Math.min(RECONNECT_BASE_MS * 2 ** (reconnectAttempts - 1), RECONNECT_MAX_MS);
    setStatus('reconnecting', reason);
    log.warn({ reason, delayMs: delay, attempt: reconnectAttempts }, 'Reconectando a WhatsApp');
    reconnectTimer = setTimeout(() => {
      void connect();
    }, delay);
  }

  async function connect(): Promise<void> {
    mkdirSync(env.WA_AUTH_DIR, { recursive: true });

    const { state, saveCreds } = await useMultiFileAuthState(env.WA_AUTH_DIR);
    const { version } = await fetchLatestBaileysVersion();

    const sock = makeWASocket({
      auth: state,
      version,
      logger: childLogger('baileys'),
      browser: ['Asistente local', 'Chrome', '1.0.0'],
      markOnlineOnConnect: false,
      syncFullHistory: false,
      // El bot no genera previews: implicaria pedir las URLs de los mensajes a
      // internet desde este proceso.
      generateHighQualityLinkPreview: false,
    });

    socket = sock;

    sock.ev.on('creds.update', () => {
      void saveCreds();
    });

    sock.ev.on('connection.update', (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (typeof qr === 'string' && qr.length > 0) {
        setStatus('waiting-qr');
        log.info('Escanea el QR desde WhatsApp > Dispositivos vinculados');
        if (deps.onQr) {
          deps.onQr(qr);
        } else {
          qrcode.generate(qr, { small: true });
        }
      }

      if (connection === 'open') {
        reconnectAttempts = 0;
        setStatus('connected');
        log.info({ jid: sock.user?.id }, 'Conectado a WhatsApp');
      }

      if (connection === 'close') {
        const statusCode = readStatusCode(lastDisconnect?.error);

        if (statusCode === DisconnectReason.loggedOut) {
          // Sesion invalidada del lado de WhatsApp: reintentar en loop no
          // arregla nada y ademas oculta el problema. Hace falta un QR nuevo.
          setStatus('logged-out');
          log.error(
            'La sesion fue cerrada desde WhatsApp. Borra la carpeta de sesion y corre "pnpm auth:qr" para vincular de nuevo.',
          );
          return;
        }

        scheduleReconnect(`close(${String(statusCode ?? 'desconocido')})`);
      }
    });

    sock.ev.on('messages.upsert', (upsert) => {
      if (upsert.type !== 'notify') {
        return;
      }

      for (const message of upsert.messages) {
        const remoteJid = message.key.remoteJid;
        if (typeof remoteJid !== 'string' || remoteJid === 'status@broadcast') {
          continue;
        }

        const text = extractText(message);
        if (text === null) {
          continue;
        }

        const senderJid = jidNormalizedUser(message.key.participant ?? remoteJid);
        const incoming: IncomingMessage = {
          senderJid,
          chatJid: jidNormalizedUser(remoteJid),
          text,
          fromMe: message.key.fromMe === true,
          timestamp: new Date(Number(message.messageTimestamp ?? 0) * 1000),
          messageId: message.key.id ?? '',
        };

        void deps.onMessage(incoming).catch((error: unknown) => {
          log.error({ err: error }, 'Fallo el manejo de un mensaje entrante');
        });
      }
    });
  }

  return {
    async start() {
      stopping = false;
      setStatus('starting');
      await connect();
    },

    async stop() {
      stopping = true;
      if (reconnectTimer !== null) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (socket !== null) {
        socket.end(undefined);
        socket = null;
      }
      await Promise.resolve();
    },

    async sendText(jid: string, text: string) {
      if (socket === null) {
        throw new Error('No hay conexion con WhatsApp todavia');
      }
      await socket.sendMessage(jid, { text });
    },

    getStatus: () => status,
  };
}
