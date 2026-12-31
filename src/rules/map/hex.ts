// Pointy-top hexes in rows, odd rows shifted half a hex right. A tile is one
// number: row * columns + column. A hex has a radius of 1, x runs east and z
// runs south, and tile 0 is centred on 0, 0.

export interface Grid {
  columns: number;
  rows: number;
}

export const SQRT3 = Math.sqrt(3);

/** Column and row steps for E, SE, SW, W, NW, NE, for even then odd rows. */
const STEPS = [
  [[1, 0], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1]],
  [[1, 0], [1, 1], [0, 1], [-1, 0], [0, -1], [1, -1]],
];

export const tileCount = (grid: Grid) => grid.columns * grid.rows;

export function tileAt(grid: Grid, column: number, row: number): number {
  return column < 0 || row < 0 || column >= grid.columns || row >= grid.rows ? -1 : row * grid.columns + column;
}

/** The tile across one edge, or -1 past the edge of the map. Directions run E, SE, SW, W, NW, NE. */
export function neighbour(grid: Grid, tile: number, direction: number): number {
  const row = Math.floor(tile / grid.columns);
  const [dc, dr] = STEPS[row & 1][direction];
  return tileAt(grid, (tile % grid.columns) + dc, row + dr);
}

/** Worked out once for each grid, as finding a way across the map asks for them all the time. */
const beside = new WeakMap<Grid, (readonly number[])[]>();
export function neighbours(grid: Grid, tile: number): readonly number[] {
  let known = beside.get(grid);
  if (!known) beside.set(grid, (known = []));
  return (known[tile] ??= [0, 1, 2, 3, 4, 5].map((d) => neighbour(grid, tile, d)).filter((n) => n >= 0));
}

/** The direction from a tile to one beside it, or -1 if they do not touch. */
export function directionTo(grid: Grid, from: number, to: number): number {
  return [0, 1, 2, 3, 4, 5].findIndex((d) => neighbour(grid, from, d) === to);
}

/** Slanted hex coordinates, which make distance a simple sum. */
export function axial(grid: Grid, tile: number): { q: number; r: number } {
  const r = Math.floor(tile / grid.columns);
  return { q: (tile % grid.columns) - (r - (r & 1)) / 2, r };
}

export function distance(grid: Grid, a: number, b: number): number {
  const p = axial(grid, a);
  const s = axial(grid, b);
  const dq = p.q - s.q;
  const dr = p.r - s.r;
  return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr));
}

export function tilesWithin(grid: Grid, centre: number, radius: number): number[] {
  const column = centre % grid.columns;
  const row = Math.floor(centre / grid.columns);
  const out: number[] = [];
  for (let r = row - radius; r <= row + radius; r++)
    for (let c = column - radius - 1; c <= column + radius + 1; c++) {
      const tile = tileAt(grid, c, r);
      if (tile >= 0 && distance(grid, centre, tile) <= radius) out.push(tile);
    }
  return out;
}

export function tileCentre(grid: Grid, tile: number): { x: number; z: number } {
  const row = Math.floor(tile / grid.columns);
  return { x: SQRT3 * ((tile % grid.columns) + (row & 1) / 2), z: 1.5 * row };
}

/** The tile under a point, or -1 off the map. */
export function tileUnder(grid: Grid, x: number, z: number): number {
  const r = z / 1.5;
  const q = x / SQRT3 - r / 2;
  const s = -q - r;
  let rq = Math.round(q);
  let rr = Math.round(r);
  const rs = Math.round(s);
  const dq = Math.abs(rq - q);
  const dr = Math.abs(rr - r);
  const ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  // Adding 0 turns a negative zero from the rounding into a plain one.
  return tileAt(grid, rq + (rr - (rr & 1)) / 2, rr) + 0;
}

// Corners. Corner k of a tile sits between directions k-1 and k, so the edge
// facing direction d runs from corner d to corner d+1. Each corner belongs to
// three tiles; the lowest number stands for all three.

export type Corner = number;

export function cornerOf(grid: Grid, tile: number, k: number): Corner {
  const names = [tile * 6 + k];
  const ahead = neighbour(grid, tile, k);
  const behind = neighbour(grid, tile, (k + 5) % 6);
  if (ahead >= 0) names.push(ahead * 6 + ((k + 4) % 6));
  if (behind >= 0) names.push(behind * 6 + ((k + 2) % 6));
  return Math.min(...names);
}

export function cornerTiles(grid: Grid, corner: Corner): number[] {
  const tile = Math.floor(corner / 6);
  const k = corner % 6;
  return [tile, neighbour(grid, tile, k), neighbour(grid, tile, (k + 5) % 6)].filter((t) => t >= 0);
}

/** The corners one edge away: three of them, or two on the rim of the map. */
export function nextCorners(grid: Grid, corner: Corner): Corner[] {
  const out = new Set<Corner>();
  for (const tile of cornerTiles(grid, corner))
    for (let k = 0; k < 6; k++)
      if (cornerOf(grid, tile, k) === corner) {
        out.add(cornerOf(grid, tile, (k + 1) % 6));
        out.add(cornerOf(grid, tile, (k + 5) % 6));
      }
  return [...out];
}

export function cornerPoint(grid: Grid, corner: Corner): { x: number; z: number } {
  const { x, z } = tileCentre(grid, Math.floor(corner / 6));
  const angle = ((corner % 6) * Math.PI) / 3 - Math.PI / 6;
  return { x: x + Math.cos(angle), z: z + Math.sin(angle) };
}
