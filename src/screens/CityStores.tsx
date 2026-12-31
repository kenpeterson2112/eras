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
            <span>{name}</span>
            <b>{rate}</b>
            <small>{kept}/{most}</small>
            {favoured && <svg viewBox="0 0 24 24"><path d="M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2l-5.6 3.1 1.2-6.3L3 9.6l6.3-.8z" /></svg>}
          </button>
        );
      })}
    </div>
  );
}
