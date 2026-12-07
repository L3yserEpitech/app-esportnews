// Splits a sanitized article body around the embeds the page hydrates itself:
// tweets (react-tweet) and YouTube videos (click-to-play).

export type Segment = { type: 'html'; html: string } | { type: 'tweet'; id: string } | { type: 'youtube'; id: string };

export function parseSegments(html: string): Segment[] {
  if (!html || typeof html !== 'string') return [{ type: 'html', html: html ?? '' }];
  const pattern = /<div[^>]+(?:data-tweet-id="(\d{10,20})"|data-youtube-id="([\w-]{11})")[^>]*>(?:[\s\S]*?<\/div>)?/gi;
  const matches = [...html.matchAll(pattern)];

  if (matches.length === 0) return [{ type: 'html', html }];

  const segments: Segment[] = [];
  let lastIndex = 0;

  for (const match of matches) {
    const matchStart = match.index ?? 0;
    if (matchStart > lastIndex) {
      segments.push({ type: 'html', html: html.slice(lastIndex, matchStart) });
    }
    segments.push(match[1] ? { type: 'tweet', id: match[1] } : { type: 'youtube', id: match[2] });
    lastIndex = matchStart + match[0].length;
  }

  if (lastIndex < html.length) {
    segments.push({ type: 'html', html: html.slice(lastIndex) });
  }

  return segments;
}
