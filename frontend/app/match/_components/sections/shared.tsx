// Shared helpers + props contract for modular match-detail sections.
// Extracted from MatchDetailPageClient so each section can be a focused unit.
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Shield } from 'lucide-react';
import { proxyImageUrl } from '../../../lib/imageProxy';
import { pickThemeLogo } from '../../../hooks/useIsDarkTheme';
import type { GameEntry } from '../../../lib/gameRegistry';
import type { PandaMatch } from '../../../types';

export interface MatchSectionProps {
  match: PandaMatch;
  game?: GameEntry;
  isLive: boolean;
  isDark: boolean;
}

export const parseGameWinner = (winner: unknown): { id: number | null; type: string } | null => {
  if (!winner) return null;
  if (typeof winner === 'object' && winner !== null && 'id' in winner) {
    return winner as { id: number | null; type: string };
  }
  if (typeof winner === 'string') {
    try { return JSON.parse(winner); } catch { return null; }
  }
  return null;
};

export const getRoleBadgeStyle = (role?: string | null): string => {
  if (!role) return '';
  const r = role.toLowerCase();
  if (r.includes('captain') || r.includes('igl')) return 'text-cyan-400 bg-cyan-500/10 border-cyan-500/25';
  if (r.includes('coach')) return 'text-amber-400 bg-amber-500/10 border-amber-500/25';
  if (r.includes('mid')) return 'text-blue-400 bg-blue-500/10 border-blue-500/25';
  if (r.includes('adc') || r.includes('bot')) return 'text-green-400 bg-green-500/10 border-green-500/25';
  if (r.includes('support') || r.includes('sup')) return 'text-yellow-400 bg-yellow-500/10 border-yellow-500/25';
  if (r.includes('top')) return 'text-red-400 bg-red-500/10 border-red-500/25';
  if (r.includes('jungl') || r.includes('jgl')) return 'text-purple-400 bg-purple-500/10 border-purple-500/25';
  if (r.includes('awp') || r.includes('sniper')) return 'text-orange-400 bg-orange-500/10 border-orange-500/25';
  return 'text-text-secondary bg-[var(--color-bg-tertiary)]/30 border-[var(--color-border-primary)]/40';
};

export const formatDate = (dateString: string, timeZone?: string): string =>
  new Date(dateString).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric', timeZone });

export const formatTime = (dateString: string, timeZone?: string): string =>
  new Date(dateString).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone });

export const formatDuration = (seconds: number): string => {
  const minutes = Math.floor(seconds / 60);
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    const remaining = minutes % 60;
    return `${hours}h${remaining > 0 ? `${remaining}m` : ''}`;
  }
  return `${minutes}m`;
};

type LogoTeam = { image_url?: string | null; dark_image_url?: string | null; name?: string | null } | null | undefined;

export const TeamLogo = ({ team, isDark, size = 'lg', highlight = false }: {
  team: LogoTeam;
  isDark: boolean;
  size?: 'sm' | 'md' | 'lg';
  highlight?: boolean;
}) => {
  const sizeClasses = {
    sm: 'w-7 h-7',
    md: 'w-12 h-12',
    lg: 'w-14 h-14 sm:w-18 sm:h-18 md:w-24 md:h-24',
  };
  const logo = pickThemeLogo(isDark, team?.image_url, team?.dark_image_url);
  return (
    <div className={`relative ${sizeClasses[size]} flex-shrink-0 group/logo`}>
      {highlight && <div className="absolute -inset-2 bg-[var(--color-accent)]/10 rounded-2xl blur-xl hidden sm:block" />}
      <div className={`relative ${sizeClasses[size]} rounded-xl bg-[var(--color-bg-primary)]/80 border ${
        highlight ? 'border-[var(--color-accent)]/30' : 'border-[var(--color-border-primary)]/40'
      } flex items-center justify-center overflow-hidden transition-all duration-300 group-hover/logo:border-[var(--color-accent)]/20`}>
        {logo ? (
          <img src={proxyImageUrl(logo)} alt={team?.name || ''} className="w-3/4 h-3/4 object-contain" loading="lazy" />
        ) : (
          <Shield className="w-1/3 h-1/3 text-text-muted/60" />
        )}
      </div>
    </div>
  );
};

// The icon is kept in the signature for the per-game sections; the title alone
// carries the heading, after the accent bar.
export const SectionHeader = ({ title, extra }: { icon?: LucideIcon; title: string; extra?: ReactNode }) => (
  <div className="flex items-center gap-2.5 mb-5">
    <div className="w-1 h-5 rounded-full bg-accent" />
    <h2 className="text-lg font-extrabold text-text-primary">{title}</h2>
    {extra && <div className="ml-auto">{extra}</div>}
  </div>
);

// Card surface shared by the match page blocks, in both themes.
export const CARD = 'rounded-xl border border-[var(--color-border-primary)] bg-[var(--color-bg-secondary)]';

// Logo that follows the theme, or a shield when the team has none.
export const ThemeLogo = ({ team, isDark, className = 'w-8 h-8', dim = false }: { team: LogoTeam; isDark: boolean; className?: string; dim?: boolean }) => {
  const logo = pickThemeLogo(isDark, team?.image_url, team?.dark_image_url);
  return logo ? (
    <img src={proxyImageUrl(logo)} alt={team?.name || ''} className={`${className} object-contain ${dim ? 'opacity-30 grayscale' : ''}`} loading="lazy" />
  ) : (
    <Shield className={`${className} p-1 text-text-muted/50`} aria-hidden />
  );
};
