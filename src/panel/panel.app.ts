import path from 'node:path';
import process from 'node:process';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance } from 'fastify';
import { env } from '../config/env.js';
import { toPublicError, unauthorized } from '../shared/errors.js';
import type { Container } from '../container.js';
import { registerPanelRoutes } from './panel.routes.js';

const PUBLIC_DIR = path.resolve(process.cwd(), 'src/panel/public');

/**
 * Panel local. No expone nada hacia afuera: quien lo levanta lo bindea a
 * 127.0.0.1 y el token de env corta cualquier proceso local curioso.
 */
export async function buildPanelApp(container: Container): Promise<FastifyInstance> {
  const app = Fastify({
    // Fastify arma su propio pino: pasarle nuestra instancia rompe el tipado
    // del plugin system. Mismo nivel y misma redaccion, distinto objeto.
    logger: {
      level: env.LOG_LEVEL,
      redact: { paths: ['req.headers["x-panel-token"]'], censor: '[redactado]' },
    },
    disableRequestLogging: true,
    bodyLimit: 1_000_000,
  });

  app.setErrorHandler((error, request, reply) => {
    const publicError = toPublicError(error);
    if (publicError.httpStatus >= 500) {
      request.log.error({ err: error }, 'Error no manejado en el panel');
    }
    void reply.status(publicError.httpStatus).send({
      error: {
        code: publicError.code,
        message: publicError.message,
        details: publicError.details,
      },
    });
  });

  app.setNotFoundHandler((_request, reply) => {
    void reply
      .status(404)
      .send({ error: { code: 'NOT_FOUND', message: 'Ruta inexistente', details: [] } });
  });

  // El token viaja por header; la UI estatica se sirve sin token porque no
  // contiene datos, solo el shell que despues llama a la API.
  app.addHook('onRequest', (request, _reply, done) => {
    if (!request.url.startsWith('/api/')) {
      done();
      return;
    }
    if (request.url === '/api/v1/health') {
      done();
      return;
    }
    const token = request.headers['x-panel-token'];
    if (typeof token !== 'string' || token !== env.SETTINGS_PANEL_TOKEN) {
      done(unauthorized());
      return;
    }
    done();
  });

  await app.register(fastifyStatic, { root: PUBLIC_DIR, prefix: '/' });
  await registerPanelRoutes(app, container);

  return app;
}
