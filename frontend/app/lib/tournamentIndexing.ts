// Pages de tournois de niveau C et D : trop fines pour être indexées. Seul un niveau
// explicitement C ou D est concerné : un niveau vide ou inconnu reste indexé.
export function isLowTierTournament(tier: string | null | undefined): boolean {
  const t = (tier ?? '').trim().toLowerCase();
  return t === 'c' || t === 'd';
}
