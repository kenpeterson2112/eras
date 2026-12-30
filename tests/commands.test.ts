import { describe, expect, it } from 'vitest';
import { playRivals } from '../src/players/rivals.ts';
import { applyCommand } from '../src/rules/commands.ts';
import type { Command, GameEvent } from '../src/rules/commands.ts';
import { distance } from '../src/rules/map/hex.ts';
import { defaultSetup, newGame } from '../src/rules/new-game.ts';
import { playerView } from '../src/rules/sight.ts';
import type { GameState } from '../src/rules/state.ts';
import { reachable } from '../src/rules/units/movement.ts';
import { city, drawn, gameOn, unit } from './drawn.ts';

const field = () => drawn('ggggggggg', 'ggggggggg', 'ggggggggg', 'ggggggggg', 'ggggggggg');
const at = (row: number, column: number) => row * 9 + column;

function play(state: GameState, command: Command, civ = 0): { state: GameState; events: GameEvent[] } {
  const result = applyCommand(state, civ, command);
  if (!result.ok) throw new Error(result.reason);
  return result;
}
const refusal = (state: GameState, command: Command, civ = 0) => {
  const result = applyCommand(state, civ, command);
  return result.ok ? null : result.reason;
};

describe('moving', () => {
  it('moves a unit, spends its moves and uncovers the map', () => {
    const scout = unit('scout', at(2, 2));
    const before = gameOn(field(), [scout]);
    const frozen = structuredClone(before);
    const { state, events } = play(before, { type: 'move', unit: scout.id, to: at(2, 4) });
    expect(state.units[0]).toMatchObject({ tile: at(2, 4), movesLeft: 0 });
    expect(events).toEqual([{ type: 'moved', unit: scout.id, path: [at(2, 2), at(2, 3), at(2, 4)], stopped: false }]);
    expect(state.civs[0].explored[at(2, 6)]).toBe(true);
    expect(before.civs[0].explored[at(2, 6)]).toBe(false);
    expect(before).toEqual(frozen);
  });

  it('refuses what is not allowed, and says why', () => {
    const mine = unit('warriors', at(2, 2));
    const theirs = unit('warriors', at(4, 8), 1);
    const state = gameOn(field(), [mine, theirs]);
    expect(refusal(state, { type: 'move', unit: mine.id, to: at(2, 4) })).toMatch(/cannot get there/);
    expect(refusal(state, { type: 'move', unit: mine.id, to: at(2, 2) })).toMatch(/cannot get there/);
    expect(refusal(state, { type: 'move', unit: theirs.id, to: at(4, 7) })).toMatch(/not yours/);
    expect(refusal(state, { type: 'move', unit: theirs.id, to: at(4, 7) }, 1)).toMatch(/not your turn/);
  });

  it('allows exactly the tiles it offers', () => {
    const game = newGame({ ...defaultSetup('284113'), size: 'small' });
    const scout = game.units.find((u) => u.civ === 0 && u.type === 'scout')!;
    const offered = reachable(playerView(game, 0), scout);
    for (let to = 0; to < game.map.terrain.length; to++) {
      const result = applyCommand(game, 0, { type: 'move', unit: scout.id, to });
      expect(result.ok).toBe(offered.has(to));
      if (result.ok) expect(result.state.units.find((u) => u.id === scout.id)!.movesLeft).toBe(offered.get(to));
    }
  });

  it('stops beside an enemy that was hidden when the move began', () => {
    const rider = { ...unit('scout', at(2, 1)), movesLeft: 4 };
    const hidden = unit('warriors', at(2, 5), 1);
    const state = gameOn(field(), [rider, hidden]);
    state.civs[0].explored.fill(true);
    const { state: after, events } = play(state, { type: 'move', unit: rider.id, to: at(2, 5) });
    expect(after.units[0]).toMatchObject({ tile: at(2, 4), movesLeft: 0 });
    expect(events[0]).toMatchObject({ stopped: true });
  });
});

describe('founding cities', () => {
  it('turns settlers into a city that claims and sees its land', () => {
    const settlers = unit('settlers', at(2, 4));
    const { state, events } = play(gameOn(field(), [settlers]), { type: 'found-city', unit: settlers.id });
    expect(state.units).toEqual([]);
    expect(state.cities).toMatchObject([{ civ: 0, name: 'Thebes', tile: at(2, 4), size: 1 }]);
    expect(events).toMatchObject([{ type: 'city-founded' }]);
    expect(playerView(state, 0).owners.filter((owner) => owner === 0)).toHaveLength(19);
    expect(playerView(state, 0).fog[at(2, 6)]).toBe('visible');
  });

  it('names each city once', () => {
    let state = gameOn(field(), [at(0, 0), at(0, 4), at(4, 0), at(4, 4)].map((tile) => unit('settlers', tile)));
    for (const { id } of state.units) state = play(state, { type: 'found-city', unit: id }).state;
    expect(state.cities.map((c) => c.name)).toEqual(['Thebes', 'Memphis', 'Abydos', 'Elephantine']);
    expect(new Set(state.cities.map((c) => c.id)).size).toBe(4);
  });

  it.each([
    ['too close to a city', unit('settlers', at(2, 4)), [city(at(2, 2))], /Too close/],
    ['on a mountain', unit('settlers', at(0, 8)), [], /mountains/],
    ['with no moves left', { ...unit('settlers', at(2, 4)), movesLeft: 0 }, [], /next turn/],
    ['with the wrong unit', unit('scout', at(2, 4)), [], /Scout cannot/],
  ])('refuses %s', (_, founder, cities, reason) => {
    const map = field();
    map.terrain[at(0, 8)] = 'mountains';
    expect(refusal(gameOn(map, [founder], cities), { type: 'found-city', unit: founder.id })).toMatch(reason);
  });
});

describe('turns', () => {
  it('passes round every civ, then starts a new turn with fresh moves', () => {
    const scout = unit('scout', at(2, 2));
    let state = play(gameOn(field(), [scout, unit('scout', at(2, 8), 1)]), { type: 'move', unit: scout.id, to: at(2, 4) }).state;
    state = play(state, { type: 'end-turn' }).state;
    expect(state).toMatchObject({ turn: 1, active: 1 });
    expect(state.units[0].movesLeft).toBe(0);
    state = play(state, { type: 'end-turn' }, 1).state;
    expect(state).toMatchObject({ turn: 2, active: 0 });
    expect(state.units[0].movesLeft).toBe(2);
  });

  it('has every rival settle, then hands the turn back', () => {
    const game = newGame({ ...defaultSetup('284113'), size: 'small' });
    const { state } = playRivals(play(game, { type: 'end-turn' }).state, 0);
    expect(state).toMatchObject({ turn: 2, active: 0 });
    expect(state.cities.map((c) => c.civ).sort()).toEqual(state.civs.slice(1).map((c) => c.id));
  });

  it('has rivals walk extra settlers to land of their own', () => {
    let state = newGame({ ...defaultSetup('284113'), opening: 'three-families' });
    for (let turn = 0; turn < 15; turn++) state = playRivals(play(state, { type: 'end-turn' }).state, 0).state;
    for (const { id } of state.civs.slice(1)) expect(state.cities.filter((c) => c.civ === id).length).toBeGreaterThan(1);
  });

  it('plays 40 turns by the rules, and replays them from the setup and commands alone', () => {
    const setup = { ...defaultSetup('Punt'), size: 'small' as const };
    let state = newGame(setup);
    for (let turn = 0; turn < 40; turn++) {
      for (const { id } of state.units.filter((u) => u.civ === 0)) {
        const mover = state.units.find((u) => u.id === id)!;
        const tiles = [...reachable(playerView(state, 0), mover).keys()].sort((a, b) => a - b);
        if (tiles.length) state = play(state, { type: 'move', unit: id, to: tiles[(turn * 7 + id) % tiles.length] }).state;
        const settled = applyCommand(state, 0, { type: 'found-city', unit: id });
        if (settled.ok && turn > 2) state = settled.state;
      }
      state = playRivals(play(state, { type: 'end-turn' }).state, 0).state;
    }
    expect(state.turn).toBe(41);
    for (const a of state.cities)
      for (const b of state.cities) if (a !== b) expect(distance(state.map, a.tile, b.tile)).toBeGreaterThanOrEqual(3);
    let replay = newGame(setup);
    for (const { civ, command } of state.history) replay = play(replay, command, civ).state;
    expect(replay).toEqual(state);
  });
});
