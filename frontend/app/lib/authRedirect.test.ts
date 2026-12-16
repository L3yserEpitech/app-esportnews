import { describe, expect, it } from 'vitest';
import { safeRedirect } from './authRedirect';

describe('safeRedirect', () => {
  it('garde un chemin interne', () => {
    expect(safeRedirect('/hors-serie/guide-achat-noel-2026')).toBe('/hors-serie/guide-achat-noel-2026');
  });
  it("refuse tout ce qui sort du site", () => {
    expect(safeRedirect('https://evil.example')).toBe('/');
    expect(safeRedirect('//evil.example')).toBe('/');
    expect(safeRedirect('/\\evil.example')).toBe('/');
    expect(safeRedirect(null)).toBe('/');
    expect(safeRedirect('')).toBe('/');
  });
});
