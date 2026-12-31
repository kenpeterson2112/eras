import { describe, expect, it } from 'vitest';
import { applyCommand } from '../src/rules/commands.ts';
import type { Command, GameEvent } from '../src/rules/commands.ts';
import { playerView } from '../src/rules/sight.ts';
import { BARBARIANS } from '../src/rules/state.ts';
import type { GameState, Unit } from '../src/rules/state.ts';
import { routeTo, turnsAlong } from '../src/rules/units/journey.ts';
import { reachable } from '../src/rules/units/movement.ts';
import { waitingUnits } from '../src/rules/units/waiting.ts';
import { openRecord, SAVE_VERSION } from '../src/saves/format.ts';
import { drawn, gameOn, unit } from './drawn.ts';

const field = () => drawn('ggggggggg', 'ggggggggg', 'ggggggggg');
const seen = (state: GameState) => {
  state.civs[0].explored.fill(true);
  return state;
};
function play(state: GameState, command: Command, civ = 0): { state: GameState; events: GameEvent[] } {
  const result = applyCommand(state, civ, command);
  if (!result.ok) throw new Error(result.reason);
  return result;
}
const round = (state: GameState) => play(play(state, { type: 'end-turn' }).state, { type: 'end-turn' }, 1);
const send = (state: GameState, { id }: Unit, to: number) => play(state, { type: 'go-to', unit: id, to });

describe('going somewhere far away', () => {
  it('walks on by itself each turn, and arrives when it said it would', () => {
    const walker = unit('warriors', 9);
    let { state, events } = send(seen(gameOn(field(), [walker])), walker, 14);
    expect(events.at(-1)).toEqual({ type: 'sent', civ: 0, unit: walker.id, turns: 4 });
    for (let turn = 1; turn <= 4; turn++) {
      expect(state.units[0].goal).toBe(14);
      ({ state, events } = round(state));
      expect(events.filter((e) => e.type === 'moved')).toHaveLength(1);
    }
    expect(state.units[0].tile).toBe(14);
    expect(state.units[0].goal).toBeUndefined();
  });

  it('is left out of the unit cycle, until any other order ends the trip', () => {
    const scout = unit('scout', 9);
    const { state } = send(seen(gameOn(drawn('fffffffff', 'gffffffff', 'fffffffff'), [scout])), scout, 14);
    expect(waitingUnits(playerView({ ...state, units: [{ ...state.units[0], movesLeft: 1 }] }, 0))).toEqual([]);
    for (const command of [{ type: 'halt', unit: scout.id }, { type: 'stay', unit: scout.id }] as const)
      expect(play(state, command).state.units[0].goal).toBeUndefined();
  });

  it('goes round what it cannot cross, and prefers the quicker way', () => {
    const scout = unit('scout', 9);
    const lake = seen(gameOn(drawn('ggggggggg', 'gwwwwwwwg', 'ggggggggg'), [scout]));
    expect(routeTo(playerView(lake, 0), scout, 17)!.every((tile) => lake.map.terrain[tile] === 'grassland')).toBe(true);
    const walker = unit('scout', 9);
    const woods = seen(gameOn(drawn('ggggggggg', 'gfffffffg', 'fffffffff'), [walker]));
    expect(routeTo(playerView(woods, 0), walker, 17)!.filter((tile) => woods.map.terrain[tile] === 'forest')).toEqual([]);
  });

  it('gives nothing away about land nobody has seen', () => {
    const plan = (map: string[]) => {
      const scout = { ...unit('scout', 9), id: 1 };
      const view = playerView(gameOn(drawn(...map), [scout]), 0);
      const route = routeTo(view, scout, 17)!;
      return { route, turns: turnsAlong(view, scout, route) };
    };
    expect(plan(['ggggggggg', 'ggggwwwww', 'ggggggggg'])).toEqual(plan(['ggggggggg', 'ggggggggg', 'ggggggggg']));
  });

  it('gives up when the goal turns out to be out of reach', () => {
    const scout = unit('scout', 9);
    let { state } = send(gameOn(drawn('gggggwwgg', 'gggggwwgg', 'gggggwwgg'), [scout]), scout, 17);
    const events: GameEvent[] = [];
    for (let i = 0; i < 6; i++) {
      const next = round(state);
      state = next.state;
      events.push(...next.events);
    }
    expect(events).toContainEqual({ type: 'halted', civ: 0, unit: scout.id, reason: 'blocked' });
    expect(state.units[0].goal).toBeUndefined();
  });

  it('refuses a place it can see no way to', () => {
    const scout = unit('scout', 9);
    const state = seen(gameOn(drawn('ggggwwggg', 'ggggwwggg', 'ggggwwggg'), [scout]));
    expect(applyCommand(state, 0, { type: 'go-to', unit: scout.id, to: 17 })).toMatchObject({ ok: false });
    expect(applyCommand(state, 0, { type: 'go-to', unit: scout.id, to: 9 })).toMatchObject({ ok: false });
    expect(applyCommand(state, 0, { type: 'go-to', unit: scout.id, to: 999 })).toMatchObject({ ok: false });
  });

  it('stops for raiders nearby, with its moves in hand, but not for a camp guard', () => {
    const start = (job?: string) => {
      const walker = unit('warriors', 9);
      const raider: Unit = { ...unit('warriors', 12, BARBARIANS), job };
      const { state } = send(seen(gameOn(field(), [walker])), walker, 17);
      // Warriors see one tile, so a scout spots the raider for them.
      state.units.push(raider, { ...unit('scout', 2), job: 'stay' });
      return round(state);
    };
    const stopped = start();
    expect(stopped.events.some((e) => e.type === 'halted' && e.reason === 'danger')).toBe(true);
    expect(stopped.state.units[0]).toMatchObject({ movesLeft: 1 });
    expect(start('fortify').events.some((e) => e.type === 'halted' && e.reason === 'danger')).toBe(false);
  });

  it('takes a ship along the coast, and settlers to a ship', () => {
    const ship = unit('galley', 1);
    const crew = unit('settlers', 18);
    const map = drawn('wwwwwwwww', 'ggggggggg', 'ggggggggg');
    const state = seen(gameOn(map, [ship, crew]));
    expect(send(state, ship, 8).events.at(-1)).toMatchObject({ type: 'sent', turns: 2 });
    let boarding = send(state, crew, 1).state;
    for (let i = 0; i < 3; i++) boarding = round(boarding).state;
    expect(boarding.units[1]).toMatchObject({ tile: 1, aboard: ship.id });
    expect(boarding.units[1].goal).toBeUndefined();
  });

  it('lets a ship onto a coastal tile it can see, whether or not the land beside it has been seen', () => {
    // The ship starts by the near shore. The far shore is still dark, but the water in front of it is not.
    const map = drawn('gggdggggg', 'gwwdggggg', 'gggwwwwww', 'dddddgggg');
    const ship = unit('galley', 11);
    const state = gameOn(map, [ship]);
    state.civs[0].explored = map.terrain.map((kind, tile) => kind === 'shallows' || tile === 11);
    const view = playerView(state, 0);
    const shallows = [21, 22, 23];
    expect([...reachable(view, ship).keys()]).toEqual(expect.arrayContaining(shallows));
    expect(play(state, { type: 'move', unit: ship.id, to: 23 }).state.units[0].tile).toBe(23);
    const trip = send(state, ship, 26);
    expect(trip.events.at(-1)).toMatchObject({ type: 'sent', turns: 1 });
    expect(round(trip.state).state.units[0].tile).toBe(26);
  });

  it('is kept in a save', () => {
    const walker = unit('warriors', 9);
    const { state } = send(seen(gameOn(field(), [walker])), walker, 14);
    expect(openRecord(SAVE_VERSION, JSON.parse(JSON.stringify(state)))).toMatchObject({ ok: true, state: { units: [{ goal: 14 }] } });
  });
});

describe('exploring', () => {
  const explore = (state: GameState, { id }: Unit) => play(state, { type: 'explore', unit: id });

  it('sees all a scout can walk to, then asks for orders', () => {
    const scout = unit('scout', 0);
    const strip = 'g'.repeat(16);
    const island = drawn(strip, strip, strip, strip, strip, strip, 'd'.repeat(16), 'd'.repeat(16), 'd'.repeat(16), strip);
    let { state, events } = explore(gameOn(island, [scout]), scout);
    let turns = 0;
    for (; state.units[0].job; turns++) {
      expect(turns).toBeLessThan(40);
      expect(waitingUnits(playerView(state, 0))).toEqual([]);
      ({ state, events } = round(state));
    }
    expect(events).toContainEqual({ type: 'explored', civ: 0, unit: scout.id });
    // The far shore is out of sight, three tiles off.
    expect(state.civs[0].explored.slice(0, 16 * 7).every(Boolean)).toBe(true);
    // It may have used its last move to finish.
    ({ state } = round(state));
    expect(waitingUnits(playerView(state, 0))).toHaveLength(1);
    expect(applyCommand(state, 0, { type: 'explore', unit: scout.id }).ok).toBe(false);
  });

  it('gives nothing away about land nobody has seen', () => {
    const first = (far: string) => {
      const scout = { ...unit('scout', 9), id: 1 };
      const { events } = explore(gameOn(drawn(`ggg${far}`, `ggg${far}`, `ggg${far}`), [scout]), scout);
      return events.find((e) => e.type === 'moved')!.path[1];
    };
    expect(first('gggggg')).toBe(first('dddddd'));
  });

  it('opens huts it comes across', () => {
    const scout = unit('scout', 9);
    const state = { ...seen(gameOn(field(), [scout])), huts: [11] };
    expect(explore(state, scout).events.some((e) => e.type === 'hut-opened')).toBe(true);
  });

  it('stops when raiders are near, or when told to', () => {
    const scout = unit('scout', 9);
    const long = drawn('g'.repeat(20), 'g'.repeat(20), 'g'.repeat(20));
    const { state } = explore(gameOn(long, [{ ...scout, tile: 20 }]), scout);
    expect(play(state, { type: 'halt', unit: scout.id }).state.units[0].job).toBeUndefined();
    const raided = { ...state, units: [...state.units, unit('warriors', state.units[0].tile + 3, BARBARIANS)] };
    const next = round(raided);
    expect(next.events).toContainEqual({ type: 'halted', civ: 0, unit: scout.id, reason: 'danger' });
    expect(next.state.units[0].job).toBeUndefined();
  });

  it('is for scouts only', () => {
    const walker = unit('warriors', 9);
    expect(applyCommand(gameOn(field(), [walker]), 0, { type: 'explore', unit: walker.id }).ok).toBe(false);
  });
});

describe('sentry', () => {
  const guard = () => {
    const sentry = unit('warriors', 9);
    const spotter = { ...unit('scout', 1), job: 'stay' };
    return { sentry, state: play(gameOn(field(), [sentry, spotter]), { type: 'sentry', unit: sentry.id }).state };
  };

  it('sleeps through quiet turns, and is left out of the unit cycle', () => {
    let { state } = guard();
    for (let i = 0; i < 3; i++) state = round(state).state;
    expect(state.units[0].job).toBe('sentry');
    expect(waitingUnits(playerView(state, 0))).toEqual([]);
  });

  it('wakes when raiders come near, but not for a camp guard', () => {
    for (const job of [undefined, 'fortify']) {
      const { sentry, state } = guard();
      state.units.push({ ...unit('warriors', 11, BARBARIANS), job });
      const next = round(state);
      const woken = next.events.filter((e) => e.type === 'woken');
      expect(woken).toEqual(job ? [] : [{ type: 'woken', civ: 0, unit: sentry.id }]);
      expect(waitingUnits(playerView(next.state, 0)).map(({ id }) => id)).toEqual(job ? [] : [sentry.id]);
    }
  });

  it('is not woken by raiders nobody can see', () => {
    const { state } = guard();
    state.units[1].tile = 26;
    state.units.push(unit('warriors', 11, BARBARIANS));
    state.civs[0].explored.fill(false);
    const next = round(state).state;
    expect(playerView(next, 0).units.some((u) => u.civ === BARBARIANS)).toBe(false);
    expect(next.units[0].job).toBe('sentry');
  });
});
