// Finished matches of small tournaments (tier C and D) are the pages Google crawls
// and then leaves out of its index ("crawled, currently not indexed"). They stay
// reachable for visitors but are kept out of the index; an unknown tier stays indexable.
const LOW_TIERS = new Set(['c', 'd']);

export interface MatchIndexingInput {
  status?: string | null;
  finished?: boolean | null;
  tournament?: { tier?: string | null } | null;
}

export function isLowValueFinishedMatch(match: MatchIndexingInput): boolean {
  const finished = match.finished === true || (match.status ?? '').toLowerCase() === 'finished';
  const tier = (match.tournament?.tier ?? '').trim().toLowerCase();
  return finished && LOW_TIERS.has(tier);
}
