import { describe, expect, it } from 'vitest';
import { parseSegments } from './articleSegments';

describe('parseSegments', () => {
  it('leaves a body with no embed as one html block', () => {
    expect(parseSegments('<p>texte</p>')).toEqual([{ type: 'html', html: '<p>texte</p>' }]);
  });

  it('splits around a tweet and a YouTube video, in order', () => {
    const html =
      '<p>avant</p><div data-tweet-id="1234567890123" class="twitter-embed-placeholder"></div>' +
      '<p>milieu</p><div class="af-yt" data-youtube-id="dQw4w9WgXcQ"></div><p>après</p>';
    expect(parseSegments(html)).toEqual([
      { type: 'html', html: '<p>avant</p>' },
      { type: 'tweet', id: '1234567890123' },
      { type: 'html', html: '<p>milieu</p>' },
      { type: 'youtube', id: 'dQw4w9WgXcQ' },
      { type: 'html', html: '<p>après</p>' },
    ]);
  });

  it('finds the YouTube id whichever attribute comes first', () => {
    expect(parseSegments('<div data-youtube-id="dQw4w9WgXcQ" class="af-yt"></div>')).toEqual([{ type: 'youtube', id: 'dQw4w9WgXcQ' }]);
  });

  it('does not treat a malformed id as an embed', () => {
    expect(parseSegments('<div data-youtube-id="nope"></div>')).toEqual([{ type: 'html', html: '<div data-youtube-id="nope"></div>' }]);
  });
});
