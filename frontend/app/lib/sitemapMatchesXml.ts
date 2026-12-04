import { matchHref } from './gameLinks';
import { pastLastmod, uniqueMatches } from './sitemapEntries';

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.esportnews.fr';
const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000';

export async function fetchMatchList(endpoint: 'running' | 'upcoming' | 'past'): Promise<any[]> {
  try {
    const res = await fetch(`${BACKEND_URL}/api/matches/${endpoint}`, { next: { revalidate: 1800 } });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export function matchKey(m: { id: number | string; match2id?: string | null }): string {
  return m.match2id || String(m.id);
}

export function matchSitemapResponse(matches: any[]): Response {
  const urls = uniqueMatches(matches)
    .map((m) => {
      const lastmod = pastLastmod(m.end_at || m.begin_at);
      return `
  <url>
    <loc>${BASE_URL}${matchHref(m)}</loc>${lastmod ? `
    <lastmod>${lastmod}</lastmod>` : ''}
    <changefreq>daily</changefreq>
    <priority>0.6</priority>
  </url>`;
    })
    .join('');
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}\n</urlset>`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, s-maxage=1800' } },
  );
}
