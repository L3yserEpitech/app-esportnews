'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Tv, ExternalLink } from 'lucide-react';
import { SectionHeader, type MatchSectionProps } from './shared';
import { useHydrated } from '../../../hooks/useHydrated';
import { twitchChannelEmbed, vodEmbed, type StreamEmbed } from '../matchPage';

const platformOf = (url: string) => (url.includes('twitch') ? 'Twitch' : url.includes('youtube') ? 'YouTube' : url.split('/')[2] || url);

const youtubeEmbed = (url: string): StreamEmbed | null => {
  const m = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/live\/)([^&/?]+)/);
  return m ? { kind: 'youtube', src: `https://www.youtube.com/embed/${m[1]}` } : null;
};

export default function StreamPlayer({ match, isLive }: MatchSectionProps) {
  const t = useTranslations('pages_detail.match_detail');
  const hydrated = useHydrated();
  const [selectedIdx, setSelectedIdx] = useState(0);
  const host = hydrated ? window.location.hostname : '';
  const isFinished = match.status === 'finished';

  const streams = [...(match.streams_list || [])]
    .filter((s) => s.raw_url && (!s.raw_url.includes('twitch') || /twitch\.tv\/[^/?#]+/.test(s.raw_url)))
    .sort((a, b) => Number(!!b.official) - Number(!!a.official) || Number(!!b.main) - Number(!!a.main));
  // Liquipedia often lists the same channel twice (official and main).
  const unique = streams.filter((s, i) => streams.findIndex((o) => o.raw_url === s.raw_url && o.language === s.language) === i);

  const replay = isFinished ? vodEmbed(match.vod, host) : null;
  if (!replay && unique.length === 0 && !(isFinished && match.vod)) return null;

  const selected = unique[Math.min(selectedIdx, Math.max(unique.length - 1, 0))];
  const embed: StreamEmbed | null = replay
    ?? (selected ? (selected.raw_url.includes('twitch') ? twitchChannelEmbed(selected.raw_url, host) : youtubeEmbed(selected.raw_url)) : null);
  // No player for this source (another site, or a replay we cannot embed): a link.
  const linkUrl = hydrated && !embed ? ((isFinished && match.vod) || selected?.raw_url || null) : null;
  const note = replay ? t('stream_vod_note') : isFinished ? t('stream_channel_note') : null;

  return (
    <section>
      <SectionHeader
        icon={Tv}
        title={t('section_watch')}
        extra={isLive ? (
          <span className="flex items-center gap-1.5 text-xs font-bold text-[var(--color-status-live)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-status-live)] animate-pulse" />
            {t('stream_live_now')}
          </span>
        ) : undefined}
      />

      {(embed || !hydrated) && (
        <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-[var(--color-border-primary)] bg-black">
          {embed && (
            <iframe
              key={embed.src}
              src={embed.src}
              title={t('section_watch')}
              allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
              allowFullScreen
              className="absolute inset-0 h-full w-full border-0"
            />
          )}
        </div>
      )}

      {note && <p className="mt-2.5 text-sm text-text-secondary">{note}</p>}

      {!replay && unique.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {unique.map((s, idx) => (
            <button
              key={`${s.raw_url}-${s.language}-${idx}`}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                idx === selectedIdx
                  ? 'border-accent bg-accent/10 text-accent'
                  : 'border-[var(--color-border-primary)] bg-[var(--color-bg-secondary)] text-text-secondary hover:text-text-primary'
              }`}
            >
              {platformOf(s.raw_url)}{s.language ? ` ${s.language.toUpperCase()}` : ''}
            </button>
          ))}
        </div>
      )}

      {linkUrl && (
        <a
          href={linkUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-bold text-white hover:opacity-90"
        >
          <ExternalLink className="h-4 w-4" />
          {t('stream_link_text')} {platformOf(linkUrl)}
        </a>
      )}
    </section>
  );
}
