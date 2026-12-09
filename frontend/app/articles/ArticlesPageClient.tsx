'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { Search, X, Newspaper } from 'lucide-react';
import ContentLoader from '../components/ui/ContentLoader';
import AdColumn from '../components/ads/AdColumn';
import ArticleCard from '../components/article/ArticleCard';
import { Hero, Tile } from '../components/news/NewsBlocks';
import '../components/news/newsBlocks.css';
import { NewsItem, Advertisement } from '../types';
import { articleService } from '../services/articleService';
import { advertisementService } from '../services/advertisementService';
import { useArticleSearch } from '../hooks/useArticleSearch';
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from '@/components/ui/dialog';
import { ARTICLE_CATEGORIES, ARTICLES_PER_PAGE } from './categories';

interface ArticlesInitialData {
  articles: NewsItem[];
  total: number;
  page: number;
}

interface Props {
  initialData?: ArticlesInitialData;
  // Nombre d'articles par catégorie ; null = inconnu (pastille sans chiffre).
  categoryCounts?: Record<string, number | null>;
}

export default function ArticlesPageClient({ initialData, categoryCounts = {} }: Props) {
  const t = useTranslations();
  const [articles, setArticles] = useState<NewsItem[]>(initialData?.articles ?? []);
  const [totalArticles, setTotalArticles] = useState(initialData?.total ?? 0);
  const [ads, setAds] = useState<Advertisement[]>([]);
  const [isLoadingArticles, setIsLoadingArticles] = useState(!initialData);
  // Page du serveur, sans catégorie : les articles sont déjà là.
  const leftInitialRef = useRef(false);
  const [isLoadingAds, setIsLoadingAds] = useState(true);
  const [isSubscribed] = useState(false);
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>(''); // vide = toutes (hors Actus)
  const [currentPage, setCurrentPage] = useState(initialData?.page ?? 1);

  const loadArticles = useCallback(async () => {
    if (initialData && currentPage === initialData.page && !selectedCategory && !leftInitialRef.current) return;
    leftInitialRef.current = true;
    try {
      setIsLoadingArticles(true);
      const { articles: fetched, total } = await articleService.getArticlesPage({
        limit: ARTICLES_PER_PAGE,
        offset: (currentPage - 1) * ARTICLES_PER_PAGE,
        category: selectedCategory || undefined,
        excludeNews: true,
      });
      setArticles(fetched);
      setTotalArticles(total);
    } catch (error) {
      console.error('Erreur lors du chargement des articles:', error);
      setArticles([]);
    } finally {
      setIsLoadingArticles(false);
    }
  }, [currentPage, selectedCategory, initialData]);

  const loadAds = useCallback(async () => {
    try {
      setIsLoadingAds(true);
      setAds(await advertisementService.getActiveAdvertisements());
    } catch (error) {
      console.error('Erreur lors du chargement des publicités:', error);
    } finally {
      setIsLoadingAds(false);
    }
  }, []);

  useEffect(() => {
    loadAds();
  }, [loadAds]);

  useEffect(() => {
    loadArticles();
  }, [loadArticles]);

  // Server-side full-text search via /api/articles/search.
  // Runs against the entire DB (not just the current page) and is ranked
  // by Postgres tsvector + pg_trgm (see migration 00013). Debounced and
  // aborts in-flight requests on every keystroke.
  const { results: filteredArticles, isSearching: isLoadingSearch } = useArticleSearch(
    searchQuery,
    {
      excludeNews: true,
      enabled: isSearchModalOpen,
      limit: 50,
    },
  );

  // Raccourci clavier pour ouvrir la modale de recherche (⌘K ou Ctrl+K)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsSearchModalOpen(true);
      }
      // Fermer avec Escape
      if (e.key === 'Escape' && isSearchModalOpen) {
        setIsSearchModalOpen(false);
        setSearchQuery('');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSearchModalOpen]);

  const totalPages = Math.max(1, Math.ceil(totalArticles / ARTICLES_PER_PAGE));

  const articlesSectionRef = useRef<HTMLDivElement>(null);

  // Défile vers la liste au changement de page, pas au premier affichage.
  const firstRenderRef = useRef(true);
  useEffect(() => {
    if (firstRenderRef.current) {
      firstRenderRef.current = false;
      return;
    }
    articlesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [currentPage]);

  // Un second clic sur la catégorie active la retire.
  const handleCategoryClick = useCallback((category: string) => {
    setSelectedCategory((prev) => (prev === category ? '' : category));
    setCurrentPage(1);
  }, []);

  const handleShowAll = useCallback(() => {
    setSelectedCategory('');
    setCurrentPage(1);
  }, []);

  const hero: NewsItem | null = currentPage === 1 ? (articles[0] ?? null) : null;
  const gridItems = hero ? articles.slice(1) : articles;
  const pill = (active: boolean) =>
    `px-4 py-2 rounded-full font-medium text-sm transition-colors ${
      active
        ? 'bg-accent text-white'
        : 'bg-bg-secondary hover:bg-bg-tertiary text-text-primary border border-border-primary'
    }`;

  return (
    <div className="min-h-screen bg-bg-primary">
      <main className="container mx-auto px-4 py-8 pt-24">
        <div className="flex gap-8">
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3 mt-3 mb-6">
              <h1 className="nb-h" style={{ margin: 0 }}>{t('pages_detail.articles.h1')}</h1>
              <button
                onClick={() => setIsSearchModalOpen(true)}
                className="flex items-center gap-3 px-4 py-2.5 bg-bg-secondary/50 border border-border-primary/50 rounded-xl text-left text-text-secondary hover:border-border-primary hover:bg-bg-secondary transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-accent/50"
              >
                <Search className="w-5 h-5 text-text-muted flex-shrink-0" />
                <span className="text-sm">{t('pages_detail.articles.search.placeholder_article')}</span>
                <kbd className="ml-4 hidden sm:inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-text-muted bg-bg-tertiary border border-border-primary/50 rounded">
                  <span className="text-xs">⌘</span>K
                </kbd>
              </button>
            </div>

            {/* Catégories : une catégorie sans article n'est pas affichée */}
            <div className="flex flex-wrap gap-2 mb-8">
              <button onClick={handleShowAll} className={pill(selectedCategory === '')}>
                Tout
              </button>
              {ARTICLE_CATEGORIES.filter((c) => categoryCounts[c] !== 0 || selectedCategory === c).map((category) => (
                <button key={category} onClick={() => handleCategoryClick(category)} className={pill(selectedCategory === category)}>
                  {category}
                  {typeof categoryCounts[category] === 'number' && (
                    <span className="ml-1.5 opacity-70">{categoryCounts[category]}</span>
                  )}
                </button>
              ))}
            </div>

            <div ref={articlesSectionRef}>
              {isLoadingArticles ? (
                <ContentLoader label={t('pages_detail.articles.loading')} icon={Newspaper} />
              ) : articles.length > 0 ? (
                <div className="nb">
                  {hero && <Hero block={{ kind: 'hero', hero, side: [] }} />}
                  {gridItems.length > 0 && (
                    <div className="nb-g3" style={{ marginTop: hero ? 30 : 0 }}>
                      {gridItems.map((a) => (
                        <Tile key={a.id} a={a} />
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-12">
                  <p className="text-text-secondary text-lg mb-2">Aucun article trouvé</p>
                  <p className="text-text-muted text-sm">Essayez de sélectionner d'autres catégories</p>
                </div>
              )}
            </div>

            {!isLoadingArticles && totalPages > 1 && (
              <nav aria-label="Pages d'articles" className="mt-10 flex flex-col items-center gap-3">
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    aria-label="Précédent"
                    className="min-w-9 px-3 py-1.5 text-center rounded-lg text-sm font-medium border bg-bg-secondary text-text-primary border-border-primary hover:bg-bg-tertiary disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    ←
                  </button>
                  {/* Liens /articles?page=N pour les robots ; sans filtre de catégorie seulement */}
                  {!selectedCategory &&
                    Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
                      <a
                        key={n}
                        href={n === 1 ? '/articles' : `/articles?page=${n}`}
                        aria-current={n === currentPage ? 'page' : undefined}
                        onClick={(e) => {
                          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                          e.preventDefault();
                          setCurrentPage(n);
                        }}
                        className={`min-w-9 px-3 py-1.5 text-center rounded-lg text-sm font-medium border transition-colors ${
                          n === currentPage
                            ? 'bg-accent text-text-inverse border-accent'
                            : 'bg-bg-secondary text-text-primary border-border-primary hover:bg-bg-tertiary'
                        }`}
                      >
                        {n}
                      </a>
                    ))}
                  <button
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    aria-label="Suivant"
                    className="min-w-9 px-3 py-1.5 text-center rounded-lg text-sm font-medium border bg-bg-secondary text-text-primary border-border-primary hover:bg-bg-tertiary disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    →
                  </button>
                </div>
                <span className="text-xs text-text-muted">
                  Page {currentPage} sur {totalPages}
                </span>
              </nav>
            )}
          </div>

          {/* Publicités : fixes, elles ne suivent pas le défilement */}
          <div className="hidden lg:block w-[300px] flex-shrink-0">
            <AdColumn ads={ads} isSubscribed={isSubscribed} isLoading={isLoadingAds} sticky={false} />
          </div>
        </div>
      </main>

      {/* Modale de recherche plein écran */}
      <Dialog open={isSearchModalOpen} onOpenChange={setIsSearchModalOpen}>
        <DialogContent overlayVariant="default" className="w-[98vw] max-w-[1920px] h-[90vh] max-h-[90vh] p-0 gap-0 bg-background border-border-primary/50 flex flex-col [&>button]:hidden">
          <DialogTitle className="sr-only">{t('pages_detail.articles.search.placeholder_article')}</DialogTitle>
          {/* Header de la modale avec barre de recherche */}
          <div className="p-6 border-b border-border-primary/50 bg-background">
            <div className="flex items-center gap-4">
              <div className="flex-1 relative">
                <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-text-muted" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('pages_detail.articles.search.input_placeholder')}
                  className="w-full pl-12 pr-4 py-3 bg-bg-secondary/50 border border-border-primary/50 rounded-xl text-text-primary placeholder-text-muted focus:outline-none focus:ring-2 focus:ring-accent/50 focus:border-accent/50 transition-all"
                  autoFocus
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-4 top-1/2 transform -translate-y-1/2 text-text-muted hover:text-text-primary transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                )}
              </div>
              <button
                onClick={() => {
                  setIsSearchModalOpen(false);
                  setSearchQuery('');
                }}
                className="px-4 py-2 text-text-secondary hover:text-text-primary transition-colors"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
            {searchQuery && !isLoadingSearch && (
              <p className="mt-3 text-sm text-text-muted">
                {filteredArticles.length} {filteredArticles.length === 1 ? t('pages_detail.articles.search.result_singular') : t('pages_detail.articles.search.result_plural')}
              </p>
            )}
            {searchQuery && isLoadingSearch && (
              <p className="mt-3 text-sm text-text-muted">
                Recherche en cours…
              </p>
            )}
          </div>

          {/* Contenu scrollable avec résultats */}
          <div className="flex-1 overflow-y-auto p-6 bg-background">
            {!searchQuery ? (
              <div className="flex items-center justify-center h-full">
                <div className="text-center">
                  <Search className="w-16 h-16 text-text-muted mx-auto mb-4 opacity-50" />
                  <p className="text-text-secondary text-lg mb-2">{t('pages_detail.articles.search.start_typing')}</p>
                  <p className="text-text-muted text-sm">{t('pages_detail.articles.search.search_by')}</p>
                </div>
              </div>
            ) : isLoadingSearch ? (
              <div className="flex items-center justify-center h-full">
                <ContentLoader label={t('pages_detail.articles.search.searching')} icon={Search} compact />
              </div>
            ) : filteredArticles.length === 0 ? (
              <div className="flex items-center justify-center h-full">
                <div className="text-center">
                  <Search className="w-16 h-16 text-text-muted mx-auto mb-4 opacity-50" />
                  <p className="text-text-secondary text-lg mb-2">{t('pages_detail.articles.search.no_results')}</p>
                  <p className="text-text-muted text-sm">{t('pages_detail.articles.search.try_other_keywords')}</p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6">
                {filteredArticles.map((article) => (
                  <ArticleCard
                    key={article.id}
                    article={article}
                    onClick={() => {
                      setIsSearchModalOpen(false);
                      setSearchQuery('');
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
