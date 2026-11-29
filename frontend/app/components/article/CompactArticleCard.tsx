import Link from 'next/link';
import { NewsItem } from '@/app/types';
import { articleHref } from '@/app/lib/articleUrl';

interface CompactArticleCardProps {
  article: NewsItem;
}

function formatDate(dateString: string) {
  return new Date(dateString).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
}

export default function CompactArticleCard({ article }: CompactArticleCardProps) {
  return (
    <Link
      href={articleHref(article)}
      prefetch={false}
      aria-label={`Lire l'article: ${article.title}`}
      className="group flex gap-4 py-4 border-b border-border-primary last:border-b-0"
    >
      <div className="relative w-28 h-20 sm:w-36 sm:h-24 flex-none overflow-hidden rounded-lg bg-bg-tertiary">
        {article.featuredImage && !/\.(mp4|webm|ogg|mov|avi)$/i.test(article.featuredImage) && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={article.featuredImage}
            alt={article.title}
            loading="lazy"
            className="w-full h-full object-cover transition-all duration-500 group-hover:scale-105"
          />
        )}
      </div>
      <div className="min-w-0">
        <span className="text-xs font-medium uppercase text-accent">{article.category}</span>
        <h3 className="mt-1 text-base font-semibold text-text-primary line-clamp-3 group-hover:text-accent transition-colors">
          {article.title}
        </h3>
        <p className="mt-1 text-xs text-text-muted">{formatDate(article.created_at)}</p>
      </div>
    </Link>
  );
}
