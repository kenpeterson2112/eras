import { content } from '../rules/content/index.ts';
import { nothingKnown } from '../rules/research/learn.ts';
import type { GameState } from '../rules/state.ts';

/**
 * The version of the game record. Raise it whenever GameState changes shape,
 * and add a step to UPGRADES that brings the version before it up to date.
 */
export const SAVE_VERSION = 4;

type OldState = Record<string, unknown>;

/** Each entry turns a record of that version into the next one. */
const UPGRADES: Record<number, (state: OldState) => OldState> = {
  // Stage 3 gave cities stores, buildings and projects, and let workers change the land.
  1: (state) => {
    const { cities, units } = state as { cities: OldState[]; units: OldState[] };
    return {
      ...state,
      cities: cities.map((city, i) => ({
        ...city, food: 0, pantry: 0, wood: 0, ore: 0, focus: 'balanced', pins: [], projects: [],
        buildings: cities.findIndex((other) => other.civ === city.civ) === i ? ['palace'] : [],
      })),
      units: units.map((unit) => ({ ...unit, experience: 0 })),
      works: {},
      history: [],
    };
  },
  // Stage 4 brought fighting, gold, huts and barbarians. The land is already explored, so no huts are added.
  2: (state) => {
    const { setup, civs, cities, units } = state as Record<'civs' | 'cities' | 'units', OldState[]> & { setup: OldState };
    const fights = (unit: OldState) => content.units.some(({ id, attack, domain }) => id === unit.type && attack > 0 && domain === 'land');
    return {
      ...state,
      setup: { ...setup, huts: 'none', barbarians: 'normal' },
      civs: civs.map((civ) => ({ ...civ, gold: 0 })),
      cities: cities.map((city) => ({ ...city, damaged: [] })),
      units: units.map((unit) => ({
        ...unit, veteran: 0, ...(unit.job === 'stay' && fights(unit) ? { job: 'fortify' } : {}),
      })),
      huts: [],
      camps: [],
      rolls: 0,
      history: [],
    };
  },
  // Stage 5 brought research. Everyone starts it now, and keeps the units they already have.
  3: (state) => ({
    ...state, research: (state as { civs: OldState[] }).civs.map(nothingKnown), contested: {}, history: [],
  }),
};

export type Opened = { ok: true; state: GameState } | { ok: false; reason: string };

/** Brings a saved record up to date, or says plainly why it cannot be played. */
export function openRecord(version: number, record: unknown): Opened {
  if (version > SAVE_VERSION)
    return { ok: false, reason: 'This save is from a newer version of the game. Reload the page to update.' };
  let state = record as OldState;
  for (let v = version; v < SAVE_VERSION; v++) {
    if (!UPGRADES[v]) return { ok: false, reason: 'This save is from an older version of the game that can no longer be opened.' };
    state = UPGRADES[v](state);
  }
  const game = state as unknown as GameState;
  const missing = missingContent(game);
  if (missing) return { ok: false, reason: `This save uses "${missing}", which is no longer in the game.` };
  return { ok: true, state: game };
}

/** Data files can change between sessions, so check that all a save mentions still exists. */
function missingContent({ map, units, civs, cities, works, research }: GameState): string | undefined {
  const known = (rows: { id: string }[], used: string[]) => {
    const ids = new Set(rows.map((row) => row.id));
    return used.find((id) => !ids.has(id));
  };
  return (
    known(content.terrain, map.terrain) ??
    known(content.units, units.map((unit) => unit.type)) ??
    known(content.buildings, cities.flatMap((city) => city.buildings)) ??
    known(content.units, cities.flatMap((city) => city.projects).flatMap((p) => (p.kind === 'unit' ? [p.id] : []))) ??
    known(content.buildings, cities.flatMap((city) => city.projects).flatMap((p) => (p.kind === 'unit' ? [] : [p.id]))) ??
    known(content.improvements, Object.values(works).flatMap((done) => done.improvement ?? [])) ??
    known(content.techs, research.flatMap(({ known: learned, queue }) => [...learned, ...queue])) ??
    known(content.leaders, civs.map((civ) => civ.leader)) ??
    known(content.eras, civs.map((civ) => civ.era))
  );
}
