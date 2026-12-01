import type { NewsItem } from '../types';

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

// « Monster Launch Invitational 2026 » → « monster launch invitational » : un article
// parle du tournoi sans citer l'année, et les noms de phases ne sont pas dans ses titres.
function tournamentPhrases(tournament: { name?: string | null; league?: { name?: string | null } | null }): string[] {
  const phrases = new Set<string>();
  for (const raw of [tournament.name, tournament.league?.name]) {
    if (!raw) continue;
    const full = fold(raw);
    const noYear = full.replace(/\b20\d{2}\b/g, ' ').replace(/\s+/g, ' ').trim();
    for (const p of [full, noYear]) {
      // Au moins deux mots : un mot seul (« Masters », « Open ») rattacherait n'importe quel article.
      if (p.split(' ').length >= 2 && p.length >= 8) phrases.add(p);
    }
  }
  return [...phrases];
}

export function relatedArticlesForTournament(
  articles: NewsItem[],
  tournament: { name?: string | null; league?: { name?: string | null } | null },
  limit = 3,
): NewsItem[] {
  const phrases = tournamentPhrases(tournament);
  if (phrases.length === 0) return [];
  return articles
    .filter((a) => {
      const haystack = ` ${fold([a.title, a.subtitle, ...(a.tags || [])].filter(Boolean).join(' | '))} `;
      return phrases.some((p) => haystack.includes(` ${p} `));
    })
    .slice(0, limit);
}
