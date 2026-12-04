import { Metadata } from 'next';
import MatchPageClient from './MatchPageClient';
import { DEFAULT_OG_IMAGE } from '@/app/lib/seoHelpers';
import ServerMatchSchedule from '@/app/components/matches/ServerMatchSchedule';
import { buildMatchSchedule, type ScheduleMatchInput } from '@/app/lib/matchSchedule';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.esportnews.fr';
const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000';

// The page is regenerated every 5 minutes: the list it carries for crawlers
// comes from the poller caches, never from a Liquipedia call.
export const revalidate = 300;

async function fetchList(endpoint: string): Promise<ScheduleMatchInput[]> {
  try {
    const res = await fetch(`${BACKEND_URL}/api/matches/${endpoint}`, { next: { revalidate: 300 } });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export const metadata: Metadata = {
  title: 'Matchs | Esport News - Matchs Esport Live, À Venir et Passés',
  description: 'Retrouvez tous les matchs esport : en direct, à venir et passés. Suivez les meilleures compétitions (Valorant, League of Legends, Counter-Strike 2, etc.).',
  keywords: 'matchs esport, matchs en direct, matchs à venir, résultats esport, calendrier esport',
  openGraph: {
    title: 'Matchs | Esport News - Matchs Esport Live, À Venir et Passés',
    description: 'Retrouvez tous les matchs esport : en direct, à venir et passés.',
    url: `${SITE_URL}/match`,
    type: 'website',
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Matchs Esport | Esport News',
    description: 'Matchs en direct, à venir et passés.',
    images: [DEFAULT_OG_IMAGE.url],
  },
  alternates: {
    canonical: `${SITE_URL}/match`,
  },
};

export default async function MatchPage() {
  const [running, upcoming] = await Promise.all([fetchList('running'), fetchList('upcoming')]);
  const schedule = buildMatchSchedule([...running, ...upcoming]);
  return <MatchPageClient serverSchedule={<ServerMatchSchedule schedule={schedule} />} />;
}
