import { cache } from 'react';
import { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import Link from 'next/link';
import { Article, NewsItem, SupabaseArticle } from '@/app/types';
import ArticleCover from '@/app/components/article/ArticleCover';
import ArticleBody from '@/app/components/article/ArticleBody';
import ArticleCard from '@/app/components/article/ArticleCard';
import ArticleSidebar from '../ArticleSidebar';
import AdSpot from '@/app/components/ads/AdSpot';
import { ArticleSchema, BreadcrumbSchema } from '@/app/components/seo/StructuredData';
import { generateBreadcrumbs } from '@/app/lib/breadcrumbHelper';
import { formatDateSlug } from '@/app/lib/articleUrl';
import { authorDisplayName, authorHref, findAuthor } from '@/app/lib/authors';
import { publicImageUrl, rewriteImageHosts } from '@/app/lib/imageUtils';
import { modifiedDate, toIsoSeconds, visibleUpdateDate } from '@/app/lib/seoDates';
import { sanitizeArticle } from '@/app/lib/sanitizeArticle';
import { brandTitle } from '@/app/lib/seoTitles';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.esportnews.fr';
const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000';

// Articles are split into two public sections: "Actus" lives under /news,
// everything else (analyses, interviews, tests…) under /articles. The
// breadcrumb must point at the section the article is actually listed in.
const NEWS_CATEGORY = 'Actus';

function sectionFor(category: string | null | undefined) {
  return category === NEWS_CATEGORY
    ? { name: 'Actualités', path: '/news' }
    : { name: 'Articles', path: '/articles' };
}

function calculateReadTime(content: string | undefined): number {
  if (!content) return 0;
  const text = content.replace(/<[^>]*>/g, '');
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

function parseTags(tags: string | string[] | null | undefined): string[] {
  if (!tags) return [];
  if (Array.isArray(tags)) return tags;
  try {
    const parsed = JSON.parse(tags as string);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function toArticle(data: SupabaseArticle): Article {
  return {
    id: data.id,
    slug: data.slug,
    title: data.title,
    subtitle: data.subtitle,
    seo_title: data.seo_title,
    description: data.description,
    author: data.author,
    created_at: data.created_at,
    updated_at: data.updated_at,
    readTime: calculateReadTime(data.content),
    featuredImage: publicImageUrl(data.featuredImage),
    category: data.category,
    credit: data.credit,
    tags: parseTags(data.tags),
    views: data.views || 0,
    content: rewriteImageHosts(data.content),
    content_black: rewriteImageHosts(data.content_black),
    content_white: rewriteImageHosts(data.content_white),
  };
}

function toNewsItem(data: SupabaseArticle): NewsItem {
  return {
    id: data.id,
    slug: data.slug,
    title: data.title,
    subtitle: data.subtitle,
    description: data.description,
    author: data.author,
    created_at: data.created_at,
    updated_at: data.updated_at,
    readTime: calculateReadTime(data.content),
    featuredImage: publicImageUrl(data.featuredImage),
    category: data.category,
    credit: data.credit,
    tags: parseTags(data.tags),
    views: data.views || 0,
  };
}

// React.cache dedupes the article fetch between generateMetadata and the
// page render so we hit the backend once per request, not twice.
const fetchArticle = cache(async (slug: string): Promise<Article | null> => {
  try {
    const res = await fetch(`${BACKEND_URL}/api/articles/${slug}`, {
      next: { revalidate: 300 },
    });
    if (!res.ok) return null;
    const data: SupabaseArticle = await res.json();
    return toArticle(data);
  } catch (error) {
    console.error('[ArticlePage] Error fetching article:', error);
    return null;
  }
});

async function fetchSimilarArticles(slug: string, limit = 3): Promise<NewsItem[]> {
  try {
    const res = await fetch(
      `${BACKEND_URL}/api/articles/${slug}/similar?limit=${limit}`,
      { next: { revalidate: 300 } },
    );
    if (!res.ok) return [];
    const data: SupabaseArticle[] = await res.json();
    if (!Array.isArray(data)) return [];
    return data.map(toNewsItem);
  } catch (error) {
    console.error('[ArticlePage] Error fetching similar articles:', error);
    return [];
  }
}

export async function generateMetadata(
  { params }: { params: Promise<{ slug: string; date: string }> },
): Promise<Metadata> {
  const { slug } = await params;
  const article = await fetchArticle(slug);

  if (!article) {
    return {
      title: 'Article non trouvé | Esport News',
      description: "L'article que vous recherchez n'existe pas.",
    };
  }

  const url = `${SITE_URL}/article/${article.slug}/${formatDateSlug(article.created_at)}`;
  const description =
    article.description || article.subtitle || "Lire l'article complet sur Esport News";
  const author = findAuthor(article.author);
  const authorName = authorDisplayName(article.author) || 'Esport News';
  const authorUrl = author ? `${SITE_URL}${authorHref(author)}` : undefined;
  const section = sectionFor(article.category);

  return {
    // The editorial title often runs past 60 characters; the dedicated SEO
    // title, when the newsroom fills it in, is what the SERP shows.
    title: brandTitle(article.seo_title || article.title),
    description,
    keywords: article.tags?.join(', '),
    authors: [{ name: authorName, url: authorUrl }],
    openGraph: {
      title: article.title,
      description,
      type: 'article',
      url,
      siteName: 'Esport News',
      locale: 'fr_FR',
      images: article.featuredImage
        ? [
            {
              url: article.featuredImage,
              width: 1200,
              height: 630,
              alt: article.title,
            },
          ]
        : [],
      publishedTime: toIsoSeconds(article.created_at),
      modifiedTime: toIsoSeconds(modifiedDate(article.created_at, article.updated_at)),
      // article:author expects a URL; the plain name only has value when no
      // author page exists.
      authors: [authorUrl || authorName],
      section: article.category || section.name,
      tags: article.tags || [],
    },
    twitter: {
      card: 'summary_large_image',
      title: article.title,
      description,
      images: article.featuredImage ? [article.featuredImage] : [],
    },
    alternates: {
      canonical: url,
    },
  };
}

function formatDate(dateString: string) {
  const date = new Date(dateString);
  return date.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export default async function ArticlePage(
  { params }: { params: Promise<{ slug: string; date: string }> },
) {
  const { slug, date } = await params;
  const article = await fetchArticle(slug);
  if (!article) notFound();

  // Enforce a single canonical URL: any date segment that doesn't match the
  // article's real publication date 301-redirects to the correct one, so we
  // never serve duplicate content under arbitrary dates.
  const canonicalDate = formatDateSlug(article.created_at);
  if (canonicalDate && date !== canonicalDate) {
    permanentRedirect(`/article/${slug}/${canonicalDate}`);
  }

  const similarArticles = await fetchSimilarArticles(slug, 3);

  const articleUrl = `${SITE_URL}/article/${article.slug}/${canonicalDate}`;
  const section = sectionFor(article.category);
  const breadcrumbs = generateBreadcrumbs([
    { name: section.name, url: `${SITE_URL}${section.path}` },
    { name: article.title, url: articleUrl },
  ]);
  const author = findAuthor(article.author);
  const authorName = authorDisplayName(article.author) || 'Esport News';
  const authorUrl = author ? `${SITE_URL}${authorHref(author)}` : undefined;

  // Sanitized here, on the server, so the body text is part of the served
  // HTML rather than injected after hydration.
  const contentDark = sanitizeArticle(article.content_black ?? article.content);
  const contentLight = sanitizeArticle(article.content_white ?? article.content);

  return (
    <div className="min-h-screen bg-bg-primary">
      <ArticleSchema
        title={article.title}
        description={article.description || article.subtitle || ''}
        image={article.featuredImage}
        datePublished={toIsoSeconds(article.created_at) || article.created_at}
        dateModified={toIsoSeconds(modifiedDate(article.created_at, article.updated_at))}
        author={authorName}
        authorUrl={authorUrl}
        section={article.category}
        keywords={article.tags}
        url={articleUrl}
      />
      <BreadcrumbSchema items={breadcrumbs} />

      <main className="container mx-auto md:px-4 md:py-8 pt-20 md:pt-24">
        <div className="flex gap-8 mt-3">
          <div className="flex-1 min-w-0">
            <nav
              aria-label="Fil d'Ariane"
              className="px-4 md:px-0 mb-4 text-sm text-text-secondary"
            >
              <ol className="flex flex-wrap items-center gap-2">
                <li>
                  <Link href="/" className="hover:text-text-primary">Accueil</Link>
                </li>
                <li aria-hidden="true">›</li>
                <li>
                  <Link href={section.path} className="hover:text-text-primary">{section.name}</Link>
                </li>
                <li aria-hidden="true">›</li>
                <li className="text-text-primary line-clamp-1" aria-current="page">
                  {article.title}
                </li>
              </ol>
            </nav>

            <article className="bg-bg-secondary md:rounded-xl overflow-hidden border border-border-primary">
              <div className="relative w-full">
                <ArticleCover
                  featuredImage={article.featuredImage}
                  title={article.title}
                  className="w-full"
                  priority
                />
                <div className="absolute inset-0 bg-gradient-to-t from-bg-secondary via-transparent to-transparent" />
              </div>

              <div className="px-4 md:px-8 py-6">
                <div className="mb-4 w-full flex items-center justify-between">
                  <span className="bg-[#F22E62] text-white px-4 py-2 rounded-full text-sm font-medium">
                    {article.category}
                  </span>
                  {article.credit && (
                    <span className="text-text-secondary text-sm italic">
                      {article.credit}
                    </span>
                  )}
                </div>

                <h1 className="text-4xl md:text-5xl font-bold text-text-primary mb-4">
                  {article.title}
                </h1>

                {article.subtitle && (
                  <h2 className="text-xl text-text-secondary mb-6">
                    {article.subtitle}
                  </h2>
                )}

                <div className="flex items-center space-x-4 text-text-secondary mb-6 pb-6 border-b border-border-primary">
                  <div className="flex items-center space-x-2">
                    <span>Par</span>
                    {author ? (
                      <Link
                        href={authorHref(author)}
                        rel="author"
                        className="text-text-primary font-medium hover:text-[#F22E62]"
                      >
                        {authorName}
                      </Link>
                    ) : (
                      <span className="text-text-primary font-medium">{authorName}</span>
                    )}
                  </div>
                  <span>•</span>
                  <time dateTime={toIsoSeconds(article.created_at)}>{formatDate(article.created_at)}</time>
                  {(() => {
                    const updated = visibleUpdateDate(article.created_at, article.updated_at);
                    return updated ? (
                      <>
                        <span>•</span>
                        <span>
                          Mis à jour le <time dateTime={toIsoSeconds(updated)}>{formatDate(updated)}</time>
                        </span>
                      </>
                    ) : null;
                  })()}
                  <span>•</span>
                  <span>{article.readTime} min de lecture</span>
                </div>

                <div className="mb-8">
                  <ArticleBody contentDark={contentDark} contentLight={contentLight} />
                </div>

                {article.tags.length > 0 && (
                  <div className="flex flex-wrap gap-2 mb-8">
                    {article.tags.map((tag, index) => (
                      <span
                        key={index}
                        className="bg-[#F22E62] text-white px-3 py-1 rounded-full text-sm hover:bg-[#F22E62]/80 transition-colors"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </article>

            <AdSpot id="article-bottom" className="mt-8 px-4 md:px-0" />

            {similarArticles.length > 0 && (
              <div className="mt-12 px-4 md:px-0">
                <h2 className="text-2xl font-bold text-text-primary mb-6">
                  À voir aussi
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                  {similarArticles.map((similar) => (
                    <ArticleCard key={similar.id} article={similar} />
                  ))}
                </div>
              </div>
            )}
          </div>

          <ArticleSidebar />
        </div>
      </main>
    </div>
  );
}
