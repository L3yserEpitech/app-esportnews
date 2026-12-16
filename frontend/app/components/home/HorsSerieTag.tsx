'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CONDENSED } from '../common/appPromoFonts';
import { MAG, pageSrc } from '../../hors-serie/guide-achat-noel-2026/magazine';

const CLOSED_KEY = 'esn_hs_noel26_tag_closed';

// Étiquette qui pend en haut à droite de la home : au clic, la couverture
// s'envole vers le centre puis la liseuse du hors-série s'ouvre.
export default function HorsSerieTag() {
  const router = useRouter();
  const imgRef = useRef<HTMLImageElement>(null);
  const [visible, setVisible] = useState(false);
  const busy = useRef(false);

  useEffect(() => {
    let closed = false;
    try {
      closed = sessionStorage.getItem(CLOSED_KEY) === '1';
    } catch {}
    setVisible(!closed);
    router.prefetch(MAG.path);
  }, [router]);

  if (!visible) return null;

  const open = (e: React.MouseEvent) => {
    e.preventDefault();
    if (busy.current) return;
    busy.current = true;
    try {
      sessionStorage.setItem(MAG.fromTagKey, '1');
    } catch {}
    const img = imgRef.current;
    if (!img || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      router.push(MAG.path);
      return;
    }
    const r = img.getBoundingClientRect();
    const veil = document.createElement('div');
    veil.className = 'hs-veil';
    const fly = document.createElement('img');
    fly.className = 'hs-fly';
    fly.src = pageSrc(1);
    fly.alt = '';
    Object.assign(fly.style, {
      left: `${r.left}px`,
      top: `${r.top}px`,
      width: `${r.width}px`,
      height: `${r.height}px`,
      transform: 'rotate(5deg)',
    });
    document.body.append(veil, fly);
    img.style.visibility = 'hidden';
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        veil.classList.add('is-on');
        const h = Math.min(innerHeight * 0.72, 700);
        const w = h / MAG.ratio;
        Object.assign(fly.style, {
          left: `${(innerWidth - w) / 2}px`,
          top: `${(innerHeight - h) / 2}px`,
          width: `${w}px`,
          height: `${h}px`,
          transform: 'rotate(0deg)',
        });
      }),
    );
    setTimeout(() => {
      router.push(MAG.path);
      // La liseuse rejoue l'arrivée de la couverture : on retire le décor juste après.
      setTimeout(() => {
        fly.remove();
        veil.remove();
      }, 600);
    }, 800);
  };

  return (
    <div className="hs-tag">
      <div className="hs-tag-string" />
      <button
        type="button"
        className="hs-tag-close"
        aria-label="Masquer le guide d'achat"
        onClick={() => {
          try {
            sessionStorage.setItem(CLOSED_KEY, '1');
          } catch {}
          setVisible(false);
        }}
      >
        ×
      </button>
      <a href={MAG.path} className="hs-tag-card" onClick={open} aria-label="Lire le guide d'achat de Noël, hors-série Esport News">
        <span className="hs-tag-hole" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={imgRef} src={MAG.cover} alt="" width={84} height={108} />
        <span className="hs-tag-title" style={{ fontFamily: CONDENSED }}>
          Guide d&apos;achat
          <br />
          Noël
        </span>
        <span className="hs-tag-cta">Lire en ligne</span>
      </a>
    </div>
  );
}
