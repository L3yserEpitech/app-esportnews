// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import type { NewsItem } from '../../types';
import { buildHomeSections } from '../../lib/homeSections';

vi.mock('./homeEditorial.css', () => ({}));
vi.mock('../ads/AdSpot', () => ({ default: ({ id }: { id: string }) => <div data-ad={id} /> }));

import HomeEditorial from './HomeEditorial';

const labels = {
  news: 'Actualités', seeAll: 'Voir tout →', portraits: 'Portraits & interviews', portraitsLink: 'Tous →',
  recent: 'Dernières actus', analyses: 'Analyses & enquêtes', mostRead: 'Les plus lus', fil: "Le fil de l'actu",
  read: 'Lire', advertising: 'Publicité', rubricGaming: 'Gaming', rubricTest: 'Tests produits',
};

const now = new Date();
const art = (id: number, over: Partial<NewsItem> = {}): NewsItem => ({
  id, slug: `slug-${id}`, title: `Titre ${id}`, description: 'Chapô', author: 'Kenan Altarac',
  created_at: new Date(now.getTime() - id * 3_600_000).toISOString(),
  featuredImage: id % 2 ? 'https://pub-aadef8fdc55f44388929f1cafa8d7293.r2.dev/x.jpg' : '',
  category: 'Actus', tags: [], views: id, ...over,
});

describe('HomeEditorial', () => {
  it('renders every band with its ad placements', () => {
    const latest = Array.from({ length: 40 }, (_, i) => art(i + 1));
    const four = [1, 2, 3, 4].map((n) => art(100 + n, { category: 'Portrait' }));
    const sections = buildHomeSections({ latest, portrait: four, interview: [], analyse: four, enquete: [], test: four, gaming: four }, now);
    const html = renderToString(<HomeEditorial sections={sections} labels={labels} />);
    for (const text of ['Actualités', 'Portraits &amp; interviews', 'Dernières actus', 'Analyses &amp; enquêtes', 'Les plus lus', "Le fil de l&#x27;actu"]) {
      expect(html).toContain(text);
    }
    for (const id of ['mobile-1', 'article-bottom', 'sidebar-1']) expect(html).toContain(`data-ad="${id}"`);
    expect(html).toContain('/article/slug-1/');
  });

  it('copes with almost no articles', () => {
    const sections = buildHomeSections({ latest: [art(1)], portrait: [], interview: [], analyse: [], enquete: [], test: [], gaming: [] }, now);
    expect(() => renderToString(<HomeEditorial sections={sections} labels={labels} />)).not.toThrow();
  });
});
