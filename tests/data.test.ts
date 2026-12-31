import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkFiles } from '../scripts/data-files.ts';
import { content } from '../src/rules/content/index.ts';
import { FACES, FILES } from '../src/rules/content/schema.ts';

const sources = () =>
  Object.fromEntries(
    Object.keys(FILES).map((name) => [name, readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8')]),
  );
const edited = (file: string, from: string, to: string) => {
  const files = sources();
  expect(files[file]).toContain(from);
  return { ...files, [file]: files[file].replace(from, to) };
};
const lineOf = (file: string, needle: string) => sources()[file].split('\n').findIndex((l) => l.includes(needle)) + 1;

describe('the data checker', () => {
  it('passes the data as it stands', () => {
    expect(checkFiles(sources())).toEqual([]);
  });

  it('names the line of a misspelt field', () => {
    const problems = checkFiles(edited('terrain', '"id": "hills", "name"', '"id": "hills", "nmae"'));
    expect(problems.length).toBeGreaterThan(0);
    for (const p of problems) expect(p).toMatchObject({ file: 'terrain', line: lineOf('terrain', '"hills"') });
    expect(problems.map((p) => p.message).join()).toContain('unknown field "nmae"');
  });

  it('names the line of a number that is out of range', () => {
    const [problem] = checkFiles(edited('rules', '"archerShotMaxShare": 0.5', '"archerShotMaxShare": 50'));
    expect(problem).toMatchObject({ file: 'rules', line: lineOf('rules', 'archerShotMaxShare') });
  });

  it('names the line of broken JSON', () => {
    const [problem] = checkFiles(edited('rules', '"hitPoints": 10,', '"hitPoints": 10'));
    expect(problem).toMatchObject({ file: 'rules', line: lineOf('rules', 'damagePerRound') });
  });

  it('catches a field written twice', () => {
    const [problem] = checkFiles(edited('rules', '"hitPoints": 10,', '"hitPoints": 10, "hitPoints": 12,'));
    expect(problem.message).toBe('"hitPoints" is written twice');
  });

  it('catches a link to a tech that does not exist, or between opposite faces', () => {
    const typo = checkFiles(edited('techs', '["pottery", "ceremonial-burial"]', '["potery", "ceremonial-burial"]'));
    expect(typo[0].message).toContain('no tech called "potery"');
    const opposite = checkFiles(edited('techs', '["pottery", "ceremonial-burial"]', '["pottery", "seafaring"]'));
    expect(opposite[0].message).toContain('not neighbouring faces');
  });
});

describe('the Ancient tech tree', () => {
  const ancient = content.techs.filter((t) => t.era === 'ancient');

  it('has the techs of the design doc, by face and level', () => {
    const names = (face: string) => ancient.filter((t) => t.face === face).map((t) => `${t.level} ${t.name}`);
    expect(Object.fromEntries(FACES.map((face) => [face, names(face)]))).toEqual({
      economic: ['1 Agriculture', '2 Pottery', '3 Masonry', '4 Irrigation', '5 Trade'],
      military: ['1 Warrior Code', '2 Archery', '3 Bronze Working', '4 Formation Drill', '5 Fortification'],
      logistical: ['1 The Wheel', '1 Horseback Riding', '2 Road Building', '3 Mapmaking', '4 Seafaring'],
      cultural: ['1 Ceremonial Burial', '2 Mysticism', '3 Writing', '4 Code of Laws', '5 Calendar'],
    });
  });

  it('costs the same on the same level of every face', () => {
    for (const level of [1, 2, 3, 4, 5]) expect(new Set(ancient.filter((t) => t.level === level).map((t) => t.beakers)).size).toBe(1);
  });
});
