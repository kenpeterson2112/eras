import { z } from 'zod';

// The shape of every file in data/. Objects are strict, so a misspelt field
// name is an error rather than a number that silently does nothing.

const id = z.string().regex(/^[a-z][a-z0-9-]*$/, 'use lower case letters, digits and dashes');
const text = z.string().min(1);
const whole = z.int().nonnegative();
const positive = z.int().positive();
const share = z.number().min(0).max(1);
const color = z.string().regex(/^#[0-9a-f]{6}$/, 'use a colour like #38c2d6');

export const FACES = ['economic', 'military', 'logistical', 'cultural'] as const;
const face = z.enum(FACES);
/** What brings something into the game: one tech, or every tech up to a level on a face, in the era of whatever it unlocks. */
const unlock = z.union([z.strictObject({ tech: id }), z.strictObject({ face, level: z.int().min(1).max(5) })]);

/** What a city's citizens can be told to favour. */
export const FOCUSES = ['balanced', 'food', 'wood', 'ore'] as const;

/** How many huts and barbarians a game has. */
export const HUTS_LEVELS = ['none', 'few', 'normal', 'many'] as const;
export const BARBARIANS_LEVELS = ['off', 'normal', 'aggressive'] as const;
/** What a hut can give. */
export const GIFTS = ['gold', 'research', 'unit', 'settlement'] as const;

/** Terrain the map maker places by name. */
export const PLACED_TERRAIN = [
  'grassland', 'forest', 'hills', 'mountains', 'desert', 'marsh', 'shallows', 'sea', 'deep-sea', 'lake',
] as const;

const cost = z.strictObject({ wood: whole, ore: whole });
/** An amount of some of the three base resources. */
const some = z.strictObject({ food: z.number().positive(), wood: z.number().positive(), ore: z.number().positive() }).partial();

const era = z.strictObject({ id, name: text, veteranLevel: positive });

const unitKind = z.enum(['civilian', 'scout', 'melee', 'ranged', 'mounted', 'siege', 'ship']);

const terrain = z.strictObject({
  id,
  name: text,
  kind: z.enum(['land', 'water']),
  food: whole,
  wood: whole,
  ore: whole,
  moves: positive,
  stack: positive,
  /** The only kinds of unit that may enter. Left out when any may. */
  onlyFor: z.array(unitKind).min(1).optional(),
  note: text.optional(),
});

const unit = z.strictObject({
  id,
  name: text,
  era: id,
  kind: unitKind,
  domain: z.enum(['land', 'sea']),
  attack: whole,
  defense: whole,
  moves: positive,
  sight: positive,
  cost,
  /** Citizens who leave the city to become this unit. */
  citizens: positive.optional(),
  range: positive.optional(),
  carries: positive.optional(),
  coastOnly: z.boolean().optional(),
  foundsCities: z.boolean().optional(),
  improvesLand: z.boolean().optional(),
  moveOrAttack: z.boolean().optional(),
  ignoresRivers: z.boolean().optional(),
  cannotBeAttacked: z.boolean().optional(),
  doubleDefenseAgainst: unitKind.optional(),
  unlock: unlock.optional(),
  /** Only for the realm that has won it. */
  prize: z.boolean().optional(),
  /** The part of the game that gives this its use, while that is still to be built. Nobody can train it until then. */
  waitsFor: text.optional(),
  note: text.optional(),
});

/** Which units a perk is for. Left out when it is for all of them. */
const who = z.strictObject({ units: z.array(id).min(1), kinds: z.array(unitKind).min(1) }).partial();

/** What a tech or a link does for a realm, for the rules to act on. */
const perk = z.discriminatedUnion('does', [
  z.strictObject({ does: z.literal('food'), amount: positive, in: z.enum(['capital']) }),
  /** Share added to what a pantry holds. */
  z.strictObject({ does: z.literal('pantry'), share }),
  z.strictObject({
    does: z.literal('heal'),
    where: z.enum(['open', 'city']),
    amount: positive,
    who: who.optional(),
    /** The building the city needs for it. */
    building: id.optional(),
  }),
  /** Veteran points for holding off an attack, on top of those for a win. */
  z.strictObject({ does: z.literal('hold-off'), points: positive }),
  /** Share taken off a cost. */
  z.strictObject({
    does: z.literal('cost'),
    of: z.enum(['unit', 'building']),
    share,
    only: z.enum(['wood', 'ore']).optional(),
    ids: z.array(id).min(1).optional(),
  }),
  /** Turns of work saved on some improvements. */
  z.strictObject({ does: z.literal('work'), turns: positive, on: z.array(id).min(1) }),
  /** Share added to how fast workers build some improvements. */
  z.strictObject({ does: z.literal('work-speed'), share, on: z.array(id).min(1) }),
  z.strictObject({ does: z.literal('sight'), tiles: positive, who: who.optional() }),
  /** Share added to the defense that some buildings give. */
  z.strictObject({ does: z.literal('walls'), share, ids: z.array(id).min(1) }),
  /** A unit only the holder of a prize can train. */
  z.strictObject({ does: z.literal('trains'), unit: id }),
  /** Puts huts this near to a realm's cities on its map. */
  z.strictObject({ does: z.literal('huts'), tiles: positive }),
]);

const tech = z.strictObject({
  id,
  name: text,
  era: id,
  face,
  level: z.int().min(1).max(5),
  beakers: positive,
  /** The small buff, for techs that do more than bring something new. */
  buff: text.optional(),
  /** What the buff does in the rules, or the part of the game it waits for. */
  perk: perk.optional(),
  waitsFor: text.optional(),
  note: text.optional(),
});
const techLink = z.strictObject({
  techs: z.tuple([id, id]),
  bonus: text,
  perk: perk.optional(),
  waitsFor: text.optional(),
  /** Only the first realm to complete it gets the bonus, under this name. */
  prize: z.strictObject({ id, name: text }).optional(),
});

const building = z.strictObject({
  id,
  name: text,
  era: id,
  line: z.enum(['food', 'production', 'research', 'power', 'defense', 'amenities', 'tile', 'specialty']),
  cost,
  unlock: unlock.optional(),
  effect: text,
  /** The part of the game that gives this its use, while that is still to be built. */
  waitsFor: text.optional(),
  /** Shares taken off the food needed to grow, and of the food box a pantry holds. */
  growthDiscount: share.optional(),
  pantryShare: share.optional(),
  /** Shares added to what the whole city makes. */
  more: some.optional(),
  /** Share added to the science of the city. */
  science: share.optional(),
  /** Added to every tile of these terrains that the city works. */
  tiles: z.strictObject({ on: z.array(id).min(1), adds: some }).optional(),
  needs: z.enum(['coast', 'river', 'forest']).optional(),
  /** Share added to the defense of units in the city. */
  defense: share.optional(),
  limit: z.enum(['one-per-civ']).optional(),
  note: text.optional(),
});

const improvement = z.strictObject({
  id,
  name: text,
  era: id,
  /** Turns of work for a worker of the first level. */
  work: positive,
  /** The terrain it can be built on. Left out when any land will do. */
  on: z.array(id).min(1).optional(),
  /** The improvement it has to be built over, which it replaces. */
  over: id.optional(),
  unlock: unlock.optional(),
  road: z.boolean().optional(),
  adds: some,
  /** Added again while a worker stays to work it. */
  workerAdds: some.optional(),
});

const resource = z.strictObject({
  id,
  name: text,
  kind: z.enum(['bonus', 'strategic', 'luxury']),
  boosts: z.enum(['food', 'wood', 'ore']).nullable(),
  era: id,
  note: text.optional(),
});

const area = z.enum(['science', 'war', 'construction', 'exploration', 'diplomacy', 'trade']);
const leader = z.strictObject({
  id,
  name: text,
  realm: text,
  capital: text,
  /** Names for the cities after the capital, in order. */
  cities: z.array(text),
  color,
  specialty: z.array(area).min(1),
  weakSpot: area,
  why: text,
});

/** What a computer rival can turn its cities to, once each city has a guard. */
export const BUILDS = ['settlers', 'workers', 'scouts', 'soldiers', 'buildings'] as const;
/** One way to play, for a computer rival to follow. */
const archetype = z.strictObject({
  id,
  name: text,
  faces: z.array(face).min(1).max(2),
  /** What it goes after first, in words. */
  chases: text,
  /** Techs it heads for, in order. After these it takes whatever is cheapest. */
  techs: z.array(id).min(1),
  /** What its cities make, most wanted first. */
  builds: z.array(z.enum(BUILDS)).min(1),
  buildings: z.array(id).min(1),
  focus: z.enum(FOCUSES),
  /** The most cities it settles. */
  cities: positive,
  workersPerCity: z.number().nonnegative(),
  /** Fighters for each city, with the one that guards it. */
  soldiersPerCity: z.number().min(1),
  scouts: whole,
  /** Goes after barbarian camps. */
  hunts: z.boolean(),
  /** Joins its cities by road. */
  roads: z.boolean(),
});

const government = z.strictObject({ id, name: text, unlock: unlock.nullable(), strength: text, cost: text });
const wonderFaces = z.strictObject({ era: id, main: face, minor: z.array(face) });
const puzzle = z.strictObject({ id, name: text, win: text, loss: text });

const rules = z.strictObject({
  movement: z.strictObject({
    source: text,
    riverCrossing: whole,
    road: z.number().positive(),
    firstStepAlwaysAllowed: z.boolean(),
    enemyNeighbourEndsMove: z.boolean(),
    enemiesNear: z.number().int().positive(),
  }),
  stacking: z.strictObject({ source: text, fort: positive, city: positive, homeWaters: positive }),
  yields: z.strictObject({ source: text, riverFood: whole }),
  sight: z.strictObject({ source: text, highGroundBonus: whole }),
  combat: z.strictObject({
    source: text,
    hitPoints: positive,
    /** Hit points lost by the loser of each round. */
    damagePerRound: positive,
    /** Share added to the defense of a fortified unit. */
    fortifyBonus: share,
    roundsPerShot: positive,
    healInOpen: whole,
    healFortified: whole,
    healInCity: whole,
    archerShotMaxShare: share,
    archerDefenseFortifiedInCity: whole,
  }),
  veterans: z.strictObject({
    source: text,
    /** Points needed for each level in turn. */
    levelsAt: z.array(positive),
    attackPerLevel: whole,
    defensePerLevel: whole,
    pointsPerWin: z.number().nonnegative(),
    pointsPerShot: z.number().nonnegative(),
    pointsPerCamp: z.number().nonnegative(),
  }),
  barbarians: z.strictObject({
    source: text,
    levels: z.record(
      z.enum(BARBARIANS_LEVELS),
      z
        .strictObject({
          /** The turn the first camps appear. */
          firstCamps: positive,
          campEvery: positive,
          landPerCamp: positive,
          raidEvery: positive,
          raidersPerCamp: positive,
        })
        .nullable(),
    ),
    /** Share of the most camps that appear at once at the start. */
    firstShare: share,
    fromCities: positive,
    apart: positive,
    /** No new camps once this share of the land is claimed. */
    stopWhenClaimed: share,
    /** How many tiles raiders will walk to reach a city. */
    raidRange: positive,
    campGold: whole,
    stolenShare: share,
    citizensLost: whole,
  }),
  huts: z.strictObject({
    source: text,
    landPerHut: z.record(z.enum(HUTS_LEVELS), positive.nullable()),
    nearStarts: z.record(z.enum(HUTS_LEVELS), whole),
    walk: positive,
    fromStarts: positive,
    apart: positive,
    /** How likely each gift is, against the others. */
    gifts: z.record(z.enum(GIFTS), whole),
    gold: positive,
    beakers: positive,
    units: z.array(id).min(1),
  }),
  repairs: z.strictObject({ source: text, shareOfCost: share, goldPerShield: positive }),
  upgrades: z.strictObject({ source: text, queuedShareOfDifference: share, goldPerShield: positive }),
  cities: z.strictObject({
    source: text,
    radius: positive,
    centreAtLeast: z.strictObject({ food: whole, wood: whole, ore: whole }),
    closestTogether: positive,
    cannotFoundOn: z.array(id),
    buildSlotSizes: z.array(positive).min(1),
    sizeCapWithoutAqueduct: positive,
  }),
  growth: z.strictObject({
    source: text,
    eatsPerCitizen: positive,
    firstBox: positive,
    perSize: whole,
    steepAboveSize: positive,
    steepStep: whole,
  }),
  building: z.strictObject({
    source: text,
    store: positive,
    storePerSize: whole,
    mostPerTurn: positive,
    mostPerTurnPerSize: whole,
    longestQueue: positive,
  }),
  citizens: z.strictObject({
    source: text,
    focus: z.record(
      z.enum(FOCUSES),
      z.strictObject({ name: text, food: z.number(), wood: z.number(), ore: z.number(), spareFood: whole }),
    ),
  }),
  workers: z.strictObject({ source: text, speedPerLevel: z.number().nonnegative(), levelsAt: z.array(positive) }),
  research: z.strictObject({
    source: text,
    /** The most techs a realm can line up, with the one being researched. */
    queue: positive,
    /** Beakers each city makes in a turn. */
    science: z.strictObject({ capital: z.number().nonnegative(), perCity: z.number().nonnegative(), perCitizen: z.number().nonnegative() }),
    /** Share added to science once this many links are complete in one era. */
    cascade: z.record(z.string().regex(/^[1-9]$/), share),
    eraExitLevelOnEveryFace: positive,
    eraExitBeakerShare: share,
    /** Units and buildings of the era, and farms or mines, that a realm needs before it can leave. */
    eraExitUnits: whole,
    eraExitBuildings: whole,
    eraExitImprovements: whole,
    catchUpPerDiscovery: share,
    catchUpCap: share,
    catchUpCapWithLibrary: share,
    catchUpCapWithGreatLibrary: share,
  }),
  ending: z.strictObject({
    source: text,
    /** The game ends when the first realm finishes this era. */
    finalEra: id,
    score: z.strictObject({ perTech: whole, perCity: whole, perWonder: whole }),
  }),
  interventions: z.strictObject({ source: text, chargeCap: positive }),
});

export const SIZES = ['small', 'medium', 'large'] as const;
export const SHAPES = ['continents', 'islands', 'archipelago'] as const;
const slider = z.strictObject({ min: z.number(), max: z.number() });
const map = z.strictObject({
  source: text,
  sizes: z.record(z.enum(SIZES), z.strictObject({ name: text, columns: z.int().min(12), rows: z.int().min(12), civs: z.int().min(2) })),
  shapes: z.record(
    z.enum(SHAPES),
    z.strictObject({
      name: text,
      detail: z.number().positive(),
      warp: z.number().nonnegative(),
      edgeStart: share,
      edgeDrop: z.number().nonnegative(),
    }),
  ),
  landPercent: slider,
  moisture: slider,
  terrainMix: z.strictObject({
    mountainsAbove: share,
    hillsAbove: share,
    marshAbove: share,
    marshBelowHeight: share,
    forestAbove: share,
    desertBelow: share,
  }),
  /** How far apart forests and ridges of hills are, in tiles, and how much that counts against the lie of the whole land. */
  patches: z.strictObject({
    forestTiles: z.number().positive(),
    forestShare: share,
    ridgeTiles: z.number().positive(),
    ridgeShare: share,
  }),
  rivers: z.strictObject({ landTilesPerRiver: positive, sourceSpacing: positive, shortest: positive }),
  starts: z.strictObject({
    coastBonus: z.number(),
    smallestLandmass: positive,
    smallestShareOfLand: share,
    /** Terrain every start has in reach of its first city. */
    needs: z.array(z.strictObject({ terrain: z.array(id).min(1), atLeast: positive })),
    /** Added to a spot's score for each needed tile it already has. */
    needBonus: z.number().nonnegative(),
    tileValue: z.record(id, z.number()),
  }),
});

const opening = z.strictObject({
  id,
  name: text,
  about: text,
  city: z.boolean(),
  onStart: z.array(id),
  nearby: z.array(z.array(id).min(1)),
  ships: z.array(id),
  scouted: whole,
});
const setup = z.strictObject({
  source: text,
  defaults: z.strictObject({
    size: z.enum(SIZES),
    shape: z.enum(SHAPES),
    landPercent: z.number(),
    moisture: z.number(),
    leader: id,
    opening: id,
    huts: z.enum(HUTS_LEVELS),
    barbarians: z.enum(BARBARIANS_LEVELS),
  }),
  openings: z.array(opening).min(1),
});

/** One schema per file in data/, by file name without .json. */
export const FILES = {
  eras: z.strictObject({ source: text, eras: z.array(era).min(1) }),
  terrain: z.strictObject({ source: text, terrain: z.array(terrain).min(1) }),
  units: z.strictObject({ source: text, units: z.array(unit).min(1) }),
  techs: z.strictObject({ source: text, techs: z.array(tech).min(1), links: z.array(techLink) }),
  buildings: z.strictObject({ source: text, buildings: z.array(building).min(1) }),
  improvements: z.strictObject({ source: text, improvements: z.array(improvement).min(1) }),
  resources: z.strictObject({ source: text, resources: z.array(resource).min(1) }),
  leaders: z.strictObject({ source: text, leaders: z.array(leader).min(1) }),
  archetypes: z.strictObject({ source: text, archetypes: z.array(archetype).min(1) }),
  governments: z.strictObject({ source: text, governments: z.array(government).min(1) }),
  wonders: z.strictObject({ source: text, eraFaces: z.array(wonderFaces).min(1) }),
  puzzles: z.strictObject({ source: text, puzzles: z.array(puzzle).min(1) }),
  rules,
  map,
  setup,
};

export type FileName = keyof typeof FILES;
export type ContentFiles = { [K in FileName]: z.infer<(typeof FILES)[K]> };

export type Face = (typeof FACES)[number];
export type Era = z.infer<typeof era>;
export type Terrain = z.infer<typeof terrain>;
export type UnitKind = z.infer<typeof unitKind>;
export type UnitType = z.infer<typeof unit>;
export type Tech = z.infer<typeof tech>;
export type TechLink = z.infer<typeof techLink>;
export type Unlock = z.infer<typeof unlock>;
export type Who = z.infer<typeof who>;
export type Perk = z.infer<typeof perk>;
export type Building = z.infer<typeof building>;
export type Improvement = z.infer<typeof improvement>;
export type Focus = (typeof FOCUSES)[number];
export type Cost = z.infer<typeof cost>;
export type Resource = z.infer<typeof resource>;
export type Archetype = z.infer<typeof archetype>;
export type Leader = z.infer<typeof leader>;
export type MapSize = (typeof SIZES)[number];
export type MapShape = (typeof SHAPES)[number];
export type HutsLevel = (typeof HUTS_LEVELS)[number];
export type BarbariansLevel = (typeof BARBARIANS_LEVELS)[number];
export type Gift = (typeof GIFTS)[number];
export type Opening = z.infer<typeof opening>;
export type Rules = z.infer<typeof rules>;
