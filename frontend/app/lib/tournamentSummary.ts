import type { PandaTournament } from '../types';

type T = (key: string, values?: Record<string, string | number>) => string;

export interface TournamentSummary {
  sentence: string;
  rows: Array<{ label: string; value: string }>;
}

// Liquipedia ne donne qu'un jour de calendrier : on le formate en UTC, sans passer par le fuseau du visiteur.
function formatDay(value: string | null | undefined, locale: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
  if (!m) return '';
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return date.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

// « $5,000,000 » → « 5 000 000 $ » ; toute autre écriture est gardée telle quelle.
export function formatPrize(raw: string | null | undefined, locale: string): string {
  const prize = (raw ?? '').trim();
  if (!prize) return '';
  const m = /^\$\s?([\d,]+)$/.exec(prize);
  if (!m) return prize;
  return `${Number(m[1].replace(/,/g, '')).toLocaleString(locale)} $`;
}

function teamCount(tournament: PandaTournament): number {
  const roster = tournament.expected_roster?.length ?? 0;
  return roster > 0 ? roster : tournament.teams?.length ?? 0;
}

export function buildTournamentSummary(
  tournament: PandaTournament,
  totalMatches: number,
  t: T,
  locale: string,
): TournamentSummary {
  const start = formatDay(tournament.begin_at, locale);
  const end = formatDay(tournament.end_at, locale);
  const prize = formatPrize(tournament.prizepool, locale);
  const tier = (tournament.tier ?? '').trim().toUpperCase();
  const game = tournament.videogame?.name ?? '';
  const type = (tournament.type ?? '').toLowerCase();
  const mode = type === 'offline' ? 'offline' : type === 'online' ? 'online' : '';
  const status = tournament.status === 'finished' || tournament.status === 'upcoming' ? tournament.status : 'running';

  let sentence = '';
  if (start) {
    const when = end && end !== start ? t('summary_range', { start, end }) : t('summary_on', { date: start });
    const parts = [`${t(`summary_${status}`, { name: tournament.name })} ${when}`];
    if (mode) parts.push(t(`summary_mode_${mode}`));
    if (prize) parts.push(t('summary_prize', { prize }));
    sentence = `${parts.join(', ')}.`;
    if (tier) sentence += ` ${game ? t('summary_tier', { tier, game }) : t('summary_tier_nogame', { tier })}`;
  }

  const teams = teamCount(tournament);
  const candidates: Array<[string, string]> = [
    [t('info_game'), game],
    [t('info_tier'), tier],
    [t('info_start'), start],
    [t('info_end'), end],
    [t('info_format'), mode ? t(`format_${mode}`) : ''],
    [t('info_prize'), prize],
    [t('info_teams'), teams > 0 ? String(teams) : ''],
    [t('info_matches'), totalMatches > 0 ? String(totalMatches) : ''],
    [t('info_region'), (tournament.region ?? '').trim()],
  ];
  const rows = candidates.filter(([, value]) => value).map(([label, value]) => ({ label, value }));

  return { sentence, rows };
}
