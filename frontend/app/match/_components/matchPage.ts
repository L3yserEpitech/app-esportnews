// Pure helpers for the match page: game winners, overtime and penalty notes,
// team form and stream embeds. No React, tested in matchPage.test.ts.
import type { PandaGame, PandaMatch } from '../../types';

// 0 = home won the game, 1 = away, null = not played or tied.
export function gameWinnerSide(game: Pick<PandaGame, 'scores' | 'winner'>, homeId?: number | null, awayId?: number | null): 0 | 1 | null {
  const w = game.winner as unknown;
  const wid = w && typeof w === 'object' && 'id' in (w as object) ? (w as { id: number | null }).id : null;
  if (wid != null && homeId != null && wid === homeId) return 0;
  if (wid != null && awayId != null && wid === awayId) return 1;
  const s = game.scores;
  if (s && s.length === 2 && s[0] !== s[1]) return s[0] > s[1] ? 0 : 1;
  return null;
}

// "+0:27" for a Rocket League overtime, null otherwise.
export function overtimeLength(extradata?: Record<string, unknown>): string | null {
  if (!extradata) return null;
  const ot = extradata.ot;
  const isOT = ot === true || ot === 'true' || ot === 't';
  if (!isOT) return null;
  return typeof extradata.otlength === 'string' ? extradata.otlength : '';
}

// EA FC penalty shoot-out, stored as {"1": home, "2": away}.
export function penaltyScores(extradata?: Record<string, unknown>): [number, number] | null {
  const raw = extradata?.penaltyscores;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const h = Number(o['1']);
  const a = Number(o['2']);
  return Number.isFinite(h) && Number.isFinite(a) ? [h, a] : null;
}

// A map name worth showing: EA FC fills `map` with "Game N".
export function gameMapLabel(map?: string | null): string | null {
  if (!map) return null;
  if (/^game\s*\d+$/i.test(map.trim())) return null;
  return map.trim();
}

export interface FormEntry {
  key: string;
  won: boolean;
  score: [number, number];
  opponents: Array<{ name: string; image_url?: string | null; dark_image_url?: string | null }>;
  begin_at: string | null;
}

// The team's last finished matches before this one, most recent first.
export function teamForm(recent: PandaMatch[], teamName: string, currentMatch2id?: string | null, limit = 3): FormEntry[] {
  const current = (currentMatch2id || '').toLowerCase();
  const out: FormEntry[] = [];
  for (const m of recent) {
    if (out.length >= limit) break;
    if (m.status && m.status !== 'finished') continue;
    const slug = (m.slug || '').toLowerCase();
    const m2 = (m.match2id || '').toLowerCase();
    if (current && (m2 === current || slug.endsWith('_' + current))) continue;
    const ops = (m.opponents || []).map((o) => o.opponent).filter(Boolean);
    if (ops.length !== 2) continue;
    const me = ops.findIndex((o) => o!.name === teamName);
    if (me < 0) continue;
    const s0 = m.results?.find((r) => r.team_id === ops[0]!.id)?.score;
    const s1 = m.results?.find((r) => r.team_id === ops[1]!.id)?.score;
    if (s0 == null || s1 == null) continue;
    const won = m.winner_id != null ? m.winner_id === ops[me]!.id : (me === 0 ? s0 > s1 : s1 > s0);
    out.push({
      key: m.slug || m.match2id || `${m.id}-${m.begin_at}`,
      won,
      score: [s0, s1],
      opponents: ops.map((o) => ({ name: o!.name, image_url: o!.image_url, dark_image_url: (o as { dark_image_url?: string | null }).dark_image_url })),
      begin_at: m.begin_at || null,
    });
  }
  return out;
}

export type StreamEmbed = { kind: 'twitch' | 'youtube'; src: string };

// Twitch refuses to play unless `parent` names the page's host, so the host is
// passed in once the page runs in the browser.
export function twitchChannelEmbed(url: string, host: string): StreamEmbed | null {
  const m = url.match(/twitch\.tv\/([^/?#]+)/i);
  const channel = m && m[1] !== 'videos' ? m[1] : '';
  if (!channel || !host) return null;
  return { kind: 'twitch', src: `https://player.twitch.tv/?channel=${encodeURIComponent(channel)}&parent=${encodeURIComponent(host)}` };
}

// A replay of the match itself: a Twitch video or a YouTube video.
export function vodEmbed(url: string | null | undefined, host: string): StreamEmbed | null {
  if (!url || !host) return null;
  const tw = url.match(/twitch\.tv\/videos\/(\d+)/i);
  if (tw) {
    const t = url.match(/[?&]t=([0-9hms]+)/i);
    return { kind: 'twitch', src: `https://player.twitch.tv/?video=v${tw[1]}&parent=${encodeURIComponent(host)}${t ? `&time=${t[1]}` : ''}&autoplay=false` };
  }
  const yt = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/live\/)([\w-]{6,})/i);
  if (yt) {
    const t = url.match(/[?&]t=(\d+)/);
    return { kind: 'youtube', src: `https://www.youtube.com/embed/${yt[1]}${t ? `?start=${t[1]}` : ''}` };
  }
  return null;
}
