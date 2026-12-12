'use client';

import { Advertisement } from '../../types';
import AdSpot from './AdSpot';
import AdSkeleton from '../ui/AdSkeleton';

interface AdColumnProps {
  ads: Advertisement[];
  isSubscribed?: boolean;
  isLoading?: boolean;
  className?: string;
  // Faux : la colonne reste à sa place quand on défile (pages /news et /articles).
  sticky?: boolean;
}

// sidebar-2 comes first: it is the AdSense block, and under a tall house banner
// it sat below the first screen.
const SPOTS = ['sidebar-2', 'sidebar-1', 'sidebar-3'] as const;

// Right column, desktop only: three placements, each one a custom banner or an
// AdSense unit (see AdSpot).
const AdColumn: React.FC<AdColumnProps> = ({ ads = [], isSubscribed = false, isLoading = false, className = '', sticky = true }) => {
  if (isSubscribed) return null;

  return (
    <aside className={`ad-column hidden lg:block w-[300px] flex-shrink-0 ${className}`} aria-label="Publicités">
      <div className={`${sticky ? 'sticky top-26 ' : ''}space-y-4`}>
        {isLoading
          ? SPOTS.map((id) => <AdSkeleton key={id} className="ad-skeleton w-full flex-shrink-0" />)
          : SPOTS.map((id) => <AdSpot key={id} id={id} legacyAds={ads} />)}
      </div>
    </aside>
  );
};

export default AdColumn;
