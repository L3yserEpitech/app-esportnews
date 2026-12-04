export const CANONICAL_ORIGIN = 'https://www.esportnews.fr';
const PRODUCTION_ALIAS = 'esportnews-app.vercel.app';

export type HostPolicy = 'canonical' | 'redirect' | 'noindex';

// The production alias on vercel.app served a full public copy of the site. It goes to the real
// domain; other vercel.app hosts (previews, per-deployment URLs) must keep working but stay out of the index.
export function hostPolicy(host: string | null | undefined): HostPolicy {
  const name = (host ?? '').toLowerCase().replace(/:\d+$/, '');
  if (name === PRODUCTION_ALIAS) return 'redirect';
  if (name.endsWith('.vercel.app')) return 'noindex';
  return 'canonical';
}
