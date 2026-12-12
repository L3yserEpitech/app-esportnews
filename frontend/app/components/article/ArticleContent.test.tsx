// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import ArticleContent from './ArticleContent';

// The real stylesheet goes through the Tailwind PostCSS plugin, which vitest cannot load.
vi.mock('./ArticleContent.module.css', () => ({ default: {} }));
vi.mock('../ads/AdSpot', () => ({ default: ({ id }: { id: string }) => <div data-ad-spot={id} /> }));
vi.mock('react-tweet', () => ({ Tweet: () => <span data-tweet /> }));

afterEach(cleanup);

const p = (words: number) => `<p>${Array(words).fill('mot').join(' ')}</p>`;
const order = (container: HTMLElement) =>
  [...container.querySelectorAll('[data-ad-spot], h2, [data-tweet]')].map(
    (el) => el.getAttribute('data-ad-spot') ?? (el.hasAttribute('data-tweet') ? 'tweet' : 'h2'),
  );

describe('ArticleContent ad blocks', () => {
  it('places both blocks around the embeds without losing text', () => {
    const tweet = '<div data-tweet-id="12345678901234567"></div>';
    const html = p(100) + p(100) + tweet + '<h2>a</h2>' + p(300) + '<h2>b</h2>' + p(200);
    const { container } = render(<ArticleContent content={html} />);
    expect(order(container)).toEqual(['article-in-1', 'tweet', 'h2', 'article-in-2', 'h2']);
    expect(container.querySelectorAll('p')).toHaveLength(4);
  });

  it('has no block in a short article', () => {
    const { container } = render(<ArticleContent content={p(50) + p(50) + p(50)} />);
    expect(order(container)).toEqual([]);
  });
});
