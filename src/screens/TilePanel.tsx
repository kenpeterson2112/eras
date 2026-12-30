import type { CSSProperties, ReactNode } from 'react';
import { leaderOf, terrainType, unitType } from '../rules/content/index.ts';
import { tileYield } from '../rules/map/map.ts';
import type { PlayerView } from '../rules/sight.ts';
import type { Civ, Unit } from '../rules/state.ts';
import { stackLimit } from '../rules/units/stacking.ts';
import { unitIcon } from '../world/icons.ts';

interface Props {
  view: PlayerView;
  civs: Civ[];
  tile: number;
  unit: Unit | undefined;
  onUnit: (unit: Unit) => void;
  onClose: () => void;
  /** What can be done here. */
  children?: ReactNode;
}

const list = (items: (string | false | undefined)[]) => items.filter(Boolean).join(', ');

/** Attack and defense, for units whose numbers are settled. */
function strength({ type }: Unit): string {
  const { attack, defense } = unitType(type);
  return attack === null || defense === null ? '' : `attack ${attack}, defense ${defense}, `;
}

export function TilePanel({ view, civs, tile, unit, onUnit, onClose, children }: Props) {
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
  const { food, wood, ore } = tileYield(view.map, tile);
  const city = view.cities.find((c) => c.tile === tile);
  const owner = view.owners[tile];
  const units = view.units.filter((u) => u.tile === tile);
  const realm = (civ: number) => civs[civ].realm;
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
          view.fog[tile] === 'explored' && 'out of sight',
        ])}
      </p>
      <dl className="facts">
        <div><dt>Gives</dt><dd>{list([food > 0 && `${food} food`, wood > 0 && `${wood} wood`, ore > 0 && `${ore} ore`]) || 'Nothing'}</dd></div>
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
                style={{ '--civ': leaderOf(civs[u.civ].leader).color } as CSSProperties}
              >
                <i><svg viewBox="0 0 24 24"><path d={unitIcon(type.kind)} fillRule="evenodd" /></svg></i>
                {type.name}
              </button>
            );
          })}
        </div>
      )}
      {unit && (
        <p className="unit-facts">
          {unitType(unit.type).name}: {strength(unit)}
          {unit.movesLeft} of {unitType(unit.type).moves} moves left.
        </p>
      )}
      <div className="panel-actions">{children}</div>
    </section>
  );
}
