import { MetadataRoute } from 'next';
import { BLOCKED_CRAWLERS } from './lib/crawlers';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.esportnews.fr';

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/admin/',
          '/auth/',
          '/profile',
          '/api/',
          '/*.json$',
          '/test-sync',
        ],
      },
      {
        userAgent: ['MJ12bot', 'AhrefsBot', 'SemrushBot', 'DotBot'],
        disallow: '/',
      },
      // Same list as middleware.ts, which enforces it with a 403 (see lib/crawlers.ts).
      {
        userAgent: [...BLOCKED_CRAWLERS],
        disallow: '/',
      },
    ],
    sitemap: [
      // L'index en tête : il porte les <lastmod> qui disent au robot
      // quand un sitemap a réellement changé.
      `${baseUrl}/sitemap-index.xml`,
      `${baseUrl}/sitemap.xml`,
      `${baseUrl}/sitemap-news.xml`,
      `${baseUrl}/sitemap-articles.xml`,
      `${baseUrl}/sitemap-tournaments.xml`,
      `${baseUrl}/sitemap-matches-upcoming.xml`,
      `${baseUrl}/sitemap-matches.xml`,
      `${baseUrl}/sitemap-jeux.xml`,
      `${baseUrl}/image-sitemap.xml`,
      `${baseUrl}/feed.xml`,
    ],
  };
}
