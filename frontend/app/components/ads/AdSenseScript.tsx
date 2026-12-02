'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { loadAdSense } from '@/app/lib/adsenseLoader';
import { isAdSensePath } from '@/app/lib/adSpots';

// Loads AdSense once the page has hydrated (see lib/adsenseLoader.ts). The
// script also brings Google's consent message for EEA visitors. Not on the
// back-office, the sign-in pages nor the pages built from match data (see
// isAdSensePath): no AdSense ad there, and no reason to ask.
export default function AdSenseScript() {
  const pathname = usePathname();

  useEffect(() => {
    if (!isAdSensePath(pathname)) return;
    loadAdSense();
  }, [pathname]);

  return null;
}
