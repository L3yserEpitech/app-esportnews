'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PageFlip } from 'page-flip';
import { ChevronLeft, ChevronRight, ChevronsLeft, Maximize2, Minus, Plus } from 'lucide-react';
import { MAG, pageSrc } from './magazine';

const N = MAG.pages;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

function readFlag(key: string, store: 'local' | 'session') {
  try {
    return (store === 'local' ? localStorage : sessionStorage).getItem(key) === '1';
  } catch {
    return false;
  }
}

export default function MagazineReader() {
  const stageRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef<HTMLDivElement>(null);
  const flipRef = useRef<PageFlip | null>(null);
  const [index, setIndex] = useState(0);
  const [portrait, setPortrait] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [intro, setIntro] = useState<'off' | 'arrive' | 'open' | 'out'>('off');
  const drag = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    let flip: PageFlip | null = null;
    let cancelled = false;
    let lastPortrait: boolean | null = null;

    const build = async (startAt: number) => {
      const stage = stageRef.current;
      const holder = zoomRef.current;
      if (!stage || !holder) return;
      const { PageFlip } = await import('page-flip');
      if (cancelled) return;
      const rect = stage.getBoundingClientRect();
      const isPortrait = rect.width < 760;
      let h = rect.height - 32;
      let w = h / MAG.ratio;
      const maxW = isPortrait ? rect.width - 24 : (rect.width - 160) / 2;
      if (w > maxW) {
        w = maxW;
        h = w * MAG.ratio;
      }
      lastPortrait = isPortrait;
      setPortrait(isPortrait);
      holder.innerHTML = '';
      const book = document.createElement('div');
      holder.appendChild(book);
      for (let i = 1; i <= N; i++) {
        const page = document.createElement('div');
        page.className = 'mag-page';
        if (i === 1 || i === N) page.dataset.density = 'hard';
        const img = document.createElement('img');
        img.src = pageSrc(i);
        img.alt = `Page ${i}`;
        img.loading = i <= 4 ? 'eager' : 'lazy';
        img.draggable = false;
        page.appendChild(img);
        book.appendChild(page);
      }
      flip = new PageFlip(book, {
        width: Math.floor(w),
        height: Math.floor(h),
        size: 'fixed',
        showCover: true,
        usePortrait: isPortrait,
        maxShadowOpacity: 0.45,
        mobileScrollSupport: false,
        flippingTime: 750,
        startPage: startAt,
      });
      flip.loadFromHTML(book.querySelectorAll<HTMLElement>('.mag-page'));
      flip.on('flip', (e) => {
        const i = Number(e.data);
        setIndex(i);
        try {
          history.replaceState(null, '', `#p${i + 1}`);
        } catch {}
      });
      flipRef.current = flip;
      setIndex(startAt);
    };

    const hash = location.hash.match(/^#p(\d+)$/);
    const start = hash ? Math.min(N, Math.max(1, Number(hash[1]))) - 1 : 0;
    build(start).then(() => {
      const fromTag = readFlag(MAG.fromTagKey, 'session');
      const seen = readFlag(MAG.seenKey, 'local');
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      try {
        sessionStorage.removeItem(MAG.fromTagKey);
        localStorage.setItem(MAG.seenKey, '1');
      } catch {}
      if (!hash && !reduced && (fromTag || !seen)) setIntro('arrive');
    });

    let t: ReturnType<typeof setTimeout>;
    let lastWidth = stageRef.current?.getBoundingClientRect().width ?? 0;
    const onResize = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        const w = stageRef.current?.getBoundingClientRect().width ?? 0;
        if (Math.abs(w - lastWidth) < 40 && (w < 760) === lastPortrait) return;
        lastWidth = w;
        const keep = flipRef.current?.getCurrentPageIndex() ?? 0;
        flipRef.current?.destroy();
        flipRef.current = null;
        build(keep);
      }, 250);
    };
    addEventListener('resize', onResize);
    return () => {
      cancelled = true;
      clearTimeout(t);
      removeEventListener('resize', onResize);
      flipRef.current?.destroy();
      flipRef.current = null;
    };
  }, []);

  // Animation d'ouverture : la couverture arrive, s'ouvre, puis le magazine est ouvert.
  useEffect(() => {
    if (intro === 'arrive') {
      const t = setTimeout(() => setIntro('open'), 1300);
      return () => clearTimeout(t);
    }
    if (intro === 'open') {
      const t = setTimeout(() => {
        setIntro('out');
        flipRef.current?.flipNext();
      }, 800);
      return () => clearTimeout(t);
    }
    if (intro === 'out') {
      const t = setTimeout(() => setIntro('off'), 500);
      return () => clearTimeout(t);
    }
  }, [intro]);

  const view = useRef({ zoom: 1, pan: { x: 0, y: 0 } });
  view.current = { zoom, pan };

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const { zoom: z, pan: p } = view.current;
      const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
      if (next === z) return;
      if (next === MIN_ZOOM) {
        setZoom(1);
        setPan({ x: 0, y: 0 });
        return;
      }
      const r = stage.getBoundingClientRect();
      const cx = e.clientX - (r.left + r.width / 2);
      const cy = e.clientY - (r.top + r.height / 2);
      const qx = (cx - p.x) / z;
      const qy = (cy - p.y) / z;
      setZoom(next);
      setPan({ x: cx - qx * next, y: cy - qy * next });
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, []);

  const applyZoom = useCallback((z: number) => {
    const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
    setZoom(next);
    if (next === 1) setPan({ x: 0, y: 0 });
  }, []);

  const go = useCallback(
    (dir: 1 | -1) => {
      if (zoom > 1) return;
      if (dir > 0) flipRef.current?.flipNext();
      else flipRef.current?.flipPrev();
    },
    [zoom],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === '+') applyZoom(zoom + 0.5);
      if (e.key === '-') applyZoom(zoom - 0.5);
      if (e.key === 'Escape') applyZoom(1);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [go, applyZoom, zoom]);

  const label =
    index === 0
      ? 'Couverture'
      : index >= N - 1
        ? 'Dos'
        : portrait
          ? `Page ${index + 1} / ${N}`
          : `Pages ${index + 1}-${index + 2} / ${N}`;
  const atStart = index === 0;
  const atEnd = index >= N - 1 || (!portrait && index >= N - 2 && index !== 0);

  const btn =
    'inline-flex h-11 min-w-11 items-center justify-center rounded-md border border-[#22324f] bg-[#091626] px-2.5 text-[#E9EDF4] transition-colors hover:border-[#F22E62] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F22E62] disabled:cursor-default disabled:opacity-35 disabled:hover:border-[#22324f]';

  return (
    <section
      className="relative flex select-none flex-col"
      style={{ height: 'calc(100dvh - 5rem - var(--app-banner-offset, 0px))' }}
      onContextMenu={(e) => e.preventDefault()}
      aria-label={`${MAG.title}, lecteur du magazine`}
    >
      <div className="flex h-12 items-center gap-3 border-b border-[#13213a] px-4 md:px-6">
        <p className="truncate text-sm font-semibold text-[#E9EDF4]">
          <span className="text-[#F22E62]">Hors-série</span> · {MAG.title} · Noël 2026
        </p>
        <span className="flex-1" />
        <button
          type="button"
          className={btn}
          aria-label="Plein écran"
          onClick={() =>
            document.fullscreenElement
              ? document.exitFullscreen()
              : stageRef.current?.parentElement?.requestFullscreen?.().catch(() => {})
          }
        >
          <Maximize2 size={18} />
        </button>
      </div>

      <div
        ref={stageRef}
        className="relative flex flex-1 items-center justify-center overflow-hidden bg-[#060B13]"
        onDoubleClick={(e) => {
          if (zoom > 1) return applyZoom(1);
          const r = e.currentTarget.getBoundingClientRect();
          setPan({ x: r.left + r.width / 2 - e.clientX, y: r.top + r.height / 2 - e.clientY });
          setZoom(2);
        }}
      >
        <button
          type="button"
          aria-label="Page précédente"
          onClick={() => go(-1)}
          disabled={atStart || zoom > 1}
          className="absolute left-4 top-1/2 z-10 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-[#091626]/85 text-white transition-colors hover:bg-[#F22E62] disabled:opacity-0 md:flex"
        >
          <ChevronLeft size={26} />
        </button>

        <div
          ref={zoomRef}
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transition: drag.current ? 'none' : 'transform .25s ease',
          }}
        >
        </div>

        {zoom > 1 && (
          <div
            className="absolute inset-0 z-20 cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => {
              drag.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (drag.current) setPan({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y });
            }}
            onPointerUp={() => (drag.current = null)}
          />
        )}

        <button
          type="button"
          aria-label="Page suivante"
          onClick={() => go(1)}
          disabled={atEnd || zoom > 1}
          className="absolute right-4 top-1/2 z-10 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-[#091626]/85 text-white transition-colors hover:bg-[#F22E62] disabled:opacity-0 md:flex"
        >
          <ChevronRight size={26} />
        </button>

        {intro !== 'off' && (
          <div
            className={`mag-intro absolute inset-0 z-30 flex items-center justify-center bg-[#060B13] ${intro === 'out' ? 'is-out' : ''}`}
            aria-hidden
          >
            <div className="mag-intro-glow" />
            <div className={`mag-intro-cover ${intro === 'open' || intro === 'out' ? 'is-open' : ''}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={pageSrc(1)} alt="" draggable={false} />
            </div>
          </div>
        )}
      </div>

      <div className="flex h-16 items-center justify-center gap-2 border-t border-[#13213a] px-3">
        <button type="button" className={`${btn} hidden sm:inline-flex`} aria-label="Couverture" onClick={() => flipRef.current?.flip(0)} disabled={atStart}>
          <ChevronsLeft size={18} />
        </button>
        <button type="button" className={btn} aria-label="Page précédente" onClick={() => go(-1)} disabled={atStart}>
          <ChevronLeft size={18} />
        </button>
        <span className="min-w-[124px] text-center text-sm tabular-nums text-[#8C97AB]" aria-live="polite">
          {label}
        </span>
        <button type="button" className={btn} aria-label="Page suivante" onClick={() => go(1)} disabled={atEnd}>
          <ChevronRight size={18} />
        </button>
        <span className="mx-1 h-6 w-px bg-[#22324f]" />
        <button type="button" className={btn} aria-label="Dézoomer" onClick={() => applyZoom(zoom - 0.5)} disabled={zoom <= MIN_ZOOM}>
          <Minus size={18} />
        </button>
        <button type="button" className={`${btn} hidden text-sm sm:inline-flex`} aria-label="Taille normale" onClick={() => applyZoom(1)}>
          {Math.round(zoom * 100)} %
        </button>
        <button type="button" className={btn} aria-label="Zoomer" onClick={() => applyZoom(zoom + 0.5)} disabled={zoom >= MAX_ZOOM}>
          <Plus size={18} />
        </button>
      </div>
    </section>
  );
}
