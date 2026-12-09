import Link from 'next/link';
import { shortDate } from '@/app/lib/relativeTime';
import type { SidebarEvents } from '@/app/lib/newsSidebar';
import './newsBlocks.css';

// Les gros tournois en cours et les matchs commencés, en liens internes dans le HTML.
export default function NewsSidebarEvents({ events }: { events?: SidebarEvents | null }) {
  if (!events || (events.tournaments.length === 0 && events.matches.length === 0)) return null;

  return (
    <div className="nb">
      {events.tournaments.length > 0 && (
        <>
          <h2 className="nb-evh">Tournois en cours</h2>
          <div className="nb-ev">
            {events.tournaments.map((t) => (
              <Link key={t.key} href={t.href} prefetch={false}>
                <span className="nb-kicker">
                  {t.game} · Tier {t.tier}
                </span>
                <b>{t.name}</b>
                <small>Jusqu&apos;au {shortDate(t.endAt)}</small>
              </Link>
            ))}
          </div>
        </>
      )}
      {events.matches.length > 0 && (
        <>
          <h2 className="nb-evh">Matchs en direct</h2>
          <div className="nb-ev">
            {events.matches.map((m) => (
              <Link key={m.key} href={m.href} prefetch={false}>
                <span className="nb-kicker">{m.game} · En direct</span>
                <b>{m.title}</b>
                {m.tournament && <small>{m.tournament}</small>}
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
