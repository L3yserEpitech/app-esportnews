'use client';
import { useTranslations } from 'next-intl';
import { owHeroPortrait } from './owAssets';
import GameCard from '../GameCard';
import { parseGameWinner, type MatchSectionProps } from '../shared';



// Overwatch numérote les bans en teamNbanK (1 seul par équipe en OWCS, mais on
// lit tous les indices présents au cas où).
function bansFor(ed: Record<string, unknown> | undefined, teamIndex: 1 | 2): string[] {
  if (!ed) return [];
  const out: string[] = [];
  for (let i = 1; ed[`team${teamIndex}ban${i}`] != null && i <= 10; i++) {
    out.push(String(ed[`team${teamIndex}ban${i}`]));
  }
  return out;
}

// Tuile de héros banni : portrait barré et grisé (style bans Dota).
const BanTile = ({ name, first }: { name: string; first: boolean }) => {
  const img = owHeroPortrait(name);
  return (
    <div className="group/ban flex flex-col items-center gap-1 opacity-70" title={name}>
      <div className="relative w-11 h-11 md:w-12 md:h-12 rounded-lg overflow-hidden border border-[var(--color-border-primary)]/30 bg-gradient-to-br from-[#182859]/50 to-[#060B13]/80 flex items-center justify-center transition-all duration-300 group-hover/ban:opacity-100">
        {img ? (
          <img src={img} alt={name} className="w-full h-full object-cover object-top grayscale" loading="lazy" />
        ) : (
          <span className="text-[8px] font-bold text-text-secondary px-0.5 text-center leading-tight">{name}</span>
        )}
        <span className="absolute inset-0 bg-[linear-gradient(45deg,transparent_46%,rgba(242,46,98,0.9)_48%,rgba(242,46,98,0.9)_52%,transparent_54%)]" />
        {/* "1" = a banni en premier (banstart). Numérique → neutre en langue. */}
        {first && (
          <span className="absolute top-0 left-0 px-1 text-[8px] font-black text-white/90 bg-accent/80 rounded-br leading-tight tabular-nums" title={name}>
            1
          </span>
        )}
      </div>
      <span className="text-[8px] font-semibold uppercase tracking-wide text-text-muted max-w-12 truncate">{name}</span>
    </div>
  );
};

// Blocs par map : hero (screenshot de la map + score) + mode de jeu et bans de
// héros attachés dessous. Overwatch n'a aucune stat joueur sur Liquipedia.
export default function OwGameCards({ match, isDark }: MatchSectionProps) {
  const t = useTranslations('pages_detail.match_detail');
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

        const ed = game.extradata;
        const homeBans = bansFor(ed, 1);
        const awayBans = bansFor(ed, 2);
        const banstart = ed?.banstart != null ? Number(ed.banstart) : null;
        const hasBans = homeBans.length > 0 || awayBans.length > 0;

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
            canOpen={hasBans}
          >
            {hasBans && (
              <div className="bg-[var(--color-bg-secondary)]/40 border-t border-[var(--color-border-primary)]/20 px-4 md:px-5 py-3 relative flex items-start justify-between gap-4">
                <div className="flex flex-col gap-1.5">
                  <span className="text-[8px] font-semibold uppercase tracking-widest text-text-muted">{t('draft_bans')}</span>
                  <div className="flex flex-wrap gap-2">
                    {homeBans.map((b, i) => <BanTile key={`h-${b}-${i}`} name={b} first={banstart === 1 && i === 0} />)}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <span className="text-[8px] font-semibold uppercase tracking-widest text-text-muted">{t('draft_bans')}</span>
                  <div className="flex flex-wrap gap-2 justify-end">
                    {awayBans.map((b, i) => <BanTile key={`a-${b}-${i}`} name={b} first={banstart === 2 && i === 0} />)}
                  </div>
                </div>
              </div>
            )}
          </GameCard>
        );
      })}
    </div>
  );
}
