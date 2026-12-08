import { describe, expect, it } from 'vitest';
import type { NewsItem } from '../types';
import { buildHomeSections, buildHomeSectionsFromLatest } from './homeSections';

const NOW = new Date('2026-12-02T18:00:00Z');

function article(id: number, over: Partial<NewsItem> = {}): NewsItem {
  return {
    id,
    slug: `a-${id}`,
    title: `Article ${id}`,
    description: '',
    author: 'Kenan',
    created_at: new Date(NOW.getTime() - id * 3_600_000).toISOString(),
    featuredImage: '',
    category: 'Actus',
    tags: [],
    views: 0,
    ...over,
  };
}

const empty = { portrait: [], interview: [], analyse: [], enquete: [], test: [], gaming: [] };

describe('buildHomeSections', () => {
  const latest = Array.from({ length: 40 }, (_, i) => article(i + 1));

  it('splits the latest articles without showing one twice in the main bands', () => {
    const s = buildHomeSections({ latest, ...empty }, NOW);
    expect(s.top.map((a) => a.id)).toEqual([1, 2, 3, 4, 5]);
    expect(s.recent).toHaveLength(8);
    expect(s.recent[0].id).toBe(6);
    expect(s.fil).toHaveLength(16);
    const used = [...s.top, ...s.recent, ...s.fil.map((f) => f.article)].map((a) => a.id);
    expect(new Set(used).size).toBe(used.length);
  });

  it('labels the feed with the time for today and a short date otherwise', () => {
    const s = buildHomeSections({ latest, ...empty }, NOW);
    expect(s.fil[0].label).toMatch(/^\d{2}:\d{2}$/);
    const old = buildHomeSections({ latest: [...latest.slice(0, 5), article(99, { created_at: '2026-11-20T10:00:00Z', category: 'Analyse' })], ...empty }, NOW);
    expect(old.fil[0].label).toMatch(/20 nov/);
  });

  it('ranks the most read of the last 7 days by views', () => {
    const items = [
      article(1, { views: 10 }),
      article(2, { views: 500, created_at: '2026-11-01T10:00:00Z' }),
      article(3, { views: 90 }),
    ];
    const s = buildHomeSections({ latest: items, ...empty }, NOW);
    expect(s.mostRead.map((a) => a.id)).toEqual([3, 1]);
  });

  it('merges portraits and interviews by date and skips duplicates', () => {
    const p = [article(10), article(11)];
    const i = [article(11), article(12)];
    const s = buildHomeSections({ latest, ...empty, portrait: p, interview: i }, NOW);
    expect(s.portraits.map((a) => a.id)).toEqual([10, 11, 12]);
  });

  it('only shows a rotating rubric that fills a row, and alternates by day', () => {
    const four = [1, 2, 3, 4].map((n) => article(n));
    expect(buildHomeSections({ latest, ...empty, gaming: four.slice(0, 3) }, NOW).rubric).toBeNull();
    const both = { latest, ...empty, gaming: four, test: four };
    const day1 = buildHomeSections(both, NOW).rubric?.kind;
    const day2 = buildHomeSections(both, new Date(NOW.getTime() + 86_400_000)).rubric?.kind;
    expect(day1).not.toBe(day2);
  });
});

describe('buildHomeSectionsFromLatest', () => {
  it('répartit les articles d\'un jeu par catégorie, et reste valide avec très peu d\'articles', () => {
    const list = [
      article(1),
      article(2, { category: 'Portrait' }),
      article(3, { category: 'Analyse' }),
      article(4),
    ];
    const s = buildHomeSectionsFromLatest(list, NOW);
    expect(s.top.map((a) => a.id)).toEqual([1, 2, 3, 4]);
    expect(s.portraits.map((a) => a.id)).toEqual([2]);
    expect(s.analyses.map((a) => a.id)).toEqual([3]);
    expect(s.rubric).toBeNull();
    expect(s.recent).toEqual([]);
  });
});
