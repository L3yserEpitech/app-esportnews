'use client';
import { Fragment } from 'react';
import { useTranslations } from 'next-intl';
import { type MatchSectionProps } from './shared';
import { buildExternalLinks } from './externalLinks';

// One line under the games: where to find the detailed stats.
export default function ExternalStatsLinks({ match }: MatchSectionProps) {
  const t = useTranslations('pages_detail.match_detail');
  const links = buildExternalLinks(match.links);
  if (links.length === 0) return null;
  return (
    <p className="mt-5 text-sm text-text-secondary">
      {t('stats_on')}{' '}
      {links.map((l, i) => (
        <Fragment key={l.key}>
          {i > 0 && (i === links.length - 1 ? ` ${t('and_word')} ` : ', ')}
          <a href={l.url} target="_blank" rel="noopener noreferrer"
            className="font-semibold text-text-primary underline decoration-accent underline-offset-[3px] hover:text-accent">
            {l.label}
          </a>
        </Fragment>
      ))}
    </p>
  );
}
