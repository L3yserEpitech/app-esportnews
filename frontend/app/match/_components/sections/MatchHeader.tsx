'use client';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { RefreshCw } from 'lucide-react';
import LiquipediaBadge from '../../../components/common/LiquipediaBadge';
import { teamHref, tournamentHref } from '../../../lib/gameLinks';
import { gameByWiki } from '../../../lib/gameRegistry';
import { ThemeLogo, formatTime, type MatchSectionProps } from './shared';
import { useDisplayTimeZone } from '../../../hooks/useHydrated';
import { CONDENSED } from '../../../components/common/appPromoFonts';

type Team = NonNullable<NonNullable<MatchSectionProps['match']['opponents']>[number]['opponent']>;

const GAME_COLORS: Record<string, string> = {
  valorant: '#FF4655',
  leagueoflegends: '#B88A1E',
  counterstrike: '#DE9B35',
  dota2: '#C23C2A',
  rocketleague: '#1E6BE6',
  callofduty: '#4F7A28',
  rainbowsix: '#2D7FC4',
  overwatch: '#F99E1A',
  easportsfc: '#1FA45B',
  mobilelegends: '#E0A100',
};

export default function MatchHeader({ match, isLive, isDark }: MatchSectionProps) {
  const t = useTranslations('pages_detail.match_detail');
  const timeZone = useDisplayTimeZone();

  const home = match.opponents?.[0]?.opponent;
  const away = match.opponents?.[1]?.opponent;
  const homeScore = match.results?.find(r => r.team_id === home?.id)?.score;
  const awayScore = match.results?.find(r => r.team_id === away?.id)?.score;
  const hasScore = homeScore !== undefined && awayScore !== undefined;
  const isFinished = match.status === 'finished';
  const homeWon = isFinished && hasScore && homeScore! > awayScore!;
  const awayWon = isFinished && hasScore && awayScore! > homeScore!;

  const dayLabel = match.begin_at
    ? new Date(match.begin_at).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone })
    : '';
  const timeLabel = match.begin_at ? formatTime(match.begin_at, timeZone).replace(':', 'h') : '';
  const showsScore = hasScore && (isFinished || isLive);
  const day = dayLabel ? dayLabel.charAt(0).toUpperCase() + dayLabel.slice(1) : '';
  // Before the match the time is the big figure, so the line below gives the day only.
  const when = [day, showsScore ? timeLabel : ''].filter(Boolean).join(', ');
  const format = match.number_of_games ? t('best_of', { n: match.number_of_games }) : '';

  const teamBlock = (team: Team | undefined, lost: boolean) => {
    const content = (
      <>
        <ThemeLogo team={team} isDark={isDark} className="w-14 h-14 sm:w-20 sm:h-20 md:w-24 md:h-24" />
        <span className={`text-base sm:text-2xl md:text-[28px] font-extrabold leading-tight text-center transition-colors group-hover:text-accent ${lost ? 'text-text-secondary' : 'text-text-primary'}`}>
          {team?.name || '-'}
        </span>
      </>
    );
    const cls = 'group flex flex-col items-center gap-3 sm:gap-4 min-w-0';
    if (!team) return <div className={cls}>{content}</div>;
    const href = teamHref({ wiki: match.wiki, template: team.template, id: team.id, name: team.name, acronym: team.acronym, image_url: team.image_url });
    return <Link href={href} className={cls}>{content}</Link>;
  };

  const game = gameByWiki(match.wiki || '');
  const gameName = game?.name;
  const gameColor = GAME_COLORS[match.wiki || ''] || '#F22E62';
  const PILL = 'inline-flex items-center gap-2.5 rounded-full border border-[var(--color-border-primary)] bg-[var(--color-bg-secondary)] px-4 py-2 text-sm font-semibold text-text-primary';
  const gameTag = gameName ? (
    <span
      style={{ fontFamily: CONDENSED, borderRightColor: gameColor }}
      className="mr-0.5 border-r-2 pr-3 text-[17px] font-extrabold uppercase leading-none tracking-[0.08em]"
    >
      {gameName}
    </span>
  ) : null;

  return (
    <section className="match-hero relative w-full overflow-hidden border-b border-[var(--color-border-primary)] pt-24 pb-10 md:pt-28 md:pb-12">
      <i className="mh-shard mh-s1" /><i className="mh-shard mh-s2" /><i className="mh-shard mh-s3" /><i className="mh-shard mh-s4" />

      <div className="relative mx-auto max-w-[960px] px-4 text-center">
        {(match.tournament?.name || gameName) && (
          match.tournament?.name && match.wiki && match.id ? (
            <Link
              href={tournamentHref({ wiki: match.wiki, id: match.tournament_page || match.id, name: match.tournament.name })}
              className={PILL + ' transition-colors hover:border-accent'}
            >
              {gameTag}
              <span className="h-2.5 w-2.5 rounded-full bg-accent" />
              {match.tournament.name}
            </Link>
          ) : (
            <span className={PILL}>
              {gameTag}
              {match.tournament?.name && <span className="h-2.5 w-2.5 rounded-full bg-accent" />}
              {match.tournament?.name}
            </span>
          )
        )}

        <div className="mt-8 grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:grid-cols-[1fr_minmax(220px,1fr)_1fr]">
          {teamBlock(home, awayWon)}

          <div className="flex flex-col items-center">
            {showsScore ? (
              <div style={{ fontFamily: CONDENSED }} className="text-6xl sm:text-7xl md:text-8xl font-bold leading-none tabular-nums text-text-primary">
                <span className={awayWon ? 'opacity-35' : isLive ? 'text-accent' : ''}>{homeScore}</span>
                <span className="mx-1.5 opacity-35">-</span>
                <span className={homeWon ? 'opacity-35' : isLive ? 'text-accent' : ''}>{awayScore}</span>
              </div>
            ) : (
              <div style={{ fontFamily: CONDENSED }} className="text-5xl sm:text-6xl md:text-7xl font-bold leading-none tabular-nums text-text-primary">{timeLabel || 'VS'}</div>
            )}

            <span className={`mt-3 inline-flex items-center gap-1.5 rounded px-2.5 py-0.5 text-xs font-bold text-white ${
              isLive ? 'bg-[var(--color-status-live)]' : isFinished ? 'bg-[#182859]' : 'bg-accent'
            }`}>
              {isLive && <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />}
              {isLive ? t('stream_live_now') : isFinished ? t('status_finished') : t('status_upcoming')}
            </span>

            <p className="mt-2 text-sm text-text-secondary">{[when, format].filter(Boolean).join(', ')}</p>

            {match.rescheduled && match.original_scheduled_at && (
              <p className="mt-1 inline-flex items-center gap-1 text-xs text-[var(--color-status-upcoming)]">
                <RefreshCw className="h-3 w-3" />
                {t('rescheduled')}
              </p>
            )}
          </div>

          {teamBlock(away, homeWon)}
        </div>

        <div className="mt-6 flex justify-center opacity-80">
          <LiquipediaBadge />
        </div>
      </div>
    </section>
  );
}
