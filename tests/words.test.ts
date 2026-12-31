import { expect, it } from 'vitest';
import type { GameEvent } from '../src/rules/commands.ts';
import { playerView } from '../src/rules/sight.ts';
import { battleReports, describe as tell, discoveries, finished } from '../src/screens/words.ts';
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

it('says little when a turn passes, and leaves what cities finish to their own screens', () => {
  const home = city(4);
  const [ours, foe] = [unit('warriors', 3), unit('warriors', 2, BARBARIANS)];
  const view = playerView(gameOn(drawn('ggggggggg'), [ours], [home]), 0);
  const built = { type: 'built', civ: 0, city: home.id } as const;
  const fight = { type: 'battle', from: 2, tile: 3, blows: [true], promoted: false, attacker: foe, defender: ours } as const;
  const passed: GameEvent[] = [
    { ...built, item: { kind: 'unit', id: 'warriors' } },
    { ...built, item: { kind: 'building', id: 'granary' } },
    { ...built, item: { kind: 'repair', id: 'palisade' } },
    { ...built, civ: 1, city: 99, item: { kind: 'building', id: 'granary' } },
    { type: 'resized', civ: 0, city: home.id, size: 2, grew: true },
    { type: 'improved', civ: 0, tile: 5, improvement: 'farm', levelled: false },
    { type: 'era-began', civ: 1, era: 'classical' },
    { ...fight, blows: [...fight.blows], won: false },
    { type: 'turn-began', civ: 0, turn: 2 },
  ];
  expect(tell(passed, view)).toEqual([]);
  expect([...finished(passed, view)]).toEqual([[home.id, ['Granary finished', 'Palisade repaired']]]);
  // Bad news is still told.
  expect(tell([...passed, { type: 'robbed', civ: 0, city: home.id, wood: 3, ore: 0, lost: 0 }], view)).toEqual([expect.stringMatching(/^Raiders reached Thebes/)]);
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

it('tells how the player\'s own fights went, their unit first', () => {
  const [mine, foe] = [unit('archers', 1), { ...unit('warriors', 2, BARBARIANS), hitPoints: 4 }];
  const clash = { from: 1, tile: 2, promoted: true };
  const told = (event: object) => battleReports([{ ...clash, ...event } as GameEvent], 0);
  expect(told({ type: 'battle', attacker: mine, defender: foe, won: true, blows: [true, false, true] })).toEqual([
    {
      title: 'Victory', good: true, note: 'Our troops are veterans now',
      sides: [{ name: 'Our Archers', before: 10, after: 8 }, { name: 'Barbarian Warriors', before: 4, after: 0 }],
    },
  ]);
  // The raiders are the ones who learn from beating us.
  expect(told({ type: 'battle', attacker: foe, defender: mine, won: true, blows: [true, true, true, true, true] })).toMatchObject([
    { title: 'We lost the fight', good: false, note: undefined, sides: [{ name: 'Our Archers', after: 0 }, { name: 'Barbarian Warriors', after: 4 }] },
  ]);
  expect(told({ type: 'battle', attacker: foe, defender: mine, won: false, blows: [false, false] })).toMatchObject([{ title: 'We held them off', good: true }]);
  // A shot takes no more than its limit, however many land, and the shooter is never hurt.
  expect(told({ type: 'shot', attacker: mine, defender: foe, damage: 2, blows: [true, true, false] })).toMatchObject([
    { title: 'Our shots hit', good: true, sides: [{ after: 10 }, { after: 2 }] },
  ]);
  expect(told({ type: 'battle', attacker: { ...mine, civ: 1 }, defender: foe, won: true, blows: [true, true] })).toEqual([]);
});
