import { isAppError } from '../shared/errors.js';
import { childLogger } from '../shared/logger.js';
import { parseCommand, type CommandRegistry } from './command-registry.js';
import type { CommandContext, IncomingMessage, MessageSender, RouterOutcome } from './types.js';

const log = childLogger('whatsapp.router');

export type CustomCommandLookup = (trigger: string) => { response: string } | undefined;

export type RouterDeps = {
  prefix: string;
  registry: CommandRegistry;
  sender: MessageSender;
  /** Filtro de origen: solo el numero propio (y los extras habilitados). */
  isAllowedSender: (jid: string) => boolean;
  /** Comandos creados desde el panel, resueltos si el registro no tiene el nombre. */
  customCommandLookup?: CustomCommandLookup;
  /** Interruptores del panel. Sin implementacion, todo se considera activo. */
  isFeatureEnabled?: (feature: string) => boolean;
  /**
   * Texto que no es comando. Devuelve true si algo lo consumio (por ejemplo la
   * respuesta a una pregunta del puente de decision).
   */
  onPlainText?: (message: IncomingMessage) => Promise<boolean>;
};

export type WhatsappRouter = ReturnType<typeof createWhatsappRouter>;

/**
 * Solo parseo y despacho. Cero logica de negocio: cada comando vive en su
 * modulo y llega aca por el registro.
 */
export function createWhatsappRouter(deps: RouterDeps) {
  async function handle(message: IncomingMessage): Promise<RouterOutcome> {
    if (message.fromMe) {
      return { kind: 'ignored', reason: 'from-me' };
    }

    if (!deps.isAllowedSender(message.senderJid)) {
      // Se registra el hecho, nunca el contenido del mensaje ajeno.
      log.debug({ senderJid: message.senderJid }, 'Mensaje de remitente no autorizado, ignorado');
      return { kind: 'ignored', reason: 'not-allowed' };
    }

    const text = message.text.trim();
    if (text.length === 0) {
      return { kind: 'ignored', reason: 'empty' };
    }

    const parsed = parseCommand(text, deps.prefix);
    if (parsed === null) {
      const consumed = (await deps.onPlainText?.(message)) ?? false;
      return consumed ? { kind: 'handled', command: '(texto libre)' } : { kind: 'plain-text', text };
    }

    const reply = async (body: string): Promise<void> => {
      await deps.sender.sendText(message.chatJid, body);
    };

    const context: CommandContext = {
      senderJid: message.senderJid,
      chatJid: message.chatJid,
      argsText: parsed.argsText,
      args: parsed.args,
      reply,
    };

    const definition = deps.registry.resolve(parsed.name);

    if (definition === undefined) {
      const custom = deps.customCommandLookup?.(parsed.name);
      if (custom !== undefined) {
        await reply(custom.response);
        return { kind: 'handled', command: parsed.name };
      }
      await reply(
        `No conozco el comando "${deps.prefix}${parsed.name}". Escribi ${deps.prefix}ayuda para ver la lista.`,
      );
      return { kind: 'unknown-command', name: parsed.name };
    }

    const feature = definition.feature;
    if (feature !== undefined && deps.isFeatureEnabled?.(feature) === false) {
      await reply(`La funcionalidad "${feature}" esta desactivada desde el panel.`);
      return { kind: 'feature-disabled', command: definition.name, feature };
    }

    try {
      const result = await definition.handler(context);
      if (typeof result === 'string' && result.length > 0) {
        await reply(result);
      }
      return { kind: 'handled', command: definition.name };
    } catch (error) {
      if (isAppError(error)) {
        await reply(`No pude hacerlo: ${error.message}`);
      } else {
        log.error({ err: error, command: definition.name }, 'Comando fallo de forma inesperada');
        await reply('Se rompio algo al procesar el comando. Revisa los logs del bot.');
      }
      return { kind: 'failed', command: definition.name, error };
    }
  }

  return { handle };
}
