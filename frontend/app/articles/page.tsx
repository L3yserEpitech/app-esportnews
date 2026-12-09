import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { generateListingMetadata } from '@/app/lib/seoHelpers';
import ArticlesPageClient from './ArticlesPageClient';
import { fetchArticlesServer } from '@/app/lib/serverArticles';
import { ARTICLES_PER_PAGE, ARTICLE_CATEGORIES } from './categories';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.esportnews.fr';

type SearchParams = Promise<{ page?: string }>;

const baseMetadata: Metadata = generateListingMetadata(
  'Tous les Articles Esport',
  'Découvrez toutes les actualités, analyses et interviews du monde de l\'esport. News en direct, analyses d\'équipes et tendances.',
  '/articles',
  'articles, actualités, esport, news, analyses'
);

function parsePage(raw: string | undefined): number {
  const n = /^\d{1,6}$/.test(raw ?? '') ? Number.parseInt(raw!, 10) : 1;
  return n >= 1 ? n : 1;
}

// Chaque page de la liste a son titre et son canonical : /articles?page=2 n'est pas un doublon de /articles.
export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const page = parsePage((await searchParams).page);
  if (page === 1) return baseMetadata;
  const title = `Articles esport, page ${page} | Esport News`;
  const description = `Articles esport, page ${page} : analyses, interviews, portraits et tests produits, des plus récents aux plus anciens.`;
  const url = `${SITE_URL}/articles?page=${page}`;
  return {
    ...baseMetadata,
    title,
    description,
    openGraph: { ...baseMetadata.openGraph, title, description, url },
    twitter: { ...baseMetadata.twitter, title, description },
    alternates: { canonical: url },
  };
}

export default async function ArticlesPage({ searchParams }: { searchParams: SearchParams }) {
  const page = parsePage((await searchParams).page);

  const [grid, ...counts] = await Promise.all([
    fetchArticlesServer({ limit: ARTICLES_PER_PAGE, offset: (page - 1) * ARTICLES_PER_PAGE, excludeNews: true }),
    ...ARTICLE_CATEGORIES.map((c) => fetchArticlesServer({ limit: 1, category: c, excludeNews: true })),
  ]);

  // Une page au-delà de la dernière n'existe pas : vrai 404.
  if (grid && grid.total > 0 && page > Math.ceil(grid.total / ARTICLES_PER_PAGE)) notFound();

  // Un compte inconnu (backend en panne) laisse la pastille visible, sans chiffre.
  const categoryCounts = Object.fromEntries(
    ARTICLE_CATEGORIES.map((c, i) => [c, counts[i] ? counts[i]!.total : null]),
  );
  const initialData = grid ? { articles: grid.articles, total: grid.total, page } : undefined;
  return <ArticlesPageClient key={page} initialData={initialData} categoryCounts={categoryCounts} />;
}
