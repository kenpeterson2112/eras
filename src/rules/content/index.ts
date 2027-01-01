import archetypes from '../../../data/archetypes.json' with { type: 'json' };
import buildings from '../../../data/buildings.json' with { type: 'json' };
import eras from '../../../data/eras.json' with { type: 'json' };
import governments from '../../../data/governments.json' with { type: 'json' };
import improvements from '../../../data/improvements.json' with { type: 'json' };
import leaders from '../../../data/leaders.json' with { type: 'json' };
import map from '../../../data/map.json' with { type: 'json' };
import puzzles from '../../../data/puzzles.json' with { type: 'json' };
import resources from '../../../data/resources.json' with { type: 'json' };
import rules from '../../../data/rules.json' with { type: 'json' };
import setup from '../../../data/setup.json' with { type: 'json' };
import techs from '../../../data/techs.json' with { type: 'json' };
import terrain from '../../../data/terrain.json' with { type: 'json' };
import units from '../../../data/units.json' with { type: 'json' };
import wonders from '../../../data/wonders.json' with { type: 'json' };
import { checkContent } from './check.ts';

export type * from './schema.ts';
export { FACES } from './schema.ts';

function load() {
  const result = checkContent({
    archetypes, buildings, eras, governments, improvements, leaders, map, puzzles, resources, rules, setup, techs, terrain, units, wonders,
  });
  if (!result.ok)
    throw new Error(result.issues.map((i) => `data/${i.file}.json ${i.path.join('.')}: ${i.message}`).join('\n'));
  const { content: c } = result;
  return {
    eras: c.eras.eras,
    terrain: c.terrain.terrain,
    units: c.units.units,
    techs: c.techs.techs,
    techLinks: c.techs.links,
    buildings: c.buildings.buildings,
    improvements: c.improvements.improvements,
    resources: c.resources.resources,
    leaders: c.leaders.leaders,
    archetypes: c.archetypes.archetypes,
    governments: c.governments.governments,
    wonderFaces: c.wonders.eraFaces,
    puzzles: c.puzzles.puzzles,
    rules: c.rules,
    map: c.map,
    setup: c.setup,
  };
}

/** Everything in data/, checked. The rules read their numbers from here. */
export const content = load();
export type Content = typeof content;

const terrainById = new Map(content.terrain.map((t) => [t.id, t]));
const unitById = new Map(content.units.map((u) => [u.id, u]));
const buildingById = new Map(content.buildings.map((b) => [b.id, b]));
const improvementById = new Map(content.improvements.map((i) => [i.id, i]));
const techById = new Map(content.techs.map((t) => [t.id, t]));
const leaderById = new Map(content.leaders.map((l) => [l.id, l]));

function find<T>(rows: Map<string, T>, id: string): T {
  const row = rows.get(id);
  if (!row) throw new Error(`Nothing in data/ is called "${id}"`);
  return row;
}
export const terrainType = (id: string) => find(terrainById, id);
export const unitType = (id: string) => find(unitById, id);
export const buildingType = (id: string) => find(buildingById, id);
export const improvementType = (id: string) => find(improvementById, id);
export const techType = (id: string) => find(techById, id);
export const leaderOf = (id: string) => find(leaderById, id);
