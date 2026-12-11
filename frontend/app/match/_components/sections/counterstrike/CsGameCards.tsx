'use client';
import { CS_SIDE_CLASS } from './csAssets';
import GameCard from '../GameCard';
import { parseGameWinner, type MatchSectionProps } from '../shared';
import type { PandaGame } from '../../../../types';



// Les tables Lua arrivent en objet {"1": 8, "2": 5} (parfois en array) — on
// remet les valeurs dans l'ordre des mi-temps.
function orderedValues(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(String);
  if (v && typeof v === 'object') {
    const obj = v as Record<string, unknown>;
    const out: string[] = [];
    for (let i = 1; obj[String(i)] !== undefined; i++) out.push(String(obj[String(i)]));
    return out;
  }
  return [];
}

type Half = { label: string; t1: string; t2: string; t1side: string; t2side: string };

function parseHalves(game: PandaGame, otLabel: string): Half[] {
  const ed = game.extradata;
  if (!ed) return [];
  const t1 = orderedValues(ed.t1halfs);
  const t2 = orderedValues(ed.t2halfs);
  const t1sides = orderedValues(ed.t1sides).map(s => s.toLowerCase());
  const t2sides = orderedValues(ed.t2sides).map(s => s.toLowerCase());
  const n = Math.min(t1.length, t2.length);
  const halves: Half[] = [];
  for (let i = 0; i < n; i++) {
    halves.push({
      label: i < 2 ? `H${i + 1}` : `${otLabel}${n > 3 ? i - 1 : ''}`,
      t1: t1[i],
      t2: t2[i],
      t1side: t1sides[i] || '',
      t2side: t2sides[i] || '',
    });
  }
  return halves;
}

const HalfChip = ({ half }: { half: Half }) => (
  <div className="flex items-center gap-2 rounded-full bg-[var(--color-bg-primary)]/60 border border-[var(--color-border-primary)]/25 px-3 py-1.5">
    <span className="text-[9px] font-bold text-text-muted uppercase tracking-wider">{half.label}</span>
    <span className={`text-xs font-black tabular-nums ${CS_SIDE_CLASS[half.t1side] || 'text-text-primary'}`}>{half.t1}</span>
    <span className="text-[10px] text-text-muted/50">:</span>
    <span className={`text-xs font-black tabular-nums ${CS_SIDE_CLASS[half.t2side] || 'text-text-primary'}`}>{half.t2}</span>
  </div>
);

// Blocs par map : hero (screenshot de la map + score en rounds) + détail des
// mi-temps CT/T attaché dessous. CS n'a aucune stat joueur sur Liquipedia —
// le détail par joueur vit sur HLTV (section externalLinks).
export default function CsGameCards({ match, isDark }: MatchSectionProps) {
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
        const halves = parseHalves(game, 'OT');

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
            canOpen={halves.length > 0}
          >
            {halves.length > 0 && (
              <div className="bg-[var(--color-bg-secondary)]/40 border-t border-[var(--color-border-primary)]/20 px-4 md:px-5 py-3 flex flex-wrap items-center gap-2 md:gap-2.5">
                {halves.map((h, i) => <HalfChip key={i} half={h} />)}
                <div className="ml-auto flex items-center gap-3 text-[9px] font-bold uppercase tracking-wider">
                  <span className={CS_SIDE_CLASS.ct}>CT</span>
                  <span className={CS_SIDE_CLASS.t}>T</span>
                </div>
              </div>
            )}
          </GameCard>
        );
      })}
    </div>
  );
}
