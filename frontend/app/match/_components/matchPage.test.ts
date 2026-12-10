import { describe, expect, it } from 'vitest';
import { gameMapLabel, gameWinnerSide, overtimeLength, penaltyScores, teamForm, twitchChannelEmbed, vodEmbed } from './matchPage';
import type { PandaMatch } from '../../types';

describe('gameWinnerSide', () => {
  it('uses the winner id, then the scores', () => {
    expect(gameWinnerSide({ scores: [3, 2], winner: { id: 9, type: 'Team' } }, 1, 9)).toBe(1);
    expect(gameWinnerSide({ scores: [3, 2], winner: { id: null, type: '' } }, 1, 9)).toBe(0);
    expect(gameWinnerSide({ scores: [1, 1], winner: { id: null, type: '' } }, 1, 9)).toBeNull();
    expect(gameWinnerSide({ scores: undefined, winner: { id: null, type: '' } }, 1, 9)).toBeNull();
  });
});

describe('extradata notes', () => {
  it('reads Rocket League overtime', () => {
    expect(overtimeLength({ ot: 'true', otlength: '+0:27' })).toBe('+0:27');
    expect(overtimeLength({ ot: 't' })).toBe('');
    expect(overtimeLength({ timeout: { 1: 1 } })).toBeNull();
  });
  it('reads EA FC penalties', () => {
    expect(penaltyScores({ penaltyscores: { 1: 4, 2: 3 } })).toEqual([4, 3]);
    expect(penaltyScores({})).toBeNull();
  });
  it('drops EA FC placeholder map names', () => {
    expect(gameMapLabel('Game 2')).toBeNull();
    expect(gameMapLabel(' Mannfield (Dusk) ')).toBe('Mannfield (Dusk)');
  });
});

const m = (over: Partial<PandaMatch>): PandaMatch => ({ id: 1, name: '', ...over } as PandaMatch);

describe('teamForm', () => {
  const gm = { id: 1, name: 'Gentle Mates' } as never;
  const tm = { id: 2, name: 'Twisted Minds' } as never;
  const pwr = { id: 3, name: 'PWR' } as never;
  const recent = [
    m({ slug: '174529_vbdilm7c0o_r04-m004', status: 'finished', opponents: [{ opponent: gm }, { opponent: tm }] as never, results: [{ team_id: 1, score: 3 }, { team_id: 2, score: 2 }], winner_id: 1, begin_at: '2026-12-10T15:10:00Z' }),
    m({ slug: '174529_vbdilm7c0o_r02-m007', status: 'finished', opponents: [{ opponent: pwr }, { opponent: gm }] as never, results: [{ team_id: 3, score: 3 }, { team_id: 1, score: 0 }], winner_id: 3, begin_at: '2026-12-09T20:05:00Z' }),
    m({ slug: 'x', status: 'not_started', opponents: [{ opponent: gm }, { opponent: pwr }] as never, results: [], begin_at: '2026-12-12T20:05:00Z' }),
  ];
  it('skips the current match and unplayed ones', () => {
    const f = teamForm(recent, 'Gentle Mates', 'VBdiLM7C0o_R04-M004');
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ won: false, score: [3, 0] });
    expect(f[0].opponents.map((o) => o.name)).toEqual(['PWR', 'Gentle Mates']);
  });
  it('ignores a match the team did not play', () => {
    expect(teamForm(recent, 'Someone', null)).toEqual([]);
  });
});

describe('embeds', () => {
  it('names the host for Twitch', () => {
    expect(twitchChannelEmbed('https://www.twitch.tv/rocketleague', 'www.esportnews.fr')?.src)
      .toBe('https://player.twitch.tv/?channel=rocketleague&parent=www.esportnews.fr');
    expect(twitchChannelEmbed('https://www.twitch.tv/', 'www.esportnews.fr')).toBeNull();
    expect(twitchChannelEmbed('https://www.twitch.tv/rocketleague', '')).toBeNull();
  });
  it('embeds replays', () => {
    expect(vodEmbed('https://www.twitch.tv/videos/123456?t=1h2m3s', 'www.esportnews.fr')?.src)
      .toBe('https://player.twitch.tv/?video=v123456&parent=www.esportnews.fr&time=1h2m3s&autoplay=false');
    expect(vodEmbed('https://youtu.be/abcDEF12345?t=90', 'x')?.src).toBe('https://www.youtube.com/embed/abcDEF12345?start=90');
    expect(vodEmbed('https://example.com/vod', 'x')).toBeNull();
  });
});
