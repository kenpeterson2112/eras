import { buildable, buildSlots, costOf, itemType, nextSlotAt, storeSize, turnsLeft, whyNotBuild } from '../rules/cities/build.ts';
import { eats, foodBox, isFullGrown, pantrySize, turnsToGrow } from '../rules/cities/growth.ts';
import { cityYield } from '../rules/cities/yields.ts';
import type { Command } from '../rules/commands.ts';
import { buildingType, content, unitType } from '../rules/content/index.ts';
import type { Focus } from '../rules/content/index.ts';
import type { PlayerView } from '../rules/sight.ts';
import type { City, Item } from '../rules/state.ts';
import { Choice } from './Choice.tsx';
import { amounts, count, list, strength } from './words.ts';

interface Props {
  view: PlayerView;
  city: City;
  /** Tiles its citizens work. */
  worked: number[];
  send: (command: Command) => void;
  onClose: () => void;
  /** Goes to the player's next city. Left out when there is only one. */
  onNext?: () => void;
}

const FOCUSES = Object.entries(content.rules.citizens.focus).map(([id, { name }]) => ({ id: id as Focus, name }));

/** What an item is good for, and what it asks of the city. */
function about(item: Item): string {
  if (item.kind === 'building') {
    const { effect, waitsFor } = buildingType(item.id);
    return waitsFor ? `${effect}. No use until ${waitsFor} is in the game` : effect;
  }
  const { citizens, foundsCities, improvesLand, moves, sight } = unitType(item.id);
  return list([
    foundsCities && 'Founds a city',
    improvesLand && 'Builds farms, mines and roads',
    !foundsCities && !improvesLand && list([strength(item.id), count(moves, 'move'), `sees ${count(sight, 'tile')}`]),
    !!citizens && `takes ${count(citizens, 'citizen')}`,
  ]);
}

function Meter({ value, of }: { value: number; of: number }) {
  return (
    <span className="meter">
      <i style={{ width: `${of ? Math.min(100, (value / of) * 100) : 0}%` }} />
    </span>
  );
}

/** Inside one of the player's cities. The map above it shows the tiles its citizens work. */
export function CityPanel({ view, city, worked, send, onClose, onNext }: Props) {
  const made = cityYield(view, city, worked);
  const spare = made.food - eats(city);
  const box = foodBox(city);
  const grows = turnsToGrow(city, spare);
  const store = storeSize(city);
  const pantry = pantrySize(city);
  const slots = buildSlots(city);
  const nextSlot = nextSlotAt(city);
  const waits = turnsLeft(city, made);
  const items = buildable(view, city).filter((item) => whyNotBuild(view, city, item) === null);

  const growth = isFullGrown(city)
    ? 'As big as it can get for now'
    : grows
      ? `Grows in ${count(grows, 'turn')}`
      : spare < 0
        ? 'Eating its stores'
        : 'Not growing';
  const row = (item: Item) => {
    const turns = turnsLeft({ ...city, projects: [...city.projects, { ...item, wood: 0, ore: 0 }] }, made).at(-1);
    return (
      <button key={item.id} type="button" className="build-item" onClick={() => send({ type: 'build', city: city.id, item })}>
        <b>{itemType(item).name}</b>
        <span>{turns ? count(turns, 'turn') : 'A long time'}</span>
        <small>{amounts(costOf(item))}</small>
        <small>{about(item)}</small>
      </button>
    );
  };

  return (
    <section className="window tile-panel city-panel" aria-label={city.name}>
      <header>
        <h2>{city.name}</h2>
        <span>Size {city.size}</span>
        {onNext && <button type="button" className="button" onClick={onNext}>Next city</button>}
        <button type="button" className="close" aria-label="Close" onClick={onClose}>
          <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </header>
      <dl className="facts stores">
        <div>
          <dt>Food {spare < 0 ? spare : `+${spare}`}</dt>
          <dd>{city.food} of {box}<Meter value={city.food} of={box} /></dd>
        </div>
        <div>
          <dt>Wood +{made.wood}</dt>
          <dd>{city.wood} of {store}<Meter value={city.wood} of={store} /></dd>
        </div>
        <div>
          <dt>Ore +{made.ore}</dt>
          <dd>{city.ore} of {store}<Meter value={city.ore} of={store} /></dd>
        </div>
      </dl>
      <p className="hint">
        {growth}. {pantry > 0 && `Pantry ${city.pantry} of ${pantry}. `}
        Tap a tile on the map to send a citizen there. Tap again to let them choose.
      </p>
      <Choice label="Citizens favour" options={FOCUSES} value={city.focus} onChange={(focus) => send({ type: 'focus', city: city.id, focus })} />

      <h3>
        Building <small>{count(slots, 'slot')}{nextSlot && `, another at size ${nextSlot}`}</small>
      </h3>
      {!city.projects.length && <p className="hint">Nothing yet. Wood and ore go into store until you pick something below.</p>}
      {city.projects.map((project, i) => {
        const cost = costOf(project);
        const name = itemType(project).name;
        const takes = project.kind === 'unit' ? (unitType(project.id).citizens ?? 0) : 0;
        const turns = waits[i];
        const when =
          turns === null ? 'Needs more wood or ore' : takes >= city.size ? `Waits for size ${takes + 1}` : `Ready in ${count(turns, 'turn')}`;
        return (
          <div key={`${project.id} ${i}`} className="project">
            <div>
              <b>{name}</b>
              <small>{i < slots ? when : `Next in line. ${when}`}</small>
              <Meter value={project.wood + project.ore} of={cost.wood + cost.ore} />
            </div>
            {i >= slots && (
              <button type="button" className="button" onClick={() => send({ type: 'build-first', city: city.id, index: i })}>
                First
              </button>
            )}
            <button type="button" className="close" aria-label={`Stop building ${name}`} onClick={() => send({ type: 'cancel-build', city: city.id, index: i })}>
              <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
          </div>
        );
      })}
      {items.length > 0 && <h3>Add to the list</h3>}
      <div className="build-list">{items.map(row)}</div>
      {city.buildings.length > 0 && (
        <>
          <h3>Standing here</h3>
          <p className="hint">{list(city.buildings.map((id) => buildingType(id).name))}</p>
        </>
      )}
    </section>
  );
}
