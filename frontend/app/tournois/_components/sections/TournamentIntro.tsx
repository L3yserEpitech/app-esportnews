'use client';

import { useState } from 'react';

// Le texte complet est toujours dans la page ; replié, il est seulement masqué (max-height), donc lisible par Google.
export default function TournamentIntro({ paragraphs }: { paragraphs: string[] }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="mt-3 max-w-3xl">
      <div
        className={`relative space-y-2 overflow-hidden text-sm leading-relaxed text-[var(--color-text-secondary)] ${
          open ? '' : 'max-h-[4.9em] md:max-h-[10.3em]'
        }`}
      >
        {paragraphs.map((p) => (
          <p key={p}>{p}</p>
        ))}
        {!open && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-[var(--color-bg-primary)] to-transparent"
          />
        )}
      </div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="mt-1 text-sm font-semibold text-[var(--color-accent)] hover:underline"
      >
        {open ? 'Réduire' : 'Lire la suite'}
      </button>
    </div>
  );
}
