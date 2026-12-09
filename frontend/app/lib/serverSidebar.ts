import { getApiBaseUrl } from './apiConfig';
import { pickLiveMatches, pickTournaments, type SidebarEvents } from './newsSidebar';

// Tournois et matchs de la colonne de droite, lus côté serveur : les liens sont
// dans le HTML. Les deux listes viennent du cache du backend, aucun appel Liquipedia.
const REVALIDATE_SECONDS = 300;

async function fetchList(path: string, key: string): Promise<unknown[]> {
  try {
    const res = await fetch(`${getApiBaseUrl()}${path}`, { next: { revalidate: REVALIDATE_SECONDS } });
    if (!res.ok) return [];
    const data = await res.json();
    if (Array.isArray(data)) return data;
    return Array.isArray(data?.[key]) ? data[key] : [];
  } catch {
    return [];
  }
}

export async function fetchSidebarEventsServer(now: Date = new Date()): Promise<SidebarEvents> {
  const [tournaments, matches] = await Promise.all([
    fetchList('/api/tournaments', 'tournaments'),
    fetchList('/api/matches/running', 'matches'),
  ]);
  return {
    tournaments: pickTournaments(tournaments as Parameters<typeof pickTournaments>[0], now),
    matches: pickLiveMatches(matches as Parameters<typeof pickLiveMatches>[0], now),
  };
}
