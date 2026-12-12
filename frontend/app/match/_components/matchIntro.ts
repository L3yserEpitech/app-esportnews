// Plain-French intro for a match page, built only from fields the match really
// has: a missing field drops its words, nothing is guessed. Dates are written in
// Paris time so the server and the browser print the same text.
import type { LiveMatch } from '../../types';
import { gameByWiki } from '../../lib/gameRegistry';
import type { FormEntry } from './matchPage';

const PARIS = 'Europe/Paris';
const WORDS = ['zéro', 'une', 'deux', 'trois'];

// Tier S and A matches that have not finished: the pages worth a real text.
export function isIntroEligible(match: Pick<LiveMatch, 'status' | 'tournament' | 'opponents'>): boolean {
  const tier = (match.tournament?.tier ?? '').trim().toLowerCase();
  if (tier !== 's' && tier !== 'a') return false;
  if (match.status !== 'not_started' && match.status !== 'running') return false;
  const names = (match.opponents ?? []).map((o) => o.opponent?.name?.trim()).filter(Boolean);
  return names.length === 2;
}

function when(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const day = date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: PARIS });
  const time = date
    .toLocaleTimeString('fr-FR', { hour: 'numeric', minute: '2-digit', timeZone: PARIS })
    .replace(':', 'h');
  return `${day} à ${time}`;
}

export function introSentence(match: LiveMatch): string {
  const [home, away] = (match.opponents ?? []).map((o) => o.opponent?.name?.trim() ?? '');
  const game = gameByWiki(match.wiki ?? '')?.name ?? '';
  const format = match.number_of_games && match.number_of_games > 0 ? `en BO${match.number_of_games}` : '';
  const event = match.tournament?.name ? `lors du ${match.tournament.name}` : '';
  const live = match.status === 'running';
  const date = live ? '' : when(match.begin_at);
  const head = live ? `${home} et ${away} s'affrontent en ce moment` : `${home} affronte ${away}${date ? ` ${date}` : ''}`;
  const tail = [format, game ? (event ? `${event} sur ${game}` : `sur ${game}`) : event].filter(Boolean);
  return `${[head, ...tail].join(', ')}.`;
}

interface Run {
  win: boolean;
  count: number;
  before?: { win: boolean; count: number };
}

// entries are most recent first.
function run(entries: FormEntry[]): Run | null {
  if (entries.length === 0) return null;
  const win = entries[0].won;
  let count = 1;
  while (count < entries.length && entries[count].won === win) count += 1;
  const result: Run = { win, count };
  if (count === 1 && entries.length >= 3 && entries[1].won === entries[2].won) {
    result.before = { win: entries[1].won, count: 2 };
  }
  return result;
}

const plural = (win: boolean, n: number) => (win ? (n > 1 ? 'victoires' : 'victoire') : n > 1 ? 'défaites' : 'défaite');

function describe(r: Run, several: boolean): string {
  if (r.count >= 2) return `${several ? 'restent' : 'reste'} sur ${r.count} ${plural(r.win, r.count)}`;
  const base = `${several ? 'sortent' : 'sort'} d'${r.win ? 'une victoire' : 'une défaite'}`;
  return r.before ? `${base} après ${WORDS[r.before.count]} ${plural(r.before.win, r.before.count)}` : base;
}

export function formSentence(teams: Array<{ name: string; entries: FormEntry[] }>): string {
  if (teams.length !== 2) return '';
  const runs = teams.map((t) => run(t.entries));
  const [a, b] = runs;
  if (a && b && a.win === b.win && a.count === b.count && a.before?.count === b.before?.count && a.before?.win === b.before?.win) {
    return `Les deux équipes ${describe(a, true)}.`;
  }
  return teams
    .map((t, i) => (runs[i] ? `${t.name} ${describe(runs[i]!, false)}.` : ''))
    .filter(Boolean)
    .join(' ');
}
