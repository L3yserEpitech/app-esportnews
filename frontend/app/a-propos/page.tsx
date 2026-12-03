import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'À propos | Esport News',
  description:
    "Esport News est un média esport en français : matchs en direct, tournois, actualités et magazine, sur le site et l'application mobile.",
  alternates: { canonical: '/a-propos' },
};

export default function AProposPage() {
  return (
    <div className="min-h-screen bg-[#060B13] pt-20">
      <div className="container mx-auto px-6 py-12 max-w-4xl">
        <h1 className="text-4xl font-bold text-white mb-8">À propos d'Esport News</h1>

        <div className="space-y-8 text-gray-300 leading-relaxed">
          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">Un média esport en français</h2>
            <p>
              Esport News suit l'actualité de l'esport en français : les matchs en direct, les tournois, les
              équipes et les joueurs, ainsi que des actualités et des articles de fond. Le média existe sous
              trois formes : ce site, une application mobile et un magazine.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">Ce que tu trouves sur le site</h2>
            <ul className="list-disc pl-6 space-y-2">
              <li>Les <Link href="/match" className="text-[#F22E62] hover:underline">matchs</Link> en direct, à venir et terminés, pour dix jeux.</li>
              <li>Les <Link href="/tournois" className="text-[#F22E62] hover:underline">tournois</Link>, avec leurs tableaux, leurs équipes et leurs résultats.</li>
              <li>Les <Link href="/news" className="text-[#F22E62] hover:underline">actualités</Link> et les <Link href="/articles" className="text-[#F22E62] hover:underline">articles</Link> de la rédaction.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">La rédaction</h2>
            <p>
              Kenan Altarac est directeur de la publication et de la rédaction, Samuel Cohen est directeur du
              pôle numérique. Chaque article est signé par son auteur et relu avant publication : tu retrouves
              les auteurs sur la page <Link href="/auteurs" className="text-[#F22E62] hover:underline">auteurs</Link>.
            </p>
            <p className="mt-4">
              Nous citons nos sources (équipes, organisateurs, communiqués officiels) et nous disons quand une
              information n'est pas confirmée. Une erreur ? Écris à{' '}
              <a href="mailto:contact@esportnews.fr" className="text-[#F22E62] hover:underline">contact@esportnews.fr</a> :
              nous corrigeons et nous l'indiquons dans l'article.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">Intelligence artificielle</h2>
            <p>
              Nos journalistes peuvent s'aider d'outils d'intelligence artificielle pour la recherche, la mise en
              forme ou la traduction. Chaque article est vérifié, relu et signé par un membre de la rédaction, qui
              en reste responsable. Les données de matchs et de tournois sont mises à jour automatiquement à
              partir de Liquipedia.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">Nos sources de données</h2>
            <p>
              Les données de matchs, de tournois, d'équipes et de joueurs viennent de Liquipedia. Elles sont
              mises à jour automatiquement et peuvent comporter un léger délai.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">Qui édite Esport News</h2>
            <p>
              Esport News est édité par la société ESPORT NEWS (SAS), dont le siège est au 15 Rue d'Estienne
              d'Orves, 94220 Charenton-le-Pont. Les informations complètes figurent dans les{' '}
              <Link href="/legal/mentions-legales" className="text-[#F22E62] hover:underline">mentions légales</Link>.
            </p>
            <p className="mt-4">
              Le magazine Esport News est édité par{' '}
              <a href="https://parnasse-edition.com/" target="_blank" rel="noopener noreferrer" className="text-[#F22E62] hover:underline">Parnasse Édition</a>.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">Nous écrire</h2>
            <p>
              Une question, une correction, une proposition de partenariat : rends-toi sur la page{' '}
              <Link href="/contact" className="text-[#F22E62] hover:underline">contact</Link>.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
