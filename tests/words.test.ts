import { expect, it } from 'vitest';
import type { GameEvent } from '../src/rules/commands.ts';
import { playerView } from '../src/rules/sight.ts';
import { describe as tell, discoveries } from '../src/screens/words.ts';
import { BARBARIANS } from '../src/rules/state.ts';
import { toPlay } from '../src/screens/fights.ts';
import { city, drawn, gameOn, unit } from './drawn.ts';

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

it('acts out the player\'s own fights, and ends one with its winner taking the ground', () => {
  const [mine, foe, other] = [{ ...unit('horsemen', 1), id: 1 }, unit('warriors', 2, BARBARIANS), unit('warriors', 7, 1)];
  const clash = { from: 1, tile: 2, blows: [true], promoted: false, won: true };
  const { fights, walks } = toPlay(
    [
      { type: 'battle', ...clash, attacker: mine, defender: foe },
      { type: 'moved', unit: 1, path: [1, 2], stopped: false },
      { type: 'moved', unit: 1, path: [2, 3], stopped: false },
      { type: 'battle', ...clash, attacker: other, defender: foe },
    ],
    playerView(gameOn(drawn('ggggggggg'), [mine]), 0),
  );
  expect(fights.map(({ advances }) => advances)).toEqual([true]);
  expect(walks.map(({ path }) => path)).toEqual([[2, 3]]);
});
