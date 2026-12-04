import { describe, it, expect } from 'vitest';
import { hostPolicy } from './canonicalHost';

describe('hostPolicy', () => {
  it('redirects the production alias on vercel.app to the real domain', () => {
    expect(hostPolicy('esportnews-app.vercel.app')).toBe('redirect');
    expect(hostPolicy('ESPORTNEWS-APP.vercel.app:443')).toBe('redirect');
  });

  it('keeps previews and deployment URLs working but out of the index', () => {
    expect(hostPolicy('esportnews-app-git-feat-x-esport-news.vercel.app')).toBe('noindex');
    expect(hostPolicy('esportnews-app-abc123-esport-news.vercel.app')).toBe('noindex');
  });

  it('leaves the real domain and local development alone', () => {
    expect(hostPolicy('www.esportnews.fr')).toBe('canonical');
    expect(hostPolicy('esportnews.fr')).toBe('canonical');
    expect(hostPolicy('localhost:3000')).toBe('canonical');
    expect(hostPolicy(null)).toBe('canonical');
  });
});
