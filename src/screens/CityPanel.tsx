import type { CSSProperties } from 'react';
import { buildable, buildSlots, costOf, nextSlotAt, storeSize, turnsLeft, whyNotBuild } from '../rules/cities/build.ts';
import { repairGold } from '../rules/cities/buildings.ts';
import { eats, foodBox, isFullGrown, turnsToGrow } from '../rules/cities/growth.ts';
import { cityYield } from '../rules/cities/yields.ts';
import type { Command } from '../rules/commands.ts';
import { buildingType, unitType } from '../rules/content/index.ts';
import type { PlayerView } from '../rules/sight.ts';
import type { City, Item } from '../rules/state.ts';
import { count, itemName, list, strength } from './words.ts';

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

const CROSS = 'M6 6l12 12M18 6 6 18';
const UP = 'M12 19V6M6 12l6-6 6 6';
const NEXT = 'M9 5l7 7-7 7';

function IconButton({ label, path, onClick }: { label: string; path: string; onClick: () => void }) {
  return (
    <button type="button" className="icon" aria-label={label} title={label} onClick={onClick}>
      <svg viewBox="0 0 24 24"><path d={path} /></svg>
    </button>
  );
}

/** What an item is good for, in a few words. */
function about(item: Item): string {
  if (item.kind === 'repair') return 'Does nothing until mended';
  if (item.kind === 'building') return buildingType(item.id).effect;
  const { citizens, foundsCities, improvesLand, sight } = unitType(item.id);
  if (foundsCities) return list(['New city', !!citizens && `uses ${count(citizens, 'citizen')}`]);
  if (improvesLand) return 'Farms, mines, roads';
  return strength(item.id) || `Explores, sees ${sight} tiles`;
}

/** Repairs, then growing the realm first, then the city, then the army. */
const rank = ({ kind, id }: Item) => (kind === 'repair' ? -1 : kind === 'building' ? 1 : unitType(id).foundsCities || unitType(id).improvesLand ? 0 : 2);

/** Inside one of the player's cities: a low panel, so the city and its land fill the rest of the screen. */
export function CityPanel({ view, city, worked, send, onClose, onNext }: Props) {
  const made = cityYield(view, city, worked);
  const spare = made.food - eats(city);
  const box = foodBox(city);
  const store = storeSize(city);
  const slots = buildSlots(city);
  const nextSlot = nextSlotAt(city);
  const waits = turnsLeft(city, made);
  // Buildings that do nothing until a later part of the game is built stay off the list.
  const items = buildable(view, city)
    .filter((item) => whyNotBuild(view, city, item) === null && !(item.kind === 'building' && buildingType(item.id).waitsFor))
    .sort((a, b) => rank(a) - rank(b));

  const grows = turnsToGrow(city, spare);
  const lasts = Math.floor((city.pantry + city.food) / -spare) + 1;
  const growth = isFullGrown(city)
    ? 'Full size'
    : grows
      ? `Grows in ${grows}`
      : spare === 0
        ? 'Not growing'
        : city.size > 1
          ? `Shrinks in ${lasts}`
          : 'Hungry';
  const kept = (amount: number) => (amount >= store ? 'Store full' : `${amount} stored`);
  const resources = [
    { id: 'food', name: 'Food', change: spare, note: growth, bad: spare < 0, share: city.food / box },
    { id: 'wood', name: 'Wood', change: made.wood, note: kept(city.wood), bad: city.wood >= store, share: city.wood / store },
    { id: 'ore', name: 'Ore', change: made.ore, note: kept(city.ore), bad: city.ore >= store, share: city.ore / store },
  ] as const;
  const fill = (share: number) => ({ '--fill': `${Math.min(100, share * 100)}%` }) as CSSProperties;

  return (
    <section className="window city-panel" aria-label={city.name}>
      <header>
        <b className="size" aria-label={`Size ${city.size}`}>{city.size}</b>
        <h2>{city.name}</h2>
        <small>{list(city.buildings.map((id) => `${buildingType(id).name}${city.damaged.includes(id) ? ' (damaged)' : ''}`))}</small>
        {onNext && <IconButton label="Next city" path={NEXT} onClick={onNext} />}
        <IconButton label="Close" path={CROSS} onClick={onClose} />
      </header>

      <div className="resources" role="group" aria-label="What citizens favour">
        {resources.map(({ id, name, change, note, bad, share }) => {
          const favoured = city.focus === id;
          return (
            <button
              key={id}
              type="button"
              className={id}
              aria-pressed={favoured}
              title={favoured ? 'Go back to a balance' : `Favour ${name.toLowerCase()}`}
              style={fill(share)}
              onClick={() => send({ type: 'focus', city: city.id, focus: favoured ? 'balanced' : id })}
            >
              <b>{name} {change < 0 ? change : `+${change}`}</b>
              <small className={bad ? 'bad' : undefined}>{note}</small>
              <svg viewBox="0 0 24 24"><path d="M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2l-5.6 3.1 1.2-6.3L3 9.6l6.3-.8z" /></svg>
            </button>
          );
        })}
      </div>

      <div className="strip queue">
        {city.projects.map((project, i) => {
          const cost = costOf(project);
          const name = itemName(project);
          const takes = project.kind === 'unit' ? (unitType(project.id).citizens ?? 0) : 0;
          const turns = waits[i];
          const when = turns === null ? 'Too little made' : takes >= city.size ? `Needs size ${takes + 1}` : count(turns, 'turn');
          return (
            <div
              key={`${project.kind} ${project.id} ${i}`}
              className={i < slots ? 'project' : 'project later'}
              style={fill((project.wood + project.ore) / (cost.wood + cost.ore))}
            >
              <span>
                <b>{name}</b>
                <small>{when}</small>
              </span>
              {i >= slots && (
                <IconButton label={`Build ${name} first`} path={UP} onClick={() => send({ type: 'build-first', city: city.id, index: i })} />
              )}
              <IconButton label={`Stop building ${name}`} path={CROSS} onClick={() => send({ type: 'cancel-build', city: city.id, index: i })} />
            </div>
          );
        })}
        {Array.from({ length: Math.max(0, slots - city.projects.length) }, (_, i) => (
          <p key={i} className="slot">Free slot: pick below</p>
        ))}
        {nextSlot && city.projects.length <= slots && <p className="slot locked">Next slot at size {nextSlot}</p>}
      </div>

      <div className="strip">
        {city.damaged
          .filter((id) => repairGold(id) <= view.gold)
          .map((id) => (
            <button key={id} type="button" className="build-item" onClick={() => send({ type: 'repair', city: city.id, building: id })}>
              <span>
                <b>Repair {buildingType(id).name}</b>
                <em>Now</em>
              </span>
              <span className="costs">
                <i className="gold">{repairGold(id)}</i>
                <small>gold, of our {view.gold}</small>
              </span>
            </button>
          ))}
        {items.map((item) => {
          const name = itemName(item);
          const { wood, ore } = costOf(item);
          const turns = turnsLeft({ ...city, projects: [...city.projects, { ...item, wood: 0, ore: 0 }] }, made).at(-1);
          return (
            <button key={`${item.kind} ${item.id}`} type="button" className="build-item" onClick={() => send({ type: 'build', city: city.id, item })}>
              <span>
                <b>{name}</b>
                <em>{turns ? count(turns, 'turn') : 'Very long'}</em>
              </span>
              <span className="costs">
                {wood > 0 && <i className="wood" aria-label={`${wood} wood`}>{wood}</i>}
                {ore > 0 && <i className="ore" aria-label={`${ore} ore`}>{ore}</i>}
                <small>{about(item)}</small>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
