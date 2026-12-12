'use client';

import { Fragment, useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useToast } from '@/app/contexts/ToastContext';
import { PandaTournament, PandaMatch, NewsItem, Advertisement } from '@/app/types';
import { tournamentService } from '@/app/services/tournamentService';
import { matchService } from '@/app/services/matchService';
import { advertisementService } from '@/app/services/advertisementService';
import AdSpot from '@/app/components/ads/AdSpot';
import { isAdSenseTournamentTier } from '@/app/lib/adSpots';
import { articleService } from '@/app/services/articleService';
import { Trophy } from 'lucide-react';
import AdColumn from '@/app/components/ads/AdColumn';
import ContentLoader from '@/app/components/ui/ContentLoader';
import { prewarmFromData } from '@/app/lib/imageProxy';
import { useDisplayTimeZone } from '@/app/hooks/useHydrated';
import { resolveSections, type SectionId } from './tournamentSections';
import { groupMatchesByDate, type TournamentSectionProps } from './sections/shared';
import TournamentHeader from './sections/TournamentHeader';
import TournamentSummary from './sections/TournamentSummary';
import LiveMatches from './sections/LiveMatches';
import BracketSection from './sections/BracketSection';
import AllMatches from './sections/AllMatches';
import RostersSection from './sections/RostersSection';
import RelatedNews from './sections/RelatedNews';
import { relatedArticlesForTournament } from '../../lib/tournamentArticles';

interface TournamentDetailPageClientProps {
  tournamentId: string;
  wiki?: string | null;
  initialTournament?: PandaTournament | null;
  initialRelatedArticles?: NewsItem[];
}

const SECTION_COMPONENTS: Record<SectionId, React.ComponentType<TournamentSectionProps>> = {
  header: TournamentHeader,
  summary: TournamentSummary,
  liveMatches: LiveMatches,
  bracket: BracketSection,
  allMatches: AllMatches,
  rosters: RostersSection,
  relatedNews: RelatedNews,
};

export default function TournamentDetailPageClient({ tournamentId, wiki, initialTournament, initialRelatedArticles }: TournamentDetailPageClientProps) {
  const t = useTranslations('pages_detail.tournament_detail');
  const tToast = useTranslations('toast');
  const router = useRouter();
  const { showToast } = useToast();
  const hasRedirected = useRef(false);
  const timeZone = useDisplayTimeZone();
  const [tournament, setTournament] = useState<PandaTournament | null>(initialTournament || null);

  useEffect(() => {
    prewarmFromData(tournament);
  }, [tournament]);
  const [loading, setLoading] = useState(!initialTournament);
  const [ads, setAds] = useState<Advertisement[]>([]);
  const [isLoadingAds, setIsLoadingAds] = useState(true);
  const [isSubscribed] = useState(false);
  const [relatedArticles, setRelatedArticles] = useState<NewsItem[]>(initialRelatedArticles ?? []);

  useEffect(() => {
    const loadAds = async () => {
      try {
        setIsLoadingAds(true);
        const fetchedAds = await advertisementService.getActiveAdvertisements();
        setAds(fetchedAds);
      } catch (error) {
        console.error('Erreur lors du chargement des publicités:', error);
      } finally {
        setIsLoadingAds(false);
      }
    };
    loadAds();
  }, []);

  useEffect(() => {
    // Enrichit un tournoi déjà chargé : détails de matchs manquants + articles liés.
    const hydrate = async (data: PandaTournament) => {
      const allMatchesLackOpponents = data.matches?.every(m => !m.opponents || m.opponents.length === 0);
      if (data.matches && data.matches.length > 0 && allMatchesLackOpponents) {
        const matchIds = data.matches.map((m) => m.id);
        try {
          const enrichedMatches = await matchService.getMatchesByIds(matchIds);
          if (enrichedMatches.length > 0) {
            setTournament((prev) => prev ? { ...prev, matches: enrichedMatches } : prev);
          }
        } catch (matchError) {
          console.error('[Tournament Detail] Error loading match details:', matchError);
        }
      }

      try {
        const articles = await articleService.getAllArticles({ limit: 100 });
        const related = relatedArticlesForTournament(articles, data);
        // Un échec de chargement ne doit pas effacer les articles déjà rendus par le serveur.
        if (related.length === 0 && initialRelatedArticles?.length) return;
        setRelatedArticles(related);
      } catch (articleError) {
        console.error('[Tournament Detail] Error loading related articles:', articleError);
      }
    };

    const load = async () => {
      try {
        setLoading(true);
        const data = initialTournament ?? await tournamentService.getTournamentById(tournamentId, wiki);
        setTournament(data);
        await hydrate(data);
      } catch (err) {
        console.error('[Tournament Detail] Error loading tournament:', err);
        if (!hasRedirected.current) {
          hasRedirected.current = true;
          showToast({
            message: tToast('tournament_not_available'),
            linkUrl: 'https://liquipedia.net',
            linkLabel: tToast('view_on_liquipedia'),
            duration: 10000,
          });
          router.back();
        }
      } finally {
        setLoading(false);
      }
    };

    if (tournamentId) {
      load();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tournamentId]);

  const memoizedAds = useMemo(() => ads, [ads]);

  const { liveMatches, matchesByDate, totalMatches } = useMemo(() => {
    const matches = tournament?.matches || [];
    const live: PandaMatch[] = matches.filter(m => m.status === 'running');

    const sorted = [...matches].sort((a, b) => {
      const dateA = a.begin_at || a.scheduled_at || '';
      const dateB = b.begin_at || b.scheduled_at || '';
      return new Date(dateB).getTime() - new Date(dateA).getTime();
    });

    return {
      liveMatches: live,
      matchesByDate: groupMatchesByDate(sorted, timeZone, timeZone === undefined),
      totalMatches: matches.length,
    };
  }, [tournament?.matches, timeZone]);

  if (loading || !tournament) {
    return (
      <div className="min-h-screen bg-[var(--color-bg-primary)]">
        <main className="container mx-auto px-4 pt-24 md:pt-27 pb-16">
          <div className="flex gap-8">
            <div className="flex-1 min-w-0">
              <ContentLoader label={t('loading')} icon={Trophy} />
            </div>
            <AdColumn ads={memoizedAds} isSubscribed={isSubscribed} isLoading={isLoadingAds} />
          </div>
        </main>
      </div>
    );
  }

  const resolvedWiki = wiki || tournament.wiki;
  const sections = resolveSections(resolvedWiki);
  const sectionProps: TournamentSectionProps = {
    tournament,
    wiki: resolvedWiki,
    liveMatches,
    matchesByDate,
    totalMatches,
    relatedArticles,
  };


  const [headerId, ...bodySections] = sections;
  const adSenseAllowed = isAdSenseTournamentTier(tournament.tier);

  return (
    <div className="min-h-screen bg-[var(--color-bg-primary)]">

      {headerId === 'header' && <TournamentHeader {...sectionProps} />}

      <main className="container mx-auto px-4 py-8">
        <div className="flex gap-8">
          <div className="flex-1 min-w-0 space-y-10">
            {bodySections.map((id) => {
              const Section = SECTION_COMPONENTS[id];
              return (
                <Fragment key={id}>
                  {/* No block before a section that renders nothing: it would end the page. */}
                  {id === 'rosters' && !!tournament.expected_roster?.length && (
                    <AdSpot id="tournament-rosters" allowAdSense={adSenseAllowed} />
                  )}
                  {id === 'relatedNews' && relatedArticles.length > 0 && (
                    <AdSpot id="tournament-news" allowAdSense={adSenseAllowed} />
                  )}
                  <Section {...sectionProps} />
                  {id === 'bracket' && (
                    <>
                      <AdSpot id="tournament-banner" allowAdSense={adSenseAllowed} />
                      <AdSpot id="tournament-mobile" allowAdSense={adSenseAllowed} />
                    </>
                  )}
                </Fragment>
              );
            })}
          </div>

          <AdColumn
            ads={memoizedAds}
            isSubscribed={isSubscribed}
            isLoading={isLoadingAds}
          />
        </div>
      </main>
    </div>
  );
}
