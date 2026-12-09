import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import NewsPageClient from './NewsPageClient';
import { DEFAULT_OG_IMAGE } from '@/app/lib/seoHelpers';
import { fetchArticlesServer } from '@/app/lib/serverArticles';
import { StructuredData } from '@/app/components/seo/StructuredData';
import { articleHref } from '@/app/lib/articleUrl';
import { fetchSidebarEventsServer } from '@/app/lib/serverSidebar';
import { NEWS_PER_PAGE } from '@/app/lib/newsLayout';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.esportnews.fr';

const baseMetadata: Metadata = {
  title: 'Actualités | Esport News - Dernières Actu Esport',
  description: 'Découvrez les dernières actualités esport. Toutes les infos, analyses et brèves des meilleures équipes et compétitions.',
  keywords: 'actualités esport, news esport, brèves esport',
  openGraph: {
    title: 'Actualités | Esport News',
    description: 'Découvrez les dernières actualités esport.',
    url: `${SITE_URL}/news`,
    type: 'website',
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Actualités Esport | Esport News',
    description: 'Les dernières actualités de l\'esport.',
    images: [DEFAULT_OG_IMAGE.url],
  },
  alternates: {
    canonical: `${SITE_URL}/news`,
  },
};

type SearchParams = Promise<{ page?: string }>;

const NEWS_CATEGORY = 'Actus';

// Un numéro absent ou illisible vaut la page 1 ; un numéro trop grand est traité plus bas (404).
function parsePage(raw: string | undefined): number {
  const n = /^\d{1,6}$/.test(raw ?? '') ? Number.parseInt(raw!, 10) : 1;
  return n >= 1 ? n : 1;
}

// Chaque page de la liste a sa propre URL canonique et son propre titre : /news?page=2 n'est pas un doublon de /news.
export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const page = parsePage((await searchParams).page);
  if (page === 1) return baseMetadata;
  const title = `Actualités esport, page ${page} | Esport News`;
  const description = `Actualités esport, page ${page} : les infos, analyses et brèves des équipes et compétitions, des plus récentes aux plus anciennes.`;
  const url = `${SITE_URL}/news?page=${page}`;
  return {
    ...baseMetadata,
    title,
    description,
    openGraph: { ...baseMetadata.openGraph, title, description, url },
    twitter: { ...baseMetadata.twitter, title, description },
    alternates: { canonical: url },
  };
}

export default async function NewsPage({ searchParams }: { searchParams: SearchParams }) {
  const page = parsePage((await searchParams).page);

  const [grid, events] = await Promise.all([
    fetchArticlesServer({ limit: NEWS_PER_PAGE, offset: (page - 1) * NEWS_PER_PAGE, category: NEWS_CATEGORY }),
    fetchSidebarEventsServer(),
  ]);

  // Une page au-delà de la dernière n'existe pas : vrai 404, pas de copie de la page 1.
  if (grid && grid.total > 0 && page > Math.ceil(grid.total / NEWS_PER_PAGE)) notFound();

  const initialData = grid ? { articles: grid.articles, total: grid.total, page } : undefined;
  const listed = grid?.articles ?? [];

  return (
    <>
      {listed.length > 0 && (
        <StructuredData
          data={{
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: page === 1 ? 'Actualités esport' : `Actualités esport, page ${page}`,
            url: page === 1 ? `${SITE_URL}/news` : `${SITE_URL}/news?page=${page}`,
            mainEntity: {
              '@type': 'ItemList',
              itemListElement: listed.map((a, i) => ({
                '@type': 'ListItem',
                position: (page - 1) * NEWS_PER_PAGE + i + 1,
                url: `${SITE_URL}${articleHref(a)}`,
                name: a.title,
              })),
            },
          }}
        />
      )}
      <NewsPageClient key={page} initialData={initialData} events={events} />
    </>
  );
}
