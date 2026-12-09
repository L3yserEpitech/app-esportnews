import { gameByWiki } from './gameRegistry';
import { matchHref, tournamentHref } from './gameLinks';

// Colonne de droite des pages d'actus : les gros tournois en cours (tier S puis A)
// et les matchs réellement commencés. Données lues telles que le backend les rend.
interface RawTournament {
  id: number | string;
  name?: string | null;
  tier?: string | null;
  wiki?: string | null;
  end_at?: string | null;
}

interface RawMatch {
  id: number | string;
  match2id?: string | null;
  wiki?: string | null;
  status?: string | null;
  begin_at?: string | null;
  opponents?: Array<{ opponent?: { name?: string | null } | null }> | null;
  tournament?: { name?: string | null; tier?: string | null } | null;
  league?: { name?: string | null } | null;
}

export interface SidebarTournament {
  key: string;
  name: string;
  game: string;
  tier: string;
  endAt: string;
  href: string;
}

export interface SidebarMatch {
  key: string;
  title: string;
  game: string;
  tournament: string;
  href: string;
}

export interface SidebarEvents {
  tournaments: SidebarTournament[];
  matches: SidebarMatch[];
}

const TOURNAMENT_TIERS: Record<string, number> = { s: 0, a: 1 };
const MATCH_TIERS: Record<string, number> = { s: 0, a: 1, b: 2 };
const MAX_TOURNAMENTS = 4;
const MAX_MATCHES = 3;
const HORIZON_MS = 60 * 24 * 60 * 60 * 1000;

const tierOf = (tier?: string | null) => (tier ?? '').toLowerCase();
const named = (name?: string | null) => !!name?.trim() && name.trim().toUpperCase() !== 'TBD';

export function pickTournaments(list: RawTournament[], now: Date): SidebarTournament[] {
  const seenGames = new Set<string>();
  return list
    .filter((t) => {
      const end = t.end_at ? new Date(t.end_at).getTime() : NaN;
      return (
        named(t.name) &&
        t.wiki &&
        gameByWiki(t.wiki) &&
        TOURNAMENT_TIERS[tierOf(t.tier)] !== undefined &&
        Number.isFinite(end) &&
        end >= now.getTime() &&
        end - now.getTime() <= HORIZON_MS
      );
    })
    .sort(
      (a, b) =>
        TOURNAMENT_TIERS[tierOf(a.tier)] - TOURNAMENT_TIERS[tierOf(b.tier)] ||
        new Date(a.end_at!).getTime() - new Date(b.end_at!).getTime(),
    )
    .filter((t) => (seenGames.has(t.wiki!) ? false : (seenGames.add(t.wiki!), true)))
    .slice(0, MAX_TOURNAMENTS)
    .map((t) => ({
      key: `${t.wiki}:${t.id}`,
      name: t.name!.trim(),
      game: gameByWiki(t.wiki!)!.name,
      tier: tierOf(t.tier).toUpperCase(),
      endAt: t.end_at!,
      href: tournamentHref({ wiki: t.wiki, id: t.id, name: t.name }),
    }));
}

export function pickLiveMatches(list: RawMatch[], now: Date): SidebarMatch[] {
  return list
    .filter((m) => {
      const [home, away] = m.opponents ?? [];
      const begin = m.begin_at ? new Date(m.begin_at).getTime() : NaN;
      return (
        m.status === 'running' &&
        Number.isFinite(begin) &&
        begin <= now.getTime() &&
        m.wiki &&
        gameByWiki(m.wiki) &&
        named(home?.opponent?.name) &&
        named(away?.opponent?.name) &&
        MATCH_TIERS[tierOf(m.tournament?.tier)] !== undefined
      );
    })
    .sort((a, b) => MATCH_TIERS[tierOf(a.tournament?.tier)] - MATCH_TIERS[tierOf(b.tournament?.tier)])
    .slice(0, MAX_MATCHES)
    .map((m) => ({
      key: `${m.wiki}:${m.match2id || m.id}`,
      title: `${m.opponents![0].opponent!.name!.trim()} vs ${m.opponents![1].opponent!.name!.trim()}`,
      game: gameByWiki(m.wiki!)!.name,
      tournament: m.tournament?.name?.trim() || m.league?.name?.trim() || '',
      href: matchHref(m),
    }));
}
