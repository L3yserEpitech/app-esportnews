import HomePageClient from './HomePageClient';
import {
  WebSiteSchema,
  OrganizationSchema,
} from './components/seo/StructuredData';
import { DEFAULT_OG_IMAGE } from './lib/seoHelpers';
import { SITE_NAME } from './lib/seoTitles';
import { fetchArticlesServer } from './lib/serverArticles';
import { buildHomeSections } from './lib/homeSections';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.esportnews.fr';

export const metadata = {
  alternates: {
    canonical: SITE_URL,
  },
  // Next replaces the layout's openGraph object wholesale, so the fields the
  // layout sets must be repeated here. Google reads og:site_name on the home
  // page to pick the site name shown in results.
  openGraph: {
    url: SITE_URL,
    siteName: SITE_NAME,
    type: 'website',
    locale: 'fr_FR',
    images: [DEFAULT_OG_IMAGE],
  },
};

export default async function HomePage() {
  // 7 derniers articles : 1 à la une + 6 dans la grille (comme côté navigateur).
  const [latest, portrait, interview, analyse, enquete, test, gaming] = await Promise.all([
    fetchArticlesServer({ limit: 60 }),
    fetchArticlesServer({ limit: 4, category: 'Portrait' }),
    fetchArticlesServer({ limit: 4, category: 'Interview' }),
    fetchArticlesServer({ limit: 4, category: 'Analyse' }),
    fetchArticlesServer({ limit: 4, category: 'Enquête' }),
    fetchArticlesServer({ limit: 4, category: 'Test produit' }),
    fetchArticlesServer({ limit: 4, category: 'Gaming' }),
  ]);
  const editorial = latest
    ? buildHomeSections({
        latest: latest.articles,
        portrait: portrait?.articles ?? [],
        interview: interview?.articles ?? [],
        analyse: analyse?.articles ?? [],
        enquete: enquete?.articles ?? [],
        test: test?.articles ?? [],
        gaming: gaming?.articles ?? [],
      })
    : null;
  return (
    <>
      <WebSiteSchema url={SITE_URL} />
      <OrganizationSchema />
      <HomePageClient initialArticles={latest?.articles.slice(0, 7)} editorial={editorial} />
    </>
  );
}
