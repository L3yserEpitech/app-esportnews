'use client';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Users } from 'lucide-react';
import { teamHref, playerHref } from '../../../lib/gameLinks';
import type { PandaPlayer } from '../../../types';
import { SectionHeader, ThemeLogo, type MatchSectionProps } from './shared';

interface RostersProps extends MatchSectionProps {
  teamsData: any[];
}

// The team page found for an opponent: same name or template, else by position.
export function teamForOpponent(teamsData: any[], opponent: { name?: string | null; template?: string | null } | undefined, index: number): any | null {
  if (!opponent) return null;
  const byName = teamsData.find((t) => t?.name === opponent.name || (opponent.template && t?.template === opponent.template));
  if (byName) return byName;
  return teamsData.length === 2 ? teamsData[index] : null;
}

const isCoach = (p: PandaPlayer) => !!p.role?.toLowerCase().includes('coach');

// The two lineups face to face, like a match sheet.
export default function RostersPanel({ match, isDark, teamsData }: RostersProps) {
  const t = useTranslations('pages_detail.match_detail');
  const opps = match.opponents || [];
  if (opps.length !== 2 || teamsData.length === 0) return null;

  const sides = opps.map((o, i) => {
    const detail = teamForOpponent(teamsData, o.opponent, i);
    const players: PandaPlayer[] = detail?.players || [];
    const href = o.opponent ? teamHref({
      wiki: detail?.wiki || match.wiki,
      template: detail?.template || o.opponent.template,
      id: detail?.id ?? o.opponent.id,
      name: o.opponent.name,
      acronym: o.opponent.acronym,
      image_url: o.opponent.image_url,
    }) : null;
    return { team: o.opponent, href, active: players.filter((p) => !isCoach(p)), coaches: players.filter(isCoach) };
  });
  if (sides.every((s) => s.active.length === 0)) return null;

  const rows = Math.max(sides[0].active.length, sides[1].active.length);
  const cell = (p: PandaPlayer | undefined, right: boolean) => {
    if (!p) return <div />;
    const real = [p.first_name, p.last_name].filter(Boolean).join(' ');
    const url = p.slug ? playerHref({ wiki: match.wiki, pagename: p.slug }) : null;
    const name = <span className="text-base font-bold text-text-primary">{p.name}</span>;
    return (
      <div className={right ? 'text-right' : ''}>
        {url ? <Link href={url} className="hover:[&>span]:text-accent">{name}</Link> : name}
        {real && <p className="mt-0.5 text-[13px] text-text-secondary">{real}</p>}
      </div>
    );
  };

  return (
    <section>
      <SectionHeader icon={Users} title={t('section_lineups')} />
      <div className="rounded-xl border border-[var(--color-border-primary)] bg-[var(--color-bg-secondary)] px-5 py-4 sm:px-6">
        <div className="grid grid-cols-2 pb-2">
          {sides.map((s, i) => {
            const head = (
              <span className={`flex items-center gap-3 text-base font-extrabold text-text-primary ${i === 1 ? 'flex-row-reverse' : ''}`}>
                <ThemeLogo team={s.team} isDark={isDark} className="h-8 w-8" />
                <span className="truncate">{s.team?.name}</span>
              </span>
            );
            return s.href
              ? <Link key={i} href={s.href} className="min-w-0 hover:[&_span]:text-accent">{head}</Link>
              : <div key={i} className="min-w-0">{head}</div>;
          })}
        </div>
        {Array.from({ length: rows }, (_, r) => (
          <div key={r} className="grid grid-cols-2 gap-4 border-t border-[var(--color-border-primary)] py-3">
            {cell(sides[0].active[r], false)}
            {cell(sides[1].active[r], true)}
          </div>
        ))}
        {(sides[0].coaches.length > 0 || sides[1].coaches.length > 0) && (
          <div className="grid grid-cols-2 gap-4 border-t border-[var(--color-border-primary)] py-3 text-sm text-text-secondary">
            <div>{sides[0].coaches.length > 0 && `${t('coach')} : ${sides[0].coaches.map((c) => c.name).join(', ')}`}</div>
            <div className="text-right">{sides[1].coaches.length > 0 && `${t('coach')} : ${sides[1].coaches.map((c) => c.name).join(', ')}`}</div>
          </div>
        )}
      </div>
    </section>
  );
}
