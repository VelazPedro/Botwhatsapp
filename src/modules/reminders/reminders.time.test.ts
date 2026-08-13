import { describe, expect, it } from 'vitest';
import { parseSchedule } from './reminders.time.js';

// Miercoles 13/08/2025, 10:00 hora local.
const NOW = new Date(2025, 7, 13, 10, 0, 0, 0);

describe('parseSchedule', () => {
  it('entiende una hora del mismo dia', () => {
    const parsed = parseSchedule('18:30 sacar la basura', NOW);

    expect(parsed?.rest).toBe('sacar la basura');
    expect(parsed?.dueAt).toEqual(new Date(2025, 7, 13, 18, 30, 0, 0));
  });

  it('pasa al dia siguiente si la hora ya paso', () => {
    const parsed = parseSchedule('08:00 tomar agua', NOW);

    expect(parsed?.dueAt).toEqual(new Date(2025, 7, 14, 8, 0, 0, 0));
  });

  it('entiende "manana" con y sin tilde', () => {
    expect(parseSchedule('manana 9:00 banco', NOW)?.dueAt).toEqual(
      new Date(2025, 7, 14, 9, 0, 0, 0),
    );
    expect(parseSchedule('mañana 9:00 banco', NOW)?.dueAt).toEqual(
      new Date(2025, 7, 14, 9, 0, 0, 0),
    );
  });

  it('entiende "pasado manana"', () => {
    expect(parseSchedule('pasado mañana 7:15 gimnasio', NOW)?.dueAt).toEqual(
      new Date(2025, 7, 15, 7, 15, 0, 0),
    );
  });

  it('usa las 9 de la manana cuando solo se nombra el dia', () => {
    const parsed = parseSchedule('manana llamar al dentista', NOW);

    expect(parsed?.dueAt).toEqual(new Date(2025, 7, 14, 9, 0, 0, 0));
    expect(parsed?.rest).toBe('llamar al dentista');
  });

  it('entiende plazos relativos en minutos, horas y dias', () => {
    expect(parseSchedule('en 45m estirar', NOW)?.dueAt).toEqual(new Date(2025, 7, 13, 10, 45));
    expect(parseSchedule('en 2 horas revisar el horno', NOW)?.dueAt).toEqual(
      new Date(2025, 7, 13, 12, 0),
    );
    expect(parseSchedule('en 3 dias renovar', NOW)?.dueAt).toEqual(new Date(2025, 7, 16, 10, 0));
  });

  it('entiende fecha con hora', () => {
    expect(parseSchedule('25/12 10:00 saludar', NOW)?.dueAt).toEqual(
      new Date(2025, 11, 25, 10, 0, 0, 0),
    );
  });

  it('empuja al ano siguiente una fecha sin ano que ya paso', () => {
    expect(parseSchedule('01/03 10:00 pagar', NOW)?.dueAt).toEqual(
      new Date(2026, 2, 1, 10, 0, 0, 0),
    );
  });

  it('acepta el ano explicito', () => {
    expect(parseSchedule('01/03/2027 10:00 pagar', NOW)?.dueAt).toEqual(
      new Date(2027, 2, 1, 10, 0, 0, 0),
    );
  });

  it('acepta el relleno "a las"', () => {
    expect(parseSchedule('manana a las 8:00 correr', NOW)?.rest).toBe('correr');
  });

  it('rechaza horas y fechas imposibles', () => {
    expect(parseSchedule('99:99 algo', NOW)).toBeNull();
    expect(parseSchedule('31/02 10:00 algo', NOW)).toBeNull();
  });

  it('devuelve null cuando no hay horario', () => {
    expect(parseSchedule('comprar pan', NOW)).toBeNull();
    expect(parseSchedule('   ', NOW)).toBeNull();
  });

  it('devuelve rest vacio si solo se dijo el horario', () => {
    expect(parseSchedule('18:30', NOW)?.rest).toBe('');
  });
});
