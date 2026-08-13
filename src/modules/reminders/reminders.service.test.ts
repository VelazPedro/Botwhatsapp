import { describe, expect, it, vi } from 'vitest';
import { AppError } from '../../shared/errors.js';
import type { NewReminderRow, ReminderRow } from '../../db/schema.js';
import type { RemindersRepository } from './reminders.repository.js';
import type { ReminderStatus } from './reminders.schema.js';
import { createRemindersService } from './reminders.service.js';

function reminderRow(overrides: Partial<ReminderRow> = {}): ReminderRow {
  return {
    id: 1,
    kind: 'task',
    title: 'comprar pan',
    notes: null,
    dueAt: null,
    status: 'pending',
    notifiedAt: null,
    completedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function repositoryMock(overrides: Partial<RemindersRepository> = {}): RemindersRepository {
  return {
    create: vi.fn((input: NewReminderRow) =>
      reminderRow({
        id: 7,
        kind: input.kind ?? 'task',
        title: input.title,
        notes: input.notes ?? null,
        dueAt: input.dueAt ?? null,
      }),
    ),
    findById: vi.fn(() => reminderRow()),
    listByStatus: vi.fn(() => []),
    listAll: vi.fn(() => []),
    listDueForNotification: vi.fn(() => []),
    setStatus: vi.fn((id: number, status: ReminderStatus) => reminderRow({ id, status })),
    markNotified: vi.fn(),
    ...overrides,
  };
}

describe('createRemindersService', () => {
  it('guarda una tarea sin vencimiento', () => {
    const repository = repositoryMock();
    const service = createRemindersService(repository);

    const created = service.addTask({ title: '  comprar pan  ' });

    expect(created.id).toBe(7);
    expect(repository.create).toHaveBeenCalledWith({
      kind: 'task',
      title: 'comprar pan',
      notes: null,
    });
  });

  it('rechaza una tarea sin titulo', () => {
    const service = createRemindersService(repositoryMock());

    expect(() => service.addTask({ title: '   ' })).toThrow(AppError);
  });

  it('arma el recordatorio a partir del texto del comando', () => {
    const repository = repositoryMock();
    const service = createRemindersService(repository);
    const now = new Date(2025, 7, 13, 10, 0, 0, 0);

    service.addReminderFromText('manana 9:00 llamar al banco', now);

    expect(repository.create).toHaveBeenCalledWith({
      kind: 'reminder',
      title: 'llamar al banco',
      notes: null,
      dueAt: new Date(2025, 7, 14, 9, 0, 0, 0),
    });
  });

  it('explica el formato cuando no entiende el horario', () => {
    const service = createRemindersService(repositoryMock());

    expect(() => service.addReminderFromText('llamar al banco')).toThrow(/No entendi el horario/);
  });

  it('pide el titulo si solo se paso el horario', () => {
    const service = createRemindersService(repositoryMock());

    expect(() => service.addReminderFromText('en 30m')).toThrow(/de que es el recordatorio/);
  });

  it('rechaza un horario que ya paso', () => {
    const service = createRemindersService(repositoryMock());

    expect(() =>
      service.addReminder({ title: 'tarde', dueAt: new Date(Date.now() - 60 * 60 * 1000) }),
    ).toThrow(/ya paso/);
  });

  it('marca como hecho', () => {
    const repository = repositoryMock();
    const service = createRemindersService(repository);

    const updated = service.complete('3');

    expect(updated.status).toBe('done');
    expect(repository.setStatus).toHaveBeenCalledWith(3, 'done', expect.any(Date));
  });

  it('falla con id inexistente', () => {
    const repository = repositoryMock({ findById: vi.fn(() => undefined) });
    const service = createRemindersService(repository);

    expect(() => service.complete('99')).toThrow(/No existe el item #99/);
    expect(repository.setStatus).not.toHaveBeenCalled();
  });

  it('rechaza un id que no es numero', () => {
    const service = createRemindersService(repositoryMock());

    expect(() => service.complete('abc')).toThrow(AppError);
  });

  it('no vuelve a escribir si el item ya estaba en ese estado', () => {
    const repository = repositoryMock({
      findById: vi.fn(() => reminderRow({ status: 'done' })),
    });
    const service = createRemindersService(repository);

    expect(service.complete('1').status).toBe('done');
    expect(repository.setStatus).not.toHaveBeenCalled();
  });

  it('marca como avisados los vencidos que devuelve', () => {
    const due = [reminderRow({ id: 4, kind: 'reminder' }), reminderRow({ id: 5, kind: 'reminder' })];
    const repository = repositoryMock({ listDueForNotification: vi.fn(() => due) });
    const service = createRemindersService(repository);
    const now = new Date();

    expect(service.takeDue(now)).toHaveLength(2);
    expect(repository.markNotified).toHaveBeenCalledWith(4, now);
    expect(repository.markNotified).toHaveBeenCalledWith(5, now);
  });
});
