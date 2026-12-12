import { describe, expect, it } from 'vitest';
import { isLowValueFinishedMatch } from './matchIndexing';

describe('isLowValueFinishedMatch', () => {
  it('flags finished matches of tier C and D', () => {
    expect(isLowValueFinishedMatch({ status: 'finished', tournament: { tier: 'c' } })).toBe(true);
    expect(isLowValueFinishedMatch({ finished: true, tournament: { tier: ' D ' } })).toBe(true);
  });
  it('keeps S, A and B finished matches indexable', () => {
    for (const tier of ['s', 'a', 'b']) {
      expect(isLowValueFinishedMatch({ status: 'finished', tournament: { tier } })).toBe(false);
    }
  });
  it('keeps live and upcoming matches indexable whatever the tier', () => {
    expect(isLowValueFinishedMatch({ status: 'running', tournament: { tier: 'c' } })).toBe(false);
    expect(isLowValueFinishedMatch({ status: 'not_started', tournament: { tier: 'd' } })).toBe(false);
  });
  it('keeps a match with an unknown tier indexable', () => {
    expect(isLowValueFinishedMatch({ status: 'finished' })).toBe(false);
    expect(isLowValueFinishedMatch({ status: 'finished', tournament: { tier: null } })).toBe(false);
  });
});
