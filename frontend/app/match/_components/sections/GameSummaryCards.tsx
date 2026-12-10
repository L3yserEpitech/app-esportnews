'use client';
import { useTranslations } from 'next-intl';
import { CONDENSED } from '../../../components/common/appPromoFonts';
import { ThemeLogo, type MatchSectionProps } from './shared';
import { gameMapLabel, gameWinnerSide, overtimeLength, penaltyScores } from '../matchPage';

// One card per game: score, both logos (the loser's faded), arena and any
// overtime or penalty shoot-out. Used by the games without a richer layout.
export default function GameSummaryCards({ match, isDark }: MatchSectionProps) {
  const t = useTranslations('pages_detail.match_detail');
  const home = match.opponents?.[0]?.opponent;
  const away = match.opponents?.[1]?.opponent;
  const games = match.games || [];

  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-7 pt-3 sm:grid-cols-3 lg:grid-cols-5">
      {games.map((game, idx) => {
        const side = gameWinnerSide(game, home?.id, away?.id);
        const isLive = game.status === 'running';
        const played = game.finished || isLive || side !== null;
        const ot = overtimeLength(game.extradata);
        const pens = penaltyScores(game.extradata);
        const map = gameMapLabel(game.map);
        return (
          <div key={game.id ?? idx} className="min-w-0">
            <div className={`rounded-xl border-[1.5px] bg-[var(--color-bg-secondary)] px-2 pb-4 text-center ${
              isLive ? 'border-[var(--color-status-live)]' : 'border-[var(--color-border-primary)]'
            }`}>
              <span className={`inline-block -translate-y-1/2 rounded-md px-2.5 py-0.5 text-xs font-bold ${
                isLive ? 'bg-[var(--color-status-live)] text-white' : 'bg-[var(--color-text-primary)] text-[var(--color-bg-primary)]'
              }`}>
                {t('game_n', { n: game.position || idx + 1 })}
              </span>
              <div style={{ fontFamily: CONDENSED }} className={`text-[34px] font-bold leading-none tabular-nums ${played ? 'text-text-primary' : 'text-text-muted/50'}`}>
                {played && game.scores?.length === 2 ? `${game.scores[0]} - ${game.scores[1]}` : '-'}
              </div>
              <div className="mt-3.5 flex justify-center gap-4">
                <ThemeLogo team={home} isDark={isDark} className="h-8 w-8" dim={side === 1} />
                <ThemeLogo team={away} isDark={isDark} className="h-8 w-8" dim={side === 0} />
              </div>
            </div>
            <div className="mt-2.5 text-center text-sm text-text-secondary">
              {map && <p className="truncate" title={map}>{map}</p>}
              {ot !== null && <p className="mt-0.5 text-xs font-bold text-accent">{t('overtime')}{ot ? ` ${ot}` : ''}</p>}
              {pens && <p className="mt-0.5 text-xs font-bold text-accent">{t('penalties_full')} {pens[0]}-{pens[1]}</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
