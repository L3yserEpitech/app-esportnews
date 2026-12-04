import Link from 'next/link';
import type { MatchSchedule, ScheduleGroup, ScheduleItem } from '@/app/lib/matchSchedule';

// Rendered on the server in place of the first loading state of /match, so the
// HTML a crawler reads already links to every live, today's and tomorrow's match.

function Row({ item, label }: { item: ScheduleItem; label: string }) {
  return (
    <li>
      <Link
        href={item.href}
        className="flex items-center gap-3 rounded-lg border border-border-primary bg-bg-secondary px-4 py-3 hover:border-[#F22E62]/40 transition-colors"
      >
        <span className="w-14 shrink-0 text-xs text-text-muted">{label}</span>
        <span className="min-w-0 flex-1 truncate font-medium text-text-primary">
          {item.home} <span className="text-text-muted">vs</span> {item.away}
        </span>
        {item.competition && (
          <span className="hidden truncate text-xs text-text-muted sm:block sm:max-w-[40%]">{item.competition}</span>
        )}
      </Link>
    </li>
  );
}

function Groups({ title, groups }: { title: string; groups: ScheduleGroup[] }) {
  if (groups.length === 0) return null;
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-bold text-text-primary">{title}</h2>
      {groups.map((g) => (
        <div key={g.game} className="space-y-2">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-text-secondary">{g.game}</h3>
          <ul className="space-y-2">
            {g.items.map((item) => (
              <Row key={item.key} item={item} label={item.time} />
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

export default function ServerMatchSchedule({ schedule }: { schedule: MatchSchedule }) {
  const { live, today, tomorrow } = schedule;
  if (live.length === 0 && today.length === 0 && tomorrow.length === 0) return null;
  return (
    <div className="space-y-8">
      {live.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-bold text-text-primary">Matchs en direct</h2>
          <ul className="space-y-2">
            {live.map((item) => (
              <Row
                key={item.key}
                item={{ ...item, competition: [item.game, item.competition].filter(Boolean).join(' · ') }}
                label={item.score ?? 'Live'}
              />
            ))}
          </ul>
        </section>
      )}
      <Groups title="Matchs d'aujourd'hui" groups={today} />
      <Groups title="Matchs de demain" groups={tomorrow} />
    </div>
  );
}
