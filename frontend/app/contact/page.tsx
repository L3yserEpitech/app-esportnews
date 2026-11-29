import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Contact | Esport News',
  description: 'Contacter la rédaction et l\'équipe d\'Esport News.',
  alternates: { canonical: '/contact' },
};

export default function ContactPage() {
  return (
    <div className="min-h-screen bg-[#060B13] pt-20">
      <div className="container mx-auto px-6 py-12 max-w-4xl">
        <h1 className="text-4xl font-bold text-white mb-8">Contacter Esport News</h1>

        <div className="space-y-8 text-gray-300 leading-relaxed">
          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">Par e-mail</h2>
            <div className="bg-[#091626] border border-[#182859]/30 rounded-lg p-6 space-y-2">
              <p>
                <strong className="text-white">Rédaction, partenariats, questions :</strong>{' '}
                <a href="mailto:contact@esportnews.fr" className="text-[#F22E62] hover:underline">contact@esportnews.fr</a>
              </p>
            </div>
            <p className="mt-4">
              Pour signaler une erreur dans un article, indique le lien de la page concernée dans ton message.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">Par courrier</h2>
            <div className="bg-[#091626] border border-[#182859]/30 rounded-lg p-6 space-y-1">
              <p>ESPORT NEWS</p>
              <p>15 Rue d'Estienne d'Orves</p>
              <p>94220 Charenton-le-Pont, France</p>
            </div>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-white mb-4">Sur les réseaux</h2>
            <p>
              Tu peux aussi nous suivre sur Instagram, X, LinkedIn, TikTok et Facebook : les liens sont en bas de
              chaque page. Pour en savoir plus sur le média, lis la page{' '}
              <Link href="/a-propos" className="text-[#F22E62] hover:underline">à propos</Link>.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
