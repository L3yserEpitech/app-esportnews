const TZ = 'Europe/Paris';

const parisDay = (date: Date) => date.toLocaleDateString('fr-CA', { timeZone: TZ });

export function shortDate(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const year = (d: Date) => d.toLocaleDateString('fr-CA', { timeZone: TZ }).slice(0, 4);
  return date.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    ...(year(date) !== year(now) && { year: 'numeric' }),
    timeZone: TZ,
  });
}

// « il y a 5 min » ou « il y a 2 h » pour une actu du jour (jour de Paris), la date courte sinon.
export function relativeLabel(iso: string, now: Date): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diff = now.getTime() - date.getTime();
  if (diff >= -60_000 && parisDay(date) === parisDay(now)) {
    const minutes = Math.floor(Math.max(diff, 0) / 60_000);
    if (minutes < 1) return "à l'instant";
    if (minutes < 60) return `il y a ${minutes} min`;
    return `il y a ${Math.floor(minutes / 60)} h`;
  }
  return shortDate(iso, now);
}
