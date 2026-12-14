import { describe, expect, it } from 'vitest';
import { isTranslatablePath, translationTarget } from './contentTranslation';

describe('isTranslatablePath', () => {
  it('covers the editorial pages', () => {
    expect(isTranslatablePath('/?game=cs')).toBe(false);
    expect(isTranslatablePath('/news')).toBe(true);
    expect(isTranslatablePath('/articles')).toBe(true);
    expect(isTranslatablePath('/article/mon-slug/14-12-2026')).toBe(true);
  });
  it('leaves data pages alone', () => {
    expect(isTranslatablePath('/')).toBe(true);
    expect(isTranslatablePath('/match')).toBe(false);
    expect(isTranslatablePath('/valorant/match/x-1')).toBe(false);
    expect(isTranslatablePath('/auteurs/kenan')).toBe(false);
    expect(isTranslatablePath(null)).toBe(false);
  });
});

describe('translationTarget', () => {
  it('translates into every language but French', () => {
    expect(translationTarget('fr')).toBeNull();
    expect(translationTarget('ko')).toBe('ko');
    expect(translationTarget('en')).toBe('en');
  });
});
