import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../shared/errors.js';
import { createCommandRegistry } from './command-registry.js';
import { createWhatsappRouter, type RouterDeps } from './whatsapp.router.js';
import type { IncomingMessage } from './types.js';

const OWNER = '5491100000001@s.whatsapp.net';
const STRANGER = '5491199999999@s.whatsapp.net';

function message(overrides: Partial<IncomingMessage> = {}): IncomingMessage {
  return {
    senderJid: OWNER,
    chatJid: OWNER,
    text: '/ping',
    fromMe: false,
    timestamp: new Date(),
    messageId: 'abc',
    ...overrides,
  };
}

function setup(overrides: Partial<RouterDeps> = {}) {
  const sendText = vi.fn(() => Promise.resolve());
  const registry = createCommandRegistry();
  registry.register({
    name: 'ping',
    summary: 'ping',
    usage: '/ping',
    handler: () => Promise.resolve('pong'),
  });

  const router = createWhatsappRouter({
    prefix: '/',
    registry,
    sender: { sendText },
    isAllowedSender: (jid) => jid === OWNER,
    ...overrides,
  });

  return { router, registry, sendText };
}

describe('createWhatsappRouter', () => {
  let now: Date;

  beforeEach(() => {
    now = new Date();
  });

  it('responde el comando del remitente autorizado', async () => {
    const { router, sendText } = setup();

    const outcome = await router.handle(message({ timestamp: now }));

    expect(outcome).toEqual({ kind: 'handled', command: 'ping' });
    expect(sendText).toHaveBeenCalledWith(OWNER, 'pong');
  });

  it('ignora mensajes de otros numeros sin contestar', async () => {
    const { router, sendText } = setup();

    const outcome = await router.handle(message({ senderJid: STRANGER, chatJid: STRANGER }));

    expect(outcome).toEqual({ kind: 'ignored', reason: 'not-allowed' });
    expect(sendText).not.toHaveBeenCalled();
  });

  it('ignora los mensajes propios', async () => {
    const { router, sendText } = setup();

    const outcome = await router.handle(message({ fromMe: true }));

    expect(outcome).toEqual({ kind: 'ignored', reason: 'from-me' });
    expect(sendText).not.toHaveBeenCalled();
  });

  it('avisa cuando el comando no existe', async () => {
    const { router, sendText } = setup();

    const outcome = await router.handle(message({ text: '/nada' }));

    expect(outcome).toEqual({ kind: 'unknown-command', name: 'nada' });
    expect(sendText).toHaveBeenCalledWith(OWNER, expect.stringContaining('/nada'));
  });

  it('usa los comandos del panel cuando el registro no conoce el nombre', async () => {
    const { router, sendText } = setup({
      customCommandLookup: (trigger) => (trigger === 'clima' ? { response: 'hace frio' } : undefined),
    });

    const outcome = await router.handle(message({ text: '/clima' }));

    expect(outcome).toEqual({ kind: 'handled', command: 'clima' });
    expect(sendText).toHaveBeenCalledWith(OWNER, 'hace frio');
  });

  it('no ejecuta un comando cuya funcionalidad esta apagada', async () => {
    const registry = createCommandRegistry();
    const handler = vi.fn(() => Promise.resolve('no deberia correr'));
    registry.register({
      name: 'tarea',
      summary: 'tarea',
      usage: '/tarea',
      feature: 'reminders',
      handler,
    });
    const sendText = vi.fn(() => Promise.resolve());
    const router = createWhatsappRouter({
      prefix: '/',
      registry,
      sender: { sendText },
      isAllowedSender: () => true,
      isFeatureEnabled: () => false,
    });

    const outcome = await router.handle(message({ text: '/tarea algo' }));

    expect(outcome).toEqual({ kind: 'feature-disabled', command: 'tarea', feature: 'reminders' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('traduce un AppError a un mensaje legible', async () => {
    const registry = createCommandRegistry();
    registry.register({
      name: 'romper',
      summary: 'romper',
      usage: '/romper',
      handler: () =>
        Promise.reject(new AppError({ code: 'INVALID_INPUT', message: 'falta el titulo' })),
    });
    const sendText = vi.fn(() => Promise.resolve());
    const router = createWhatsappRouter({
      prefix: '/',
      registry,
      sender: { sendText },
      isAllowedSender: () => true,
    });

    const outcome = await router.handle(message({ text: '/romper' }));

    expect(outcome.kind).toBe('failed');
    expect(sendText).toHaveBeenCalledWith(OWNER, 'No pude hacerlo: falta el titulo');
  });

  it('no filtra el detalle de un error inesperado', async () => {
    const registry = createCommandRegistry();
    registry.register({
      name: 'romper',
      summary: 'romper',
      usage: '/romper',
      handler: () => Promise.reject(new Error('SQLITE_CORRUPT: /ruta/interna')),
    });
    const sendText = vi.fn(() => Promise.resolve());
    const router = createWhatsappRouter({
      prefix: '/',
      registry,
      sender: { sendText },
      isAllowedSender: () => true,
    });

    await router.handle(message({ text: '/romper' }));

    expect(sendText).toHaveBeenCalledWith(OWNER, expect.not.stringContaining('SQLITE_CORRUPT'));
  });

  it('deriva el texto libre al handler y lo marca como consumido', async () => {
    const onPlainText = vi.fn(() => Promise.resolve(true));
    const { router } = setup({ onPlainText });

    const outcome = await router.handle(message({ text: 'dale, la opcion 2' }));

    expect(onPlainText).toHaveBeenCalledOnce();
    expect(outcome).toEqual({ kind: 'handled', command: '(texto libre)' });
  });

  it('devuelve plain-text si nadie consume el mensaje', async () => {
    const { router, sendText } = setup({ onPlainText: () => Promise.resolve(false) });

    const outcome = await router.handle(message({ text: 'hola' }));

    expect(outcome).toEqual({ kind: 'plain-text', text: 'hola' });
    expect(sendText).not.toHaveBeenCalled();
  });
});
