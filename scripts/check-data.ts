// Checks every file in data/ and names the file and line of anything wrong.
// Runs before each build, so a bad edit never reaches the live game.
import { readFileSync, readdirSync } from 'node:fs';
import { checkFiles } from './data-files.ts';

const folder = new URL('../data/', import.meta.url);
const sources = Object.fromEntries(
  readdirSync(folder)
    .filter((name) => name.endsWith('.json'))
    .map((name) => [name.slice(0, -5), readFileSync(new URL(name, folder), 'utf8')]),
);

const problems = checkFiles(sources);
for (const p of problems) {
  console.error(`data/${p.file}.json:${p.line}  ${p.message}`);
  // Shows the message on the pull request, beside the line itself.
  if (process.env.GITHUB_ACTIONS) console.log(`::error file=data/${p.file}.json,line=${p.line}::${p.message}`);
}
if (problems.length) process.exit(1);
console.log(`${Object.keys(sources).length} data files are fine.`);
