import type { CSSProperties } from 'react';
import { storeSize } from '../rules/cities/build.ts';
import { eats, foodBox } from '../rules/cities/growth.ts';
import { cityYield } from '../rules/cities/yields.ts';
import type { Command } from '../rules/commands.ts';
import type { PlayerView } from '../rules/sight.ts';
import type { City } from '../rules/state.ts';

interface Props {
  view: PlayerView;
  city: City;
  /** Tiles its citizens work. */
  worked: number[];
  send: (command: Command) => void;
}

/** An ear of wheat, a log and a rock. */
const ICONS = {
  food: 'M11 22V9h2v13zM12 1c3 3 3 6 0 9-3-3-3-6 0-9zM4 8c4 0 6.5 2 6.5 6C6.5 14 4 12 4 8zM20 8c0 4-2.5 6-6.5 6 0-4 2.5-6 6.5-6zM4 14c4 0 6.5 2 6.5 6C6.5 20 4 18 4 14zM20 14c0 4-2.5 6-6.5 6 0-4 2.5-6 6.5-6z',
  wood: 'M1 5h13a5 7 0 0 0 0 14H1zM18.5 5a4.5 7 0 1 1 0 14 4.5 7 0 0 1 0-14z',
  ore: 'M2 19 5 9l6-5 7 3 4 7-2 5z',
};

/**
 * What a city makes and keeps, in a thin column down the left of the screen. Each box fills up towards its limit,
 * and a tap has the citizens favour that resource.
 */
export function CityStores({ view, city, worked, send }: Props) {
  const made = cityYield(view, city, worked);
  const store = storeSize(city);
  const boxes = [
    { id: 'food', name: 'Food', change: made.food - eats(city), kept: city.food, most: foodBox(city) },
    { id: 'wood', name: 'Wood', change: made.wood, kept: city.wood, most: store },
    { id: 'ore', name: 'Ore', change: made.ore, kept: city.ore, most: store },
  ] as const;
  return (
    <div className="stores" role="group" aria-label="Food, wood and ore">
      {boxes.map(({ id, name, change, kept, most }) => {
        const favoured = city.focus === id;
        // A city that is running out of food says so beside its name.
        const rate = change > 0 ? `+${change}` : 'Flat';
        return (
          <button
            key={id}
            type="button"
            className={`${id}${kept >= most ? ' full' : ''}`}
            aria-pressed={favoured}
            aria-label={`${name}: ${rate} a turn, ${kept} of ${most} stored`}
            title={favoured ? 'Go back to a balance' : `Favour ${name.toLowerCase()}`}
            style={{ '--fill': `${Math.min(100, (100 * kept) / most)}%` } as CSSProperties}
            onClick={() => send({ type: 'focus', city: city.id, focus: favoured ? 'balanced' : id })}
          >
            <b>
              <svg viewBox="0 0 24 24"><path d={ICONS[id]} /></svg>
              {rate}
            </b>
            <small>{kept}/{most}</small>
            {favoured && <svg className="star" viewBox="0 0 24 24"><path d="M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2l-5.6 3.1 1.2-6.3L3 9.6l6.3-.8z" /></svg>}
          </button>
        );
      })}
    </div>
  );
}
