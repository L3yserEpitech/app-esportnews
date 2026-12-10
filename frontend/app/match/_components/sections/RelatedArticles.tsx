'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Newspaper } from 'lucide-react';
import { articleService } from '../../../services/articleService';
import { articleHref } from '../../../lib/articleUrl';
import { useGame } from '../../../contexts/GameContext';
import RelativeDate from '../../../components/common/RelativeDate';
import type { NewsItem } from '../../../types';
import { SectionHeader, type MatchSectionProps } from './shared';

const COUNT = 4;

// The latest articles about this game, topped up with the latest of the site
// when the game has fewer than four.
export default function RelatedArticles({ game }: MatchSectionProps) {
  const t = useTranslations('pages_detail.match_detail');
  const { games, isLoadingGames } = useGame();
  const [articles, setArticles] = useState<NewsItem[] | null>(null);
  const gameId = games.find((g) => g.acronym === game?.acronym)?.id;

  useEffect(() => {
    if (isLoadingGames) return;
    let cancelled = false;
    (async () => {
      const own = gameId ? await articleService.getAllArticles({ limit: COUNT, gameId: String(gameId) }) : [];
      let list = own;
      if (list.length < COUNT) {
        const latest = await articleService.getAllArticles({ limit: COUNT * 2 });
        list = [...own, ...latest.filter((a) => !own.some((o) => o.slug === a.slug))].slice(0, COUNT);
      }
      if (!cancelled) setArticles(list);
    })();
    return () => { cancelled = true; };
  }, [gameId, isLoadingGames]);

  if (!articles || articles.length === 0) return null;

  return (
    <section>
      <SectionHeader icon={Newspaper} title={t('section_related')} />
      <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
        {articles.map((a) => (
          <Link key={a.slug} href={articleHref(a)} className="group min-w-0">
            <div className="aspect-[16/10] overflow-hidden rounded-xl bg-[var(--color-bg-tertiary)]">
              {a.featuredImage && (
                <img src={a.featuredImage} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
              )}
            </div>
            <h3 className="mt-3 line-clamp-3 text-[15px] font-bold leading-snug text-text-primary group-hover:text-accent">{a.title}</h3>
            {a.created_at && <RelativeDate iso={a.created_at} className="mt-1.5 block text-[13px] text-text-secondary" />}
          </Link>
        ))}
      </div>
    </section>
  );
}
