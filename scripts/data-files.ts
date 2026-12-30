import { findNodeAtLocation, parseTree, printParseErrorCode } from 'jsonc-parser';
import type { Node, ParseError } from 'jsonc-parser';
import { checkContent } from '../src/rules/content/check.ts';
import { FILES } from '../src/rules/content/schema.ts';
import type { FileName } from '../src/rules/content/schema.ts';

export interface Problem {
  file: string;
  line: number;
  message: string;
}

/** Checks the raw text of the data files, keyed by name without .json. */
export function checkFiles(sources: Record<string, string>): Problem[] {
  const problems: Problem[] = [];
  const lineAt = (file: string, offset: number) => sources[file].slice(0, offset).split('\n').length;

  for (const file of Object.keys(sources))
    if (!(file in FILES)) problems.push({ file, line: 1, message: 'nothing reads this file; check its name' });
  for (const file of Object.keys(FILES))
    if (!(file in sources)) problems.push({ file, line: 1, message: 'this file is missing' });
  if (problems.length) return problems;

  const trees = {} as Record<FileName, Node>;
  for (const file of Object.keys(FILES) as FileName[]) {
    const errors: ParseError[] = [];
    const tree = parseTree(sources[file], errors, { disallowComments: true });
    for (const e of errors)
      problems.push({ file, line: lineAt(file, e.offset), message: `not valid JSON (${printParseErrorCode(e.error)})` });
    if (tree) {
      trees[file] = tree;
      for (const key of repeatedKeys(tree))
        problems.push({ file, line: lineAt(file, key.offset), message: `"${key.value}" is written twice` });
    } else if (!errors.length) problems.push({ file, line: 1, message: 'this file is empty' });
  }
  if (problems.length) return problems;

  const raw = Object.fromEntries(Object.entries(sources).map(([file, text]) => [file, JSON.parse(text)]));
  const result = checkContent(raw as Record<FileName, unknown>);
  if (result.ok) return [];
  return result.issues.map(({ file, path, message }) => {
    // A missing field has no place of its own, so point at whatever should hold it.
    let depth = path.length;
    let node: Node | undefined;
    while (!(node = findNodeAtLocation(trees[file], path.slice(0, depth)))) depth--;
    return { file, line: lineAt(file, node.offset), message: `${path.join('.')}: ${message}` };
  });
}

function repeatedKeys(node: Node): Node[] {
  const found: Node[] = [];
  const seen = new Set<string>();
  for (const child of node.children ?? []) {
    if (node.type === 'object') {
      const key = child.children![0];
      if (seen.has(key.value)) found.push(key);
      seen.add(key.value);
    }
    found.push(...repeatedKeys(child));
  }
  return found;
}
