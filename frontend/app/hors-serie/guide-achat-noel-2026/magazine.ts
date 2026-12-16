export const MAG = {
  slug: 'guide-achat-noel-2026',
  path: '/hors-serie/guide-achat-noel-2026',
  title: "Guide d'achat Gaming & High-Tech",
  edition: 'Hors-série Noël 2026',
  pages: 68,
  // Format de la page du PDF (595 × 765 pt).
  ratio: 765.354 / 595.276,
  dir: '/hors-serie/guide-achat-noel-2026',
  cover: '/hors-serie/guide-achat-noel-2026/cover-small.webp',
  seenKey: 'esn_hs_noel26_seen',
  fromTagKey: 'esn_hs_noel26_from_tag',
  // Commande de la version papier (boutique Parnasse Edition).
  paperUrl: 'https://parnasse-edition.com/esport-news/',
};

export const pageSrc = (n: number) => `${MAG.dir}/p${String(n).padStart(2, '0')}.webp`;
