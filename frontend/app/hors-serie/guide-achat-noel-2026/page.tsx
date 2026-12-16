import type { Metadata } from 'next';
import MagazineReader from './MagazineReader';
import { MAG } from './magazine';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.esportnews.fr';
const url = `${SITE_URL}${MAG.path}`;
const description =
  "Lisez en ligne le hors-série Esport News : le guide d'achat gaming et high-tech de Noël 2026, écrans, souris, claviers, casques et sièges, marque par marque.";

export const metadata: Metadata = {
  title: `${MAG.title} – Hors-série Noël 2026`,
  description,
  alternates: { canonical: url },
  openGraph: {
    url,
    type: 'website',
    siteName: 'Esport News',
    locale: 'fr_FR',
    title: `${MAG.title} – Hors-série Esport News`,
    description,
    images: [{ url: `${SITE_URL}${MAG.dir}/p01.webp`, width: 1241, height: 1595 }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${MAG.title} – Hors-série Esport News`,
    description,
    images: [`${SITE_URL}${MAG.dir}/p01.webp`],
  },
};

export default function HorsSerieNoelPage() {
  return (
    <div className="bg-[#060B13] pt-20">
      <h1 className="sr-only">
        {MAG.title}, {MAG.edition} d&apos;Esport News
      </h1>
      <MagazineReader />
    </div>
  );
}
