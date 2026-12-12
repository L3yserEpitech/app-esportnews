import { useEffect, useState } from 'react';
import type { LiveMatch } from '../../types';
import { teamService } from '../../services/teamService';
import { teamForm, type FormEntry } from './matchPage';
import { teamForOpponent } from './sections/RostersPanel';

export interface TeamFormData {
  name: string;
  entries: FormEntry[];
}

// Each team's last results, loaded once for the intro and the "Forme du moment"
// section: two backend calls per match page, cached there for 15 minutes.
export function useTeamForms(match: LiveMatch | null, teamsData: any[]): TeamFormData[] | null {
  const [forms, setForms] = useState<TeamFormData[] | null>(null);

  useEffect(() => {
    const wiki = match?.wiki;
    const opps = match?.opponents || [];
    if (!match || !wiki || opps.length !== 2 || teamsData.length === 0) return;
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
  }, [match?.wiki, match?.match2id, match?.opponents, teamsData]);

  return forms;
}
