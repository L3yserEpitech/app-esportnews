import { describe, expect, it } from 'vitest';
import { buildTournamentSchedule } from './tournamentSchedule';

const now = new Date('2026-12-04T20:00:00Z');
const t = (id: number, extra: Record<string, unknown> = {}) => ({
  id,
  wiki: 'counterstrike',
  name: `Tournoi ${id}`,
  tier: 'B',
  begin_at: '2026-12-01',
  end_at: '2026-12-10',
  ...extra,
});

describe('buildTournamentSchedule', () => {
  it('groups by game, sorts by tier, keeps upcoming within two weeks', () => {
    const s = buildTournamentSchedule(
      [t(1, { tier: 'C' }), t(2, { tier: 'S' }), t(3, { wiki: 'valorant' })],
      [t(4, { begin_at: '2026-12-10' }), t(5, { begin_at: '2027-02-01' })],
      now,
    );
    expect(s.running.map((g) => g.game)).toEqual(['Valorant', 'Counter-Strike 2']);
    expect(s.running[1].items.map((i) => i.tier)).toEqual(['S', 'C']);
    expect(s.upcoming[0].items.map((i) => i.name)).toEqual(['Tournoi 4']);
    expect(s.running[1].items[0].dates).toBe('1 déc. – 10 déc.');
  });

  it('drops duplicates and unnamed tournaments', () => {
    const s = buildTournamentSchedule([t(1), t(1), t(2, { name: ' ' })], [t(1, { begin_at: '2026-12-05' })], now);
    expect(s.running[0].items).toHaveLength(1);
    expect(s.upcoming).toEqual([]);
  });
});
