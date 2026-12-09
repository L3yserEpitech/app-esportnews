import { describe, expect, it } from 'vitest';
import { pickLiveMatches, pickTournaments } from './newsSidebar';

const now = new Date('2026-12-09T14:00:00Z');
const t = (id: number, name: string, tier: string, wiki: string, end: string) => ({ id, name, tier, wiki, end_at: end });

describe('pickTournaments', () => {
  it('met les tiers S avant les A, puis le plus proche de sa fin', () => {
    const out = pickTournaments(
      [
        t(1, 'A tardif', 'a', 'valorant', '2026-12-30T00:00:00Z'),
        t(2, 'S tardif', 's', 'dota2', '2026-12-28T00:00:00Z'),
        t(3, 'S proche', 's', 'counterstrike', '2026-12-13T00:00:00Z'),
        t(4, 'A proche', 'a', 'leagueoflegends', '2026-12-12T00:00:00Z'),
      ],
      now,
    );
    expect(out.map((x) => x.name)).toEqual(['S proche', 'S tardif', 'A proche', 'A tardif']);
    expect(out[0].tier).toBe('S');
  });

  it('garde un tournoi par jeu et au plus quatre', () => {
    const out = pickTournaments(
      [
        t(1, 'CS 1', 's', 'counterstrike', '2026-12-13T00:00:00Z'),
        t(2, 'CS 2', 's', 'counterstrike', '2026-12-14T00:00:00Z'),
        t(3, 'V', 'a', 'valorant', '2026-12-14T00:00:00Z'),
        t(4, 'D', 'a', 'dota2', '2026-12-14T00:00:00Z'),
        t(5, 'L', 'a', 'leagueoflegends', '2026-12-14T00:00:00Z'),
        t(6, 'R', 'a', 'rocketleague', '2026-12-14T00:00:00Z'),
      ],
      now,
    );
    expect(out.map((x) => x.name)).toEqual(['CS 1', 'V', 'D', 'L']);
  });

  it('écarte les petits tiers, les fins lointaines, les terminés et les jeux inconnus', () => {
    const out = pickTournaments(
      [
        t(1, 'Tier B', 'b', 'valorant', '2026-12-13T00:00:00Z'),
        t(2, 'Loin', 's', 'dota2', '2027-07-11T00:00:00Z'),
        t(3, 'Fini', 's', 'counterstrike', '2026-12-01T00:00:00Z'),
        t(4, 'Inconnu', 's', 'smash', '2026-12-13T00:00:00Z'),
        { id: 5, name: 'Sans fin', tier: 's', wiki: 'valorant' },
      ],
      now,
    );
    expect(out).toEqual([]);
  });

  it('pointe vers la page du tournoi', () => {
    const [out] = pickTournaments([t(377513, 'PGL Major Singapore 2026', 's', 'counterstrike', '2026-12-13T00:00:00Z')], now);
    expect(out.href).toBe('/cs/tournois/pgl-major-singapore-2026-377513');
    expect(out.game).toBe('Counter-Strike 2');
  });
});

const m = (id: string, home: string, away: string, tier: string, begin: string, status = 'running') => ({
  id: 1,
  match2id: id,
  wiki: 'counterstrike',
  status,
  begin_at: begin,
  opponents: [{ opponent: { name: home } }, { opponent: { name: away } }],
  tournament: { name: 'Open', tier },
});

describe('pickLiveMatches', () => {
  it("ne garde que les matchs commencés : le cache « en cours » couvre aussi les six prochaines heures", () => {
    const out = pickLiveMatches(
      [
        m('aaaaaaaaaa_R1-M1', 'Vitality', 'Spirit', 's', '2026-12-09T13:00:00Z'),
        m('bbbbbbbbbb_R1-M1', 'FaZe', 'NAVI', 's', '2026-12-09T17:00:00Z'),
      ],
      now,
    );
    expect(out.map((x) => x.title)).toEqual(['Vitality vs Spirit']);
  });

  it('classe par tier, écarte TBD, les petits tiers et au plus trois', () => {
    const out = pickLiveMatches(
      [
        m('aaaaaaaaaa_1', 'B1', 'B2', 'b', '2026-12-09T10:00:00Z'),
        m('bbbbbbbbbb_1', 'S1', 'S2', 's', '2026-12-09T10:00:00Z'),
        m('cccccccccc_1', 'TBD', 'X', 's', '2026-12-09T10:00:00Z'),
        m('dddddddddd_1', 'C1', 'C2', 'c', '2026-12-09T10:00:00Z'),
        m('eeeeeeeeee_1', 'A1', 'A2', 'a', '2026-12-09T10:00:00Z'),
        m('ffffffffff_1', 'A3', 'A4', 'a', '2026-12-09T10:00:00Z'),
        m('gggggggggg_1', 'S3', 'S4', 's', '2026-12-09T10:00:00Z', 'finished'),
      ],
      now,
    );
    expect(out.map((x) => x.title)).toEqual(['S1 vs S2', 'A1 vs A2', 'A3 vs A4']);
  });

  it('pointe vers la page du match', () => {
    const [out] = pickLiveMatches([m('aaaaaaaaaa_R1-M1', 'Vitality', 'Spirit', 's', '2026-12-09T10:00:00Z')], now);
    expect(out.href).toBe('/cs/match/vitality-vs-spirit-aaaaaaaaaa_R1-M1');
    expect(out.tournament).toBe('Open');
  });
});
