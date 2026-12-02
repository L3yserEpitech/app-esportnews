'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import type { NewsItem } from '@/app/types';
import { canUseNextImage } from '@/app/lib/imageUtils';
import { articleHref } from '@/app/lib/articleUrl';
import { authorDisplayName } from '@/app/lib/authors';
import { formatShortDate } from '@/app/lib/homeSections';

// Portraits and interviews: the hovered (or focused) panel opens and the others
// fold into a vertical title. On a phone the panels become a swipeable row (CSS).
export default function PortraitsAccordion({ articles, readLabel }: { articles: NewsItem[]; readLabel: string }) {
  const [active, setActive] = useState(0);

  return (
    <div className="he-acc">
      {articles.map((article, index) => {
        const src = article.featuredImage;
        return (
          <Link
            key={article.id}
            href={articleHref(article)}
            prefetch={false}
            className={index === active ? 'on' : ''}
            onMouseEnter={() => setActive(index)}
            onFocus={() => setActive(index)}
            aria-label={article.title}
          >
            {src && canUseNextImage(src) ? (
              <Image src={src} alt="" fill sizes="(max-width: 768px) 84vw, 50vw" className="he-cover" />
            ) : src ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={src} alt="" loading="lazy" className="he-cover" />
            ) : null}
            <span className="he-k">{article.category}</span>
            <div className="he-v" aria-hidden="true">
              <span>{article.title}</span>
            </div>
            <div className="he-tt">
              <h3>{article.title}</h3>
              {article.description ? <p>{article.description}</p> : null}
              <span className="he-m">
                {authorDisplayName(article.author)} · {formatShortDate(article.created_at)}
              </span>
              <span className="he-go">{readLabel} →</span>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
