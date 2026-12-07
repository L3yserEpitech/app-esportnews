// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { ArticleImage, YouTubeEmbed, extractYouTubeId, figureClass, readFigureClass, snapWidth } from './articleFigure';

function roundTrip(html: string): string {
  const editor = new Editor({ extensions: [StarterKit, ArticleImage, YouTubeEmbed], content: html });
  const out = editor.getHTML();
  editor.destroy();
  return out;
}

describe('image width and alignment', () => {
  it('snaps a width to 5 % steps between 20 and 100', () => {
    expect(snapWidth(63)).toBe(65);
    expect(snapWidth(12)).toBe(20);
    expect(snapWidth(240)).toBe(100);
    expect(snapWidth(Number.NaN)).toBe(100);
  });

  it('writes and reads back the classes', () => {
    expect(figureClass(60, 'left')).toBe('af af-w60 af-left');
    expect(figureClass(60, 'whatever')).toBe('af af-w60 af-center');
    expect(readFigureClass('af af-w45 af-right')).toEqual({ width: 45, align: 'right' });
    expect(readFigureClass('something else')).toEqual({ width: 100, align: 'center' });
  });
});

describe('article image', () => {
  it('writes a figure with size hints, lazy loading and a credit caption', () => {
    const html = roundTrip(
      '<figure class="af af-w60 af-left"><img src="https://images.esportnews.fr/a.webp" alt="Un clavier" width="1200" height="800">' +
        '<figcaption>Crédit : Razer</figcaption></figure>',
    );
    expect(html).toBe(
      '<figure class="af af-w60 af-left"><img src="https://images.esportnews.fr/a.webp" alt="Un clavier" width="1200" height="800" loading="lazy" decoding="async">' +
        '<figcaption>Crédit : Razer</figcaption></figure>',
    );
    // What the editor wrote is what it reads: saving again changes nothing.
    expect(roundTrip(html)).toBe(html);
  });

  it('turns an image of an older article into a full-width centred figure', () => {
    const html = roundTrip('<img src="https://images.esportnews.fr/old.jpg" alt="vieux" class="max-w-full h-auto rounded-lg my-4">');
    expect(html).toBe('<figure class="af af-w100 af-center"><img src="https://images.esportnews.fr/old.jpg" alt="vieux" loading="lazy" decoding="async"></figure>');
  });

  it('keeps an empty alt as an empty attribute (decorative image) and writes no caption without credit', () => {
    const html = roundTrip('<figure class="af af-w50 af-center"><img src="https://images.esportnews.fr/a.webp" alt=""></figure>');
    expect(html).toContain('alt=""');
    expect(html).not.toContain('figcaption');
  });

  it('ignores a figure with no image', () => {
    expect(roundTrip('<figure class="af af-w50"></figure><p>texte</p>')).toBe('<p>texte</p>');
  });
});

describe('youtube embed', () => {
  it('round-trips the placeholder the public page hydrates', () => {
    const html = '<div data-youtube-id="dQw4w9WgXcQ" class="af-yt"></div>';
    expect(roundTrip(html)).toBe(html);
  });

  it('drops a placeholder whose id is not a video id', () => {
    expect(roundTrip('<div data-youtube-id="x"></div><p>a</p>')).toBe('<p>a</p>');
  });

  it('extracts the id from the usual links and from a bare id', () => {
    const id = 'dQw4w9WgXcQ';
    for (const input of [
      `https://www.youtube.com/watch?v=${id}`,
      `https://www.youtube.com/watch?v=${id}&t=42s&list=PL1`,
      `https://youtu.be/${id}?si=abc`,
      `https://m.youtube.com/watch?v=${id}`,
      `https://www.youtube.com/shorts/${id}`,
      `https://www.youtube.com/embed/${id}`,
      `https://www.youtube.com/live/${id}?feature=share`,
      `https://www.youtube-nocookie.com/embed/${id}`,
      `youtube.com/watch?v=${id}`,
      `  ${id}  `,
    ]) {
      expect(extractYouTubeId(input), input).toBe(id);
    }
  });

  it('refuses what is not a YouTube video', () => {
    for (const input of ['', 'https://vimeo.com/123456789', 'https://www.youtube.com/@EsportNews', 'https://www.youtube.com/watch?v=short', 'https://evil.test/watch?v=dQw4w9WgXcQ', 'pas un lien']) {
      expect(extractYouTubeId(input), input).toBeNull();
    }
  });
});
