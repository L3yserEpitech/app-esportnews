import { describe, expect, it } from 'vitest';
import type { NewsItem } from '../types';
import { relatedArticlesForTournament } from './tournamentArticles';

const art = (id: number, title: string, tags: string[] = []): NewsItem =>
  ({ id, slug: `a-${id}`, title, description: '', author: '', created_at: '', featuredImage: '', category: 'Actus', tags, views: 0 }) as NewsItem;

describe('relatedArticlesForTournament', () => {
  const articles = [
    art(1, 'Monster Launch Invitational : OpTic file en finale'),
    art(2, 'Le Major de Cologne', ['IEM Cologne Major 2026']),
    art(3, 'Autre actu', ['CS2', 'NAVI']),
    art(4, 'Recap', ['monster launch invitational 2026']),
  ];

  it('retrouve un article par le titre, sans l\'année du tournoi', () => {
    const r = relatedArticlesForTournament(articles, { name: 'Monster Launch Invitational 2026' });
    expect(r.map((a) => a.id)).toEqual([1, 4]);
  });

  it('retrouve un article par ses étiquettes, accents et casse ignorés', () => {
    const r = relatedArticlesForTournament(articles, { name: 'IEM Cologne Major 2026' });
    expect(r.map((a) => a.id)).toEqual([2]);
  });

  it('ne rattache rien pour un nom d\'un seul mot ou vide', () => {
    expect(relatedArticlesForTournament(articles, { name: 'Masters' })).toEqual([]);
    expect(relatedArticlesForTournament(articles, { name: '' })).toEqual([]);
  });

  it('retrouve « Worlds 2026 » pour « 2026 World Championship », mais pas une autre année', () => {
    const list = [
      art(10, 'Worlds 2026 : BLG en finale', ['Worlds 2026']),
      art(11, 'Retour sur Worlds 2025', ['Worlds 2025']),
    ];
    const r = relatedArticlesForTournament(list, { name: '2026 World Championship', begin_at: '2026-10-15T00:00:00Z' });
    expect(r.map((a) => a.id)).toEqual([10]);
  });

  it('limite le nombre d\'articles', () => {
    const many = Array.from({ length: 6 }, (_, i) => art(i, 'Monster Launch Invitational'));
    expect(relatedArticlesForTournament(many, { name: 'Monster Launch Invitational' })).toHaveLength(3);
  });
});
