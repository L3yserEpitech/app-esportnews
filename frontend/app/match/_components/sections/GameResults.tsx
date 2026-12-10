'use client';
import { useTranslations } from 'next-intl';
import { Gamepad2 } from 'lucide-react';
import { SectionHeader, type MatchSectionProps } from './shared';
import GameSummaryCards from './GameSummaryCards';
import ExternalStatsLinks from './ExternalStatsLinks';
import ValorantGameCards from './valorant/ValorantGameCards';
import LolGameCards from './leagueoflegends/LolGameCards';
import CsGameCards from './counterstrike/CsGameCards';
import DotaGameCards from './dota2/DotaGameCards';
import R6GameCards from './rainbowsix/R6GameCards';
import OwGameCards from './overwatch/OwGameCards';

export default function GameResults(props: MatchSectionProps) {
  const { match, game: gameEntry } = props;
  const t = useTranslations('pages_detail.match_detail');

  // Certains events ne renseignent que le score de série sur Liquipedia
  // (match2games vide) — on le dit plutôt que de masquer la section.
  if (!match.games || match.games.length === 0) {
    return (
      <section>
        <SectionHeader icon={Gamepad2} title={t('section_games')} />
        <div className="rounded-xl border border-[var(--color-border-primary)] bg-[var(--color-bg-secondary)] px-4 py-8 text-center text-sm text-text-muted">
          {t('no_game_details')}
        </div>
        <ExternalStatsLinks {...props} />
      </section>
    );
  }

  // Valorant, LoL, CS, Dota, R6 and Overwatch keep their own per-map blocks
  // (drafts, bans, scoreboards); every other game gets the summary cards.
  const wiki = match.wiki || gameEntry?.wiki;
  const rich = wiki === 'valorant' ? <ValorantGameCards {...props} />
    : wiki === 'leagueoflegends' ? <LolGameCards {...props} />
    : wiki === 'counterstrike' ? <CsGameCards {...props} />
    : wiki === 'dota2' ? <DotaGameCards {...props} />
    : wiki === 'rainbowsix' ? <R6GameCards {...props} />
    : wiki === 'overwatch' ? <OwGameCards {...props} />
    : null;

  return (
    <section>
      <SectionHeader icon={Gamepad2} title={t('section_games')} />
      {rich ?? <GameSummaryCards {...props} />}
      <ExternalStatsLinks {...props} />
    </section>
  );
}
