import { Fragment } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import type { NewsItem } from '@/app/types';
import { canUseNextImage } from '@/app/lib/imageUtils';
import { articleHref } from '@/app/lib/articleUrl';
import { authorDisplayName } from '@/app/lib/authors';
import { buildNewsBlocks, type NewsBlock } from '@/app/lib/newsLayout';
import RelativeDate from '../common/RelativeDate';
import AdSpot from '../ads/AdSpot';
import './newsBlocks.css';

interface NewsBlocksProps {
  articles: NewsItem[];
  page: number;
  // games.id → nom : sert d'étiquette quand l'article est rattaché à un jeu.
  gameNames?: Record<number, string>;
}

function Cover({ src, alt, sizes, priority = false }: { src?: string | null; alt: string; sizes: string; priority?: boolean }) {
  if (!src) return null;
  if (canUseNextImage(src)) {
    return <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className="nb-cover" />;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading={priority ? 'eager' : 'lazy'} className="nb-cover" />;
}

const tagOf = (a: NewsItem, names?: Record<number, string>) => (a.game_id != null && names?.[a.game_id]) || a.category;

function Meta({ article }: { article: NewsItem }) {
  return (
    <span className="nb-meta">
      {authorDisplayName(article.author)} · <RelativeDate iso={article.created_at} />
    </span>
  );
}

export function Hero({ block, names }: { block: Extract<NewsBlock, { kind: 'hero' }>; names?: Record<number, string> }) {
  const { hero, side } = block;
  return (
    <div className={side.length > 0 ? 'nb-top' : 'nb-top nb-top-solo'}>
      <Link href={articleHref(hero)} prefetch={false} className="nb-hero" aria-label={hero.title}>
        <Cover src={hero.featuredImage} alt="" sizes="(max-width: 1024px) 100vw, 55vw" priority />
        <div className="nb-g">
          <span className="nb-tag">{tagOf(hero, names)}</span>
          <h2>{hero.title}</h2>
          <Meta article={hero} />
        </div>
      </Link>
      {side.length > 0 && (
        <div className="nb-side">
          {side.map((a) => (
            <Link key={a.id} href={articleHref(a)} prefetch={false} className="nb-s">
              <div className="nb-t">
                <Cover src={a.featuredImage} alt="" sizes="96px" />
              </div>
              <div>
                <span className="nb-kicker">{tagOf(a, names)}</span>
                <h3 className="nb-clamp3">{a.title}</h3>
                <Meta article={a} />
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function Big({ a, names }: { a: NewsItem; names?: Record<number, string> }) {
  return (
    <Link href={articleHref(a)} prefetch={false} className="nb-card nb-big">
      <div className="nb-im">
        <Cover src={a.featuredImage} alt="" sizes="(max-width: 768px) 100vw, 35vw" />
      </div>
      <div className="nb-tx">
        <div className="nb-top-line">
          <span className="nb-tag">{tagOf(a, names)}</span>
          <RelativeDate iso={a.created_at} className="nb-meta" />
        </div>
        <h3 className="nb-clamp3">{a.title}</h3>
        <p className="nb-desc nb-clamp2">{a.description}</p>
        <Meta article={a} />
      </div>
    </Link>
  );
}

function Compact({ a, names }: { a: NewsItem; names?: Record<number, string> }) {
  return (
    <Link href={articleHref(a)} prefetch={false} className="nb-card nb-compact">
      <div className="nb-im">
        <Cover src={a.featuredImage} alt="" sizes="98px" />
      </div>
      <div>
        <span className="nb-kicker">{tagOf(a, names)}</span>
        <h3 className="nb-clamp2">{a.title}</h3>
        <Meta article={a} />
      </div>
    </Link>
  );
}

export function Tile({ a, names }: { a: NewsItem; names?: Record<number, string> }) {
  return (
    <Link href={articleHref(a)} prefetch={false} className="nb-card nb-tile">
      <div className="nb-im">
        <Cover src={a.featuredImage} alt="" sizes="(max-width: 768px) 50vw, 25vw" />
      </div>
      <div className="nb-tx">
        <span className="nb-tag">{tagOf(a, names)}</span>
        <h3 className="nb-clamp3">{a.title}</h3>
        <Meta article={a} />
      </div>
    </Link>
  );
}

function Flat({ a, names }: { a: NewsItem; names?: Record<number, string> }) {
  return (
    <Link href={articleHref(a)} prefetch={false} className="nb-card nb-flat">
      <div className="nb-im">
        <Cover src={a.featuredImage} alt="" sizes="200px" />
      </div>
      <div>
        <span className="nb-kicker">{tagOf(a, names)}</span>
        <h3 className="nb-clamp2">{a.title}</h3>
        <p className="nb-desc nb-clamp2">{a.description}</p>
        <Meta article={a} />
      </div>
    </Link>
  );
}

function Row({ a, names }: { a: NewsItem; names?: Record<number, string> }) {
  return (
    <Link href={articleHref(a)} prefetch={false} className="nb-row">
      <div className="nb-im">
        <Cover src={a.featuredImage} alt="" sizes="190px" />
      </div>
      <div>
        <div className="nb-top-line">
          <span className="nb-tag">{tagOf(a, names)}</span>
        </div>
        <h3 className="nb-clamp2">{a.title}</h3>
        <p className="nb-desc nb-clamp2">{a.description}</p>
        <Meta article={a} />
      </div>
    </Link>
  );
}

// Mobile ad blocks, by the index of the block they follow (the side column is hidden there).
const MOBILE_ADS: Record<number, 'news-mobile-1' | 'news-mobile-2'> = { 0: 'news-mobile-1', 2: 'news-mobile-2' };

export default function NewsBlocks({ articles, page, gameNames }: NewsBlocksProps) {
  const blocks = buildNewsBlocks(articles, page);
  return (
    <div className="nb">
      {blocks.map((block, i) => {
        const ad = i < blocks.length - 1 && MOBILE_ADS[i] && <AdSpot id={MOBILE_ADS[i]} className="my-6" />;
        if (block.kind === 'hero') {
          return (
            <Fragment key="hero">
              <Hero block={block} names={gameNames} />
              {ad}
            </Fragment>
          );
        }
        const { items, title } = block;
        const body =
          block.kind === 'big' ? (
            <div className="nb-g2">{items.map((a) => <Big key={a.id} a={a} names={gameNames} />)}</div>
          ) : block.kind === 'compact' ? (
            <div className="nb-g2 nb-tight">{items.map((a) => <Compact key={a.id} a={a} names={gameNames} />)}</div>
          ) : block.kind === 'tile' ? (
            <div className="nb-g3">{items.map((a) => <Tile key={a.id} a={a} names={gameNames} />)}</div>
          ) : block.kind === 'card' ? (
            <>{items.map((a) => <Flat key={a.id} a={a} names={gameNames} />)}</>
          ) : (
            <div className="nb-rows">{items.map((a) => <Row key={a.id} a={a} names={gameNames} />)}</div>
          );
        return (
          <Fragment key={`${block.kind}-${i}`}>
            <section>
              {title && <h2 className="nb-h">{title}</h2>}
              {body}
            </section>
            {ad}
          </Fragment>
        );
      })}
    </div>
  );
}
