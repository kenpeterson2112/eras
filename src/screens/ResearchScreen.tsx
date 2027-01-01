import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent } from 'react';
import type { Command } from '../rules/commands.ts';
import { content, FACES, techType } from '../rules/content/index.ts';
import type { Face, Tech } from '../rules/content/index.ts';
import { eraProgress, nextEra } from '../rules/research/era.ts';
import { beakersLeft, tidyQueue, turnsToLearn, whyNotQueue } from '../rules/research/learn.ts';
import { bringsWith, canLearn, faceLevel, hasReached, linkOf, techsOf, topLevel, wayTo } from '../rules/research/tree.ts';
import type { PlayerView } from '../rules/sight.ts';
import { turnsText } from './TechNews.tsx';
import { bonus, count, list, percent, placeName, use } from './words.ts';

interface Props {
  view: PlayerView;
  /** Beakers a turn. */
  science: number;
  send: (command: Command) => void;
  onClose: () => void;
}

const NAMES: Record<Face, string> = { economic: 'Economic', military: 'Military', logistical: 'Logistical', cultural: 'Cultural' };
const LEVELS = [5, 4, 3, 2, 1];
/** How far sideways a finger goes before it turns the tree, in pixels. */
const SWIPE = 50;
const beside = (face: Face, step: number) => FACES[(FACES.indexOf(face) + step + FACES.length) % FACES.length];

/** The tech tree: a tall block with four faces, one turned to the player at a time. It is climbed from the bottom. */
export function ResearchScreen({ view, science, send, onClose }: Props) {
  const research = view.research[view.civ];
  const { known, queue } = research;
  const { era } = view;
  const [current] = queue;
  const [face, setFace] = useState<Face>(current ? techType(current).face : 'economic');
  const [turned, setTurned] = useState<'left' | 'right'>();
  const [picked, setPicked] = useState<string>();
  const [showEra, setShowEra] = useState(false);

  const dialog = useRef<HTMLDialogElement>(null);
  const rows = useRef<HTMLDivElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  const tech = picked === undefined ? undefined : techType(picked);
  // Opens on what is being researched, and turning to a face shows where it has got to.
  useLayoutEffect(() => {
    const goal = tech?.face === face ? tech.id : current && techType(current).face === face ? current : undefined;
    const row = rows.current?.querySelector(goal ? `[data-tech="${goal}"]` : '.tech.open') ?? rows.current?.lastElementChild;
    row?.scrollIntoView({ block: 'center' });
  }, [face, picked]);

  const turn = (step: 1 | -1) => {
    setTurned(step > 0 ? 'right' : 'left');
    setPicked(undefined);
    setFace(beside(face, step));
  };
  const show = (id: string) => {
    setFace(techType(id).face);
    setPicked(id);
  };
  const line = (techs: string[]) => send({ type: 'research', queue: techs });
  const swipe = useRef<{ x: number; y: number }>(undefined);
  const lift = (e: PointerEvent) => {
    const from = swipe.current;
    swipe.current = undefined;
    if (!from) return;
    const [x, y] = [e.clientX - from.x, e.clientY - from.y];
    if (Math.abs(x) > SWIPE && Math.abs(x) > Math.abs(y) * 1.5) turn(x < 0 ? 1 : -1);
  };

  const eras = content.eras.filter(({ id }) => techsOf(id).length && hasReached(id, era)).reverse();
  const waits = turnsToLearn(research, science);
  const [left, right] = [beside(face, -1), beside(face, 1)];
  return (
    <dialog ref={dialog} className="research" aria-label="Research" onClose={onClose}>
      <header className="window">
        <button type="button" className="button" onClick={() => dialog.current?.close()}>Map</button>
        <h1>Research</h1>
        <span>{science ? `+${count(science, 'beaker')} a turn` : 'Found a city to begin'}</span>
        <EraBar view={view} open={showEra} onToggle={() => setShowEra(!showEra)} />
        <ol className="line" aria-label="Lined up">
          {Array.from({ length: content.rules.research.queue }, (_, i) => {
            const id = queue[i];
            if (!id) return <li key={i} className="empty">{i ? 'Then' : 'Pick a tech'}</li>;
            const { name, beakers, face: on } = techType(id);
            return (
              <li key={i} className={on} style={{ '--fill': percent(1 - beakersLeft(research, id) / beakers) } as CSSProperties}>
                <button type="button" onClick={() => show(id)}>
                  <b>{name}</b>
                  <small>{i ? `In ${turnsText(waits[i])}` : turnsText(waits[i])}</small>
                </button>
                <button
                  type="button" className="icon" aria-label={`Take ${name} out`}
                  onClick={() => line(tidyQueue(research, era, queue.filter((other) => other !== id)))}
                >
                  <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" /></svg>
                </button>
              </li>
            );
          })}
        </ol>
      </header>

      <section
        className={`prism ${face}`}
        onPointerDown={(e) => (swipe.current = { x: e.clientX, y: e.clientY })}
        onPointerUp={lift}
        onPointerCancel={() => (swipe.current = undefined)}
      >
        <div className="faces">
          <button type="button" className={left} aria-label={`Turn to ${NAMES[left].toLowerCase()}`} onClick={() => turn(-1)}>◀<span>{NAMES[left]}</span></button>
          <h2>{NAMES[face]}<small>Level {faceLevel(known, eras[0].id, face)} of {topLevel(eras[0].id, face)}</small></h2>
          <button type="button" className={right} aria-label={`Turn to ${NAMES[right].toLowerCase()}`} onClick={() => turn(1)}><span>{NAMES[right]}</span>▶</button>
        </div>
        <div key={face} className={`climb ${turned ?? ''}`} ref={rows}>
          {eras.flatMap(({ id, name }) =>
            LEVELS.filter((level) => level <= topLevel(id, face)).map((level) => {
              const techs = techsOf(id).filter((t) => t.face === face && t.level === level);
              const learned = techs.filter((t) => known.includes(t.id)).length;
              return (
                <div key={`${id} ${level}`} className={learned === techs.length ? 'level done' : 'level'}>
                  <i className={left} />
                  <div>
                    <p>{name} era, level {level}<span>{learned === techs.length ? 'Complete' : `${learned} of ${techs.length}`}</span></p>
                    {techs.map((t) => (
                      <TechCard key={t.id} view={view} tech={t} left={left} selected={picked === t.id} onPick={() => setPicked(picked === t.id ? undefined : t.id)} />
                    ))}
                  </div>
                  <i className={right} />
                </div>
              );
            }),
          )}
        </div>
      </section>
      {tech && <TechSheet view={view} tech={tech} science={science} line={line} onShow={show} onClose={() => setPicked(undefined)} />}
    </dialog>
  );
}

/** How far the realm has got with leaving its era. A tap shows every part of it. */
function EraBar({ view, open, onToggle }: { view: PlayerView; open: boolean; onToggle: () => void }) {
  const { name } = content.eras.find(({ id }) => id === view.era)!;
  if (!techsOf(view.era).length) return <p className="hint">The {name} era's own techs are not in the game yet. Techs left behind can still be learned.</p>;
  const { faces, beakers, units, buildings, improvements } = eraProgress(view, view.civ, view.era);
  const goals = [
    ...faces.map(({ face, have, need }) => ({ name: `${NAMES[face]} level`, have, need })),
    { name: 'Research', ...beakers },
    { name: 'Units', ...units },
    { name: 'Buildings', ...buildings },
    { name: 'Farms and mines', ...improvements },
  ];
  const share = goals.reduce((sum, { have, need }) => sum + Math.min(1, have / need), 0) / goals.length;
  return (
    <button type="button" className="era-bar" aria-expanded={open} onClick={onToggle}>
      <span>To the {nextEra(view.era)?.name} era<b>{percent(Math.floor(share * 100) / 100)}</b></span>
      <i style={{ width: percent(share) }} />
      {open && (
        <span className="goals">
          {goals.map((goal) => (
            <span key={goal.name} className={goal.have >= goal.need ? 'met' : undefined}>
              {goal.name}
              <b>{goal.name === 'Research' ? `${percent(Math.floor(goal.have * 100) / 100)} of ${percent(goal.need)}` : `${Math.min(goal.have, goal.need)} of ${goal.need}`}</b>
            </span>
          ))}
        </span>
      )}
    </button>
  );
}

function TechCard({ view, tech, left, selected, onPick }: { view: PlayerView; tech: Tech; left: Face; selected: boolean; onPick: () => void }) {
  const research = view.research[view.civ];
  const { known, queue } = research;
  const done = known.includes(tech.id);
  const turn = queue.indexOf(tech.id);
  const open = canLearn(known, view.era, tech);
  const link = linkOf(tech.id);
  const partner = link && techType(link.techs.find((id) => id !== tech.id)!);
  const state = done ? 'known' : turn === 0 ? 'current' : turn > 0 ? 'queued' : open ? 'open' : 'locked';
  const status = { known: 'Known', current: 'Researching', queued: `Number ${turn + 1} in line`, open: 'Ready', locked: `After level ${tech.level - 1}` }[state];
  const gone = tech.beakers - beakersLeft(research, tech.id);
  const brings = bringsWith(tech).filter((thing) => !thing.waitsFor);
  const place = research.places[tech.id];
  return (
    <button type="button" className={`tech ${state}`} aria-pressed={selected} data-tech={tech.id} onClick={onPick}>
      <span><b>{tech.name}</b><em>{status}</em></span>
      {place && <small className="badge">★ {placeName(place)}</small>}
      {tech.buff && <small>{tech.buff}</small>}
      {brings.length > 0 && <small className="unlocks">Brings {brings.map(({ name }) => name).join(' and ')}</small>}
      {!done && (
        <span className="cost" style={{ '--fill': percent(gone / tech.beakers) } as CSSProperties}><i />{gone ? `${gone} of ` : ''}{tech.beakers}</span>
      )}
      {partner && (
        <small className={`link ${partner.face} ${partner.face === left ? 'to-left' : 'to-right'}${done && known.includes(partner.id) ? ' made' : ''}`}>
          {link.prize && '★ '}{partner.name}
        </small>
      )}
    </button>
  );
}

interface SheetProps {
  view: PlayerView;
  tech: Tech;
  science: number;
  line: (techs: string[]) => void;
  onShow: (tech: string) => void;
  onClose: () => void;
}

/** All about one tech, and what can be done with it. */
function TechSheet({ view, tech, science, line, onShow, onClose }: SheetProps) {
  const research = view.research[view.civ];
  const { known, queue } = research;
  const { era } = view;
  const most = content.rules.research.queue;
  const done = known.includes(tech.id);
  const link = linkOf(tech.id);
  const partner = link && techType(link.techs.find((id) => id !== tech.id)!);
  const winner = link?.prize ? view.contested[link.prize.id] : undefined;
  const saved = research.saved[tech.id];
  const first = tidyQueue(research, era, [tech.id, ...queue.filter((id) => id !== tech.id)]).slice(0, most);
  const way = wayTo(known, tech);
  const canAdd = !queue.includes(tech.id) && whyNotQueue(research, era, [...queue, tech.id]) === null;
  return (
    <section className="window tech-sheet" aria-label={tech.name}>
      <header>
        <h2>{tech.name}</h2>
        <button type="button" className="close" aria-label="Close" onClick={onClose}>
          <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </header>
      <p className="hint">
        {list([
          `${NAMES[tech.face]} level ${tech.level}`,
          `${tech.beakers} beakers`,
          !done && saved > 0 && `${saved} saved, as others know it`,
          !done && turnsText(turnsToLearn(research, science, way)[way.length - 1]) + (way.length > 1 ? ' with what comes before' : ''),
        ])}
      </p>
      {research.places[tech.id] && <p className="badge">★ {placeName(research.places[tech.id])}</p>}
      {tech.buff && <p>{bonus(tech)}.</p>}
      {bringsWith(tech).map((thing) => (
        <p key={thing.id} className="unlocks">Brings {thing.name}{thing.waitsFor ? `, when ${thing.waitsFor} joins the game` : `. ${use(thing)}`}.</p>
      ))}
      {link && partner && (
        <button type="button" className={`link-row ${partner.face}`} onClick={() => onShow(partner.id)}>
          <b>Link with {partner.name}{done && known.includes(partner.id) ? ': made' : ''}</b>
          <small>{bonus(link)}</small>
          {link.prize && (
            <small>
              ★ {link.prize.name}: {winner === undefined
                ? 'only the first realm to make this link gets it'
                : winner === view.civ ? 'ours, as we were the first in the world' : 'another realm made this link first and holds it'}
            </small>
          )}
        </button>
      )}
      <div className="panel-actions">
        {!done && canLearn(known, era, tech) && queue[0] !== tech.id && (
          <button type="button" className="button go" onClick={() => line(first)}>Research now</button>
        )}
        {canAdd && queue.length > 0 && (
          <button type="button" className="button" onClick={() => line([...queue, tech.id])}>Add to the line</button>
        )}
        {!canAdd && !done && !queue.includes(tech.id) && way.length > 1 && way.length <= most && (
          <button type="button" className="button go" onClick={() => line(way)}>{way.length === 2 ? `Line up ${techType(way[0]).name}, then this` : `Line up all ${way.length} techs to it`}</button>
        )}
        {!done && way.length > most && !canAdd && <p className="hint">{count(way.length - 1, 'tech')} to learn before this one.</p>}
        {queue[0] === tech.id && <p className="hint">Being researched now.</p>}
      </div>
    </section>
  );
}
