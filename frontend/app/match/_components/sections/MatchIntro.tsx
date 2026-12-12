'use client';
import Link from 'next/link';
import { tournamentHref } from '../../../lib/gameLinks';
import { introSentence, formSentence, isIntroEligible } from '../matchIntro';
import type { TeamFormData } from '../useTeamForms';
import type { MatchSectionProps } from './shared';

interface MatchIntroProps extends MatchSectionProps {
  forms: TeamFormData[] | null;
}

// A short text under the score for the matches that matter (tier S and A, not
// finished yet). The form sentence appears once the results are loaded.
export default function MatchIntro({ match, game, forms }: MatchIntroProps) {
  if (!isIntroEligible(match)) return null;
  const form = forms ? formSentence(forms) : '';
  const tournamentLink =
    match.tournament?.name && match.wiki && match.id
      ? tournamentHref({ wiki: match.wiki, id: match.tournament_page || match.id, name: match.tournament.name })
      : null;

  return (
    <div className="text-[16px] leading-relaxed text-text-primary">
      <p>{introSentence(match)}</p>
      {form && <p className="mt-2.5">{form}</p>}
      {(tournamentLink || game) && (
        <p className="mt-2 text-sm text-text-secondary">
          {tournamentLink && <Link href={tournamentLink} className="text-accent hover:underline">Page du tournoi</Link>}
          {tournamentLink && game && ' · '}
          {game && <Link href={`/jeux/${game.acronym}`} className="text-accent hover:underline">{game.name}</Link>}
        </p>
      )}
    </div>
  );
}
