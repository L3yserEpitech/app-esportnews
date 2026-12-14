import Link from 'next/link';
import { useTranslations } from 'next-intl';
import DynamicLogo from '../common/DynamicLogo';
import LiquipediaBadge from '../common/LiquipediaBadge';
import StoreBadges from '../common/StoreBadges';
import ConsentSettingsLink from '../common/ConsentSettingsLink';
import { GAMES } from '../../lib/gameRegistry';

export default function Footer() {
  const t = useTranslations();
  const year = new Date().getFullYear();

  return (
    <footer style={{ backgroundColor: 'var(--color-bg-primary)', borderColor: 'var(--color-border-primary)' }} className="border-t">
      <div className="container mx-auto px-6 py-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-10 lg:gap-8">
          {/* Logo et description */}
          <div className="space-y-4">
            <Link href="/" className="inline-block">
              <DynamicLogo
                width={180}
                height={60}
                className="h-12 w-auto"
              />
            </Link>
            <p style={{ color: 'var(--color-text-secondary)' }} className="text-sm leading-relaxed max-w-sm">
              {t('layout.footer.description')}
            </p>

            {/* Téléchargement de l'application */}
            <div className="space-y-3">
              <h4 style={{ color: 'var(--color-text-primary)' }} className="font-semibold text-base">
                {t('layout.footer.telecharger_app')}
              </h4>
              <StoreBadges />
            </div>
          </div>

          {/* Réseaux sociaux */}
          <div>
            <h4 style={{ color: 'var(--color-text-primary)' }} className="font-semibold mb-4 text-base">{t('layout.footer.suivez_nous')}</h4>
            <ul className="space-y-3 text-sm">
              <li>
                <a
                  href="https://www.instagram.com/esportnewsfr?igsh=MXU3emV0cjZ6ZG9tMg%3D%3D&utm_source=qr"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: 'var(--color-text-secondary)' }}
                  className="hover:text-[#F22E62] transition-colors duration-200 flex items-center gap-2"
                >
                  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
                  </svg>
                  Instagram
                </a>
              </li>
              <li>
                <a
                  href="https://x.com/esportnews_off?s=21&t=TUQ72qaoDYyvK9Drw0iIXg"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: 'var(--color-text-secondary)' }}
                  className="hover:text-[#F22E62] transition-colors duration-200 flex items-center gap-2"
                >
                  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                  </svg>
                  X (Twitter)
                </a>
              </li>
              <li>
                <a
                  href="https://www.linkedin.com/company/esportnews"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: 'var(--color-text-secondary)' }}
                  className="hover:text-[#F22E62] transition-colors duration-200 flex items-center gap-2"
                >
                  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/>
                  </svg>
                  LinkedIn
                </a>
              </li>
              <li>
                <a
                  href="https://www.tiktok.com/@esport_news?_r=1&_t=ZN-919p4b96KV5"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: 'var(--color-text-secondary)' }}
                  className="hover:text-[#F22E62] transition-colors duration-200 flex items-center gap-2"
                >
                  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/>
                  </svg>
                  TikTok
                </a>
              </li>
              <li>
                <a
                  href="https://www.facebook.com/share/1AVNMfAiZt/?mibextid=wwXIfr"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: 'var(--color-text-secondary)' }}
                  className="hover:text-[#F22E62] transition-colors duration-200 flex items-center gap-2"
                >
                  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                  </svg>
                  Facebook
                </a>
              </li>
            </ul>
          </div>

          {/* Navigation */}
          <div>
            <h4 style={{ color: 'var(--color-text-primary)' }} className="font-semibold mb-4 text-base">{t('layout.footer.navigation')}</h4>
            <ul className="space-y-3 text-sm">
              <li>
                <Link href="/" style={{ color: 'var(--color-text-secondary)' }} className="hover:text-[#F22E62] transition-colors duration-200">
                  {t('layout.navbar.accueil')}
                </Link>
              </li>
              <li>
                <Link href="/match" style={{ color: 'var(--color-text-secondary)' }} className="hover:text-[#F22E62] transition-colors duration-200">
                  {t('layout.footer.matchs_en_direct')}
                </Link>
              </li>
              <li>
                <Link href="/tournois" style={{ color: 'var(--color-text-secondary)' }} className="hover:text-[#F22E62] transition-colors duration-200">
                  {t('layout.navbar.tournois')}
                </Link>
              </li>
              <li>
                <Link href="/news" style={{ color: 'var(--color-text-secondary)' }} className="hover:text-[#F22E62] transition-colors duration-200">
                  {t('layout.navbar.actualites')}
                </Link>
              </li>
              <li>
                <Link href="/articles" style={{ color: 'var(--color-text-secondary)' }} className="hover:text-[#F22E62] transition-colors duration-200">
                  {t('layout.navbar.articles')}
                </Link>
              </li>
            </ul>
          </div>

          {/* Esport News */}
          <div>
            <h4 style={{ color: 'var(--color-text-primary)' }} className="font-semibold mb-4 text-base">Esport News</h4>
            <ul className="space-y-3 text-sm">
              <li>
                <Link href="/a-propos" style={{ color: 'var(--color-text-secondary)' }} className="hover:text-[#F22E62] transition-colors duration-200">
                  {t('layout.footer.a_propos')}
                </Link>
              </li>
              <li>
                <Link href="/contact" style={{ color: 'var(--color-text-secondary)' }} className="hover:text-[#F22E62] transition-colors duration-200">
                  {t('layout.footer.contact')}
                </Link>
              </li>
            </ul>
            <div className="mt-6">
              <h4 style={{ color: 'var(--color-text-primary)' }} className="font-semibold mb-4 text-base">{t('layout.footer.kit_media')}</h4>
              <a
                href="/kit-media.pdf"
                download="Kit_Media_ESPORT_NEWS.pdf"
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#F22E62] hover:bg-[#d92556] text-white text-sm font-medium rounded-lg transition-colors duration-200"
              >
                <svg
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                  />
                </svg>
                {t('layout.footer.telecharger_kit_media')}
              </a>
            </div>
          </div>

          {/* Informations légales */}
          <div>
            <div>
              <h4 style={{ color: 'var(--color-text-primary)' }} className="font-semibold mb-4 text-base">{t('layout.footer.informations_legales')}</h4>
              <ul className="space-y-3 text-sm">
                <li>
                  <Link href="/legal/mentions-legales" style={{ color: 'var(--color-text-secondary)' }} className="hover:text-[#F22E62] transition-colors duration-200">
                    {t('layout.footer.mentions_legales')}
                  </Link>
                </li>
                <li>
                  <Link href="/legal/politique-confidentialite" style={{ color: 'var(--color-text-secondary)' }} className="hover:text-[#F22E62] transition-colors duration-200">
                    {t('layout.footer.confidentialite')}
                  </Link>
                </li>
                <li>
                  <Link href="/legal/cgu" style={{ color: 'var(--color-text-secondary)' }} className="hover:text-[#F22E62] transition-colors duration-200">
                    {t('layout.footer.cgu')}
                  </Link>
                </li>
                <li>
                  <Link href="/legal/cgv" style={{ color: 'var(--color-text-secondary)' }} className="hover:text-[#F22E62] transition-colors duration-200">
                    {t('layout.footer.cgv')}
                  </Link>
                </li>
                <li>
                  <Link href="/legal/cookies" style={{ color: 'var(--color-text-secondary)' }} className="hover:text-[#F22E62] transition-colors duration-200">
                    {t('layout.footer.cookies')}
                  </Link>
                </li>
                <li>
                  <ConsentSettingsLink style={{ color: 'var(--color-text-secondary)' }} className="cursor-pointer text-left hover:text-[#F22E62] transition-colors duration-200">
                    {t('layout.footer.gerer_cookies')}
                  </ConsentSettingsLink>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Pages jeux : les seules pages de catégorie du site, sinon
            atteignables uniquement par le sélecteur de jeux. */}
        <nav aria-label={t('layout.footer.jeux')} style={{ borderColor: 'var(--color-border-primary)' }} className="border-t mt-12 pt-8">
          <h4 style={{ color: 'var(--color-text-primary)' }} className="font-semibold mb-4 text-base">{t('layout.footer.jeux')}</h4>
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {GAMES.map((game) => (
              <li key={game.slug}>
                <Link href={`/jeux/${game.acronym}`} style={{ color: 'var(--color-text-secondary)' }} className="hover:text-[#F22E62] transition-colors duration-200">
                  {game.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {/* Copyright */}
        <div style={{ borderColor: 'var(--color-border-primary)' }} className="border-t mt-8 pt-8 flex flex-col items-center gap-2">
          <LiquipediaBadge variant="text" />
          <p style={{ color: 'var(--color-text-muted)' }} className="text-sm text-center">
            &copy; {year} Esport News. {t('layout.footer.copyright')}
          </p>
        </div>
      </div>
    </footer>
  );
}
