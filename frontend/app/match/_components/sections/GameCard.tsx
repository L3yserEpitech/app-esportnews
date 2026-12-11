'use client';
import { useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { ChevronDown, Shield } from 'lucide-react';
import { proxyImageUrl } from '../../../lib/imageProxy';
import { pickThemeLogo } from '../../../hooks/useIsDarkTheme';
import { CONDENSED } from '../../../components/common/appPromoFonts';
import { formatDuration, type MatchSectionProps } from './shared';

type Team = NonNullable<NonNullable<MatchSectionProps['match']['opponents']>[number]['opponent']>;

const TeamSide = ({ team, isDark, dim, right }: { team?: Team | null; isDark: boolean; dim: boolean; right: boolean }) => {
  const logo = pickThemeLogo(isDark, team?.image_url, team?.dark_image_url);
  return (
    <span className={`flex min-w-0 flex-1 items-center gap-2.5 ${right ? 'flex-row-reverse text-right' : ''} ${dim ? 'opacity-50' : ''}`}>
      {logo ? (
        <img src={proxyImageUrl(logo)} alt="" className="h-8 w-8 flex-shrink-0 object-contain sm:h-9 sm:w-9" loading="lazy" />
      ) : (
        <Shield className="h-6 w-6 flex-shrink-0 text-text-muted" />
      )}
      <span className="hidden truncate text-[15px] font-bold text-text-primary sm:block">{team?.name || team?.acronym || '-'}</span>
    </span>
  );
};

interface Props {
  position?: number | null;
  homeTeam?: Team | null;
  awayTeam?: Team | null;
  isDark: boolean;
  homeWin: boolean;
  awayWin: boolean;
  finished: boolean;
  live: boolean;
  upcoming: boolean;
  homeScore?: number | string | null;
  awayScore?: number | string | null;
  unit?: string;
  label?: string | null;
  duration?: number | null;
  canOpen: boolean;
  children?: ReactNode;
}

// Carte de game repliée : équipes, score et nom de map ; le détail (draft,
// stats, mi-temps…) s'ouvre en dessous au clic.
export default function GameCard({
  position, homeTeam, awayTeam, isDark, homeWin, awayWin, finished, live, upcoming,
  homeScore, awayScore, unit, label, duration, canOpen, children,
}: Props) {
  const t = useTranslations('pages_detail.match_detail');
  const [open, setOpen] = useState(false);
  const hasScore = homeScore != null && awayScore != null && !upcoming;
  const lostHome = finished && !homeWin;
  const lostAway = finished && !awayWin;
  const accent = live ? 'var(--color-status-live)' : '#F22E62';

  const body = (
    <>
      <TeamSide team={homeTeam} isDark={isDark} dim={lostHome} right={false} />
      <span className="flex min-w-[96px] flex-shrink-0 flex-col items-center text-center sm:min-w-[140px]">
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-text-muted">
          {live ? <span className="animate-pulse text-[var(--color-status-live)]">{t('status_running')}</span> : `${t('game_label')} ${position ?? ''}`}
        </span>
        {hasScore ? (
          <span style={{ fontFamily: CONDENSED }} className="text-[28px] font-extrabold leading-tight tabular-nums text-text-primary">
            <span className={lostHome ? 'opacity-45' : ''}>{homeScore}</span>
            <span className="mx-1.5 opacity-40">–</span>
            <span className={lostAway ? 'opacity-45' : ''}>{awayScore}</span>
          </span>
        ) : (
          upcoming && <span className="text-sm font-semibold text-text-secondary">{t('status_upcoming')}</span>
        )}
        {(label || unit || (duration != null && duration > 0)) && (
          <span className="max-w-[160px] truncate text-[11px] text-text-muted">
            {[label, unit, duration != null && duration > 0 ? formatDuration(duration) : null].filter(Boolean).join(' · ')}
          </span>
        )}
      </span>
      <TeamSide team={awayTeam} isDark={isDark} dim={lostAway} right />
    </>
  );

  const base = 'flex w-full items-center gap-3 rounded-xl border border-[var(--color-border-primary)] bg-[var(--color-bg-secondary)] px-4 py-3.5 text-left sm:px-5';
  const edge = {
    borderLeftColor: homeWin || live ? accent : undefined,
    borderLeftWidth: homeWin || live ? 3 : undefined,
    borderRightColor: awayWin ? accent : undefined,
    borderRightWidth: awayWin ? 3 : undefined,
  } as const;

  if (!canOpen) {
    return <div style={edge} className={`${base} ${upcoming ? 'opacity-70' : ''}`}>{body}</div>;
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        style={edge}
        className={`${base} transition-colors hover:border-accent ${open ? 'rounded-b-none' : ''}`}
      >
        {body}
        <span className="ml-1 flex flex-shrink-0 items-center gap-1 text-[13px] font-semibold text-text-secondary">
          <span className="hidden sm:inline">{t('game_detail')}</span>
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
        </span>
      </button>
      {open && (
        <div className="overflow-hidden rounded-b-xl border border-t-0 border-[var(--color-border-primary)]">{children}</div>
      )}
    </div>
  );
}
