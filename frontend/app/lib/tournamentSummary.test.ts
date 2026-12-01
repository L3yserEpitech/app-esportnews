import { describe, expect, it } from 'vitest';
import fr from '../../public/locales/fr.json';
import type { PandaTournament } from '../types';
import { buildTournamentSummary, formatPrize } from './tournamentSummary';

const messages = fr.pages_detail.tournament_detail as Record<string, string>;
const t = (key: string, values: Record<string, string | number> = {}) =>
  Object.entries(values).reduce((s, [k, v]) => s.replace(`{${k}}`, String(v)), messages[key] ?? key);

const worlds = {
  id: 1, name: '2026 World Championship', status: 'finished', type: 'Offline', tier: 's',
  begin_at: '2026-10-15T00:00:00Z', end_at: '2026-11-14T00:00:00Z', prizepool: '$5,000,000',
  videogame: { id: 1, name: 'League of Legends', slug: 'lol' },
} as PandaTournament;

describe('buildTournamentSummary', () => {
  it('écrit la phrase d\'un tournoi terminé à partir des données', () => {
    const { sentence } = buildTournamentSummary(worlds, 0, t, 'fr-FR');
    expect(sentence).toBe(
      '2026 World Championship s\'est joué du 15 octobre 2026 au 14 novembre 2026, en présentiel, avec 5 000 000 $ en jeu. C\'est un tournoi de niveau S sur League of Legends.',
    );
  });

  it('adapte le temps du verbe au statut', () => {
    expect(buildTournamentSummary({ ...worlds, status: 'upcoming' }, 0, t, 'fr-FR').sentence).toContain('se jouera');
    expect(buildTournamentSummary({ ...worlds, status: 'running' }, 0, t, 'fr-FR').sentence).toContain('se joue');
  });

  it('omet ce qui manque, sans rien inventer', () => {
    const bare = { id: 2, name: 'Petit Open', begin_at: '2026-05-02T00:00:00Z' } as PandaTournament;
    const { sentence, rows } = buildTournamentSummary(bare, 0, t, 'fr-FR');
    expect(sentence).toBe('Petit Open se joue le 2 mai 2026.');
    expect(rows.map((r) => r.label)).toEqual(['Début']);
  });

  it('ne dit rien du format quand il est inconnu ou mixte', () => {
    const { sentence, rows } = buildTournamentSummary({ ...worlds, type: 'Mixed' }, 0, t, 'fr-FR');
    expect(sentence).not.toContain('présentiel');
    expect(rows.find((r) => r.label === 'Format')).toBeUndefined();
  });

  it('compte les équipes et les matchs quand ils existent', () => {
    const withTeams = { ...worlds, expected_roster: [{}, {}, {}] } as unknown as PandaTournament;
    const { rows } = buildTournamentSummary(withTeams, 12, t, 'fr-FR');
    expect(rows.find((r) => r.label === 'Équipes')?.value).toBe('3');
    expect(rows.find((r) => r.label === 'Matchs')?.value).toBe('12');
  });

  it('ne change pas le jour selon le fuseau du serveur', () => {
    const prev = process.env.TZ;
    process.env.TZ = 'America/Los_Angeles';
    const { rows } = buildTournamentSummary(worlds, 0, t, 'fr-FR');
    process.env.TZ = prev;
    expect(rows.find((r) => r.label === 'Début')?.value).toBe('15 octobre 2026');
  });
});

describe('formatPrize', () => {
  it('met en forme un montant en dollars, garde le reste', () => {
    expect(formatPrize('$5,000', 'fr-FR')).toBe('5 000 $');
    expect(formatPrize('€10 000', 'fr-FR')).toBe('€10 000');
    expect(formatPrize('', 'fr-FR')).toBe('');
  });
});
