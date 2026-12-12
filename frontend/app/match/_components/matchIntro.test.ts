import { describe, it, expect } from 'vitest';
import { formSentence, introSentence, isIntroEligible } from './matchIntro';
import type { FormEntry } from './matchPage';

const e = (won: boolean): FormEntry => ({ key: String(Math.random()), won, score: [2, 0], opponents: [], begin_at: null });

const match: any = {
  wiki: 'counterstrike',
  status: 'not_started',
  begin_at: '2026-12-13T06:30:00Z',
  number_of_games: 3,
  tournament: { name: 'PGL Major Singapore 2026', tier: 's' },
  opponents: [{ opponent: { name: '1w Team' } }, { opponent: { name: 'G2 Esports' } }],
};

describe('isIntroEligible', () => {
  it('keeps tier S and A matches that are not finished', () => {
    expect(isIntroEligible(match)).toBe(true);
    expect(isIntroEligible({ ...match, status: 'running' })).toBe(true);
    expect(isIntroEligible({ ...match, tournament: { name: 'x', tier: 'A' } })).toBe(true);
  });
  it('skips finished matches, lower tiers and missing teams', () => {
    expect(isIntroEligible({ ...match, status: 'finished' })).toBe(false);
    expect(isIntroEligible({ ...match, tournament: { name: 'x', tier: 'b' } })).toBe(false);
    expect(isIntroEligible({ ...match, opponents: [{ opponent: { name: '1w Team' } }] })).toBe(false);
  });
});

describe('introSentence', () => {
  it('writes an upcoming match in Paris time', () => {
    expect(introSentence(match)).toBe('1w Team affronte G2 Esports dimanche 13 décembre à 7h30, en BO3, lors du PGL Major Singapore 2026 sur Counter-Strike 2.');
  });
  it('drops what is missing', () => {
    expect(introSentence({ ...match, begin_at: null, number_of_games: null, tournament: undefined })).toBe('1w Team affronte G2 Esports, sur Counter-Strike 2.');
  });
  it('says the match is on when it is running', () => {
    expect(introSentence({ ...match, status: 'running' })).toBe("1w Team et G2 Esports s'affrontent en ce moment, en BO3, lors du PGL Major Singapore 2026 sur Counter-Strike 2.");
  });
});

describe('formSentence', () => {
  const a = '1w Team';
  const b = 'G2 Esports';
  it('groups two identical runs', () => {
    expect(formSentence([{ name: a, entries: [e(false), e(true), e(true)] }, { name: b, entries: [e(false), e(true), e(true)] }]))
      .toBe("Les deux équipes sortent d'une défaite après deux victoires.");
  });
  it('talks about each team when they differ', () => {
    expect(formSentence([{ name: a, entries: [e(true)] }, { name: b, entries: [e(false), e(false)] }]))
      .toBe("1w Team sort d'une victoire. G2 Esports reste sur 2 défaites.");
  });
  it('is empty without results and names only the team that has some', () => {
    expect(formSentence([{ name: a, entries: [] }, { name: b, entries: [] }])).toBe('');
    expect(formSentence([{ name: a, entries: [] }, { name: b, entries: [e(true), e(true)] }])).toBe('G2 Esports reste sur 2 victoires.');
  });
});
