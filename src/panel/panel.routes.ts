import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Container } from '../container.js';
import { invalidInput } from '../shared/errors.js';
import { formatDueDate } from '../modules/reminders/reminders.time.js';
import { idParamSchema } from '../modules/settings/settings.schema.js';

const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).default(100),
});

const createReminderBodySchema = z.object({
  title: z.string().trim().min(1).max(500),
  notes: z.string().trim().max(2000).optional(),
  /** ISO 8601. Sin fecha se guarda como tarea. */
  dueAt: z.string().datetime({ offset: true }).optional(),
});

const featureParamSchema = z.object({ feature: z.string() });
const featureBodySchema = z.object({ enabled: z.boolean() });
const settingParamSchema = z.object({ key: z.string() });
const settingBodySchema = z.object({ value: z.unknown() });
const decisionParamSchema = z.object({ id: z.string().min(4) });

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw invalidInput(result.error.issues[0]?.message ?? 'Datos invalidos', result.error.issues);
  }
  return result.data;
}

export function registerPanelRoutes(app: FastifyInstance, container: Container): Promise<void> {
  const { reminders, decisions, settings, events, registry } = container;

  app.get('/api/v1/health', () => ({ status: 'ok' }));

  app.get('/api/v1/status', () => ({
    whatsapp: settings.getSetting('runtime.whatsapp-status') ?? 'desconocido',
    updatedAt: settings.getSetting('runtime.whatsapp-status-at') ?? null,
    features: settings.listFeatures(),
    commands: registry.list().map((definition) => ({
      name: definition.name,
      aliases: definition.aliases ?? [],
      summary: definition.summary,
      usage: definition.usage,
      feature: definition.feature ?? null,
    })),
  }));

  app.get('/api/v1/reminders', (request) => {
    const { limit } = parse(listQuerySchema, request.query);
    return {
      items: reminders.listAll(limit).map((item) => ({
        ...item,
        dueLabel: item.dueAt === null ? null : formatDueDate(item.dueAt),
      })),
    };
  });

  app.post('/api/v1/reminders', (request, reply) => {
    const body = parse(createReminderBodySchema, request.body);
    const created =
      body.dueAt === undefined
        ? reminders.addTask({ title: body.title, ...(body.notes === undefined ? {} : { notes: body.notes }) })
        : reminders.addReminder({
            title: body.title,
            ...(body.notes === undefined ? {} : { notes: body.notes }),
            dueAt: new Date(body.dueAt),
          });
    void reply.status(201);
    return created;
  });

  app.post('/api/v1/reminders/:id/done', (request) => {
    const { id } = parse(idParamSchema, request.params);
    return reminders.complete(id);
  });

  app.post('/api/v1/reminders/:id/cancel', (request) => {
    const { id } = parse(idParamSchema, request.params);
    return reminders.cancel(id);
  });

  app.get('/api/v1/decisions', (request) => {
    const { limit } = parse(listQuerySchema, request.query);
    return { items: decisions.listRecent(limit) };
  });

  app.post('/api/v1/decisions', (request, reply) => {
    const created = decisions.create(request.body);
    void reply.status(201);
    return created;
  });

  app.post('/api/v1/decisions/:id/cancel', (request) => {
    const { id } = parse(decisionParamSchema, request.params);
    return decisions.cancel(decisions.resolveIdPrefix(id));
  });

  app.get('/api/v1/events', (request) => {
    const { limit } = parse(listQuerySchema, request.query);
    return { items: events.listRecent(limit) };
  });

  app.get('/api/v1/features', () => settings.listFeatures());

  app.patch('/api/v1/features/:feature', (request) => {
    const { feature } = parse(featureParamSchema, request.params);
    const { enabled } = parse(featureBodySchema, request.body);
    return settings.setFeature(feature, enabled);
  });

  app.get('/api/v1/custom-commands', () => ({ items: settings.listCustomCommands() }));

  app.post('/api/v1/custom-commands', (request, reply) => {
    const created = settings.createCustomCommand(request.body);
    void reply.status(201);
    return created;
  });

  app.patch('/api/v1/custom-commands/:id', (request) => {
    const { id } = parse(idParamSchema, request.params);
    return settings.updateCustomCommand(id, request.body);
  });

  app.delete('/api/v1/custom-commands/:id', (request, reply) => {
    const { id } = parse(idParamSchema, request.params);
    settings.deleteCustomCommand(id);
    void reply.status(204);
    return null;
  });

  app.get('/api/v1/custom-options', () => ({ items: settings.listCustomOptions() }));

  app.post('/api/v1/custom-options', (request, reply) => {
    const created = settings.createCustomOption(request.body);
    void reply.status(201);
    return created;
  });

  app.patch('/api/v1/custom-options/:id', (request) => {
    const { id } = parse(idParamSchema, request.params);
    return settings.updateCustomOption(id, request.body);
  });

  app.delete('/api/v1/custom-options/:id', (request, reply) => {
    const { id } = parse(idParamSchema, request.params);
    settings.deleteCustomOption(id);
    void reply.status(204);
    return null;
  });

  app.get('/api/v1/settings', () => ({ items: settings.listSettings() }));

  app.put('/api/v1/settings/:key', (request) => {
    const { key } = parse(settingParamSchema, request.params);
    const { value } = parse(settingBodySchema, request.body);
    return settings.setSetting(key, value);
  });

  return Promise.resolve();
}
