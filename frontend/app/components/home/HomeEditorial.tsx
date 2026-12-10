import Image from 'next/image';
import Link from 'next/link';
import type { NewsItem } from '@/app/types';
import { canUseNextImage } from '@/app/lib/imageUtils';
import { articleHref } from '@/app/lib/articleUrl';
import { authorDisplayName } from '@/app/lib/authors';
import type { HomeSections } from '@/app/lib/homeSections';
import RelativeDate from '../common/RelativeDate';
import AdSpot from '../ads/AdSpot';
import PortraitsAccordion from './PortraitsAccordion';
import './homeEditorial.css';

function Cover({ src, alt, sizes, priority = false }: { src?: string | null; alt: string; sizes: string; priority?: boolean }) {
  if (!src) return null;
  if (canUseNextImage(src)) {
    return <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className="he-cover" />;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading={priority ? 'eager' : 'lazy'} className="he-cover" />;
}

export function ArticleMeta({ article, className = '' }: { article: NewsItem; className?: string }) {
  return (
    <span className={`he-meta ${className}`}>
      {authorDisplayName(article.author)} · <RelativeDate iso={article.created_at} />
    </span>
  );
}

function SectionTitle({ title, href, more }: { title: string; href?: string; more?: string }) {
  return (
    <div className="he-h">
      <h2>{title}</h2>
      {href && more ? <Link href={href} prefetch={false}>{more}</Link> : null}
    </div>
  );
}

function Card({ article }: { article: NewsItem }) {
  return (
    <Link href={articleHref(article)} prefetch={false} className="he-card" aria-label={article.title}>
      <div className="he-im">
        <Cover src={article.featuredImage} alt="" sizes="(max-width: 768px) 50vw, 25vw" />
      </div>
      <div className="he-tx">
        <span className="he-tag">{article.category}</span>
        <h3 className="he-clamp3">{article.title}</h3>
        <ArticleMeta article={article} />
      </div>
    </Link>
  );
}

interface HomeEditorialProps {
  sections: HomeSections;
  labels: {
    news: string;
    seeAll: string;
    portraits: string;
    portraitsLink: string;
    recent: string;
    analyses: string;
    mostRead: string;
    fil: string;
    read: string;
    advertising: string;
    rubricGaming: string;
    rubricTest: string;
  };
}

// Home page of the editorial desk, shown when no game is selected: the front
// page, then one band per kind of content, with the ad placements in between.
export default function HomeEditorial({ sections, labels }: HomeEditorialProps) {
  const { top, portraits, recent, analyses, mostRead, rubric, fil } = sections;
  const [une, ...side] = top;

  return (
    <div className="he">
      {une && (
        <>
          <SectionTitle title={labels.news} href="/news" more={labels.seeAll} />
          <div className="he-top">
            <Link href={articleHref(une)} prefetch={false} className="he-une" aria-label={une.title}>
              <Cover src={une.featuredImage} alt="" sizes="(max-width: 1024px) 100vw, 66vw" priority />
              <div className="he-g">
                <span className="he-tag">{une.category}</span>
                <h3>{une.title}</h3>
                <ArticleMeta article={une} />
              </div>
            </Link>
            <div className="he-side">
              {side.map((article) => (
                <Link key={article.id} href={articleHref(article)} prefetch={false} className="he-s">
                  <div className="he-t">
                    <Cover src={article.featuredImage} alt="" sizes="120px" />
                  </div>
                  <div>
                    <em>{article.category}</em>
                    <h3>{article.title}</h3>
                    <ArticleMeta article={article} />
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </>
      )}

      <AdSpot id="mobile-1" className="mt-6" />

      {portraits.length > 0 && (
        <>
          <SectionTitle title={labels.portraits} href="/articles" more={labels.portraitsLink} />
          <PortraitsAccordion articles={portraits} readLabel={labels.read} />
        </>
      )}

      {recent.length > 0 && (
        <>
          <SectionTitle title={labels.recent} href="/news" more={labels.seeAll} />
          <div className="he-4">
            {recent.map((article) => (
              <Card key={article.id} article={article} />
            ))}
          </div>
        </>
      )}

      <div className="he-adw">
        <small>{labels.advertising}</small>
        <AdSpot id="article-bottom" />
      </div>

      {(analyses.length > 0 || mostRead.length > 0) && (
        <>
          <SectionTitle title={labels.analyses} href="/articles" more={labels.seeAll} />
          <div className="he-2">
            <div>
              {analyses.map((article) => (
                <Link key={article.id} href={articleHref(article)} prefetch={false} className="he-row">
                  <div className="he-t">
                    <Cover src={article.featuredImage} alt="" sizes="230px" />
                  </div>
                  <div>
                    <span className="he-tag">{article.category}</span>
                    <h3>{article.title}</h3>
                    {article.description ? <p>{article.description}</p> : null}
                    <ArticleMeta article={article} />
                  </div>
                </Link>
              ))}
            </div>
            <div>
              <AdSpot id="sidebar-1" viewportOverride="mobile" className="mt-4" />
              {mostRead.length > 0 && (
                <div className="he-pl">
                  <h4>{labels.mostRead}</h4>
                  {mostRead.map((article, index) => (
                    <Link key={article.id} href={articleHref(article)} prefetch={false}>
                      <b>{index + 1}</b>
                      <span>
                        {article.title}
                        <ArticleMeta article={article} />
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {rubric && (
        <>
          <SectionTitle title={rubric.kind === 'gaming' ? labels.rubricGaming : labels.rubricTest} href="/articles" more={labels.seeAll} />
          <div className="he-4">
            {rubric.articles.map((article) => (
              <Card key={article.id} article={article} />
            ))}
          </div>
        </>
      )}

      {fil.length > 0 && (
        <>
          <SectionTitle title={labels.fil} />
          <div className="he-fil">
            {fil.map(({ article, label }) => (
              <Link key={article.id} href={articleHref(article)} prefetch={false} className="he-f">
                <time dateTime={article.created_at}>{label}</time>
                <span>
                  <em>{article.category}</em>
                  {article.title}
                  <ArticleMeta article={article} />
                </span>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
