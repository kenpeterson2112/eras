import type { GameMap } from './map/map.ts';
import type { Command } from './commands.ts';
import type { BarbariansLevel, Focus, HutsLevel } from './content/index.ts';
import type { MapOptions } from './map/make-map.ts';

/** Everything chosen on the new game screen. */
export interface Setup extends MapOptions {
  leader: string;
  /** The player's own name for their realm, or empty for the leader's. */
  realm: string;
  /** Computer rivals. How many follows from the size of the map. */
  rivals: number;
  opening: string;
  huts: HutsLevel;
  barbarians: BarbariansLevel;
}

/** Who barbarians belong to: no civ, so they are not in the list of civs. */
export const BARBARIANS = -2;

export interface Civ {
  id: number;
  leader: string;
  realm: string;
  era: string;
  gold: number;
  /** Tiles this civ has ever seen. */
  explored: boolean[];
}

/** What a realm knows and is finding out. */
export interface Research {
  /** Techs in the order they were learned. */
  known: string[];
  /** Techs lined up, the one being researched first. */
  queue: string[];
  /** Beakers put into techs that are not learned yet. */
  spent: Record<string, number>;
  /** Beakers taken off techs because other realms already know them. */
  saved: Record<string, number>;
  /** For each known tech, how many realms had learned it once this one had: 1 for the first in the world. */
  places: Record<string, number>;
  /** Beakers with no tech to go to yet. */
  spare: number;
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
  /** Buildings that do nothing until they are repaired. */
  damaged: string[];
  /** Being built, first come first served. As many go at once as the city has build slots. */
  projects: Project[];
}

/** A unit or building a city can make, or a damaged building it can mend. */
export interface Item {
  kind: 'unit' | 'building' | 'repair';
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
  /** Points towards this unit's next level: battles for fighters, finished jobs for workers. */
  experience: number;
  /** Veteran levels earned. */
  veteran: number;
  /** Made as this turn began, so it takes its orders first. */
  fresh?: boolean;
  /** Something that goes on turn after turn: an improvement being built, 'fortify', 'stay', 'sentry' or 'explore'. */
  job?: string;
  /** Where it is heading, over as many turns as that takes. */
  goal?: number;
  /** The ship carrying it. */
  aboard?: number;
  /** The camp a barbarian came from. */
  camp?: number;
}

/** A barbarian camp. */
export interface Camp {
  id: number;
  tile: number;
  /** The turn it appeared. */
  since: number;
  /** Civs that have come across it. */
  foundBy: number[];
}

/** The end of a game. */
export interface Outcome {
  winner: number;
  /** By civ. */
  scores: number[];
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
  /** By civ. */
  research: Research[];
  /** The civ that won each contested link, by the id of its prize. */
  contested: Record<string, number>;
  cities: City[];
  units: Unit[];
  /** Improvements and roads, by tile. */
  works: Record<number, Works>;
  /** Tiles with a discovery hut nobody has opened. */
  huts: number[];
  camps: Camp[];
  /** How the game ended. Left out while it is still going. */
  outcome?: Outcome;
  /** How many times the dice have come out, so each roll is a new one and a replay rolls the same. */
  rolls: number;
  /** Every command so far. With the setup, this replays the whole game, unless it began in an older version. */
  history: { civ: number; command: Command }[];
}
