import { expect, it } from 'vitest';
import type { GameEvent } from '../src/rules/commands.ts';
import { playerView } from '../src/rules/sight.ts';
import { describe as tell, discoveries } from '../src/screens/words.ts';
import { city, drawn, gameOn } from './drawn.ts';

it('gives the player\'s own discoveries a window, and leaves them out of the messages', () => {
  const home = city(4);
  const view = playerView(gameOn(drawn('ggggggggg'), [], [home]), 0);
  const hut = { type: 'hut-opened', civ: 0, tile: 4 } as const;
  const events: GameEvent[] = [
    { ...hut, gift: 'gold', gold: 25 },
    { ...hut, gift: 'unit', unit: 'archers' },
    { ...hut, gift: 'settlement', city: home.id },
    { ...hut, civ: 1, gift: 'gold', gold: 25 },
  ];
  expect(discoveries(events, view).map(({ title }) => title)).toEqual(['25 gold', 'Archers', 'Thebes']);
  expect(tell(events, view)).toEqual([]);
});
