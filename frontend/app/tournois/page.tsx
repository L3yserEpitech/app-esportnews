import { Metadata } from 'next';
import TournamentsPageClient from './TournamentsPageClient';
import { DEFAULT_OG_IMAGE } from '@/app/lib/seoHelpers';
import ServerTournamentSchedule from '@/app/components/tournaments/ServerTournamentSchedule';
import { buildTournamentSchedule, type ScheduleTournamentInput } from '@/app/lib/tournamentSchedule';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.esportnews.fr';
const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000';

// Regenerated every 10 minutes: the list it carries for crawlers comes from the
// poller caches, never from a Liquipedia call.
export const revalidate = 600;

async function fetchList(path: string): Promise<ScheduleTournamentInput[]> {
  try {
    const res = await fetch(`${BACKEND_URL}${path}`, { next: { revalidate: 600 } });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export const metadata: Metadata = {
  title: 'Tournois | Esport News - Toutes les Compétitions Esport',
  description: 'Tous les tournois esport en cours et à venir : CS2, Valorant, LoL, Dota 2, Rocket League… Bracket, résultats, équipes et classements de chaque compétition.',
  keywords: 'tournois esport, compétitions esport, ligues esport',
  openGraph: {
    title: 'Tournois | Esport News',
    description: 'Découvrez tous les tournois esport.',
    url: `${SITE_URL}/tournois`,
    type: 'website',
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Tournois Esport | Esport News',
    description: 'Tous les tournois esport en un seul endroit.',
    images: [DEFAULT_OG_IMAGE.url],
  },
  alternates: {
    canonical: `${SITE_URL}/tournois`,
  },
};

export default async function TournamentsPage() {
  const [running, upcoming] = await Promise.all([
    fetchList('/api/tournaments?sort=tier'),
    fetchList('/api/tournaments/upcoming'),
  ]);
  const schedule = buildTournamentSchedule(running, upcoming);
  return <TournamentsPageClient serverSchedule={<ServerTournamentSchedule schedule={schedule} />} />;
}
