import { describe, expect, it } from 'vitest';
import { buildMatchSchedule } from './matchSchedule';

const now = new Date('2026-12-04T19:30:00Z'); // 20:30 in Paris

function match(id: string, begin: string, extra: Record<string, unknown> = {}) {
  return {
    id: 1,
    match2id: `abcdefghij_${id}`,
    wiki: 'callofduty',
    begin_at: begin,
    status: 'not_started',
    opponents: [{ opponent: { name: 'Paris Gentle Mates' } }, { opponent: { name: 'Huntsmen' } }],
    tournament: { name: 'Kickoff Classic' },
    ...extra,
  };
}

describe('buildMatchSchedule', () => {
  it('splits live, today and tomorrow in Paris time', () => {
    const s = buildMatchSchedule(
      [
        match('live', '2026-12-04T19:00:00Z', { status: 'running', results: [{ score: 1 }, { score: 0 }] }),
        match('tonight', '2026-12-04T22:30:00Z'),
        match('late', '2026-12-04T23:30:00Z'), // 00:30 in Paris: tomorrow
        match('later', '2026-12-06T12:00:00Z'),
      ],
      now,
    );
    expect(s.live.map((m) => m.score)).toEqual(['1-0']);
    expect(s.today[0].items.map((m) => m.time)).toEqual(['23:30']);
    expect(s.tomorrow[0].items.map((m) => m.time)).toEqual(['00:30']);
    expect(s.today[0].game).toBe('Call of Duty');
  });

  it('does not call a running match live before it starts', () => {
    const s = buildMatchSchedule([match('soon', '2026-12-04T21:00:00Z', { status: 'running' })], now);
    expect(s.live).toEqual([]);
    expect(s.today[0].items).toHaveLength(1);
  });

  it('drops unnamed, TBD and duplicate matches', () => {
    const s = buildMatchSchedule(
      [
        match('a', '2026-12-04T22:00:00Z'),
        match('a', '2026-12-04T22:00:00Z'),
        match('b', '2026-12-04T22:00:00Z', { opponents: [{ opponent: { name: 'TBD' } }, { opponent: { name: 'X' } }] }),
        match('c', '2026-12-04T22:00:00Z', { opponents: [{ opponent: { name: 'X' } }] }),
      ],
      now,
    );
    expect(s.today[0].items).toHaveLength(1);
    expect(s.today[0].items[0].href).toMatch(/^\/cod\/match\//);
  });
});
