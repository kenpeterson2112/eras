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
    const typo = checkFiles(edited('techs', '["pottery", "ritual"]', '["potery", "ritual"]'));
    expect(typo[0].message).toContain('no tech called "potery"');
    const opposite = checkFiles(edited('techs', '["pottery", "ritual"]', '["pottery", "sailing"]'));
    expect(opposite[0].message).toContain('not neighbouring faces');
  });
});

describe('the Ancient tech tree', () => {
  const ancient = content.techs.filter((t) => t.era === 'ancient');

  it('has seven techs and one keystone on each face', () => {
    for (const face of FACES) {
      const onFace = ancient.filter((t) => t.face === face);
      expect(onFace.map((t) => t.level)).toEqual([1, 1, 2, 2, 3, 4, 5]);
      expect(onFace.filter((t) => t.keystone).map((t) => t.level)).toEqual([5]);
    }
  });

  it('adds up to the same beaker total on every face', () => {
    for (const face of FACES)
      expect(ancient.filter((t) => t.face === face).map((t) => t.beakers)).toEqual([32, 32, 64, 64, 80, 100, 125]);
  });
});
