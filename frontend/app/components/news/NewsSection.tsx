'use client';

import { useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { NewsItem } from '../../types';
import ArticleCard from '../article/ArticleCard';
import FeaturedArticleCard from '../article/FeaturedArticleCard';
import CompactArticleCard from '../article/CompactArticleCard';
import Button from '../ui/Button';
import ContentLoader from '../ui/ContentLoader';
import { Newspaper } from 'lucide-react';

interface NewsSectionProps {
  featuredNews?: NewsItem | null;
  newsList: NewsItem[];
  editorialList?: NewsItem[];
  isLoading?: boolean;
  className?: string;
  // Set when the list is filtered on a game: the empty state names it and offers to lift the filter.
  gameName?: string;
  onShowAllGames?: () => void;
}

const NewsSection: React.FC<NewsSectionProps> = ({
  featuredNews,
  newsList,
  editorialList = [],
  isLoading = false,
  className = '',
  gameName,
  onShowAllGames,
}) => {
  const t = useTranslations();
  const router = useRouter();
  const newsListArray = newsList ?? [];

  const formatDate = useCallback((dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  }, []);

  const truncateText = useCallback((text: string, maxLength: number) => {
    return text.length > maxLength ? text.slice(0, maxLength) + '...' : text;
  }, []);

  const handleViewAllClick = useCallback(() => {
    router.push('/news');
  }, [router]);

  // Mémorisation pour éviter les recalculs
  const hasNews = useMemo(() => newsListArray.length > 0 || !!featuredNews, [newsListArray.length, featuredNews]);
  const memoizedNewsList = useMemo(() => newsListArray, [newsListArray]);
  const memoizedFeaturedNews = useMemo(() => featuredNews, [featuredNews]);

  return (
    <section className={`space-y-6 ${className}`} aria-labelledby="news-section">
      <div className="flex items-center justify-between">
        <h2 id="news-section" className="text-2xl font-bold text-text-primary">
          {t('pages.home.news.title')}
        </h2>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleViewAllClick}
          className="text-accent hover:text-accent-hover"
        >
          {t('pages.home.news.view_all_button')}
        </Button>
      </div>

      {isLoading ? (
        <ContentLoader label={t('pages_detail.articles.loading')} icon={Newspaper} />
      ) : (
        <>
          {/* Article en vedette */}
          {memoizedFeaturedNews && (
            <FeaturedArticleCard
              article={memoizedFeaturedNews}
            />
          )}

          {/* Deux articles moyens */}
          {memoizedNewsList.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {memoizedNewsList.slice(0, 2).map((news) => (
                <ArticleCard key={news.id} article={news} />
              ))}
            </div>
          )}

          {/* Liste compacte des dernières actualités */}
          {memoizedNewsList.length > 2 && (
            <div className="pt-4">
              <h3 className="text-lg font-bold text-text-primary mb-1">{t('pages.home.news.latest')}</h3>
              <div className="grid grid-cols-1 xl:grid-cols-2 xl:gap-x-10">
                {memoizedNewsList.slice(2).map((news) => (
                  <CompactArticleCard key={news.id} article={news} />
                ))}
              </div>
            </div>
          )}

          {/* Articles de fond : portraits, analyses, enquêtes, tests */}
          {editorialList.length > 0 && (
            <div className="pt-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold text-text-primary">{t('pages.home.news.editorial')}</h2>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => router.push('/articles')}
                  className="text-accent hover:text-accent-hover"
                >
                  {t('pages.home.news.view_all_button')}
                </Button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <ArticleCard article={editorialList[0]} />
                <div>
                  {editorialList.slice(1).map((article) => (
                    <CompactArticleCard key={article.id} article={article} />
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {!isLoading && !hasNews && (
        <div className="text-center py-12">
          {gameName ? (
            <>
              <div className="text-text-muted text-lg mb-4">
                {t('pages_detail.news.no_news_for_game', { game: gameName })}
              </div>
              {onShowAllGames && (
                <button
                  type="button"
                  onClick={onShowAllGames}
                  className="px-6 py-2 bg-accent hover:bg-accent/80 text-text-inverse rounded-lg font-medium transition-colors"
                >
                  {t('pages_detail.news.see_all_games')}
                </button>
              )}
            </>
          ) : (
            <>
              <div className="text-gray-400 text-lg mb-2">
                {t('pages.home.news.no_news')}
              </div>
              <p className="text-gray-500 text-sm">
                {t('pages.home.news.no_news_subtitle')}
              </p>
            </>
          )}
        </div>
      )}
    </section>
  );
};

export default NewsSection;
