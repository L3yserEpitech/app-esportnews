import type { NewsItem } from '../types';

// Découpe une page de 24 actus en blocs de rythme varié. La une n'existe qu'en page 1.
export type BlockKind = 'big' | 'compact' | 'tile' | 'card' | 'rows';

export type NewsBlock =
  | { kind: 'hero'; hero: NewsItem; side: NewsItem[] }
  | { kind: BlockKind; title?: string; items: NewsItem[] };

interface Slot {
  kind: BlockKind;
  count: number;
  title?: string;
}

export const NEWS_PER_PAGE = 24;
const SIDE_COUNT = 4;

const BODY: Slot[] = [
  { kind: 'big', count: 2 },
  { kind: 'compact', count: 4, title: 'À ne pas manquer' },
  { kind: 'tile', count: 3, title: "Plus d'actu" },
  { kind: 'card', count: 1 },
  { kind: 'rows', count: 4, title: 'Et aussi' },
  { kind: 'tile', count: 3 },
  { kind: 'big', count: 2 },
];

// Sans la une et ses quatre voisines, la page commence par cinq actus de plus.
const OPENING: Slot[] = [
  { kind: 'tile', count: 3 },
  { kind: 'rows', count: 2 },
];

export function buildNewsBlocks(articles: NewsItem[], page: number): NewsBlock[] {
  const blocks: NewsBlock[] = [];
  let rest = articles;

  if (page === 1 && rest.length > 0) {
    blocks.push({ kind: 'hero', hero: rest[0], side: rest.slice(1, 1 + SIDE_COUNT) });
    rest = rest.slice(1 + SIDE_COUNT);
  }

  for (const slot of [...(page === 1 ? [] : OPENING), ...BODY]) {
    if (rest.length === 0) break;
    blocks.push({ kind: slot.kind, title: slot.title, items: rest.slice(0, slot.count) });
    rest = rest.slice(slot.count);
  }

  if (rest.length > 0) blocks.push({ kind: 'rows', items: rest });
  return blocks;
}
