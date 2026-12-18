'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/app/contexts/AuthContext';
import { ApiError } from '@/app/services/authService';

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';
const APPLE_SERVICES_ID = process.env.NEXT_PUBLIC_APPLE_SERVICES_ID || '';
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.esportnews.fr';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    google?: any;
    AppleID?: any;
  }
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded) resolve();
      else existing.addEventListener('load', () => resolve(), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => {
      script.dataset.loaded = '1';
      resolve();
    };
    script.onerror = () => reject(new Error(`script ${src}`));
    document.head.appendChild(script);
  });
}

interface Props {
  onSignedIn: () => void;
  onError: (message: string) => void;
}

/**
 * « Continuer avec Google » (bouton officiel Google Identity Services) et
 * « Continuer avec Apple » (Sign in with Apple JS, en fenêtre). Rien ne
 * s'affiche tant que les identifiants ne sont pas configurés.
 */
export default function SocialSignIn({ onSignedIn, onError }: Props) {
  const t = useTranslations();
  const { socialLogin } = useAuth();
  const googleRef = useRef<HTMLDivElement>(null);
  const [appleReady, setAppleReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const callbacks = useRef({ onSignedIn, onError });
  callbacks.current = { onSignedIn, onError };

  const complete = async (data: Parameters<typeof socialLogin>[0]) => {
    setBusy(true);
    callbacks.current.onError('');
    try {
      await socialLogin(data);
      callbacks.current.onSignedIn();
    } catch (err) {
      console.error(`${data.provider} sign-in error:`, err);
      callbacks.current.onError(
        err instanceof ApiError && err.status === 400 ? t('pages.login.social_email') : t('pages.login.social_erreur'),
      );
    } finally {
      setBusy(false);
    }
  };
  const completeRef = useRef(complete);
  completeRef.current = complete;

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    let cancelled = false;
    loadScript('https://accounts.google.com/gsi/client')
      .then(() => {
        if (cancelled || !window.google || !googleRef.current) return;
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (response: { credential?: string }) => {
            if (response.credential) void completeRef.current({ provider: 'google', id_token: response.credential });
          },
          ux_mode: 'popup',
        });
        const width = Math.min(googleRef.current.offsetWidth || 400, 400);
        window.google.accounts.id.renderButton(googleRef.current, {
          type: 'standard',
          theme: 'filled_black',
          size: 'large',
          text: 'continue_with',
          shape: 'pill',
          logo_alignment: 'center',
          width,
          locale: document.documentElement.lang || 'fr',
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!APPLE_SERVICES_ID) return;
    let cancelled = false;
    loadScript('https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/fr_FR/appleid.auth.js')
      .then(() => {
        if (cancelled || !window.AppleID) return;
        window.AppleID.auth.init({
          clientId: APPLE_SERVICES_ID,
          scope: 'name email',
          redirectURI: `${SITE_URL}/auth/login`,
          usePopup: true,
        });
        setAppleReady(true);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const signInWithApple = async () => {
    if (!window.AppleID || busy) return;
    try {
      const result = await window.AppleID.auth.signIn();
      const idToken = result?.authorization?.id_token;
      if (!idToken) return;
      const name = [result?.user?.name?.firstName, result?.user?.name?.lastName].filter(Boolean).join(' ');
      await complete({
        provider: 'apple',
        id_token: idToken,
        authorization_code: result?.authorization?.code,
        name: name || undefined,
      });
    } catch (err: any) {
      // Fenêtre fermée par l'utilisateur : rien à signaler.
      if (err?.error === 'popup_closed_by_user' || err?.error === 'user_cancelled_authorize') return;
      console.error('apple sign-in error:', err);
      onError(t('pages.login.social_erreur'));
    }
  };

  if (!GOOGLE_CLIENT_ID && !APPLE_SERVICES_ID) return null;

  return (
    <div className={`space-y-3 ${busy ? 'pointer-events-none opacity-60' : ''}`}>
      {APPLE_SERVICES_ID && (
        <button
          type="button"
          onClick={signInWithApple}
          disabled={!appleReady || busy}
          className="w-full h-[44px] flex items-center justify-center gap-2 rounded-full bg-white text-black font-medium hover:bg-white/90 transition-colors disabled:opacity-50"
        >
          <svg width="16" height="19" viewBox="0 0 814 1000" aria-hidden="true">
            <path
              fill="currentColor"
              d="M788 341c-6 4-108 62-108 190 0 148 130 200 134 202-1 3-21 72-69 142-43 62-88 123-156 123s-86-40-164-40c-77 0-104 41-167 41s-106-57-156-128C44 788 0 667 0 551c0-185 121-283 239-283 63 0 116 41 155 41 38 0 97-44 168-44 27 0 124 3 188 76zM555 161c30-35 51-84 51-133 0-7-1-14-2-19-48 2-105 32-139 72-27 31-52 80-52 130 0 7 1 15 2 17 3 1 8 1 13 1 43 0 97-29 127-68z"
            />
          </svg>
          <span>{t('pages.login.continuer_apple')}</span>
        </button>
      )}
      {GOOGLE_CLIENT_ID && <div ref={googleRef} className="w-full flex justify-center min-h-[44px]" />}
    </div>
  );
}
