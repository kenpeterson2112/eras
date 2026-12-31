import { useState } from 'react';
import type { CSSProperties } from 'react';
import { content } from '../rules/content/index.ts';
import type { BattleReport } from './words.ts';
import { percent } from './words.ts';

/** As many as fit above the panels of a phone. The rest follow as these close. */
const AT_ONCE = 2;

/** How the player's fights went, on small cards that stay out of the way. A card closes with a tap, or by itself after a while. */
export function BattleCards({ reports }: { reports: (BattleReport & { id: string })[] }) {
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const close = (id: string) => setClosed((before) => new Set(before).add(id));
  const open = reports.filter((report) => !closed.has(report.id));
  return (
    <>
      {open.slice(0, AT_ONCE).map((report) => (
        <button
          key={report.id} type="button" className={`toast battle-card ${report.good ? 'good' : 'bad'}`}
          onClick={() => close(report.id)} onAnimationEnd={() => close(report.id)}
        >
          <b>{report.title}</b>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
          {report.sides.map(({ name, before, after }, i) => (
            <span key={i} className="battle-side">
              <span>{name}</span>
              <small>{after > 0 ? `${after} of ${content.rules.combat.hitPoints}` : 'Lost'}</small>
              <i style={{ '--before': share(before), '--after': share(after) } as CSSProperties} />
            </span>
          ))}
          {report.note && <small>{report.note}</small>}
          <span className="unseen">Close</span>
        </button>
      ))}
      {open.length > AT_ONCE && <p className="toast stays">{open.length - AT_ONCE} more after these</p>}
    </>
  );
}

const share = (health: number) => percent(health / content.rules.combat.hitPoints);
