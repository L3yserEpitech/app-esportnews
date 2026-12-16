// Page où renvoyer après connexion ou inscription : seulement un chemin interne
// (jamais "//autre-site" ni une URL complète), sinon l'accueil.
export function safeRedirect(value: string | null | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return '/';
  return value;
}

export function redirectFromLocation(): string {
  if (typeof window === 'undefined') return '/';
  return safeRedirect(new URLSearchParams(window.location.search).get('redirect'));
}

// Lien vers une autre page d'authentification en gardant la destination.
export function withRedirect(path: string): string {
  const target = redirectFromLocation();
  return target === '/' ? path : `${path}?redirect=${encodeURIComponent(target)}`;
}
