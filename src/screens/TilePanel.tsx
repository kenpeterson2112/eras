import type { CSSProperties, ReactNode } from 'react';
import { isWorkingLand, tileYield, yieldFor } from '../rules/cities/yields.ts';
import { content, improvementType, leaderOf, terrainType, unitType } from '../rules/content/index.ts';
import type { PlayerView } from '../rules/sight.ts';
import { BARBARIANS } from '../rules/state.ts';
import type { Civ, Unit } from '../rules/state.ts';
import { stackLimit } from '../rules/units/stacking.ts';
import { routeTo, turnsAlong } from '../rules/units/journey.ts';
import { turnsToImprove, workerLevel } from '../rules/units/workers.ts';
import { colorOf, unitIcon } from '../world/icons.ts';
import { amounts, count, list, strength } from './words.ts';

interface Props {
  view: PlayerView;
  civs: Civ[];
  tile: number;
  unit: Unit | undefined;
  /** The player's city that works this tile. */
  workedBy?: string;
  onUnit: (unit: Unit) => void;
  onClose: () => void;
  /** What can be done here. */
  children?: ReactNode;
}

/** What a unit is busy with, for one that has a job or is on its way somewhere. */
function busy(view: PlayerView, unit: Unit): string {
  const works = view.works[unit.tile];
  if (unit.goal !== undefined) {
    const route = routeTo(view, unit, unit.goal);
    return route ? `On the way, ${count(turnsAlong(view, unit, route), 'turn')} left.` : 'On the way.';
  }
  if (unit.aboard !== undefined) return 'Aboard ship. Tap a tile ashore to land.';
  if (unit.job === 'fortify') return 'Fortified until moved.';
  if (unit.job === 'sentry') return 'On sentry until enemies come near.';
  if (unit.job === 'explore') return 'Exploring until enemies come near.';
  if (unit.job === 'stay')
    return isWorkingLand(unit) && works?.improvement
      ? `Working the ${improvementType(works.improvement).name.toLowerCase()} until moved.`
      : 'Staying here until moved.';
  const { name } = improvementType(unit.job!);
  return `Building a ${name.toLowerCase()}, ${count(turnsToImprove(view, unit, unit.job!), 'turn')} left.`;
}

export function TilePanel({ view, civs, tile, unit, workedBy, onUnit, onClose, children }: Props) {
  const close = (
    <button type="button" className="close" aria-label="Close" onClick={onClose}>
      <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" /></svg>
    </button>
  );
  if (view.fog[tile] === 'unseen')
    return (
      <section className="window tile-panel" aria-live="polite">
        <header><h2>Unknown land</h2>{close}</header>
        <p className="hint">Nobody has been here yet.</p>
      </section>
    );

  const terrain = terrainType(view.map.terrain[tile]);
  const city = view.cities.find((c) => c.tile === tile);
  const gives = city?.civ === view.civ && city ? yieldFor(view, city, tile) : tileYield(view, tile);
  const works = view.works[tile];
  const owner = view.owners[tile];
  const units = view.units.filter((u) => u.tile === tile);
  const realm = (civ: number) => civs[civ].realm;
  const colors = civs.map((civ) => leaderOf(civ.leader).color);
  const { hitPoints } = content.rules.combat;
  const limit = view.civ < 0 ? terrain.stack : stackLimit(view, tile, view.civ);
  const place = view.map.riverEdges[tile] ? `${terrain.name} by a river` : terrain.name;
  return (
    <section className="window tile-panel" aria-live="polite">
      <header>
        <h2>{city ? city.name : place}</h2>
        {close}
      </header>
      <p className="hint">
        {list([
          city && `Size ${city.size}`,
          city && place,
          terrain.onlyFor && `Open to ${terrain.onlyFor.join(' and ')} units only`,
          owner >= 0 && `Held by ${realm(owner)}`,
          workedBy && `Worked by ${workedBy}`,
          works?.improvement && improvementType(works.improvement).name,
          works?.road && 'Road',
          view.huts.includes(tile) && 'Discovery hut: send a unit to open it',
          view.camps.some((camp) => camp.tile === tile) && 'Barbarian camp: beat its guard and move in to clear it',
          view.fog[tile] === 'explored' && 'out of sight',
        ])}
      </p>
      <dl className="facts">
        <div><dt>Gives</dt><dd>{amounts(gives)}</dd></div>
        <div><dt>To enter</dt><dd>{terrain.moves} {terrain.moves === 1 ? 'move' : 'moves'}</dd></div>
        <div><dt>Room for</dt><dd>{limit} {limit === 1 ? 'unit' : 'units'}</dd></div>
      </dl>
      {units.length > 0 && (
        <div className="stack">
          {units.map((u) => {
            const type = unitType(u.type);
            return (
              <button
                key={u.id}
                type="button"
                className="unit"
                aria-pressed={u === unit}
                disabled={u.civ !== view.civ}
                onClick={() => onUnit(u)}
                style={{ '--civ': colorOf(colors, u.civ) } as CSSProperties}
              >
                <i><svg viewBox="0 0 24 24"><path d={unitIcon(type.kind)} fillRule="evenodd" /></svg></i>
                <span>
                  {u.civ === BARBARIANS && 'Barbarian '}
                  {type.name}
                  {u.veteran > 0 && ' ★'}
                  {u.hitPoints < hitPoints && <small>{u.hitPoints} of {hitPoints} health</small>}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {unit && (
        <p className="unit-facts">
          {unitType(unit.type).name}:{' '}
          {list([
            strength(unit.type, unit.veteran).toLowerCase(),
            unit.veteran > 0 && 'veterans',
            unitType(unit.type).improvesLand && `level ${workerLevel(unit)}`,
            `${unit.movesLeft} of ${Math.max(unit.movesLeft, unitType(unit.type).moves)} moves left`,
          ])}
          . {(unit.job || unit.goal !== undefined) && busy(view, unit)}
        </p>
      )}
      <div className="panel-actions">{children}</div>
    </section>
  );
}
