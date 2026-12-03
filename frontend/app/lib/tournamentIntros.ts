// Présentations éditoriales des grands tournois, écrites par la rédaction.
// Clé : `<wiki>:<id>` (l'id n'est unique que dans son wiki). Un tournoi sans entrée garde sa page telle quelle.
const INTROS: Record<string, string[]> = {
  'counterstrike:345115': [
    "Le PGL Major Singapore 2026 est le deuxième Major de Counter-Strike 2 de la saison, et le premier jamais organisé en Asie du Sud-Est. Du 24 novembre au 13 décembre, 32 équipes se disputent 1,25 million de dollars, dont 500 000 pour le vainqueur.",
    "Trois phases suisses de 16 équipes, du 24 novembre au 6 décembre, réduisent le plateau à huit qualifiées. Seize équipes démarrent au Stage 1, huit invitées rejoignent la compétition au Stage 2, huit autres au Stage 3. Les deux premiers stages mêlent Bo1 et Bo3, le Stage 3 se joue uniquement en Bo3.",
    "Les huit survivantes se retrouvent au Singapore Indoor Stadium du 10 au 13 décembre pour une phase finale à élimination directe : quarts et demi-finales en Bo3, grande finale en Bo5. Le Major est diffusé sur les chaînes officielles de PGL, dont Twitch.",
  ],
};

export function getTournamentIntro(wiki: string | null | undefined, id: number | string | null | undefined): string[] | null {
  if (!wiki || id === null || id === undefined) return null;
  return INTROS[`${wiki}:${id}`] ?? null;
}
