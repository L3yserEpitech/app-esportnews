'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { getLanguagePreference } from '@/lib/preferences';
import { NO_TRANSLATE_SELECTOR, TRANSLATION_LANGUAGES, isTranslatablePath, translationTarget } from '@/app/lib/contentTranslation';

type GoogleTranslateWindow = Window & {
  google?: { translate?: { TranslateElement: new (options: object, id: string) => unknown } };
  googleTranslateElementInit?: () => void;
};

const CONTAINER_ID = 'content-translator';
const SCRIPT_ID = 'content-translator-script';

let ready: Promise<void> | null = null;

// Google's widget rewrites text nodes under React's feet: a later re-render then
// fails on removeChild/insertBefore. These two guards are the usual workaround.
function guardAgainstTranslatedNodes() {
  const proto = Node.prototype as Node & { __translateGuard?: boolean };
  if (proto.__translateGuard) return;
  proto.__translateGuard = true;
  const removeChild = proto.removeChild;
  proto.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child.parentNode !== this) return child;
    return removeChild.call(this, child) as T;
  };
  const insertBefore = proto.insertBefore;
  proto.insertBefore = function <T extends Node>(this: Node, node: T, ref: Node | null): T {
    if (ref && ref.parentNode !== this) return node;
    return insertBefore.call(this, node, ref) as T;
  };
}

function loadWidget(): Promise<void> {
  if (ready) return ready;
  ready = new Promise<void>((resolve, reject) => {
    const w = window as GoogleTranslateWindow;
    guardAgainstTranslatedNodes();
    const container = document.createElement('div');
    container.id = CONTAINER_ID;
    container.setAttribute('translate', 'no');
    container.className = 'notranslate';
    container.style.display = 'none';
    document.body.appendChild(container);
    w.googleTranslateElementInit = () => {
      const T = w.google?.translate?.TranslateElement;
      if (!T) return reject(new Error('translate widget missing'));
      new T({ pageLanguage: 'fr', includedLanguages: TRANSLATION_LANGUAGES, autoDisplay: false }, CONTAINER_ID);
      resolve();
    };
    const script = document.createElement('script');
    script.id = SCRIPT_ID;
    script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
    script.async = true;
    script.onerror = () => reject(new Error('translate script blocked'));
    document.body.appendChild(script);
  }).catch((err) => {
    ready = null;
    throw err;
  });
  return ready;
}

function markUntranslatable() {
  document.querySelectorAll(NO_TRANSLATE_SELECTOR).forEach((el) => {
    el.setAttribute('translate', 'no');
    el.classList.add('notranslate');
  });
}

function setLanguage(lang: string) {
  const combo = document.querySelector<HTMLSelectElement>('select.goog-te-combo');
  if (!combo || combo.value === lang) return false;
  combo.value = lang;
  combo.dispatchEvent(new Event('change'));
  return true;
}

// Translates the editorial pages (articles are written in French) when the
// visitor picked another language. Nothing loads for French visitors or
// crawlers, so what search engines index is unchanged.
export default function ContentTranslator() {
  const pathname = usePathname();

  useEffect(() => {
    const target = translationTarget(getLanguagePreference());
    const active = !!target && isTranslatablePath(pathname);
    if (!active && !ready) return;
    let cancelled = false;
    let tries = 0;

    const apply = () => {
      if (cancelled) return;
      if (active) {
        markUntranslatable();
        if (!setLanguage(target)) {
          // The combo shows up a moment after the script runs.
          if (!document.querySelector('select.goog-te-combo') && tries++ < 40) window.setTimeout(apply, 250);
        }
      } else {
        setLanguage('');
      }
    };

    if (active) loadWidget().then(apply).catch(() => {});
    else apply();

    return () => {
      cancelled = true;
    };
  }, [pathname]);

  return null;
}
