import { describe, expect, it } from 'vitest';
import { rivalCommand } from '../src/players/rivals.ts';
import { buildable, costOf } from '../src/rules/cities/build.ts';
import { pantrySize } from '../src/rules/cities/growth.ts';
import { cityYield } from '../src/rules/cities/yields.ts';
import { defenseOf } from '../src/rules/combat/battle.ts';
import { applyCommand } from '../src/rules/commands.ts';
import type { Command } from '../src/rules/commands.ts';
import { content, FACES, techType } from '../src/rules/content/index.ts';
import { eraProgress } from '../src/rules/research/era.ts';
import { addBeakers, tidyQueue, turnsToLearn } from '../src/rules/research/learn.ts';
import { scienceOf } from '../src/rules/research/science.ts';
import { canLearn, faceLevel, isUnlocked, lockedLinks, techsOf, unlockedBy, wayTo } from '../src/rules/research/tree.ts';
import { playerView } from '../src/rules/sight.ts';
import type { GameState, Research } from '../src/rules/state.ts';
import { turnsToImprove } from '../src/rules/units/workers.ts';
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
    expect(open([], 'hunting')).toBe(true);
    expect(open(['hunting'], 'archery')).toBe(false);
    expect(open(['hunting', 'bronze-working'], 'archery')).toBe(true);
    expect(open(['hunting', 'bronze-working'], 'mining')).toBe(false);
    expect(faceLevel(['hunting', 'bronze-working', 'archery'], 'ancient', 'military')).toBe(1);
    expect(FACES.map((face) => faceLevel(ALL, 'ancient', face))).toEqual([5, 5, 5, 5]);
    expect(wayTo(['hunting'], techType('archery'))).toEqual(['bronze-working', 'archery']);
  });

  it('gives every Ancient tech at most one link, always to a neighbouring face', () => {
    const linked = content.techLinks.flatMap(({ techs }) => techs);
    expect(new Set(linked).size).toBe(linked.length);
    for (const { techs } of content.techLinks) {
      const [a, b] = techs.map((id) => FACES.indexOf(techType(id).face));
      expect(Math.abs(a - b) % 2).toBe(1);
    }
    expect(content.techLinks.filter((link) => link.contested).map((link) => link.techs)).toEqual([['currency', 'writing']]);
  });

  it('brings Archers, Horsemen, Spearmen and Chariots at different points', () => {
    const names = ['archers', 'horsemen', 'spearmen', 'chariot'];
    const bringing = names.map((id) => {
      const type = content.units.find((u) => u.id === id)!;
      expect(isUnlocked([], type)).toBe(false);
      return ALL.find((tech, i) => unlockedBy(ALL.slice(0, i), tech).includes(type));
    });
    expect(new Set(bringing).size).toBe(4);
    const game = realm();
    const offered = (state: GameState) => buildable(state, state.cities[0]).map(({ id }) => id);
    expect(offered(game).filter((id) => names.includes(id))).toEqual([]);
    game.research[0].known = ['hunting', 'bronze-working', 'archery'];
    expect(offered(game).filter((id) => names.includes(id))).toEqual(['archers']);
    game.research[0].known = ALL;
    expect(offered(game)).toEqual(expect.arrayContaining(names));
    // These wait for trade and diplomacy, whatever is known.
    expect(offered(game)).not.toContain('caravan');
    expect(offered(game)).not.toContain('envoy');
  });
});

describe('researching', () => {
  it('lines up three techs at most, in an order that can be followed', () => {
    const game = realm();
    const line = (...queue: string[]) => refusal(game, { type: 'research', queue });
    expect(line('hunting', 'bronze-working', 'archery')).toBeNull();
    expect(line('hunting', 'archery')).toMatch(/level below/);
    expect(line('hunting', 'hunting')).toMatch(/already in line/);
    expect(line('hunting', 'bronze-working', 'pottery', 'ritual')).toMatch(/Only 3/);
    expect(line('alchemy')).toMatch(/no such tech/);
    game.research[0].known = ['hunting'];
    expect(line('hunting')).toMatch(/already known/);
    expect(line()).toBeNull();
    // Taking one out drops what needed it.
    expect(tidyQueue(knowing(), 'ancient', ['hunting', 'archery', 'pottery'])).toEqual(['hunting', 'pottery']);
  });

  it('carries leftover beakers to the next tech, and keeps them when nothing is picked', () => {
    const game = realm({ queue: ['hunting', 'pottery'] });
    const cost = techType('hunting').beakers;
    const [event] = addBeakers(game, 0, cost + 3);
    expect(event).toEqual({ type: 'discovered', civ: 0, tech: 'hunting', next: 'pottery', link: undefined, first: false });
    expect(game.research[0]).toMatchObject({ known: ['hunting'], queue: ['pottery'], spent: { pottery: 3 }, spare: 0 });
    addBeakers(game, 0, 100);
    expect(game.research[0]).toMatchObject({ known: ['hunting', 'pottery'], queue: [], spare: 103 - techType('pottery').beakers });
  });

  it('keeps what was put into a tech when another is picked', () => {
    let state = realm({ queue: ['hunting'] });
    addBeakers(state, 0, 10);
    ({ state } = play(state, { type: 'research', queue: ['pottery', 'hunting'] }));
    expect(state.research[0]).toMatchObject({ queue: ['pottery', 'hunting'], spent: { hunting: 10 } });
    expect(turnsToLearn(state.research[0], 4)).toEqual([8, 14]);
    expect(turnsToLearn(state.research[0], 0)).toEqual([null, null]);
  });

  it('makes science at the end of each turn, so the first tech takes 5 to 7 turns', () => {
    let state = realm({ queue: ['hunting'] });
    const science = scienceOf(state, 0);
    ({ state } = play(state, { type: 'end-turn' }));
    expect(state.research[0].spent.hunting).toBe(science);
    const [turns] = turnsToLearn(realm({ queue: ['hunting'] }).research[0], science);
    expect(turns).toBeGreaterThanOrEqual(5);
    expect(turns).toBeLessThanOrEqual(7);
  });

  it('makes a tech cheaper for those without it, up to a cap', () => {
    const cost = techType('hunting').beakers;
    const game = realm({ queue: ['hunting'], spent: { hunting: cost } });
    addBeakers(game, 0, 0);
    expect(game.research[1].saved.hunting).toBe(Math.round(cost * 0.1));
    game.research[1].saved.hunting = Math.floor(cost * 0.3);
    game.research[0] = { ...knowing(), queue: ['hunting'], spent: { hunting: cost } };
    addBeakers(game, 0, 0);
    expect(game.research[1].saved.hunting).toBe(Math.floor(cost * 0.3));
  });

  it('gives the first realm to make the contested link a record of it, once an era', () => {
    const almost = ALL.filter((id) => id !== 'writing');
    const game = realm({ known: almost, queue: ['writing'] });
    game.research[1] = { ...knowing(...almost), queue: ['writing'] };
    expect(addBeakers(game, 0, 500)[0]).toMatchObject({ link: ['currency', 'writing'], first: true });
    expect(addBeakers(game, 1, 500)[0]).toMatchObject({ link: ['currency', 'writing'], first: false });
    expect(game.contested).toEqual({ ancient: 0 });
  });

  it('hides what other realms know', () => {
    const game = realm({ known: ['hunting'] });
    game.research[1] = knowing('pottery');
    expect(playerView(game, 0).research).toEqual([game.research[0], knowing()]);
  });

  it('is picked by rivals too', () => {
    const game = realm();
    game.active = 1;
    game.units = [];
    game.cities[1].projects = [{ kind: 'building', id: 'granary', wood: 0, ore: 0 }];
    let command = rivalCommand(playerView(game, 1));
    for (let i = 0; i < 5 && command.type !== 'research'; i++) {
      Object.assign(game, play(game, command).state);
      command = rivalCommand(playerView(game, 1));
    }
    expect(command.type).toBe('research');
    expect(refusal(game, command)).toBeNull();
  });
});

describe('what techs do', () => {
  const after = (...known: string[]) => realm({ known });

  it('fills pantries, mines and purses', () => {
    const stocked = { ...city(32), buildings: ['granary'] };
    expect(pantrySize(after('pottery'), stocked)).toBeGreaterThan(pantrySize(after(), stocked));
    const dug = (...known: string[]) => {
      const game = after(...known);
      game.map = { ...FIELD, terrain: FIELD.terrain.map((t, tile) => (tile === 33 ? 'hills' : t)) };
      game.works = { 33: { improvement: 'mine' } };
      return cityYield(game, game.cities[0], [33]).ore;
    };
    expect(dug('mining')).toBeGreaterThan(dug());
    expect(play(after('currency'), { type: 'end-turn' }).state.civs[0].gold).toBe(1);
  });

  it('makes building cheaper', () => {
    const cost = (kind: 'unit' | 'building', id: string, ...known: string[]) => costOf(after(...known), 0, { kind, id });
    const palisade = cost('building', 'palisade');
    expect(cost('building', 'palisade', 'fortification')).toEqual({ wood: Math.floor(palisade.wood * 0.75), ore: Math.floor(palisade.ore * 0.75) });
    const horsemen = cost('unit', 'horsemen');
    expect(cost('unit', 'horsemen', 'animal-husbandry')).toEqual(horsemen);
    expect(cost('unit', 'horsemen', 'animal-husbandry', 'hunting').ore).toBe(Math.floor(horsemen.ore * 0.9));
    expect(cost('unit', 'horsemen', 'formation-drill').wood).toBe(horsemen.wood);
    expect(cost('unit', 'warriors', 'formation-drill').ore).toBe(cost('unit', 'warriors').ore - 1);
  });

  it('never takes back what was paid when something gets cheaper', () => {
    const game = after('fortification');
    game.cities[0].projects = [{ kind: 'building', id: 'palisade', ...costOf(after(), 0, { kind: 'building', id: 'palisade' }) }];
    const { state, events } = play(game, { type: 'end-turn' });
    expect(events).toContainEqual(expect.objectContaining({ type: 'built', item: { kind: 'building', id: 'palisade' } }));
    expect(state.cities[0].wood).toBeGreaterThanOrEqual(game.cities[0].wood);
  });

  it('helps units see, dig in, heal and move', () => {
    const [scout, guard] = [unit('scout', 65), { ...unit('warriors', 50), job: 'fortify' as const, hitPoints: 4 }];
    const foe = unit('warriors', 51, 1);
    const seen = (known: string[]) => playerView(realm({ known }, [scout]), 0).fog.filter((fog) => fog === 'visible').length;
    expect(seen(['trails'])).toBeGreaterThan(seen([]));
    expect(defenseOf(after('archery'), guard, foe)).toBeGreaterThan(defenseOf(after(), guard, foe));
    const rested = (...known: string[]) => play(realm({ known }, [guard]), { type: 'end-turn' }).state.units[0].hitPoints;
    expect(rested('hunting')).toBe(rested() + 1);
    const settlers = unit('settlers', 32);
    let { state } = play(realm({ known: ['horseback-riding'] }, [settlers]), { type: 'end-turn' });
    ({ state } = play(state, { type: 'end-turn' }));
    expect(state.units[0].movesLeft).toBe(settlers.movesLeft + 1);
  });

  it('saves workers a turn', () => {
    const worker = unit('workers', 33);
    expect(turnsToImprove(after('surveying'), worker, 'farm')).toBe(turnsToImprove(after(), worker, 'farm') - 1);
    expect(turnsToImprove(after('the-wheel'), worker, 'road')).toBe(turnsToImprove(after(), worker, 'road') - 1);
  });

  it('adds science from techs, a Scriptorium, links and their cascade', () => {
    const plain = scienceOf(after(), 0);
    expect(scienceOf(after('oral-tradition'), 0)).toBe(plain + 1);
    const lettered = after('writing');
    lettered.cities[0].buildings.push('scriptorium');
    expect(scienceOf(lettered, 0)).toBeGreaterThan(plain + 1);
    expect(lockedLinks(ALL)).toHaveLength(7);
    expect(scienceOf(after(...ALL), 0)).toBeGreaterThan(plain * 1.1);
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
    expect(short((game) => (game.research[0].known = ALL.filter((id) => id !== 'ritual')))).toBe(false);
    expect(short((game) => (game.research[0].known = ALL.filter((id) => techType(id).level <= 2)))).toBe(false);
  });

  it('happens by itself, once, and leaves the old techs open', () => {
    const game = ready();
    game.research[0] = { ...knowing(...ALL.filter((id) => id !== 'iron-working')), queue: ['iron-working'] };
    const { state, events } = play(game, { type: 'end-turn' });
    expect(events).toContainEqual({ type: 'era-began', civ: 0, era: 'classical' });
    expect(state.civs.map(({ era }) => era)).toEqual(['classical', 'ancient']);
    expect(state.research[0].queue).toEqual(['iron-working']);
    expect(eraProgress(state, 0, 'classical').ready).toBe(false);
  });
});
