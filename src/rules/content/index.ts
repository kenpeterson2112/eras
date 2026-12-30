import buildings from '../../../data/buildings.json' with { type: 'json' };
import eras from '../../../data/eras.json' with { type: 'json' };
import governments from '../../../data/governments.json' with { type: 'json' };
import leaders from '../../../data/leaders.json' with { type: 'json' };
import puzzles from '../../../data/puzzles.json' with { type: 'json' };
import resources from '../../../data/resources.json' with { type: 'json' };
import rules from '../../../data/rules.json' with { type: 'json' };
import techs from '../../../data/techs.json' with { type: 'json' };
import terrain from '../../../data/terrain.json' with { type: 'json' };
import units from '../../../data/units.json' with { type: 'json' };
import wonders from '../../../data/wonders.json' with { type: 'json' };
import { checkContent } from './check.ts';

export type * from './schema.ts';

function load() {
  const result = checkContent({
    buildings, eras, governments, leaders, puzzles, resources, rules, techs, terrain, units, wonders,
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
    resources: c.resources.resources,
    leaders: c.leaders.leaders,
    governments: c.governments.governments,
    wonderFaces: c.wonders.eraFaces,
    puzzles: c.puzzles.puzzles,
    rules: c.rules,
  };
}

/** Everything in data/, checked. The rules read their numbers from here. */
export const content = load();
export type Content = typeof content;
