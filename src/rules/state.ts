import type { GameMap } from './map/map.ts';
import type { Command } from './commands.ts';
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
}

export interface Unit {
  id: number;
  civ: number;
  type: string;
  tile: number;
  movesLeft: number;
  hitPoints: number;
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
  /** Every command so far. With the setup, this replays the whole game. */
  history: { civ: number; command: Command }[];
}
