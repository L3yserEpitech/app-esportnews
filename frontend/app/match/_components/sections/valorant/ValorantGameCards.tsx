'use client';
import { useTranslations } from 'next-intl';
import { proxyImageUrl } from '../../../../lib/imageProxy';
import { pickThemeLogo } from '../../../../hooks/useIsDarkTheme';
import { valorantAgentIcon } from './valorantAssets';
import GameCard from '../GameCard';
import { parseGameWinner, type MatchSectionProps } from '../shared';
import { parseDraft } from '../draft';
import type { PandaGame } from '../../../../types';

type Team = NonNullable<NonNullable<MatchSectionProps['match']['opponents']>[number]['opponent']>;



const AgentTile = ({ name }: { name: string }) => {
  const icon = valorantAgentIcon(name);
  return (
    <div className="group/agent flex flex-col items-center gap-1" title={name}>
      <div className="w-9 h-9 md:w-11 md:h-11 rounded-lg overflow-hidden border border-[var(--color-border-primary)]/40 bg-gradient-to-br from-[#182859]/50 to-[#060B13]/80 flex items-center justify-center transition-all duration-300 group-hover/agent:border-accent/50 group-hover/agent:scale-105">
        {icon ? (
          <img src={icon} alt={name} className="w-full h-full object-cover" loading="lazy" />
        ) : (
          <span className="text-[9px] font-bold text-text-secondary px-0.5 text-center leading-tight">{name}</span>
        )}
      </div>
      <span className="text-[8px] font-semibold uppercase tracking-wide text-text-muted">{name}</span>
    </div>
  );
};

const statNum = (v: unknown): number | null => {
  if (typeof v === 'number') return v;
  if (typeof v === 'string' && v.trim() !== '' && !isNaN(+v)) return +v;
  return null;
};

const round = (v: unknown): string => {
  const n = statNum(v);
  return n === null ? '-' : String(Math.round(n));
};

const pct = (v: unknown): string => {
  const n = statNum(v);
  return n === null ? '-' : `${Math.round(n)}%`;
};

// vlr.gg-style scoreboard for one team on one map: agent portrait + player,
// ACS-sorted rows, split K/D/A, computed +/- colored by sign.
const TeamScoreboard = ({ game, team, teamIndex, isDark }: {
  game: PandaGame;
  team?: Team | null;
  teamIndex: 1 | 2;
  isDark: boolean;
}) => {
  const t = useTranslations('pages_detail.match_detail');
  const rows = (game.participants ?? [])
    .filter(p => p.team === teamIndex)
    .slice()
    .sort((a, b) => (statNum(b.extra?.acs) ?? -1) - (statNum(a.extra?.acs) ?? -1));
  if (rows.length === 0) return null;
  const logo = pickThemeLogo(isDark, team?.image_url, team?.dark_image_url);

  return (
    <div className="rounded-lg border border-[var(--color-border-primary)]/25 bg-[var(--color-bg-primary)]/40 overflow-hidden">
      <div className="flex items-center gap-2 px-3 py-2 bg-[var(--color-bg-secondary)]/60 border-b border-[var(--color-border-primary)]/25">
        {logo && <img src={proxyImageUrl(logo)} alt="" className="w-4 h-4 object-contain" loading="lazy" />}
        <span className="text-[11px] font-bold text-text-primary uppercase tracking-wider">{team?.acronym || team?.name || '-'}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-text-muted uppercase tracking-wider text-[10px] border-b border-[var(--color-border-primary)]/20">
              <th className="text-left py-2 pl-3 pr-2 font-semibold">{t('stat_col.player')}</th>
              <th className="text-center py-2 px-2 font-semibold">{t('stat_col.acs')}</th>
              <th className="text-center py-2 px-2 font-semibold">K</th>
              <th className="text-center py-2 px-2 font-semibold">D</th>
              <th className="text-center py-2 px-2 font-semibold">A</th>
              <th className="text-center py-2 px-2 font-semibold">+/−</th>
              <th className="text-center py-2 px-2 font-semibold">{t('stat_col.kast')}</th>
              <th className="text-center py-2 px-2 pr-3 font-semibold">{t('stat_col.adr')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p, i) => {
              const icon = valorantAgentIcon(p.character);
              const diff = p.kills != null && p.deaths != null ? p.kills - p.deaths : null;
              return (
                <tr key={i} className={`${i % 2 === 1 ? 'bg-[var(--color-bg-secondary)]/30' : ''} border-t border-[var(--color-border-primary)]/10`}>
                  <td className="py-2 pl-3 pr-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-7 h-7 rounded-md overflow-hidden border border-[var(--color-border-primary)]/30 bg-gradient-to-br from-[#182859]/50 to-[#060B13]/80 flex-shrink-0" title={p.character || ''}>
                        {icon && <img src={icon} alt={p.character || ''} className="w-full h-full object-cover" loading="lazy" />}
                      </div>
                      <span className="font-bold text-text-primary truncate">{p.player || '-'}</span>
                    </div>
                  </td>
                  <td className="text-center py-2 px-2 tabular-nums font-bold text-text-primary">{round(p.extra?.acs)}</td>
                  <td className="text-center py-2 px-2 tabular-nums font-semibold text-text-primary">{p.kills ?? '-'}</td>
                  <td className="text-center py-2 px-2 tabular-nums text-text-secondary">{p.deaths ?? '-'}</td>
                  <td className="text-center py-2 px-2 tabular-nums text-text-secondary">{p.assists ?? '-'}</td>
                  <td className={`text-center py-2 px-2 tabular-nums font-bold ${
                    diff === null ? 'text-text-muted' : diff > 0 ? 'text-emerald-400' : diff < 0 ? 'text-[var(--color-accent)]' : 'text-text-secondary'
                  }`}>
                    {diff === null ? '-' : diff > 0 ? `+${diff}` : diff}
                  </td>
                  <td className="text-center py-2 px-2 tabular-nums text-text-secondary">{pct(p.extra?.kast)}</td>
                  <td className="text-center py-2 px-2 pr-3 tabular-nums text-text-secondary">{round(p.extra?.adr)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// Per-map blocks: the map splash hero (score) with that game's draft and player
// stats nested right below it. Valorant-only replacement for the generic
// gameResults + draft + playerStats trio.
export default function ValorantGameCards({ match, isDark }: MatchSectionProps) {
  const homeTeam = match.opponents?.[0]?.opponent;
  const awayTeam = match.opponents?.[1]?.opponent;

  return (
    <div className="space-y-4">
      {match.games!.map((game) => {
        const winnerData = parseGameWinner(game.winner);
        const gameWinnerTeam = winnerData?.id
          ? match.opponents?.find(o => o.opponent?.id === winnerData.id)?.opponent
          : null;
        const isHomeWin = !!gameWinnerTeam && gameWinnerTeam.id === homeTeam?.id;
        const isAwayWin = !!gameWinnerTeam && gameWinnerTeam.id === awayTeam?.id;
        const isGameLive = game.status === 'running';
        const isGameFinished = game.finished;
        const isUpcoming = !isGameFinished && !isGameLive;
        const homeMapScore = game.scores?.[0];
        const awayMapScore = game.scores?.[1];
        const hasScores = homeMapScore !== undefined && awayMapScore !== undefined;
        const draft = parseDraft(game);
        const hasStats = (game.participants ?? []).some(p => p.team === 1 || p.team === 2);
        const hasDetails = !!draft || hasStats;

        return (
          <GameCard
            key={game.id}
            position={game.position}
            homeTeam={homeTeam}
            awayTeam={awayTeam}
            isDark={isDark}
            homeWin={isHomeWin}
            awayWin={isAwayWin}
            finished={!!isGameFinished}
            live={isGameLive}
            upcoming={isUpcoming}
            homeScore={hasScores ? homeMapScore : null}
            awayScore={hasScores ? awayMapScore : null}
            unit={undefined}
            label={game.map}
            duration={null}
            canOpen={hasDetails}
          >
            {hasDetails && (
              <div className="bg-[var(--color-bg-secondary)]/40 border-t border-[var(--color-border-primary)]/20 p-4 md:p-5 space-y-5">
                {draft && (draft.team1.picks.length > 0 || draft.team2.picks.length > 0) && (
                  <div className="relative grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex flex-wrap gap-2 md:gap-2.5">
                      {draft.team1.picks.map((p, i) => <AgentTile key={`${p}-${i}`} name={p} />)}
                    </div>
                    <div className="flex flex-wrap gap-2 md:gap-2.5 justify-end">
                      {draft.team2.picks.map((p, i) => <AgentTile key={`${p}-${i}`} name={p} />)}
                    </div>
                    <div className="hidden sm:flex absolute inset-0 items-center justify-center pointer-events-none">
                      <span className="text-[10px] font-black text-text-muted/30 tracking-widest">VS</span>
                    </div>
                  </div>
                )}
                {hasStats && (
                  <div className="grid gap-4 xl:grid-cols-2">
                    <TeamScoreboard game={game} team={homeTeam} teamIndex={1} isDark={isDark} />
                    <TeamScoreboard game={game} team={awayTeam} teamIndex={2} isDark={isDark} />
                  </div>
                )}
              </div>
            )}
          </GameCard>
        );
      })}
    </div>
  );
}
