import { describe, expect, it } from 'vitest';
import { splitArticleForAds } from './articleAdSlots';

const p = (words: number, mark = 'mot') => `<p>${Array(words).fill(mark).join(' ')}</p>`;
const h2 = '<h2>Titre</h2>';

describe('splitArticleForAds', () => {
  it('keeps a short article whole', () => {
    const html = p(60) + p(60) + p(60);
    expect(splitArticleForAds(html)).toEqual([html]);
  });

  it('cuts after the second paragraph', () => {
    const html = h2 + p(80) + p(80) + p(150);
    expect(splitArticleForAds(html)).toEqual([h2 + p(80) + p(80), p(150)]);
  });

  it('adds a second cut before a later heading on a long article', () => {
    const html = p(100) + p(100) + h2 + p(300) + h2 + p(200) + h2 + p(150);
    const parts = splitArticleForAds(html);
    expect(parts).toHaveLength(3);
    expect(parts[1]).toBe(h2 + p(300));
    expect(parts[2]).toBe(h2 + p(200) + h2 + p(150));
    expect(parts.join('')).toBe(html);
  });

  it('never cuts inside a wrapper, a list or an embed', () => {
    const wrapped = `<div>${p(200)}${p(200)}${p(200)}</div>`;
    expect(splitArticleForAds(wrapped)).toEqual([wrapped]);

    const html = `<ul><li>${p(50)}</li><li>${p(50)}</li></ul><div data-tweet-id="12345678901"></div>${p(80)}<br />${p(80)}${p(200)}`;
    const parts = splitArticleForAds(html);
    expect(parts).toHaveLength(2);
    expect(parts[1]).toBe(p(200));
  });

  it('does not put a block at the very end', () => {
    const html = p(200) + p(200) + p(20);
    expect(splitArticleForAds(html)).toEqual([html]);
  });
});
