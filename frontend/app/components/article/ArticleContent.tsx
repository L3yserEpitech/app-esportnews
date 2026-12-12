'use client';

import { Component, Fragment, useMemo } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { Tweet } from 'react-tweet';
import YouTubeEmbed from './YouTubeEmbed';
import { parseSegments } from '@/app/lib/articleSegments';
import { splitArticleForAds } from '@/app/lib/articleAdSlots';
import AdSpot from '../ads/AdSpot';
import styles from './ArticleContent.module.css';

class TweetErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch(error: Error, _info: ErrorInfo) {
    console.error('[TweetErrorBoundary] Tweet render failed:', error.message);
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

interface ArticleContentProps {
  // Already sanitized by the server page (lib/sanitizeArticle.ts); never
  // pass raw back-office HTML here.
  content: string;
  isDarkMode?: boolean;
}

// Server-rendered: the text is in the initial HTML, which is the whole point
// (crawlers read it). Only the tweets hydrate on the client.
function HtmlBlock({ html }: { html: string }) {
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}

const IN_ARTICLE_SPOTS = ['article-in-1', 'article-in-2'] as const;

export default function ArticleContent({ content, isDarkMode = true }: ArticleContentProps) {
  const parts = useMemo(
    () => splitArticleForAds(content).map(parseSegments),
    [content],
  );

  return (
    <article
      className={styles.articleContent}
    >
      {parts.map((segments, part) => (
        <Fragment key={part}>
          {part > 0 && <AdSpot id={IN_ARTICLE_SPOTS[part - 1]} className="my-6" />}
          {segments.map((segment, i) => {
            if (segment.type === 'youtube') {
              return <YouTubeEmbed key={`yt-${i}`} id={segment.id} />;
            }
            if (segment.type === 'tweet') {
              return (
                <TweetErrorBoundary key={segment.id} fallback={null}>
                  <figure
                    className={styles.tweetEmbed}
                    role="article"
                    aria-label="Tweet intégré"
                    data-theme={isDarkMode ? 'dark' : 'light'}
                  >
                    {/* `apiUrl` is used verbatim as the fetch URL — react-tweet does
                        NOT append the id — so it has to carry the id itself. */}
                    <Tweet
                      apiUrl={`/api/tweet/${segment.id}`}
                      id={segment.id}
                      fallback={null}
                      components={{ TweetNotFound: () => <></> }}
                    />
                  </figure>
                </TweetErrorBoundary>
              );
            }
            return <HtmlBlock key={i} html={segment.html} />;
          })}
        </Fragment>
      ))}
    </article>
  );
}
