import { describe, expect, it } from 'vitest';
import type { NewsItem } from '../types';
import { buildNewsBlocks, NEWS_PER_PAGE } from './newsLayout';

const items = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1, title: `a${i + 1}` }) as unknown as NewsItem);
const ids = (blocks: ReturnType<typeof buildNewsBlocks>) =>
  blocks.flatMap((b) => (b.kind === 'hero' ? [b.hero, ...b.side] : b.items)).map((a) => a.id);

describe('buildNewsBlocks', () => {
  it('page 1 : la une, ses quatre voisines, puis tout le reste, sans doublon ni oubli', () => {
    const blocks = buildNewsBlocks(items(NEWS_PER_PAGE), 1);

    expect(blocks[0]).toMatchObject({ kind: 'hero' });
    expect((blocks[0] as { side: NewsItem[] }).side).toHaveLength(4);
    expect(ids(blocks)).toEqual(items(NEWS_PER_PAGE).map((a) => a.id));
  });

  it("page 2 et suivantes : pas de une, et les 24 actus sont toutes placées", () => {
    const blocks = buildNewsBlocks(items(NEWS_PER_PAGE), 2);

    expect(blocks.some((b) => b.kind === 'hero')).toBe(false);
    expect(ids(blocks)).toEqual(items(NEWS_PER_PAGE).map((a) => a.id));
  });

  it('la dernière page, plus courte, est remplie dans l’ordre', () => {
    expect(ids(buildNewsBlocks(items(7), 20))).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(ids(buildNewsBlocks(items(3), 1))).toEqual([1, 2, 3]);
  });

  it("n'invente rien quand il n'y a pas d'article", () => {
    expect(buildNewsBlocks([], 1)).toEqual([]);
  });

  it('ce qui dépasse 24 finit en liste', () => {
    const blocks = buildNewsBlocks(items(30), 2);
    expect(ids(blocks)).toHaveLength(30);
    expect(blocks.at(-1)).toMatchObject({ kind: 'rows' });
  });
});
