import { describe, expect, it } from 'vitest';
import { INTROS, getTournamentIntro } from './tournamentIntros';

describe('présentations de tournois', () => {
  it('garde chaque description Google sous 160 caractères', () => {
    for (const [key, intro] of Object.entries(INTROS)) {
      expect(intro.summary.length, key).toBeLessThanOrEqual(160);
      expect(intro.summary.length, key).toBeGreaterThanOrEqual(110);
    }
  });

  it('ne renvoie rien pour un tournoi sans texte', () => {
    expect(getTournamentIntro('counterstrike', 1)).toBeNull();
    expect(getTournamentIntro(null, 345115)).toBeNull();
  });
});
