'use client';
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { TrendingUp } from 'lucide-react';
import { teamService } from '../../../services/teamService';
import { CONDENSED } from '../../../components/common/appPromoFonts';
import { SectionHeader, ThemeLogo, type MatchSectionProps } from './shared';
import { teamForm, type FormEntry } from '../matchPage';
import { teamForOpponent } from './RostersPanel';
import { useDisplayTimeZone } from '../../../hooks/useHydrated';

interface TeamFormProps extends MatchSectionProps {
  teamsData: any[];
}

// Each team's last results. Loaded after the rest of the page: two backend
// calls per match page, cached there for 15 minutes.
export default function TeamForm({ match, isDark, teamsData }: TeamFormProps) {
  const t = useTranslations('pages_detail.match_detail');
  const timeZone = useDisplayTimeZone();
  const [forms, setForms] = useState<Array<{ name: string; entries: FormEntry[] }> | null>(null);

  useEffect(() => {
    const wiki = match.wiki;
    const opps = match.opponents || [];
    if (!wiki || opps.length !== 2 || teamsData.length === 0) return;
    let cancelled = false;
    Promise.all(opps.map(async (o, i) => {
      const team = o.opponent;
      const detail = teamForOpponent(teamsData, team, i);
      const template = team?.template || detail?.template;
      if (!team?.name || !detail?.id || !template) return { name: team?.name || '', entries: [] };
      try {
        const res = await teamService.getTeamMatches(detail.id, wiki, template, team.name);
        return { name: team.name, entries: teamForm(res.recent || [], team.name, match.match2id) };
      } catch {
        return { name: team.name, entries: [] };
      }
    })).then((r) => { if (!cancelled) setForms(r); });
    return () => { cancelled = true; };
  }, [match.wiki, match.match2id, match.opponents, teamsData]);

  if (!forms || forms.every((f) => f.entries.length === 0)) return null;

  return (
    <section>
      <SectionHeader icon={TrendingUp} title={t('section_form')} />
      <div className="grid gap-8 md:grid-cols-2">
        {forms.map((f) => (
          <div key={f.name} className="min-w-0">
            <h3 className="mb-5 text-base font-bold text-text-primary">{f.name}</h3>
            {f.entries.length === 0 ? null : (
              <div className="grid grid-cols-3 gap-3">
                {f.entries.map((e) => (
                  <div key={e.key} className="min-w-0">
                    <div className={`rounded-xl border-[1.5px] bg-[var(--color-bg-secondary)] px-2 pb-3.5 text-center ${
                      e.won ? 'border-accent' : 'border-[var(--color-border-primary)]'
                    }`}>
                      <span className={`inline-block -translate-y-1/2 rounded-md px-2.5 py-0.5 text-xs font-bold text-white ${e.won ? 'bg-accent' : 'bg-[#182859]'}`}>
                        {e.won ? t('form_win') : t('form_loss')}
                      </span>
                      <div style={{ fontFamily: CONDENSED }} className="text-[26px] font-bold leading-none tabular-nums text-text-primary">
                        {e.score[0]} - {e.score[1]}
                      </div>
                      <div className="mt-3 flex justify-center gap-3">
                        {e.opponents.map((o) => (
                          <span key={o.name} title={o.name}><ThemeLogo team={o} isDark={isDark} className="h-7 w-7" /></span>
                        ))}
                      </div>
                    </div>
                    {e.begin_at && <p className="mt-2 text-center text-[13px] text-text-secondary">{new Date(e.begin_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone })}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
