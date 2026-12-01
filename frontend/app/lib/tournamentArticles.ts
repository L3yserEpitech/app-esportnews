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
// Noms que la rédaction emploie à la place de ceux de Liquipedia (« Worlds 2026 » pour
// « 2026 World Championship »). Le nom raccourci n'est cherché qu'avec l'année, sinon il
// rattacherait les articles des éditions précédentes.
const NAME_ALIASES: Array<[RegExp, string]> = [
  [/\bworld championships?\b/, 'worlds'],
  [/\besports world cup\b/, 'ewc'],
];

type TournamentRef = { name?: string | null; begin_at?: string | null; league?: { name?: string | null } | null };

function tournamentPhrases(tournament: TournamentRef): string[] {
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
  const name = fold(tournament.name || '');
  const year = name.match(/\b20\d{2}\b/)?.[0] || tournament.begin_at?.slice(0, 4);
  if (year) {
    for (const [pattern, alias] of NAME_ALIASES) {
      if (pattern.test(name)) phrases.add(`${alias} ${year}`);
    }
  }
  return [...phrases];
}

export function relatedArticlesForTournament(
  articles: NewsItem[],
  tournament: TournamentRef,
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
