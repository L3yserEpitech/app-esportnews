import { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { getApiBaseUrl } from '../../../lib/apiConfig';
import { slugToWiki } from '../../../lib/gameRegistry';
import { decodeRouteParam, tournamentIdFromSegment, tournamentSegment, tournamentTitleFromSegment } from '../../../lib/gameLinks';
import { failForCrawlers } from '../../../lib/crawlerFailure';
import { proxyImageUrl } from '../../../lib/imageProxy';
import { DEFAULT_OG_IMAGE, unavailablePageMetadata } from '../../../lib/seoHelpers';
import { brandTitle, tournamentDescription, tournamentTitle } from '../../../lib/seoTitles';
import { isLowTierTournament } from '../../../lib/tournamentIndexing';
import { fetchArticlesServer } from '../../../lib/serverArticles';
import { relatedArticlesForTournament } from '../../../lib/tournamentArticles';
import TournamentDetailPageClient from '../../../tournois/_components/TournamentDetailPageClient';
import { getTournamentIntroEntry } from '../../../lib/tournamentIntros';
import { TournamentJsonLd } from '../../../components/seo/entityJsonLd';

interface TournamentPageProps {
  params: Promise<{ game: string; id: string }>;
}

async function fetchTournament(game: string, id: string): Promise<Response | undefined> {
  const wiki = slugToWiki(game);
  if (!wiki) return undefined;
  try {
    return await fetch(
      `${getApiBaseUrl()}/api/tournaments/${encodeURIComponent(id)}?wiki=${encodeURIComponent(wiki)}`,
      { next: { revalidate: 600 } }
    );
  } catch {
    return undefined;
  }
}

export async function generateMetadata({ params }: TournamentPageProps): Promise<Metadata> {
  const { game, id: rawSegment } = await params;
  const segment = decodeRouteParam(rawSegment);
  const id = tournamentIdFromSegment(segment);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.esportnews.fr';

  const titleFromUrl = tournamentTitleFromSegment(segment);
  const fallback = unavailablePageMetadata(
    titleFromUrl ? brandTitle(`${titleFromUrl} – Tournoi`) : 'Tournoi | Esport News',
    'Consultez les tournois esport sur Esport News',
    `${siteUrl}/${game}/tournois/${encodeURIComponent(segment)}`,
  );
  const response = await fetchTournament(game, id);
  if (!response?.ok) {
    return response?.status === 404
      ? { title: 'Tournoi non trouvé | Esport News', description: 'Le tournoi que vous recherchez n\'existe pas.' }
      : fallback;
  }

  try {
    const tournament = await response.json();
    const url = `${siteUrl}/${game}/tournois/${tournamentSegment(tournament)}`;
    const seo = {
      name: tournament.name,
      game: tournament.videogame?.name,
      beginAt: tournament.begin_at,
      endAt: tournament.end_at,
      teams: tournament.teams?.length,
      prizepool: tournament.prizepool,
    };
    const title = tournamentTitle(seo);
    const description = getTournamentIntroEntry(tournament.wiki, tournament.id)?.summary ?? tournamentDescription(seo);
    const banner = tournament.banner_url || tournament.banner_dark_url;
    const image = banner ? { url: proxyImageUrl(banner), alt: tournament.name } : DEFAULT_OG_IMAGE;

    return {
      title: brandTitle(title),
      description,
      keywords: `${tournament.name}, tournoi esport, esports, résultats, classements`,
      openGraph: {
        title,
        description,
        type: 'website',
        url,
        images: [image],
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description,
        images: [image.url],
      },
      alternates: { canonical: url },
      ...(isLowTierTournament(tournament.tier) && { robots: { index: false, follow: true } }),
    };
  } catch {
    return fallback;
  }
}

export default async function TournamentDetailPage({ params }: TournamentPageProps) {
  const { game, id: rawSegment } = await params;
  const segment = decodeRouteParam(rawSegment);
  const id = tournamentIdFromSegment(segment);
  // [game] validity is enforced by app/[game]/layout.tsx.
  const wiki = slugToWiki(game);
  if (!wiki) {
    notFound();
  }

  const response = await fetchTournament(game, id);

  // 404 only on an explicit backend 404 — transient errors (503) let the
  // client retry so a valid tournament isn't de-indexed.
  if (response?.status === 404) {
    notFound();
  }

  let initialTournament = null;
  if (response?.ok) {
    try {
      initialTournament = await response.json();
    } catch {
      // Malformed body — client handles the error state.
    }
  }

  if (!initialTournament) {
    await failForCrawlers();
  }

  const canonicalSegment = initialTournament?.id ? tournamentSegment(initialTournament) : segment;
  if (canonicalSegment !== segment) {
    permanentRedirect(`/${game}/tournois/${canonicalSegment}`);
  }

  const recentArticles = initialTournament ? await fetchArticlesServer({ limit: 100 }) : null;
  const initialRelatedArticles = initialTournament && recentArticles
    ? relatedArticlesForTournament(recentArticles.articles, initialTournament)
    : undefined;

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.esportnews.fr';

  return (
    <>
      {initialTournament && (
        <TournamentJsonLd
          tournament={initialTournament}
          url={`${siteUrl}/${game}/tournois/${canonicalSegment}`}
          image={proxyImageUrl(initialTournament.banner_url || initialTournament.banner_dark_url) || DEFAULT_OG_IMAGE.url}
        />
      )}
      <TournamentDetailPageClient tournamentId={id} wiki={wiki} initialTournament={initialTournament}
        initialRelatedArticles={initialRelatedArticles}
      />
    </>
  );
}
