import { describe, it, expect } from 'vitest';
import { buildExternalLinks } from './externalLinks';

describe('buildExternalLinks', () => {
  it('maps known providers to labels and keeps order', () => {
    const out = buildExternalLinks({ dotabuff: 'https://d', stratz: 'https://s', unknownx: 'https://u' });
    expect(out.map(l => l.label)).toEqual(['Dotabuff', 'STRATZ', 'unknownx']);
    expect(out[0].url).toBe('https://d');
  });
  it('labels Rocket League sources and drops head-to-head pages', () => {
    const out = buildExternalLinks({ ballchasing: 'https://b', blasttv: 'https://t', headtohead: 'https://l', headtohead_lh: 'https://l2' });
    expect(out.map(l => l.label)).toEqual(['Ballchasing', 'BLAST.tv']);
  });
  it('returns [] for empty/undefined', () => {
    expect(buildExternalLinks(undefined)).toEqual([]);
    expect(buildExternalLinks({})).toEqual([]);
  });
});
