import { describe, expect, it } from 'vitest';
import { isLowTierTournament } from './tournamentIndexing';

describe('isLowTierTournament', () => {
  it('retire les niveaux C et D, quelle que soit la casse', () => {
    for (const tier of ['c', 'd', 'C', 'D', ' c ']) expect(isLowTierTournament(tier)).toBe(true);
  });

  it('garde S, A et B indexés', () => {
    for (const tier of ['s', 'a', 'b', 'S', 'A', 'B']) expect(isLowTierTournament(tier)).toBe(false);
  });

  it('garde indexé un niveau vide ou inconnu', () => {
    for (const tier of ['', '  ', undefined, null, 'x', 'unknown']) expect(isLowTierTournament(tier as string | null | undefined)).toBe(false);
  });
});
