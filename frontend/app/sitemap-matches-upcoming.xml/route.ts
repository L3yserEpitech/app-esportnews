import { fetchMatchList, matchSitemapResponse } from '../lib/sitemapMatchesXml';

export const revalidate = 1800;

// Live and upcoming matches only, kept apart from played ones so Search Console
// reports how many of the matches that still draw searches are indexed.
export async function GET() {
  const [running, upcoming] = await Promise.all([fetchMatchList('running'), fetchMatchList('upcoming')]);
  return matchSitemapResponse([...running, ...upcoming]);
}
