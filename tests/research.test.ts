import { describe, expect, it } from 'vitest';
import { buildable, costOf } from '../src/rules/cities/build.ts';
import { pantrySize } from '../src/rules/cities/growth.ts';
import { cityYield, tileYield } from '../src/rules/cities/yields.ts';
import { defenseOf } from '../src/rules/combat/battle.ts';
import { applyCommand } from '../src/rules/commands.ts';
import type { Command } from '../src/rules/commands.ts';
import { content, FACES, techType } from '../src/rules/content/index.ts';
import { standings } from '../src/rules/ending.ts';
import { eraProgress } from '../src/rules/research/era.ts';
import { addBeakers, tidyQueue, turnsToLearn } from '../src/rules/research/learn.ts';
import { scienceOf } from '../src/rules/research/science.ts';
import { canLearn, faceLevel, lockedLinks, techsOf, unlockedBy, wayTo } from '../src/rules/research/tree.ts';
import { playerView } from '../src/rules/sight.ts';
import type { GameState, Research } from '../src/rules/state.ts';
import { turnsToImprove, whyNotImprove } from '../src/rules/units/workers.ts';
import { city, drawn, gameOn, knowing, unit } from './drawn.ts';

const FIELD = drawn(...Array.from({ length: 9 }, () => 'ggggggggggggggg'));
const ALL = techsOf('ancient').map(({ id }) => id);
/** Our capital at 32, and a rival city far from it. */
function realm(research: Partial<Research> = {}, units = [unit('warriors', 32), unit('warriors', 100, 1)]): GameState {
  const game = gameOn(FIELD, units, [{ ...city(32), size: 4, buildings: ['palace'] }, { ...city(100, 1), size: 4, buildings: ['palace'] }]);
  game.research[0] = { ...game.research[0], ...research };
  return game;
}
function play(state: GameState, command: Command) {
  const result = applyCommand(state, state.active, command);
  if (!result.ok) throw new Error(result.reason);
  return result;
}
const refusal = (state: GameState, command: Command) => {
  const result = applyCommand(state, state.active, command);
  return result.ok ? null : result.reason;
};

describe('the tech tree', () => {
  it('opens a level once every tech in the levels below it on that face is known', () => {
    const open = (known: string[], id: string) => canLearn(known, 'ancient', techType(id));
    expect(open([], 'warrior-code')).toBe(true);
    expect(open([], 'archery')).toBe(false);
    expect(open(['warrior-code'], 'archery')).toBe(true);
    // Both techs of the first logistical level come before the second.
    expect(open(['the-wheel'], 'road-building')).toBe(false);
    expect(open(['horseback-riding', 'the-wheel'], 'road-building')).toBe(true);
    expect(FACES.map((face) => faceLevel(ALL, 'ancient', face))).toEqual([5, 5, 4, 5]);
    expect(wayTo(['the-wheel'], techType('road-building'))).toEqual(['horseback-riding', 'road-building']);
  });

  it('gives every Ancient tech at most one link, always to a neighbouring face', () => {
    const linked = content.techLinks.flatMap(({ techs }) => techs);
    expect(new Set(linked).size).toBe(linked.length);
    for (const { techs } of content.techLinks) {
      const [a, b] = techs.map((id) => FACES.indexOf(techType(id).face));
      expect(Math.abs(a - b) % 2).toBe(1);
    }
    // One prize on each seam of the box.
    const seams = content.techLinks.filter((link) => link.prize).map(({ techs }) => techs.map((id) => techType(id).face).sort().join());
    expect(seams).toHaveLength(4);
    expect(new Set(seams).size).toBe(4);
  });

  it('brings units and buildings at different points', () => {
    const names = ['archers', 'galley', 'horsemen', 'spearmen', 'chariot', 'granary', 'scriptorium'];
    const bringing = ['warrior-code', ...ALL.filter((id) => id !== 'warrior-code')].flatMap((tech, i, order) =>
      unlockedBy(order.slice(0, i), tech).map(({ id }) => [id, tech]));
    expect(Object.fromEntries(bringing)).toEqual({
      archers: 'archery', spearmen: 'bronze-working', horsemen: 'horseback-riding', chariot: 'mapmaking', galley: 'seafaring',
      granary: 'pottery', scriptorium: 'writing', harbour: 'seafaring', irrigation: 'irrigation',
    });
    const game = realm();
    const offered = (state: GameState) => buildable(state, state.cities[0]).map(({ id }) => id);
    expect(offered(game).filter((id) => names.includes(id))).toEqual([]);
    game.research[0].known = ['warrior-code', 'archery'];
    expect(offered(game).filter((id) => names.includes(id))).toEqual(['archers']);
    game.research[0].known = ALL;
    // The field has no coast for a galley.
    expect(offered(game)).toEqual(expect.arrayContaining(names.filter((id) => id !== 'galley')));
    // These wait for trade and diplomacy, whatever is known.
    expect(offered(game)).not.toContain('caravan');
    expect(offered(game)).not.toContain('envoy');
  });
});

describe('researching', () => {
  it('lines up three techs at most, in an order that can be followed', () => {
    const game = realm();
    const line = (...queue: string[]) => refusal(game, { type: 'research', queue });
    expect(line('warrior-code', 'archery', 'bronze-working')).toBeNull();
    expect(line('archery')).toMatch(/level below/);
    expect(line('warrior-code', 'warrior-code')).toMatch(/already in line/);
    expect(line('warrior-code', 'archery', 'agriculture', 'pottery')).toMatch(/Only 3/);
    expect(line('alchemy')).toMatch(/no such tech/);
    game.research[0].known = ['warrior-code'];
    expect(line('warrior-code')).toMatch(/already known/);
    expect(line()).toBeNull();
    // Taking one out drops what needed it.
    expect(tidyQueue(knowing(), 'ancient', ['archery', 'agriculture'])).toEqual(['agriculture']);
  });

  it('carries leftover beakers to the next tech, and keeps them when nothing is picked', () => {
    const game = realm({ queue: ['warrior-code', 'agriculture'] });
    const cost = techType('warrior-code').beakers;
    const [event] = addBeakers(game, 0, cost + 3);
    expect(event).toEqual({ type: 'discovered', civ: 0, tech: 'warrior-code', place: 1, next: 'agriculture', link: undefined, prize: undefined });
    expect(game.research[0]).toMatchObject({ known: ['warrior-code'], queue: ['agriculture'], spent: { agriculture: 3 }, spare: 0 });
    addBeakers(game, 0, 100);
    expect(game.research[0]).toMatchObject({ known: ['warrior-code', 'agriculture'], queue: [], spare: 103 - techType('agriculture').beakers });
  });

  it('keeps what was put into a tech when another is picked', () => {
    let state = realm({ queue: ['warrior-code'] });
    addBeakers(state, 0, 10);
    ({ state } = play(state, { type: 'research', queue: ['agriculture', 'warrior-code'] }));
    expect(state.research[0]).toMatchObject({ queue: ['agriculture', 'warrior-code'], spent: { 'warrior-code': 10 } });
    expect(turnsToLearn(state.research[0], 4)).toEqual([8, 14]);
    expect(turnsToLearn(state.research[0], 0)).toEqual([null, null]);
  });

  it('makes science at the end of each turn, so the first tech takes 5 to 7 turns', () => {
    let state = realm({ queue: ['warrior-code'] });
    const science = scienceOf(state, 0);
    ({ state } = play(state, { type: 'end-turn' }));
    expect(state.research[0].spent['warrior-code']).toBe(science);
    const [turns] = turnsToLearn(realm({ queue: ['warrior-code'] }).research[0], science);
    expect(turns).toBeGreaterThanOrEqual(5);
    expect(turns).toBeLessThanOrEqual(7);
  });

  it('makes a tech cheaper for those without it, up to a cap', () => {
    const cost = techType('warrior-code').beakers;
    const game = realm({ queue: ['warrior-code'], spent: { 'warrior-code': cost } });
    addBeakers(game, 0, 0);
    expect(game.research[1].saved['warrior-code']).toBe(Math.round(cost * 0.1));
    game.research[1].saved['warrior-code'] = Math.floor(cost * 0.3);
    game.research[0] = { ...knowing(), queue: ['warrior-code'], spent: { 'warrior-code': cost } };
    addBeakers(game, 0, 0);
    expect(game.research[1].saved['warrior-code']).toBe(Math.floor(cost * 0.3));
  });

  it('gives a prize to the first realm to make its link, and to nobody else', () => {
    const almost = ALL.filter((id) => id !== 'horseback-riding');
    const game = realm({ known: almost, queue: ['horseback-riding'] });
    game.research[1] = { ...knowing(...almost), queue: ['horseback-riding'] };
    expect(addBeakers(game, 0, 500)[0]).toMatchObject({ link: ['archery', 'horseback-riding'], prize: 'horse-archers', place: 1 });
    expect(addBeakers(game, 1, 500)[0]).toMatchObject({ link: ['archery', 'horseback-riding'], prize: undefined, place: 2 });
    expect(game.contested).toEqual({ 'horse-archers': 0 });
    expect(game.research.map(({ places }) => places)).toEqual([{ 'horseback-riding': 1 }, { 'horseback-riding': 2 }]);
    const offers = game.cities.map((home) => buildable(game, home).some(({ id }) => id === 'horse-archers'));
    expect(offers).toEqual([true, false]);
  });

  it('hides what other realms know', () => {
    const game = realm({ known: ['warrior-code'] });
    game.research[1] = knowing('agriculture');
    expect(playerView(game, 0).research).toEqual([game.research[0], knowing()]);
  });
});

describe('what techs do', () => {
  const after = (...known: string[]) => realm({ known });

  it('fills pantries, and feeds the capital', () => {
    const stocked = { ...city(32), buildings: ['granary'] };
    expect(pantrySize(after('pottery'), stocked)).toBeGreaterThan(pantrySize(after(), stocked));
    const food = (game: GameState) => game.cities.map((home) => cityYield(game, home, []).food);
    const [plain, theirs] = food(after());
    expect(food(after('agriculture'))).toEqual([plain + 1, theirs]);
  });

  it('makes building cheaper', () => {
    const cost = (kind: 'unit' | 'building', id: string, ...known: string[]) => costOf(after(...known), 0, { kind, id });
    const palisade = cost('building', 'palisade');
    expect(cost('building', 'palisade', 'fortification')).toEqual(palisade);
    expect(cost('building', 'palisade', 'fortification', 'masonry').wood).toBe(Math.floor(palisade.wood * 0.9));
    expect(cost('unit', 'horsemen', 'formation-drill').wood).toBe(cost('unit', 'horsemen').wood);
    expect(cost('unit', 'warriors', 'formation-drill').ore).toBe(cost('unit', 'warriors').ore - 1);
  });

  it('never takes back what was paid when something gets cheaper', () => {
    const game = after('fortification', 'masonry');
    game.cities[0].projects = [{ kind: 'building', id: 'palisade', ...costOf(after(), 0, { kind: 'building', id: 'palisade' }) }];
    const { state, events } = play(game, { type: 'end-turn' });
    expect(events).toContainEqual(expect.objectContaining({ type: 'built', item: { kind: 'building', id: 'palisade' } }));
    expect(state.cities[0].wood).toBeGreaterThanOrEqual(game.cities[0].wood);
  });

  it('helps units see, hold walls and heal', () => {
    const [scout, guard] = [unit('scout', 65), { ...unit('warriors', 32), hitPoints: 4 }];
    const foe = unit('warriors', 33, 1);
    const seen = (contested: GameState['contested']) => {
      const game = realm({ known: ['mapmaking', 'calendar'] }, [scout]);
      return playerView({ ...game, contested }, 0).fog.filter((fog) => fog === 'visible').length;
    };
    expect(seen({ 'star-charts': 0 })).toBeGreaterThan(seen({ 'star-charts': 1 }));
    const walled = (...known: string[]) => {
      const game = after(...known);
      game.cities[0].buildings.push('palisade');
      return defenseOf(game, guard, foe);
    };
    expect(walled('fortification')).toBeCloseTo(walled() + 0.1);
    expect(defenseOf(after('fortification'), guard, foe)).toBe(defenseOf(after(), guard, foe));
    const rested = (...known: string[]) => {
      const game = realm({ known }, [guard]);
      game.cities[0].buildings.push('workshop');
      return play(game, { type: 'end-turn' }).state.units[0].hitPoints;
    };
    expect(rested('bronze-working')).toBe(rested() + 1);
  });

  it('makes workers faster', () => {
    const worker = unit('workers', 33);
    const road = turnsToImprove(after(), worker, 'road');
    expect(turnsToImprove(after('the-wheel'), worker, 'road')).toBe(road - 1);
    expect(turnsToImprove(after('the-wheel', 'road-building'), worker, 'road')).toBe(road - 2);
    const holder = (civ: number) => ({ ...after('bronze-working', 'irrigation'), contested: { 'faster-farms': civ } });
    expect(turnsToImprove(holder(0), worker, 'farm')).toBeLessThan(turnsToImprove(holder(1), worker, 'farm'));
  });

  it('lets workers irrigate a farm once irrigation is known', () => {
    const worker = unit('workers', 33);
    const game = after('irrigation');
    expect(whyNotImprove(after(), worker, 'irrigation')).toMatch(/knows irrigation/);
    expect(whyNotImprove(game, worker, 'irrigation')).toMatch(/over a farm/);
    game.works = { 33: { improvement: 'farm' } };
    expect(whyNotImprove(game, worker, 'irrigation')).toBeNull();
    const farmed = tileYield(game, 33).food;
    game.works = { 33: { improvement: 'irrigation' } };
    expect(tileYield(game, 33).food).toBe(farmed + 1);
    expect(whyNotImprove(game, worker, 'farm')).toMatch(/already/);
  });

  it('adds science from a Scriptorium and from links as they line up', () => {
    const lettered = after();
    lettered.cities[0].buildings.push('scriptorium');
    expect(scienceOf(lettered, 0)).toBeGreaterThan(scienceOf(after(), 0));
    expect(lockedLinks(ALL)).toHaveLength(7);
    expect(scienceOf(after(...ALL), 0)).toBeGreaterThan(scienceOf(after(), 0));
  });
});

describe('leaving an era', () => {
  /** A realm that has done all the Ancient era asks. */
  function ready(): GameState {
    const game = realm({ known: ALL }, Array.from({ length: 6 }, (_, i) => unit('warriors', 32 + i)));
    game.cities[0].buildings = content.buildings.filter((building) => building.era === 'ancient').map(({ id }) => id);
    game.works = Object.fromEntries([31, 33, 17, 47].map((tile) => [tile, { improvement: 'farm' }]));
    return game;
  }

  it('needs level 2 on every face, most of the research, units, buildings and farms or mines', () => {
    expect(eraProgress(ready(), 0, 'ancient').ready).toBe(true);
    const short = (change: (game: GameState) => void) => {
      const game = ready();
      change(game);
      return eraProgress(game, 0, 'ancient').ready;
    };
    expect(short((game) => game.units.pop())).toBe(false);
    expect(short((game) => (game.cities[0].buildings = ['palace']))).toBe(false);
    expect(short((game) => (game.works = {}))).toBe(false);
    expect(short((game) => (game.research[0].known = ALL.filter((id) => id !== 'mysticism')))).toBe(false);
    expect(short((game) => (game.research[0].known = ALL.filter((id) => techType(id).level <= 2)))).toBe(false);
  });

  it('happens by itself, and ends the game for now', () => {
    const { state, events } = play(ready(), { type: 'end-turn' });
    expect(events.slice(-2)).toEqual([{ type: 'era-began', civ: 0, era: 'classical' }, { type: 'game-over', civ: 0 }]);
    expect(state.civs.map(({ era }) => era)).toEqual(['classical', 'ancient']);
    expect(state.outcome).toEqual({ winner: 0, scores: [ALL.length + 2, 2] });
    expect(refusal(state, { type: 'end-turn' })).toMatch(/game is over/);
  });

  it('ranks the winner first, and the others by score', () => {
    expect(standings({ winner: 1, scores: [9, 4, 2, 12] })).toEqual([1, 3, 0, 2]);
  });
});
