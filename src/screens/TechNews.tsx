import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Command, GameEvent } from '../rules/commands.ts';
import { techType } from '../rules/content/index.ts';
import { turnsToLearn } from '../rules/research/learn.ts';
import { linkOf, openTechs, unlockedBy } from '../rules/research/tree.ts';
import type { PlayerView } from '../rules/sight.ts';
import { Notice } from './Notice.tsx';
import { bonus, count, placeName, use } from './words.ts';

export type Learned = Extract<GameEvent, { type: 'discovered' }>;

interface Props {
  view: PlayerView;
  /** What was learned. Nearly always one. */
  learned: Learned[];
  /** Beakers a turn. */
  science: number;
  send: (command: Command) => void;
  onClose: () => void;
  /** Opens the research screen. */
  onTree: () => void;
}

/** How long the message stays by itself, in milliseconds. */
const STAYS = 9000;

/** Tells of a new tech and what it brings. It closes by itself, unless the player has to pick what comes next. */
export function TechNews({ view, learned, science, send, onClose, onTree }: Props) {
  const research = view.research[view.civ];
  const [next] = research.queue;
  const open = next ? [] : openTechs(research.known, view.era);
  // A touch means the player is still reading.
  const [held, setHeld] = useState(false);
  const leaves = !held && !!next;
  useEffect(() => {
    if (!leaves) return;
    let wait: ReturnType<typeof setTimeout>;
    // Nobody sees it while the page is out of sight, so it stays for when they are back.
    const start = () => {
      clearTimeout(wait);
      if (!document.hidden) wait = setTimeout(onClose, STAYS);
    };
    start();
    document.addEventListener('visibilitychange', start);
    return () => {
      clearTimeout(wait);
      document.removeEventListener('visibilitychange', start);
    };
  }, [leaves]);

  return (
    <Notice
      kind="tech-news"
      eyebrow="Discovery"
      onClose={onClose}
      onTouch={() => setHeld(true)}
      buttons={(close) =>
        open.length ? (
          <>
            <p className="ask">What shall we research next?</p>
            <div className="picks">
              {open.map(({ id, name, face }) => (
                <button key={id} type="button" className={`pick ${face}`} onClick={() => send({ type: 'research', queue: [id] })}>
                  <b>{name}</b>
                  <small>{turnsText(turnsToLearn(research, science, [id])[0])}</small>
                </button>
              ))}
            </div>
            <button type="button" className="button" onClick={onTree}>See the whole tree</button>
          </>
        ) : (
          <div className="pair">
            <button type="button" className="button" onClick={onTree}>Change</button>
            <button
              type="button"
              className={leaves ? 'button go leaving' : 'button go'}
              style={{ '--stays': `${STAYS}ms` } as CSSProperties}
              autoFocus
              onClick={close}
            >
              OK
            </button>
          </div>
        )
      }
    >
      {learned.map((event) => {
        const tech = techType(event.tech);
        const before = research.known.slice(0, research.known.indexOf(tech.id));
        const link = event.link && linkOf(tech.id);
        const partner = event.link?.find((id) => id !== tech.id);
        return (
          <div key={tech.id}>
            <h2>{tech.name} has been discovered</h2>
            <p className="badge">★ {placeName(event.place)}</p>
            {event === learned.at(-1) && next && (
              <p>
                Now researching <b>{techType(next).name}</b>, {turnsText(turnsToLearn(research, science)[0])}
              </p>
            )}
            <ul>
              {unlockedBy(before, tech.id).map((thing) => (
                <li key={thing.id} className="unlocks">New {thing.kind}: {thing.name}<small>{use(thing)}</small></li>
              ))}
              {tech.buff && <li>{bonus(tech)}</li>}
              {link && (!link.prize || event.prize) && <li>Linked with {techType(partner!).name}: {bonus(link)}</li>}
              {event.prize && (
                <li className="unlocks">
                  We won a prize: {link!.prize!.name}
                  <small>We were the first in the world to make this link, so it is ours alone</small>
                </li>
              )}
            </ul>
          </div>
        );
      })}
    </Notice>
  );
}

/** Turns in words, or what is missing. */
export const turnsText = (turns: number | null) => (turns === null ? 'needs a city' : count(turns, 'turn'));
