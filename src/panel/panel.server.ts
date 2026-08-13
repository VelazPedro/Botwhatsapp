import type { FastifyInstance } from 'fastify';
import { env, LOOPBACK_HOST } from '../config/env.js';
import { childLogger } from '../shared/logger.js';
import type { Container } from '../container.js';
import { buildPanelApp } from './panel.app.js';

const log = childLogger('panel.server');

export type PanelServer = {
  app: FastifyInstance;
  close: () => Promise<void>;
};

/**
 * Escucha siempre en 127.0.0.1. El host no se lee de configuracion a
 * proposito: exponerlo a la red seria exponer la sesion de WhatsApp.
 */
export async function startPanel(container: Container): Promise<PanelServer> {
  const app = await buildPanelApp(container);
  await app.listen({ host: LOOPBACK_HOST, port: env.PANEL_PORT });

  log.info(
    { url: `http://${LOOPBACK_HOST}:${String(env.PANEL_PORT)}` },
    'Panel disponible solo en esta PC',
  );

  return {
    app,
    close: () => app.close(),
  };
}
