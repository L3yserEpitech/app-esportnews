'use client';

import { useSyncExternalStore } from 'react';
import { relativeLabel, shortDate } from '@/app/lib/relativeTime';

// Une seule horloge à la minute pour toutes les dates de la page. 0 = pas encore
// lue : le HTML serveur et l'hydratation affichent la date, l'heure relative
// arrive juste après (une page gardée en cache ne dirait pas « il y a 5 min » pendant des heures).
let snapshot = 0;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!timer) {
    snapshot = Date.now();
    timer = setInterval(() => {
      snapshot = Date.now();
      listeners.forEach((l) => l());
    }, 60_000);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

export default function RelativeDate({ iso, className }: { iso: string; className?: string }) {
  const now = useSyncExternalStore(subscribe, () => snapshot, () => 0);
  const label = now ? relativeLabel(iso, new Date(now)) : shortDate(iso);
  return (
    <time dateTime={iso} className={className}>
      {label}
    </time>
  );
}
