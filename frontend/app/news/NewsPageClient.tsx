'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { Search, X, Newspaper } from 'lucide-react';
import ContentLoader from '../components/ui/ContentLoader';
import AdColumn from '../components/ads/AdColumn';
import ArticleCard from '../components/article/ArticleCard';
import NewsBlocks from '../components/news/NewsBlocks';
import NewsSidebarEvents from '../components/news/NewsSidebarEvents';
import type { SidebarEvents } from '../lib/newsSidebar';
import { NEWS_PER_PAGE } from '../lib/newsLayout';
import '../components/news/newsBlocks.css';
import GameSelector from '../components/games/GameSelector';
import { useGame } from '../contexts/GameContext';
import { NewsItem, Advertisement } from '../types';
import { articleService } from '../services/articleService';
import { advertisementService } from '../services/advertisementService';
import { useArticleSearch } from '../hooks/useArticleSearch';
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from '@/components/ui/dialog';

const ARTICLES_PER_PAGE = NEWS_PER_PAGE;
const NEWS_CATEGORY = 'Actus';

interface NewsInitialData {
  articles: NewsItem[];
  total: number;
  page: number;
}

// initialData : première page lue côté serveur (sans filtre de jeu), présente dans le HTML initial.
export default function NewsPage({ initialData, events }: { initialData?: NewsInitialData; events?: SidebarEvents }) {
  const t = useTranslations();
  const { games, selectedGame, setSelectedGame, isSelectionRestored, isLoadingGames, getSelectedGameData } = useGame();
  const [articles, setArticles] = useState<NewsItem[]>(initialData?.articles ?? []);
  const [totalArticles, setTotalArticles] = useState(initialData?.total ?? 0);
  const [ads, setAds] = useState<Advertisement[]>([]);
  const [isLoadingArticles, setIsLoadingArticles] = useState(!initialData);
  const [loadFailed, setLoadFailed] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [isLoadingAds, setIsLoadingAds] = useState(true);
  const [isSubscribed] = useState(false);
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Only an id present in `games` filters: localStorage can hold anything, and
  // without the list (/api/games down) the filter could be neither shown nor removed.
  const activeGameData = getSelectedGameData();
  const activeGameId = activeGameData ? String(activeGameData.id) : undefined;

  // A page number and a total only mean something for the game they were read
  // under: the selection also changes from the navbar on mobile or from another tab.
  // Adjusted during render because an effect would first load the new game at the old page.
  const [currentPage, setCurrentPage] = useState(initialData?.page ?? 1);
  const [pageGame, setPageGame] = useState(activeGameId);
  if (pageGame !== activeGameId) {
    setPageGame(activeGameId);
    setCurrentPage(1);
    setTotalArticles(0);
  }

  // GameProvider reads the saved game after this page's first effects, and only the
  // list of games can validate it. Without a saved game, /api/games delays nothing.
  const isWaitingForSelection = !isSelectionRestored || (selectedGame !== null && isLoadingGames);

  const leftInitialRef = useRef(false);

  // Page 1 opens on the most recent article of the selection (the hero); later pages have none.
  useEffect(() => {
    if (isWaitingForSelection) return;
    // Sans filtre de jeu, la page lue par le serveur fait foi tant qu'on n'en est pas sorti.
    if (initialData && !activeGameId && currentPage === initialData.page && !leftInitialRef.current) return;
    leftInitialRef.current = true;

    let stale = false;
    setIsLoadingArticles(true);
    setLoadFailed(false);

    articleService
      .getArticlesPage({
        limit: ARTICLES_PER_PAGE,
        offset: (currentPage - 1) * ARTICLES_PER_PAGE,
        category: NEWS_CATEGORY,
        gameId: activeGameId,
      })
      .then((page) => {
        if (stale) return;
        setArticles(page.articles);
        setTotalArticles(page.total);
        setIsLoadingArticles(false);
      })
      .catch((error) => {
        if (stale) return;
        console.error('Erreur lors du chargement des actualités:', error);
        setLoadFailed(true);
        setIsLoadingArticles(false);
      });

    return () => {
      stale = true;
    };
  }, [isWaitingForSelection, activeGameId, currentPage, retryCount, initialData]);

  // Load ads
  const loadAds = useCallback(async () => {
    try {
      setIsLoadingAds(true);
      const fetchedAds = await advertisementService.getActiveAdvertisements();
      setAds(fetchedAds);
    } catch (error) {
      console.error('Erreur lors du chargement des publicités:', error);
    } finally {
      setIsLoadingAds(false);
    }
  }, []);

  useEffect(() => {
    loadAds();
  }, [loadAds]);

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

  // Server-side full-text search via /api/articles/search. Runs against the
  // full corpus of "Actus" articles regardless of the current pagination
  // window. Debounced + abortable — see hooks/useArticleSearch.ts.
  const { results: searchHits, isSearching: isSearchingNews } = useArticleSearch(
    searchQuery,
    {
      category: NEWS_CATEGORY,
      enabled: isSearchModalOpen,
      limit: 50,
    },
  );

  const filteredArticles = useMemo(
    () => (searchQuery.trim() ? searchHits : articles),
    [searchQuery, searchHits, articles],
  );

  const totalPages = Math.ceil(totalArticles / ARTICLES_PER_PAGE);
  const gameNames = useMemo(() => Object.fromEntries(games.map((g) => [g.id, g.full_name])), [games]);

  // Ref pour la section des articles
  const articlesSectionRef = useRef<HTMLDivElement>(null);

  const goToPage = (page: number) => {
    setCurrentPage(page);
    articlesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Clicked from the bottom of a long page, the error would land above the viewport.
  useEffect(() => {
    if (loadFailed && currentPage > 1) articlesSectionRef.current?.scrollIntoView({ block: 'center' });
  }, [loadFailed, currentPage]);

  return (
    <div className="min-h-screen bg-bg-primary">
      {/* Game Selector - Desktop only (mobile: bouton manette de la navbar) */}
      <div className="pt-20 hidden md:block">
        <GameSelector
          games={games}
          selectedGame={selectedGame}
          onSelectionChange={setSelectedGame}
          isLoading={isLoadingGames}
        />
      </div>

      <main className="container mx-auto px-4 py-8 pt-24 md:pt-4">
        <div className="flex gap-8">
          {/* News content */}
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3 mt-3 mb-6">
              <h1 className="nb-h" style={{ margin: 0 }}>{t('pages_detail.news.h1')}</h1>

              <div className="flex items-center gap-4">
                {!isLoadingArticles && !loadFailed && totalArticles > 0 && (
                  <span className="hidden sm:inline text-sm text-text-muted">{totalArticles} actus</span>
                )}
                {/* Barre de recherche : toujours là, un jeu sans actu ne doit pas la retirer */}
                <button
                  onClick={() => setIsSearchModalOpen(true)}
                  className="flex items-center gap-3 px-4 py-2.5 bg-bg-secondary/50 border border-border-primary/50 rounded-xl text-left text-text-secondary hover:border-border-primary hover:bg-bg-secondary transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-accent/50"
                >
                  <Search className="w-5 h-5 text-text-muted flex-shrink-0" />
                  <span className="text-sm">{t('pages_detail.articles.search.placeholder_news')}</span>
                  <kbd className="ml-4 hidden sm:inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-text-muted bg-bg-tertiary border border-border-primary/50 rounded">
                    <span className="text-xs">⌘</span>K
                  </kbd>
                </button>
              </div>
            </div>

            {/* Le sélecteur de jeux est masqué sur mobile : le filtre doit rester visible */}
            {activeGameData && (
              <div className="md:hidden mb-6 inline-flex max-w-full items-center gap-1 pl-4 pr-1 py-1 bg-bg-secondary/50 border border-border-primary/50 rounded-xl text-sm text-text-primary">
                <span className="truncate">{activeGameData.full_name}</span>
                <button
                  type="button"
                  onClick={() => setSelectedGame(null)}
                  aria-label={t('pages_detail.news.remove_game_filter', { game: activeGameData.full_name })}
                  className="flex-shrink-0 p-2 rounded-lg text-text-muted hover:text-text-primary transition-colors focus:outline-none focus:ring-2 focus:ring-accent/50"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {isLoadingArticles ? (
              <ContentLoader label={t('pages_detail.articles.loading')} icon={Newspaper} />
            ) : loadFailed ? (
              <div ref={articlesSectionRef} className="text-center py-12">
                <div className="text-text-muted text-lg mb-4">
                  {t('pages_detail.news.load_error')}
                </div>
                <button
                  type="button"
                  onClick={() => setRetryCount((count) => count + 1)}
                  className="px-6 py-2 bg-accent hover:bg-accent/80 text-text-inverse rounded-lg font-medium transition-colors"
                >
                  {t('pages_detail.news.retry')}
                </button>
              </div>
            ) : articles.length === 0 && currentPage > 1 ? null : articles.length === 0 ? (
              <div className="text-center py-12">
                {activeGameData ? (
                  <>
                    <div className="text-text-muted text-lg mb-4">
                      {t('pages_detail.news.no_news_for_game', { game: activeGameData.full_name })}
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedGame(null)}
                      className="px-6 py-2 bg-accent hover:bg-accent/80 text-text-inverse rounded-lg font-medium transition-colors"
                    >
                      {t('pages_detail.news.see_all_games')}
                    </button>
                  </>
                ) : (
                  <>
                    <div className="text-text-muted text-lg mb-2">
                      {t('pages.home.news.no_news')}
                    </div>
                    <p className="text-text-muted-alt text-sm">
                      {t('pages.home.news.no_news_subtitle')}
                    </p>
                  </>
                )}
              </div>
            ) : (
              <div ref={articlesSectionRef}>
                <NewsBlocks articles={articles} page={currentPage} gameNames={gameNames} />
              </div>
            )}

            {/* Pagination : une page vidée entre deux clics (currentPage > 1) garde son retour */}
            {!isLoadingArticles && (totalPages > 1 || currentPage > 1) && (
              <nav aria-label="Pages d'actualités" className="mt-10 flex flex-col items-center gap-3">
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    onClick={() => goToPage(currentPage - 1)}
                    disabled={currentPage === 1}
                    aria-label="Précédent"
                    className="min-w-9 px-3 py-1.5 text-center rounded-lg text-sm font-medium border bg-bg-secondary text-text-primary border-border-primary hover:bg-bg-tertiary disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    ←
                  </button>

                  {/* Liens numérotés /news?page=N : sans filtre de jeu, ils donnent aux robots un chemin
                      vers les articles plus anciens ; un clic simple reste dans la page. */}
                  {!activeGameData &&
                    Array.from({ length: totalPages }, (_, i) => i + 1)
                      .filter((n) => n === 1 || n === totalPages || Math.abs(n - currentPage) <= 2)
                      .map((n, i, all) => (
                        <span key={n} className="flex items-center gap-2">
                          {i > 0 && n - all[i - 1] > 1 && <span className="text-text-muted">…</span>}
                          <a
                            href={n === 1 ? '/news' : `/news?page=${n}`}
                            aria-current={n === currentPage ? 'page' : undefined}
                            onClick={(e) => {
                              if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                              e.preventDefault();
                              goToPage(n);
                            }}
                            className={`min-w-9 px-3 py-1.5 text-center rounded-lg text-sm font-medium border transition-colors ${
                              n === currentPage
                                ? 'bg-accent text-text-inverse border-accent'
                                : 'bg-bg-secondary text-text-primary border-border-primary hover:bg-bg-tertiary'
                            }`}
                          >
                            {n}
                          </a>
                        </span>
                      ))}

                  <button
                    onClick={() => goToPage(currentPage + 1)}
                    disabled={currentPage >= totalPages}
                    aria-label="Suivant"
                    className="min-w-9 px-3 py-1.5 text-center rounded-lg text-sm font-medium border bg-bg-secondary text-text-primary border-border-primary hover:bg-bg-tertiary disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    →
                  </button>
                </div>

                <span className="text-xs text-text-muted">
                  Page {currentPage} sur {Math.max(currentPage, totalPages)}
                </span>
              </nav>
            )}
          </div>

          {/* Colonne de droite : publicités, puis tournois et matchs */}
          <div className="hidden lg:block w-[300px] flex-shrink-0">
            <AdColumn ads={ads} isSubscribed={isSubscribed} isLoading={isLoadingAds} className="mb-6" sticky={false} />
            <NewsSidebarEvents events={events} />
          </div>
        </div>
      </main>

      {/* Modale de recherche plein écran */}
      <Dialog open={isSearchModalOpen} onOpenChange={setIsSearchModalOpen}>
        <DialogContent overlayVariant="default" className="w-[98vw] max-w-[1920px] h-[90vh] max-h-[90vh] p-0 gap-0 bg-background border-border-primary/50 flex flex-col [&>button]:hidden">
          <DialogTitle className="sr-only">{t('pages_detail.articles.search.placeholder_news')}</DialogTitle>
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
            {searchQuery && (
              <p className="mt-3 text-sm text-text-muted">
                {filteredArticles.length} {filteredArticles.length === 1 ? t('pages_detail.articles.search.result_singular') : t('pages_detail.articles.search.result_plural')}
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
