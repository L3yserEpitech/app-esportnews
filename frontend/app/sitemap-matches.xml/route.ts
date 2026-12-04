import { fetchMatchList, matchKey, matchSitemapResponse } from '../lib/sitemapMatchesXml';

export const revalidate = 1800;

// Played matches of the last 8 days. Live and upcoming ones are listed in
// sitemap-matches-upcoming.xml; a match in both lists stays there only.
export async function GET() {
  const [running, upcoming, past] = await Promise.all([
    fetchMatchList('running'),
    fetchMatchList('upcoming'),
    fetchMatchList('past'),
  ]);
  const elsewhere = new Set([...running, ...upcoming].map(matchKey));
  return matchSitemapResponse(past.filter((m) => !elsewhere.has(matchKey(m))));
}
