// Per-wiki section registry for the modular match detail page.
// A "tier" is a named preset; a wiki maps to a preset (or an explicit list).
// Sections each render from PandaMatch and return null when their data is absent.

export const SECTION_IDS = [
  'header', 'gameResults', 'draft', 'playerStats', 'stream', 'rosters', 'form', 'related',
] as const;
export type SectionId = (typeof SECTION_IDS)[number];

// Page order: the games (with the stats links under them), the stream, the two
// teams, then related articles. When live, the shell promotes 'stream' to
// index 1 (right after 'header').
const PAGE: SectionId[] = ['header', 'gameResults', 'stream', 'rosters', 'form', 'related'];
const PRESETS: Record<'tier1' | 'valorant' | 'lol' | 'dota' | 'cs' | 'default', SectionId[]> = {
  tier1: ['header', 'gameResults', 'draft', 'playerStats', 'stream', 'rosters', 'form', 'related'],
  // Valorant / LoL / Dota / CS: gameResults renders per-game blocks embedding draft + stats.
  valorant: PAGE,
  lol: PAGE,
  dota: PAGE,
  cs: PAGE,
  default: PAGE,
};

// Tier-1 wikis get the rich preset. Everything else uses 'default' (current
// behaviour minus player stats/draft) — so no game regresses.
const PRESET_BY_WIKI: Record<string, keyof typeof PRESETS> = {
  leagueoflegends: 'lol',
  valorant: 'valorant',
  counterstrike: 'cs',
  dota2: 'dota',
};

export function resolveSections(wiki: string | undefined, isLive: boolean): SectionId[] {
  const presetKey = (wiki && PRESET_BY_WIKI[wiki]) || 'default';
  const base = [...PRESETS[presetKey]];
  if (isLive) {
    const i = base.indexOf('stream');
    if (i > 1) {
      base.splice(i, 1);
      base.splice(1, 0, 'stream');
    }
  }
  return base;
}
