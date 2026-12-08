import type { NewsItem } from '../types';

export interface HomeFilItem {
  article: NewsItem;
  // Heure (jour même) ou date courte, calculée côté serveur pour que le HTML
  // soit identique à l'hydratation.
  label: string;
}

export interface HomeSections {
  top: NewsItem[];
  portraits: NewsItem[];
  recent: NewsItem[];
  analyses: NewsItem[];
  mostRead: NewsItem[];
  rubric: { kind: 'gaming' | 'test'; articles: NewsItem[] } | null;
  fil: HomeFilItem[];
}

export interface HomeSectionsInput {
  latest: NewsItem[];
  portrait: NewsItem[];
  interview: NewsItem[];
  analyse: NewsItem[];
  enquete: NewsItem[];
  test: NewsItem[];
  gaming: NewsItem[];
}

const TZ = 'Europe/Paris';
const DAY_MS = 24 * 60 * 60 * 1000;

const byDateDesc = (a: NewsItem, b: NewsItem) =>
  new Date(b.created_at).getTime() - new Date(a.created_at).getTime();

function mergeByDate(...lists: NewsItem[][]): NewsItem[] {
  const seen = new Set<number>();
  return lists
    .flat()
    .filter((a) => (seen.has(a.id) ? false : (seen.add(a.id), true)))
    .sort(byDateDesc);
}

function parisDay(date: Date): string {
  return date.toLocaleDateString('fr-CA', { timeZone: TZ });
}

export function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: TZ });
}

function filLabel(iso: string, now: Date): string {
  const date = new Date(iso);
  if (parisDay(date) === parisDay(now)) {
    return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
  }
  return formatShortDate(iso);
}

// Une rubrique tournante (Gaming, Tests produits) occupe l'emplacement : elle
// change chaque jour pour que les deux soient mises en avant, et seule une
// rubrique qui a de quoi remplir une rangée est affichée.
function pickRubric(input: HomeSectionsInput, now: Date) {
  const candidates = [
    { kind: 'gaming' as const, articles: input.gaming },
    { kind: 'test' as const, articles: input.test },
  ].filter((c) => c.articles.length >= 4);
  if (candidates.length === 0) return null;
  const day = Math.floor(now.getTime() / DAY_MS);
  const chosen = candidates[day % candidates.length];
  return { kind: chosen.kind, articles: chosen.articles.slice(0, 4) };
}

export function buildHomeSections(input: HomeSectionsInput, now: Date = new Date()): HomeSections {
  const { latest } = input;
  const top = latest.slice(0, 5);
  const afterTop = latest.slice(5);

  const recent = afterTop.filter((a) => a.category === 'Actus').slice(0, 8);
  const recentIds = new Set(recent.map((a) => a.id));
  const fil = afterTop
    .filter((a) => !recentIds.has(a.id))
    .slice(0, 16)
    .map((article) => ({ article, label: filLabel(article.created_at, now) }));

  const weekAgo = now.getTime() - 7 * DAY_MS;
  const mostRead = latest
    .filter((a) => new Date(a.created_at).getTime() >= weekAgo)
    .sort((a, b) => b.views - a.views)
    .slice(0, 5);

  return {
    top,
    portraits: mergeByDate(input.portrait, input.interview).slice(0, 4),
    recent,
    analyses: mergeByDate(input.analyse, input.enquete).slice(0, 4),
    mostRead,
    rubric: pickRubric(input, now),
    fil,
  };
}

// Home d'un jeu : une seule liste d'articles du jeu, répartie par catégorie
// (les rubriques de la home principale viennent de requêtes séparées).
export function buildHomeSectionsFromLatest(latest: NewsItem[], now: Date = new Date()): HomeSections {
  const only = (category: string) => latest.filter((a) => a.category === category);
  return buildHomeSections(
    {
      latest,
      portrait: only('Portrait'),
      interview: only('Interview'),
      analyse: only('Analyse'),
      enquete: only('Enquête'),
      test: only('Test produit'),
      gaming: only('Gaming'),
    },
    now,
  );
}
