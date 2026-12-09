import { describe, expect, it } from 'vitest';
import { relativeLabel, shortDate } from './relativeTime';

const now = new Date('2026-12-09T14:00:00Z');

describe('relativeLabel', () => {
  it("dit « à l'instant » sous la minute", () => {
    expect(relativeLabel('2026-12-09T13:59:40Z', now)).toBe("à l'instant");
  });

  it('compte en minutes sous une heure', () => {
    expect(relativeLabel('2026-12-09T13:55:00Z', now)).toBe('il y a 5 min');
    expect(relativeLabel('2026-12-09T13:01:00Z', now)).toBe('il y a 59 min');
  });

  it('compte en heures le reste de la journée', () => {
    expect(relativeLabel('2026-12-09T12:00:00Z', now)).toBe('il y a 2 h');
    expect(relativeLabel('2026-12-09T08:30:00Z', now)).toBe('il y a 5 h');
  });

  it('passe à la date dès que le jour de Paris change, même à moins de 24 h', () => {
    // 22h30 la veille à Paris, il est 15h le lendemain
    expect(relativeLabel('2026-12-08T21:30:00Z', now)).toBe('8 déc.');
  });

  it('se base sur le jour de Paris et non sur UTC', () => {
    // 00h10 à Paris le 10, encore le 9 en UTC
    expect(relativeLabel('2026-12-09T23:10:00Z', new Date('2026-12-09T23:40:00Z'))).toBe('il y a 30 min');
  });

  it('affiche la date pour une publication future ou invalide', () => {
    expect(relativeLabel('2026-12-09T18:00:00Z', now)).toBe('9 déc.');
    expect(relativeLabel('nope', now)).toBe('');
  });
});

describe('shortDate', () => {
  it("ajoute l'année seulement quand ce n'est pas l'année en cours", () => {
    expect(shortDate('2026-10-19T10:00:00Z', now)).toBe('19 oct.');
    expect(shortDate('2025-10-19T10:00:00Z', now)).toBe('19 oct. 2025');
  });
});
