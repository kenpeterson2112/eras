import { FACES, FILES, PLACED_TERRAIN } from './schema.ts';
import type { ContentFiles, Face, FileName, Perk, Unlock } from './schema.ts';

/** A problem in a data file. `path` leads to the value, e.g. ['units', 3, 'moves']. */
export interface Issue {
  file: FileName;
  path: (string | number)[];
  message: string;
}

export type CheckResult = { ok: true; content: ContentFiles } | { ok: false; issues: Issue[] };

/** Faces sit around a box, so each links only to the faces either side of it. */
export function areNeighbourFaces(a: Face, b: Face): boolean {
  return (FACES.indexOf(a) - FACES.indexOf(b) + FACES.length) % 2 === 1;
}

/** Checks every data file on its own, then the references between them. */
export function checkContent(raw: Record<FileName, unknown>): CheckResult {
  const issues: Issue[] = [];
  const parsed: Partial<Record<FileName, unknown>> = {};
  for (const file of Object.keys(FILES) as FileName[]) {
    const result = FILES[file].safeParse(raw[file]);
    if (result.success) parsed[file] = result.data;
    else
      for (const issue of result.error.issues) {
        const path = issue.path as (string | number)[];
        // Point at the misspelt field itself, not the object around it.
        if (issue.code === 'unrecognized_keys')
          for (const key of issue.keys) issues.push({ file, path: [...path, key], message: `unknown field "${key}"` });
        else issues.push({ file, path, message: issue.message });
      }
  }
  if (issues.length) return { ok: false, issues };
  const content = parsed as ContentFiles;
  issues.push(...checkReferences(content));
  return issues.length ? { ok: false, issues } : { ok: true, content };
}

function checkReferences(c: ContentFiles): Issue[] {
  const issues: Issue[] = [];
  const unique = (file: FileName, list: string, rows: { id: string }[]) => {
    const seen = new Set<string>();
    rows.forEach((row, i) => {
      if (seen.has(row.id)) issues.push({ file, path: [list, i, 'id'], message: `"${row.id}" is used twice` });
      seen.add(row.id);
    });
    return seen;
  };
  const eras = unique('eras', 'eras', c.eras.eras);
  const terrain = unique('terrain', 'terrain', c.terrain.terrain);
  const units = unique('units', 'units', c.units.units);
  const techs = unique('techs', 'techs', c.techs.techs);
  const buildings = unique('buildings', 'buildings', c.buildings.buildings);
  const improvements = unique('improvements', 'improvements', c.improvements.improvements);
  unique('resources', 'resources', c.resources.resources);
  const leaders = unique('leaders', 'leaders', c.leaders.leaders);
  unique('governments', 'governments', c.governments.governments);
  unique('archetypes', 'archetypes', c.archetypes.archetypes);
  unique('puzzles', 'puzzles', c.puzzles.puzzles);

  const inEra = (file: FileName, list: string, rows: { era: string }[]) =>
    rows.forEach((row, i) => {
      if (!eras.has(row.era)) issues.push({ file, path: [list, i, 'era'], message: `no era called "${row.era}"` });
    });
  inEra('units', 'units', c.units.units);
  inEra('techs', 'techs', c.techs.techs);
  inEra('buildings', 'buildings', c.buildings.buildings);
  inEra('improvements', 'improvements', c.improvements.improvements);
  inEra('resources', 'resources', c.resources.resources);
  inEra('wonders', 'eraFaces', c.wonders.eraFaces);

  const linked = new Set<string>();
  c.techs.links.forEach((link, i) => {
    link.techs.forEach((id, side) => {
      const path = ['links', i, 'techs', side];
      if (!techs.has(id)) issues.push({ file: 'techs', path, message: `no tech called "${id}"` });
      else if (linked.has(id)) issues.push({ file: 'techs', path, message: `"${id}" already has a link` });
      linked.add(id);
    });
    const [a, b] = link.techs.map((id) => c.techs.techs.find((t) => t.id === id));
    if (a && b && !areNeighbourFaces(a.face, b.face))
      issues.push({ file: 'techs', path: ['links', i], message: `${a.face} and ${b.face} are not neighbouring faces` });
  });

  const missing = (file: FileName, path: (string | number)[], known: Set<string>, what: string, ids: string[] = []) => {
    for (const id of ids) if (!known.has(id)) issues.push({ file, path, message: `no ${what} called "${id}"` });
  };
  const checkBonus = (path: (string | number)[], { perk }: { perk?: Perk }) => {
    if (!perk) return;
    if ('who' in perk) missing('techs', path, units, 'unit', perk.who?.units);
    if (perk.does === 'heal' && perk.building) missing('techs', path, buildings, 'building', [perk.building]);
    if (perk.does === 'cost') missing('techs', path, perk.of === 'unit' ? units : buildings, perk.of, perk.ids);
    if (perk.does === 'work') missing('techs', path, improvements, 'improvement', perk.on);
    if (perk.does === 'work-speed') missing('techs', path, improvements, 'improvement', perk.on);
    if (perk.does === 'walls') missing('techs', path, buildings, 'building', perk.ids);
    if (perk.does === 'trains') missing('techs', path, units, 'unit', [perk.unit]);
  };
  const isEither = (path: (string | number)[], { perk, waitsFor }: { perk?: Perk; waitsFor?: string }) => {
    if (!perk === !waitsFor) issues.push({ file: 'techs', path, message: 'needs either a perk or what it waits for' });
  };
  const brought = [...c.units.units, ...c.buildings.buildings, ...c.improvements.improvements].flatMap(({ unlock }) =>
    unlock && 'tech' in unlock ? [unlock.tech] : [],
  );
  c.techs.techs.forEach((tech, i) => {
    const path = ['techs', i];
    checkBonus(path, tech);
    if (tech.buff) isEither(path, tech);
    else if (tech.perk || tech.waitsFor) issues.push({ file: 'techs', path, message: 'needs a buff that says what it does' });
    else if (!brought.includes(tech.id)) issues.push({ file: 'techs', path, message: 'gives nothing: no buff, unit, building or improvement' });
  });
  c.techs.links.forEach((link, i) => {
    checkBonus(['links', i], link);
    isEither(['links', i], link);
  });
  const prizes = new Set<string>();
  c.techs.links.forEach(({ prize }, i) => {
    if (prize && prizes.has(prize.id)) issues.push({ file: 'techs', path: ['links', i, 'prize'], message: `"${prize.id}" is used twice` });
    if (prize) prizes.add(prize.id);
  });
  c.archetypes.archetypes.forEach((archetype, i) => {
    missing('archetypes', ['archetypes', i, 'techs'], techs, 'tech', archetype.techs);
    missing('archetypes', ['archetypes', i, 'buildings'], buildings, 'building', archetype.buildings);
  });
  const checkUnlock = (file: FileName, path: (string | number)[], unlock?: Unlock | null) => {
    if (unlock && 'tech' in unlock) missing(file, path, techs, 'tech', [unlock.tech]);
  };
  c.units.units.forEach((unit, i) => checkUnlock('units', ['units', i, 'unlock'], unit.unlock));
  c.buildings.buildings.forEach((building, i) => checkUnlock('buildings', ['buildings', i, 'unlock'], building.unlock));
  c.improvements.improvements.forEach((improvement, i) => {
    checkUnlock('improvements', ['improvements', i, 'unlock'], improvement.unlock);
    if (improvement.over) missing('improvements', ['improvements', i, 'over'], improvements, 'improvement', [improvement.over]);
  });
  c.governments.governments.forEach((government, i) => checkUnlock('governments', ['governments', i, 'unlock'], government.unlock));

  for (const id of PLACED_TERRAIN)
    if (!terrain.has(id)) issues.push({ file: 'terrain', path: ['terrain'], message: `the map maker needs "${id}"` });
  for (const id of terrain)
    if (!(id in c.map.starts.tileValue))
      issues.push({ file: 'map', path: ['starts', 'tileValue'], message: `no value for "${id}"` });
  for (const id of Object.keys(c.map.starts.tileValue))
    if (!terrain.has(id))
      issues.push({ file: 'map', path: ['starts', 'tileValue', id], message: `no terrain called "${id}"` });

  const isTerrain = (file: FileName, path: (string | number)[], ids: string[] = []) =>
    ids.forEach((id, i) => {
      if (!terrain.has(id)) issues.push({ file, path: [...path, i], message: `no terrain called "${id}"` });
    });
  c.buildings.buildings.forEach((b, i) => isTerrain('buildings', ['buildings', i, 'tiles', 'on'], b.tiles?.on));
  c.improvements.improvements.forEach((m, i) => isTerrain('improvements', ['improvements', i, 'on'], m.on));
  c.map.starts.needs.forEach((n, i) => isTerrain('map', ['starts', 'needs', i, 'terrain'], n.terrain));
  isTerrain('rules', ['cities', 'cannotFoundOn'], c.rules.cities.cannotFoundOn);

  c.rules.huts.units.forEach((id, i) => {
    if (!units.has(id)) issues.push({ file: 'rules', path: ['huts', 'units', i], message: `no unit called "${id}"` });
  });

  const openings = unique('setup', 'openings', c.setup.openings);
  const { defaults } = c.setup;
  if (!openings.has(defaults.opening))
    issues.push({ file: 'setup', path: ['defaults', 'opening'], message: `no opening called "${defaults.opening}"` });
  if (!leaders.has(defaults.leader))
    issues.push({ file: 'setup', path: ['defaults', 'leader'], message: `no leader called "${defaults.leader}"` });
  for (const [size, { civs }] of Object.entries(c.map.sizes))
    if (civs > leaders.size) issues.push({ file: 'map', path: ['sizes', size, 'civs'], message: 'each civ needs a leader of its own' });
  if (!eras.has(c.rules.ending.finalEra))
    issues.push({ file: 'rules', path: ['ending', 'finalEra'], message: `no era called "${c.rules.ending.finalEra}"` });
  c.setup.openings.forEach((opening, i) => {
    for (const id of [...opening.onStart, ...opening.nearby.flat(), ...opening.ships])
      if (!units.has(id)) issues.push({ file: 'setup', path: ['openings', i], message: `no unit called "${id}"` });
  });
  return issues;
}
