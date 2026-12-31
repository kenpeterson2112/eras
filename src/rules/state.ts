import type { GameMap } from './map/map.ts';
import type { Command } from './commands.ts';
import type { Focus } from './content/index.ts';
import type { MapOptions } from './map/make-map.ts';

/** Everything chosen on the new game screen. */
export interface Setup extends MapOptions {
  leader: string;
  /** The player's own name for their realm, or empty for the leader's. */
  realm: string;
  rivals: number;
  opening: string;
}

export interface Civ {
  id: number;
  leader: string;
  realm: string;
  era: string;
  /** Tiles this civ has ever seen. */
  explored: boolean[];
}

export interface City {
  id: number;
  civ: number;
  name: string;
  tile: number;
  size: number;
  /** Food saved towards the next citizen. */
  food: number;
  /** Food a Granary keeps for hard times. */
  pantry: number;
  /** Wood and ore in store. */
  wood: number;
  ore: number;
  /** What citizens favour when they pick their own tiles. */
  focus: Focus;
  /** Tiles the player has told citizens to work. */
  pins: number[];
  buildings: string[];
  /** Being built, first come first served. As many go at once as the city has build slots. */
  projects: Project[];
}

/** A unit or building a city can make. */
export interface Item {
  kind: 'unit' | 'building';
  id: string;
}

export interface Project extends Item {
  /** Wood and ore already spent. */
  wood: number;
  ore: number;
}

/** What workers have done to a tile. */
export interface Works {
  improvement?: string;
  road?: boolean;
  /** Turns of work put into what is not finished yet. */
  begun?: Record<string, number>;
}

export interface Unit {
  id: number;
  civ: number;
  type: string;
  tile: number;
  movesLeft: number;
  hitPoints: number;
  /** Things finished that count towards this unit's next level. */
  experience: number;
  /** Made as this turn began, so it takes its orders first. */
  fresh?: boolean;
  /** Something that goes on turn after turn: an improvement being built, or 'stay'. */
  job?: string;
}

/** The whole game as one plain record. The rules read it; screens only draw it. */
export interface GameState {
  setup: Setup;
  turn: number;
  /** The civ whose turn it is. */
  active: number;
  /** The next unused number for a unit or city. */
  nextId: number;
  map: GameMap;
  civs: Civ[];
  cities: City[];
  units: Unit[];
  /** Improvements and roads, by tile. */
  works: Record<number, Works>;
  /** Every command so far. With the setup, this replays the whole game, unless it began in an older version. */
  history: { civ: number; command: Command }[];
}
