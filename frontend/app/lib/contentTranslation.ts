import type { Language } from '@/lib/preferences';

// Editorial pages only (on the home page, the live matches and tournaments carry
// data-no-translate): the articles are stored in French, the rest of the site
// (matches, tournaments, teams) is data and already speaks the visitor's language.
const TRANSLATABLE = [/^\/$/, /^\/news\/?$/, /^\/articles\/?$/, /^\/article\/[^/]+/];

export function isTranslatablePath(pathname: string | null | undefined): boolean {
  return !!pathname && TRANSLATABLE.some((re) => re.test(pathname));
}

// French is the language the articles are written in: nothing to translate.
export function translationTarget(locale: Language): string | null {
  return locale === 'fr' ? null : locale;
}

export const TRANSLATION_LANGUAGES = 'en,es,de,it,ko';

// Parts of the page that are already translated by next-intl or must stay as
// they are (team and tournament names, ads, form fields).
export const NO_TRANSLATE_SELECTOR = 'header, nav:not([aria-label="Fil d\'Ariane"]), footer, aside, select, #app-banner, ins.adsbygoogle, .ad-column, [data-no-translate]';
