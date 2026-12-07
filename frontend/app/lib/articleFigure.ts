import { Node } from '@tiptap/core';
import Image from '@tiptap/extension-image';

// Images and YouTube videos of an article body, shared by both editors (this
// site's /admin and the back-office): the saved HTML is what the public page
// renders, so the two copies of this file must stay identical.
//
//   <figure class="af af-w60 af-left"><img …><figcaption>Crédit : …</figcaption></figure>
//   <div class="af-yt" data-youtube-id="…"></div>
//
// The public page cannot take inline styles (the sanitizer drops them), so a
// width is a class: af-w20 … af-w100, in steps of 5 %.

export const WIDTH_MIN = 20;
export const WIDTH_STEP = 5;
export const WIDTH_PRESETS = [25, 50, 75, 100] as const;
export const ALIGNMENTS = ['left', 'center', 'right'] as const;
export type Align = (typeof ALIGNMENTS)[number];
export const CREDIT_PREFIX = 'Crédit : ';

export function snapWidth(pct: number): number {
  if (!Number.isFinite(pct)) return 100;
  return Math.min(100, Math.max(WIDTH_MIN, Math.round(pct / WIDTH_STEP) * WIDTH_STEP));
}

export function toAlign(value: unknown): Align {
  return ALIGNMENTS.includes(value as Align) ? (value as Align) : 'center';
}

export function figureClass(width: number, align: string): string {
  return `af af-w${snapWidth(width)} af-${toAlign(align)}`;
}

export function readFigureClass(className: string): { width: number; align: Align } {
  const width = className.match(/(?:^|\s)af-w(\d{2,3})(?:\s|$)/);
  const align = className.match(/(?:^|\s)af-(left|center|right)(?:\s|$)/);
  return { width: width ? snapWidth(Number(width[1])) : 100, align: toAlign(align?.[1]) };
}

// A video link in any of its usual forms, or the 11-character id on its own.
export function extractYouTubeId(input: string): string | null {
  const value = input.trim();
  if (/^[\w-]{11}$/.test(value)) return value;
  let id: string | null | undefined;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    const host = url.hostname.replace(/^(www|m|music)\./, '');
    if (host === 'youtu.be') {
      id = url.pathname.slice(1).split('/')[0];
    } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      id = url.pathname === '/watch' ? url.searchParams.get('v') : url.pathname.match(/^\/(?:embed|shorts|live|v)\/([\w-]{11})/)?.[1];
    }
  } catch {
    return null;
  }
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}

type ImageAttrs = {
  src: string;
  alt: string | null;
  title: string | null;
  widthPct: number;
  align: Align;
  credit: string | null;
  naturalWidth: number | null;
  naturalHeight: number | null;
};

function button(label: string, title: string, onClick: () => void, extraClass = ''): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = `af-btn ${extraClass}`.trim();
  el.textContent = label;
  el.title = title;
  el.setAttribute('aria-label', title);
  el.addEventListener('mousedown', (e) => e.preventDefault());
  el.addEventListener('click', onClick);
  return el;
}

function field(label: string, placeholder: string, onCommit: (value: string) => void): { wrap: HTMLElement; input: HTMLInputElement } {
  const wrap = document.createElement('label');
  wrap.className = 'af-field';
  const span = document.createElement('span');
  span.textContent = label;
  const input = document.createElement('input');
  input.type = 'text';
  input.placeholder = placeholder;
  input.maxLength = 300;
  input.addEventListener('change', () => onCommit(input.value));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      onCommit(input.value);
      input.blur();
    }
  });
  wrap.append(span, input);
  return { wrap, input };
}

export const ArticleImage = Image.extend({
  draggable: true,

  addAttributes() {
    return {
      src: { default: null },
      alt: { default: null },
      title: { default: null },
      widthPct: { default: 100, rendered: false },
      align: { default: 'center', rendered: false },
      credit: { default: null, rendered: false },
      // The file's own size, so the browser keeps room for it before it loads.
      naturalWidth: { default: null, rendered: false },
      naturalHeight: { default: null, rendered: false },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'figure.af',
        priority: 60,
        getAttrs: (dom) => {
          const figure = dom as HTMLElement;
          const img = figure.querySelector('img');
          if (!img || !img.getAttribute('src')) return false;
          const { width, align } = readFigureClass(figure.className);
          const caption = figure.querySelector('figcaption')?.textContent?.trim() ?? '';
          const credit = caption.startsWith(CREDIT_PREFIX) ? caption.slice(CREDIT_PREFIX.length).trim() : caption;
          const w = Number(img.getAttribute('width'));
          const h = Number(img.getAttribute('height'));
          return {
            src: img.getAttribute('src'),
            alt: img.getAttribute('alt'),
            title: img.getAttribute('title'),
            widthPct: width,
            align,
            credit: credit || null,
            naturalWidth: w > 0 ? w : null,
            naturalHeight: h > 0 ? h : null,
          };
        },
      },
      { tag: 'img[src]:not([src^="data:"])', priority: 50 },
    ];
  },

  renderHTML({ node }) {
    const a = node.attrs as ImageAttrs;
    const img: [string, Record<string, unknown>] = [
      'img',
      { src: a.src, alt: a.alt ?? '', title: a.title, width: a.naturalWidth, height: a.naturalHeight, loading: 'lazy', decoding: 'async' },
    ];
    const figure = { class: figureClass(a.widthPct, a.align) };
    return a.credit ? ['figure', figure, img, ['figcaption', {}, `${CREDIT_PREFIX}${a.credit}`]] : ['figure', figure, img];
  },

  addNodeView() {
    return ({ node: initial, getPos, editor }) => {
      let node = initial;
      const dom = document.createElement('figure');
      dom.draggable = true;

      const img = document.createElement('img');
      img.draggable = false;
      const caption = document.createElement('figcaption');
      caption.className = 'af-caption';
      const warn = document.createElement('span');
      warn.className = 'af-warn';
      warn.textContent = 'Texte alternatif manquant';
      const handle = document.createElement('span');
      handle.className = 'af-handle';
      handle.title = "Tirer pour changer la taille de l'image";
      handle.setAttribute('role', 'separator');

      const patch = (attrs: Partial<ImageAttrs>) => {
        const pos = getPos();
        if (typeof pos !== 'number') return;
        editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...attrs }));
      };

      const bar = document.createElement('div');
      bar.className = 'af-bar';
      bar.contentEditable = 'false';
      // Typing in a field must not start a drag of the whole image.
      bar.addEventListener('pointerenter', () => (dom.draggable = false));
      bar.addEventListener('pointerleave', () => (dom.draggable = true));

      const row = document.createElement('div');
      row.className = 'af-row';
      const aligns: [Align, string, string][] = [
        ['left', '◧', 'Image à gauche, texte à droite'],
        ['center', '▣', 'Image centrée'],
        ['right', '◨', 'Image à droite, texte à gauche'],
      ];
      const alignButtons = aligns.map(([value, label, title]) => ({ value, el: button(label, title, () => patch({ align: value })) }));
      const sizeButtons = WIDTH_PRESETS.map((value) => ({ value, el: button(`${value}%`, `Largeur ${value} %`, () => patch({ widthPct: value })) }));
      const sep = () => Object.assign(document.createElement('span'), { className: 'af-sep' });
      row.append(...alignButtons.map((b) => b.el), sep(), ...sizeButtons.map((b) => b.el));

      const alt = field('Texte alternatif', "Décrivez l'image (utile pour Google et l'accessibilité)", (value) => patch({ alt: value.trim() || null }));
      const credit = field('Crédit', 'Ex. Razer, Riot Games, Esport News', (value) => patch({ credit: value.trim() || null }));
      bar.append(row, alt.wrap, credit.wrap);

      dom.append(img, handle, warn, caption, bar);

      const sync = () => {
        const a = node.attrs as ImageAttrs;
        dom.className = `${figureClass(a.widthPct, a.align)} af-edit`;
        dom.draggable = true;
        if (img.getAttribute('src') !== a.src) img.setAttribute('src', a.src ?? '');
        img.alt = a.alt ?? '';
        warn.hidden = Boolean(a.alt && a.alt.trim());
        caption.textContent = a.credit ? `${CREDIT_PREFIX}${a.credit}` : '';
        caption.hidden = !a.credit;
        alignButtons.forEach(({ value, el }) => el.classList.toggle('on', a.align === value));
        sizeButtons.forEach(({ value, el }) => el.classList.toggle('on', snapWidth(a.widthPct) === value));
        if (document.activeElement !== alt.input) alt.input.value = a.alt ?? '';
        if (document.activeElement !== credit.input) credit.input.value = a.credit ?? '';
      };
      sync();

      // Drag the corner: the width follows the pointer, snapped to 5 %.
      handle.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        event.stopPropagation();
        const parentWidth = dom.parentElement?.clientWidth || dom.getBoundingClientRect().width;
        const startX = event.clientX;
        const startWidth = dom.getBoundingClientRect().width;
        let pct = (node.attrs as ImageAttrs).widthPct;
        handle.setPointerCapture(event.pointerId);
        dom.draggable = false;
        const move = (e: PointerEvent) => {
          pct = snapWidth(((startWidth + e.clientX - startX) / parentWidth) * 100);
          dom.className = `${figureClass(pct, (node.attrs as ImageAttrs).align)} af-edit`;
        };
        const end = () => {
          handle.removeEventListener('pointermove', move);
          handle.removeEventListener('pointerup', end);
          handle.removeEventListener('pointercancel', end);
          dom.draggable = true;
          patch({ widthPct: pct });
        };
        handle.addEventListener('pointermove', move);
        handle.addEventListener('pointerup', end);
        handle.addEventListener('pointercancel', end);
      });

      return {
        dom,
        update(next) {
          if (next.type !== node.type) return false;
          node = next;
          sync();
          return true;
        },
        stopEvent: (event: Event) => event.target instanceof globalThis.Node && (bar.contains(event.target) || handle.contains(event.target)),
        ignoreMutation: () => true,
      };
    };
  },
});

export const YouTubeEmbed = Node.create({
  name: 'youtubeEmbed',
  group: 'block',
  atom: true,
  draggable: true,

  addAttributes() {
    return { videoId: { default: null } };
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-youtube-id]',
        getAttrs: (dom) => {
          const id = (dom as HTMLElement).getAttribute('data-youtube-id') ?? '';
          return /^[\w-]{11}$/.test(id) ? { videoId: id } : false;
        },
      },
    ];
  },

  renderHTML({ node }) {
    return ['div', { 'data-youtube-id': node.attrs.videoId, class: 'af-yt' }];
  },

  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('div');
      dom.className = 'af-yt af-yt-edit';
      const id = String(node.attrs.videoId ?? '');
      const thumb = document.createElement('img');
      thumb.src = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
      thumb.alt = '';
      thumb.draggable = false;
      const label = document.createElement('span');
      label.textContent = `Vidéo YouTube · ${id}`;
      dom.append(thumb, label);
      return { dom, ignoreMutation: () => true };
    };
  },
});
