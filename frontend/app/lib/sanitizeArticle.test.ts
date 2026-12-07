import { describe, expect, it } from 'vitest';
import { sanitizeArticle } from './sanitizeArticle';

describe('sanitizeArticle', () => {
  it('keeps editorial markup and tweet placeholders', () => {
    const out = sanitizeArticle(
      '<h2>Titre</h2><p class="lead"><strong>Gras</strong> et <em>italique</em></p>' +
        '<div data-tweet-id="1234567890123"></div>' +
        '<img src="https://images.esportnews.fr/a.png" alt="a" width="800">' +
        '<a href="https://liquipedia.net" target="_blank" rel="noopener">lien</a>' +
        '<video src="https://x/y.mp4" controls loop muted></video>',
    );
    expect(out).toContain('<h2>Titre</h2>');
    expect(out).toContain('<p class="lead"><strong>Gras</strong> et <em>italique</em></p>');
    expect(out).toContain('data-tweet-id="1234567890123"');
    expect(out).toContain('<img src="https://images.esportnews.fr/a.png" alt="a" width="800"');
    expect(out).toContain('target="_blank" rel="noopener"');
    expect(out).toContain('<video src="https://x/y.mp4" controls loop muted>');
  });

  it('drops style/script/link blocks with their content and inline styles', () => {
    const out = sanitizeArticle(
      '<style>.x{color:red}</style><script>alert(1)</script><link rel="stylesheet" href="x.css">' +
        '<p style="color:red" onclick="alert(1)">texte</p><iframe src="https://evil"></iframe>',
    );
    expect(out).toBe('<p>texte</p>');
  });

  it('allows inline base64 images but blocks javascript: links', () => {
    const out = sanitizeArticle('<img src="data:image/png;base64,AAAA"><a href="javascript:alert(1)">x</a>');
    expect(out).toContain('src="data:image/png;base64,AAAA"');
    expect(out).not.toContain('javascript:');
  });

  it('keeps a figure with its width/alignment classes, caption and size hints', () => {
    const html =
      '<figure class="af af-w60 af-left"><img src="https://images.esportnews.fr/a.webp" alt="Un clavier" width="1200" height="800" loading="lazy" decoding="async">' +
      '<figcaption>Crédit : Razer</figcaption></figure>';
    expect(sanitizeArticle(html)).toBe(html.replace('async">', 'async" />'));
  });

  it('keeps the YouTube placeholder but only with its id, no frame', () => {
    const out = sanitizeArticle('<div class="af-yt" data-youtube-id="dQw4w9WgXcQ"></div><iframe src="https://www.youtube.com/embed/x"></iframe>');
    expect(out).toBe('<div class="af-yt" data-youtube-id="dQw4w9WgXcQ"></div>');
  });

  it('returns an empty string for missing content', () => {
    expect(sanitizeArticle(null)).toBe('');
    expect(sanitizeArticle(undefined)).toBe('');
  });
});
