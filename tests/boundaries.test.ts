import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '..');

// Which folders each part may import from. The rules stand alone, so the same
// rules can run the game on screen and a simulation with no screen at all.
const MAY_IMPORT: Record<string, { folders: string[]; packages: string[] }> = {
  'src/rules': { folders: ['src/rules', 'data'], packages: ['zod'] },
  'src/players': { folders: ['src/players', 'src/rules'], packages: [] },
  'src/sim': { folders: ['src/sim', 'src/players', 'src/rules'], packages: [] },
  'src/saves': { folders: ['src/saves', 'src/rules'], packages: [] },
  'src/world': { folders: ['src/world', 'src/rules'], packages: ['three'] },
};

// The same seed has to give the same game, so the rules may not use the clock
// or the browser's own dice, and may not touch the page.
const BANNED_IN_RULES = /\b(Math\.random|Date\.now|new Date|performance\.|document\.|window\.|localStorage|crypto\.)/;

const files = (folder: string) =>
  existsSync(join(root, folder))
    ? readdirSync(join(root, folder), { recursive: true, encoding: 'utf8' })
        .filter((f) => /\.tsx?$/.test(f))
        .map((f) => join(folder, f))
    : [];

const importsOf = (code: string) =>
  [...code.matchAll(/(?:from\s*|import\s*\(?\s*)['"]([^'"]+)['"]/g)].map((m) => m[1]);

const inside = (path: string, folder: string) => path === folder || path.startsWith(folder + '/');

describe('the parts stay apart', () => {
  it.each(Object.keys(MAY_IMPORT))('%s imports only what it may', (folder) => {
    const { folders, packages } = MAY_IMPORT[folder];
    const wrong = files(folder).flatMap((file) =>
      importsOf(readFileSync(join(root, file), 'utf8'))
        .filter((name) =>
          name.startsWith('.')
            ? !folders.some((f) => inside(relative(root, resolve(root, dirname(file), name)), f))
            : !packages.some((p) => inside(name, p)),
        )
        .map((name) => `${file} imports ${name}`),
    );
    expect(wrong).toEqual([]);
  });

  it('finds the rules files at all', () => {
    expect(files('src/rules').length).toBeGreaterThan(0);
  });

  it('keeps the clock, the page and unseeded dice out of the rules', () => {
    const wrong = files('src/rules').filter((file) => BANNED_IN_RULES.test(readFileSync(join(root, file), 'utf8')));
    expect(wrong).toEqual([]);
  });
});
