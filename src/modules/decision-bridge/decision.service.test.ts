import { describe, expect, it, vi } from 'vitest';
import { AppError } from '../../shared/errors.js';
import type { DecisionRequestRow, NewDecisionRequestRow } from '../../db/schema.js';
import type { DecisionOutputWriter } from './decision.output.js';
import type { DecisionRepository, DecisionUpdate } from './decision.repository.js';
import type { DecisionOutput } from './decision.schema.js';
import { createDecisionService } from './decision.service.js';

function decisionRow(overrides: Partial<DecisionRequestRow> = {}): DecisionRequestRow {
  return {
    id: '11111111-2222-3333-4444-555555555555',
    source: 'claude-code',
    question: '¿Sigo con el refactor?',
    context: null,
    optionsJson: '[]',
    status: 'sent',
    answer: null,
    answeredBy: null,
    outputPath: null,
    createdAt: new Date(),
    sentAt: new Date(),
    answeredAt: null,
    expiresAt: new Date(Date.now() + 60_000),
    ...overrides,
  };
}

function setup(repositoryOverrides: Partial<DecisionRepository> = {}) {
  const stored = new Map<string, DecisionRequestRow>();

  const repository: DecisionRepository = {
    create: vi.fn((input: NewDecisionRequestRow) => {
      const row = decisionRow({
        id: input.id,
        source: input.source,
        question: input.question,
        context: input.context ?? null,
        optionsJson: input.optionsJson ?? '[]',
        status: input.status ?? 'pending',
        expiresAt: input.expiresAt,
      });
      stored.set(row.id, row);
      return row;
    }),
    findById: vi.fn((id: string) => stored.get(id)),
    listByStatus: vi.fn(() => []),
    findOldestAwaitingAnswer: vi.fn(() => undefined),
    listExpired: vi.fn(() => []),
    update: vi.fn((id: string, changes: DecisionUpdate) => {
      const current = stored.get(id) ?? decisionRow({ id });
      const next = { ...current, ...changes };
      stored.set(id, next);
      return next;
    }),
    listRecent: vi.fn(() => []),
    ...repositoryOverrides,
  };

  const outputWriter: DecisionOutputWriter = {
    write: vi.fn((output: DecisionOutput) => `/data/decision-outputs/${output.id}.json`),
  };

  const service = createDecisionService({
    repository,
    outputWriter,
    defaultTimeoutMinutes: 60,
  });

  return { service, repository, outputWriter, stored };
}

describe('createDecisionService', () => {
  it('crea la pregunta con vencimiento y estado pendiente', () => {
    const { service, repository } = setup();

    service.create({ source: 'claude-code', question: '¿Sigo?', options: ['si', 'no'] });

    const input = vi.mocked(repository.create).mock.calls[0]?.[0];
    expect(input).toMatchObject({
      source: 'claude-code',
      question: '¿Sigo?',
      optionsJson: '["si","no"]',
      status: 'pending',
    });
    expect(input?.expiresAt).toBeInstanceOf(Date);
  });

  it('rechaza una pregunta vacia', () => {
    const { service } = setup();

    expect(() => service.create({ source: 'x', question: '   ' })).toThrow(AppError);
  });

  it('marca como enviadas las pendientes', () => {
    const pending = decisionRow({ status: 'pending', sentAt: null });
    const { service, repository } = setup({ listByStatus: vi.fn(() => [pending]) });

    const sent = service.takePending();

    expect(sent[0]?.status).toBe('sent');
    expect(repository.update).toHaveBeenCalledWith(
      pending.id,
      expect.objectContaining({ status: 'sent' }),
    );
  });

  it('guarda la respuesta y escribe el output para quien pregunto', () => {
    const row = decisionRow();
    const { service, outputWriter, stored } = setup();
    stored.set(row.id, row);

    const answered = service.answer(row.id, '  dale  ', 'owner@s.whatsapp.net');

    expect(answered.status).toBe('answered');
    expect(answered.answer).toBe('dale');
    expect(answered.outputPath).toContain(row.id);
    expect(outputWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'answered', answer: 'dale' }),
    );
  });

  it('traduce el numero de opcion al texto de la opcion', () => {
    const row = decisionRow({ optionsJson: '["seguir","parar"]' });
    const { service, stored } = setup();
    stored.set(row.id, row);

    expect(service.answer(row.id, '2', 'owner').answer).toBe('parar');
  });

  it('deja el texto tal cual si el numero no corresponde a una opcion', () => {
    const row = decisionRow({ optionsJson: '["seguir","parar"]' });
    const { service, stored } = setup();
    stored.set(row.id, row);

    expect(service.answer(row.id, '9', 'owner').answer).toBe('9');
  });

  it('no permite responder dos veces la misma pregunta', () => {
    const row = decisionRow({ status: 'answered' });
    const { service, stored } = setup();
    stored.set(row.id, row);

    expect(() => service.answer(row.id, 'otra', 'owner')).toThrow(/ya estaba answered/);
  });

  it('falla con un id inexistente', () => {
    const { service } = setup();

    expect(() => service.answer('no-existe', 'hola', 'owner')).toThrow(/No existe la pregunta/);
  });

  it('devuelve undefined si no hay ninguna pregunta esperando', () => {
    const { service } = setup();

    expect(service.answerOldestAwaiting('lo que sea', 'owner')).toBeUndefined();
  });

  it('atribuye el texto libre a la pregunta enviada mas vieja', () => {
    const row = decisionRow();
    const { service, stored } = setup({ findOldestAwaitingAnswer: vi.fn(() => row) });
    stored.set(row.id, row);

    expect(service.answerOldestAwaiting('si, dale', 'owner')?.answer).toBe('si, dale');
  });

  it('vence las preguntas que nadie contesto', () => {
    const row = decisionRow();
    const { service, outputWriter, stored } = setup({ listExpired: vi.fn(() => [row]) });
    stored.set(row.id, row);

    const expired = service.expireOverdue(new Date());

    expect(expired[0]?.status).toBe('expired');
    expect(outputWriter.write).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'expired', answer: null }),
    );
  });

  it('resuelve el id por prefijo y rechaza los ambiguos', () => {
    const first = decisionRow({ id: 'aaaa1111-0000-0000-0000-000000000000' });
    const second = decisionRow({ id: 'aaaa2222-0000-0000-0000-000000000000' });
    const { service } = setup({ listByStatus: vi.fn(() => [first, second]) });

    expect(service.resolveIdPrefix('aaaa1111')).toBe(first.id);
    expect(() => service.resolveIdPrefix('aaaa')).toThrow(/identifica 2 preguntas/);
    expect(() => service.resolveIdPrefix('zz')).toThrow(/al menos 4 caracteres/);
  });
});
