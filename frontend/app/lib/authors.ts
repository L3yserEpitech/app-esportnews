// Bylines are free text typed in the back-office, so one journalist shows up
// under several spellings ("Samuel C" / "Samuel Cohen", trailing spaces,
// "EL" vs "El"). This registry is the single place that maps every spelling
// to one full name and one author page. Names come from the real bylines in
// production; nothing here is invented, and an author missing from the list
// is still displayed (trimmed) — just without a page.

export interface Author {
  slug: string;
  name: string;
  // Every raw byline value that designates this person. Display matching
  // ignores case, whitespace and accents; the backend `?author=` filter only
  // ignores case and whitespace, so an accented spelling present in the table
  // must be listed here verbatim.
  aliases: string[];
  // Only written when the person (or the editorial team) has supplied it.
  jobTitle?: string;
  bio?: string;
  linkedin?: string;
}

export const AUTHORS: Author[] = [
  {
    slug: 'samuel-cohen',
    name: 'Samuel Cohen',
    aliases: ['Samuel C'],
    jobTitle: 'Directeur du pôle numérique',
    bio: "Samuel Cohen a cofondé la marque Esport News aux côtés de Kenan Altarac et dirige son pôle numérique. De profil commercial, il découvre l'univers de l'édition lors d'un stage au sein d'une maison d'édition, celle de la régie officielle du groupe Lafont Presse, et en garde un véritable coup de cœur pour ce métier. Il aime aussi écrire et signe des articles sur le site. Rocket League reste son jeu de cœur, mais sa veille s'étend à CS2, Valorant, League of Legends et Call of Duty.",
    linkedin: 'https://www.linkedin.com/in/samuel-cohen-967347268/',
  },
  {
    slug: 'kenan-altarac',
    name: 'Kenan Altarac',
    aliases: [],
    jobTitle: 'Directeur de la publication et de la rédaction',
    bio: "Cofondateur de la marque Esport News avec Samuel Cohen, Kenan Altarac en dirige la publication et la rédaction. Au profil plutôt financier, il nourrit une vraie passion pour l'écriture et pour l'édition dans les médias, un univers qu'il suit de près, sa famille ayant évolué dans ce milieu. Il fixe la ligne éditoriale d'un média qui se lit dans l'application, sur le site et dans le magazine, et répond de ce qui est publié. Son cœur penche pour Valorant, sans l'empêcher de suivre Call of Duty, Fortnite, League of Legends et Rocket League.",
    linkedin: 'https://www.linkedin.com/in/kenanaltarac/',
  },
  { slug: 'nathan-guillemant', name: 'Nathan Guillemant', aliases: [] },
  { slug: 'mickael-lemoult', name: 'Mickael Lemoult', aliases: [] },
  { slug: 'alexandre-foumangoye', name: 'Alexandre Foumangoye', aliases: [] },
  { slug: 'guillaume-vial', name: 'Guillaume Vial', aliases: [] },
  { slug: 'haykel-el-abed', name: 'Haykel El Abed', aliases: [] },
  { slug: 'jawed-aichouche', name: 'Jawed Aichouche', aliases: [] },
  { slug: 'sami-zeroual', name: 'Sami Zeroual', aliases: [] },
  { slug: 'thomas-noel', name: 'Thomas Noël', aliases: [] },
  { slug: 'kenan-paris', name: 'Kenan Paris', aliases: [] },
  {
    slug: 'shawn-altarac',
    name: 'Shawn Altarac',
    aliases: ['Shawn A'],
    jobTitle: 'Directeur des relations médias et partenariats',
    bio: "Shawn Altarac dirige les relations médias et partenariats d'Esport News. Après des études en marketing, il a passé plus de cinq ans dans les médias, au sein de la régie officielle du groupe Lafont Presse, avec une spécialité dans le tourisme d'affaires et l'économie. Il est l'interlocuteur des marques, des organisateurs et des médias qui souhaitent travailler avec la rédaction. League of Legends est sa première passion ; il suit aussi de près Call of Duty, Valorant et Rocket League.",
    linkedin: 'https://www.linkedin.com/in/shawn-altarac-35a035205',
  },
];

export function normalizeByline(raw: string | null | undefined): string {
  return (raw || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const BY_ALIAS = new Map<string, Author>();
for (const author of AUTHORS) {
  BY_ALIAS.set(normalizeByline(author.name), author);
  for (const alias of author.aliases) BY_ALIAS.set(normalizeByline(alias), author);
}

export function findAuthor(raw: string | null | undefined): Author | null {
  return BY_ALIAS.get(normalizeByline(raw)) || null;
}

export function findAuthorBySlug(slug: string): Author | null {
  return AUTHORS.find((a) => a.slug === slug) || null;
}

// Display name for a byline: the registry's full name when known, otherwise
// the raw value cleaned of stray whitespace.
export function authorDisplayName(raw: string | null | undefined): string {
  const author = findAuthor(raw);
  if (author) return author.name;
  return (raw || '').replace(/\s+/g, ' ').trim();
}

export function authorHref(author: Author): string {
  return `/auteurs/${author.slug}`;
}

// Every spelling the backend must match for this author (`?author=` filter).
export function authorQueryValue(author: Author): string {
  return [author.name, ...author.aliases].join(',');
}
