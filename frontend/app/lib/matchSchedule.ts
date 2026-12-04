import { matchHref, type MatchLinkInput } from './gameLinks';
import { GAMES } from './gameRegistry';

// The match list a crawler reads in the HTML of /match: live matches, then
// today's and tomorrow's in Paris time, grouped by game. Built on the server
// from the poller lists, so it costs no Liquipedia call.

export interface ScheduleMatchInput extends MatchLinkInput {
  status?: string | null;
  begin_at?: string | null;
  results?: Array<{ score?: number | null }> | null;
  tournament?: { name?: string | null } | null;
  league?: { name?: string | null } | null;
}

export interface ScheduleItem {
  key: string;
  href: string;
  home: string;
  away: string;
  time: string;
  score: string | null;
  competition: string | null;
}

export interface ScheduleGroup {
  game: string;
  items: ScheduleItem[];
}

export interface MatchSchedule {
  live: Array<ScheduleItem & { game: string }>;
  today: ScheduleGroup[];
  tomorrow: ScheduleGroup[];
}

const TZ = 'Europe/Paris';
const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const clock = new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });

function named(m: ScheduleMatchInput): [string, string] | null {
  const a = m.opponents?.[0]?.opponent?.name?.trim();
  const b = m.opponents?.[1]?.opponent?.name?.trim();
  if (!a || !b || /^tbd$/i.test(a) || /^tbd$/i.test(b)) return null;
  return [a, b];
}

function toItem(m: ScheduleMatchInput, names: [string, string], start: Date): ScheduleItem {
  const scores = (m.results ?? []).map((r) => r?.score);
  return {
    key: m.match2id || String(m.id),
    href: matchHref(m),
    home: names[0],
    away: names[1],
    time: clock.format(start),
    score: scores.length === 2 && scores.every((s) => typeof s === 'number') ? `${scores[0]}-${scores[1]}` : null,
    competition: m.tournament?.name || m.league?.name || null,
  };
}

function grouped(entries: Array<{ game: string; item: ScheduleItem }>): ScheduleGroup[] {
  return GAMES.map((g) => ({
    game: g.name,
    items: entries.filter((e) => e.game === g.name).map((e) => e.item),
  })).filter((g) => g.items.length > 0);
}

export function buildMatchSchedule(matches: ScheduleMatchInput[], now: Date = new Date()): MatchSchedule {
  const todayKey = dayKey.format(now);
  const tomorrowKey = dayKey.format(new Date(now.getTime() + 24 * 3600 * 1000));
  const seen = new Set<string>();
  const live: MatchSchedule['live'] = [];
  const today: Array<{ game: string; item: ScheduleItem }> = [];
  const tomorrow: Array<{ game: string; item: ScheduleItem }> = [];

  const sorted = [...matches].sort(
    (a, b) => new Date(a.begin_at ?? 0).getTime() - new Date(b.begin_at ?? 0).getTime(),
  );
  for (const m of sorted) {
    const key = m.match2id || String(m.id);
    if (seen.has(key) || !m.begin_at || !m.wiki) continue;
    const names = named(m);
    const game = GAMES.find((g) => g.wiki === m.wiki)?.name;
    const start = new Date(m.begin_at);
    if (!names || !game || Number.isNaN(start.getTime())) continue;
    seen.add(key);
    const item = toItem(m, names, start);
    // The running list reaches six hours ahead: a match only counts as live once it has begun.
    if (m.status === 'running' && start <= now) {
      live.push({ ...item, game });
      continue;
    }
    if (start <= now) continue;
    const day = dayKey.format(start);
    if (day === todayKey) today.push({ game, item });
    else if (day === tomorrowKey) tomorrow.push({ game, item });
  }
  return { live, today: grouped(today), tomorrow: grouped(tomorrow) };
}
