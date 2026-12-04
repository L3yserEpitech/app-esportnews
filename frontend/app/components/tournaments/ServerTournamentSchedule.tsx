import Link from 'next/link';
import type { TournamentGroup, TournamentSchedule } from '@/app/lib/tournamentSchedule';

// Rendered on the server in place of the first loading state of /tournois, so
// the HTML a crawler reads already links to every running and coming tournament.

function Groups({ title, groups }: { title: string; groups: TournamentGroup[] }) {
  if (groups.length === 0) return null;
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-bold text-text-primary">{title}</h2>
      {groups.map((g) => (
        <div key={g.game} className="space-y-2">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">{g.game}</h3>
          <ul className="space-y-2">
            {g.items.map((t) => (
              <li key={t.key}>
                <Link
                  href={t.href}
                  className="flex items-center gap-3 rounded-lg border border-border-primary bg-bg-secondary px-4 py-3 hover:border-[#F22E62]/40 transition-colors"
                >
                  <span className="min-w-0 flex-1 truncate font-medium text-text-primary">{t.name}</span>
                  {t.tier && <span className="shrink-0 text-xs text-text-muted">Tier {t.tier}</span>}
                  {t.dates && <span className="shrink-0 text-xs text-text-muted">{t.dates}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

export default function ServerTournamentSchedule({ schedule }: { schedule: TournamentSchedule }) {
  if (schedule.running.length === 0 && schedule.upcoming.length === 0) return null;
  return (
    <div className="space-y-8">
      <Groups title="Tournois en cours" groups={schedule.running} />
      <Groups title="Tournois à venir" groups={schedule.upcoming} />
    </div>
  );
}
