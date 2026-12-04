import { formatCalendarDate } from './calendarDate';
import { GAMES } from './gameRegistry';
import { tournamentHref, type TournamentLinkInput } from './gameLinks';

// The tournament list a crawler reads in the HTML of /tournois: running ones,
// then those starting within two weeks, grouped by game. Built on the server
// from the poller lists, so it costs no Liquipedia call.

export interface ScheduleTournamentInput extends TournamentLinkInput {
  tier?: string | null;
  begin_at?: string | null;
  end_at?: string | null;
}

export interface TournamentItem {
  key: string;
  href: string;
  name: string;
  tier: string | null;
  dates: string;
}

export interface TournamentGroup {
  game: string;
  items: TournamentItem[];
}

export interface TournamentSchedule {
  running: TournamentGroup[];
  upcoming: TournamentGroup[];
}

const TIER_RANK: Record<string, number> = { s: 0, a: 1, b: 2, c: 3, d: 4 };
const UPCOMING_DAYS = 14;

function rank(tier: string | null | undefined): number {
  return TIER_RANK[(tier ?? '').trim().toLowerCase()] ?? 5;
}

function dateRange(begin?: string | null, end?: string | null): string {
  const from = formatCalendarDate(begin, { day: 'numeric', month: 'short' });
  const to = formatCalendarDate(end, { day: 'numeric', month: 'short' });
  if (from && to && from !== to) return `${from} – ${to}`;
  return from || to;
}

function grouped(list: ScheduleTournamentInput[]): TournamentGroup[] {
  return GAMES.map((g) => ({
    game: g.name,
    items: list
      .filter((t) => t.wiki === g.wiki)
      .sort((a, b) => rank(a.tier) - rank(b.tier) || String(a.begin_at ?? '').localeCompare(String(b.begin_at ?? '')))
      .map((t) => ({
        key: `${t.wiki}:${t.id}`,
        href: tournamentHref(t),
        name: (t.name ?? '').trim(),
        tier: t.tier?.trim() ? t.tier.trim().toUpperCase() : null,
        dates: dateRange(t.begin_at, t.end_at),
      })),
  })).filter((g) => g.items.length > 0);
}

function unique(list: ScheduleTournamentInput[], seen: Set<string>): ScheduleTournamentInput[] {
  return list.filter((t) => {
    const key = `${t.wiki}:${t.id}`;
    if (!t.wiki || !t.name?.trim() || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function buildTournamentSchedule(
  running: ScheduleTournamentInput[],
  upcoming: ScheduleTournamentInput[],
  now: Date = new Date(),
): TournamentSchedule {
  const seen = new Set<string>();
  const horizon = new Date(now.getTime() + UPCOMING_DAYS * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const soon = upcoming.filter((t) => (t.begin_at ?? '').slice(0, 10) <= horizon);
  return {
    running: grouped(unique(running, seen)),
    upcoming: grouped(unique(soon, seen)),
  };
}
