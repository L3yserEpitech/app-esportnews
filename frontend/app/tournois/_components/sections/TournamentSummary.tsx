'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Info } from 'lucide-react';
import { getTournamentIntro } from '../../../lib/tournamentIntros';
import { buildTournamentSummary } from '../../../lib/tournamentSummary';
import type { TournamentSectionProps } from './shared';

export default function TournamentSummary({ tournament, wiki, totalMatches }: TournamentSectionProps) {
  const t = useTranslations('pages_detail.tournament_detail');
  const locale = useLocale();
  const built = buildTournamentSummary(tournament, totalMatches, t, locale);
  const rows = built.rows;
  // La présentation de la rédaction remplace la phrase générée, qui disait la même chose en plus pauvre.
  const sentence = getTournamentIntro(wiki || tournament.wiki, tournament.id) ? '' : built.sentence;
  if (!sentence && rows.length === 0) return null;

  return (
    <section className="space-y-4">
      {sentence && (
        <p className="text-base leading-relaxed text-[var(--color-text-secondary)] max-w-3xl">{sentence}</p>
      )}
      {rows.length > 0 && (
        <>
          <div className="flex items-center gap-2.5">
            <Info className="w-5 h-5 text-[var(--color-accent)]" />
            <h2 className="text-lg font-bold text-[var(--color-text-primary)]">{t('summary_title')}</h2>
          </div>
          <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-12">
            {rows.map((row) => (
              <div
                key={row.label}
                className="flex justify-between gap-4 py-2.5 border-b border-[var(--color-border-primary)] text-sm"
              >
                <dt className="text-[var(--color-text-muted)]">{row.label}</dt>
                <dd className="font-semibold text-[var(--color-text-primary)] text-right">{row.value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </section>
  );
}
