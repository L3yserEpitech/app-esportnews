'use client';

import { useState } from 'react';
import styles from './ArticleContent.module.css';

// A YouTube video that costs nothing until it is played: the page only loads
// the thumbnail, and the player (youtube-nocookie, no cookie before the click)
// replaces it on request. The link under it is in the server HTML for crawlers.
export default function YouTubeEmbed({ id }: { id: string }) {
  const [playing, setPlaying] = useState(false);

  return (
    <figure className={styles.youtube}>
      <div className={styles.youtubeFrame}>
        {playing ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`}
            title="Vidéo YouTube"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
          />
        ) : (
          <button type="button" className={styles.youtubePlay} onClick={() => setPlaying(true)} aria-label="Lire la vidéo YouTube">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" decoding="async" />
            <span className={styles.youtubeIcon} aria-hidden="true" />
          </button>
        )}
      </div>
      <figcaption>
        <a href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noopener noreferrer">
          Voir la vidéo sur YouTube
        </a>
      </figcaption>
    </figure>
  );
}
