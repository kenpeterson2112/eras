import { DoubleSide, Group, Mesh, MeshStandardMaterial } from 'three';
import { unitType } from '../rules/content/index.ts';
import { tileCentre } from '../rules/map/hex.ts';
import { isLand } from '../rules/map/map.ts';
import type { PlayerView } from '../rules/sight.ts';
import type { Unit } from '../rules/state.ts';
import type { Landscape } from './landscape.ts';
import { colorOf } from './icons.ts';
import { mix } from './maths.ts';
import { unitModel } from './models/units.ts';

/** Units sharing a tile. The strongest comes first, and is the one drawn. */
export interface Stack {
  tile: number;
  civ: number;
  units: Unit[];
}

export function stacksIn(view: PlayerView): Stack[] {
  const byTile = new Map<number, Unit[]>();
  for (const unit of view.units) byTile.set(unit.tile, [...(byTile.get(unit.tile) ?? []), unit]);
  // A ship comes before whoever is aboard.
  const strength = (unit: Unit) => (unit.aboard === undefined ? 100 : 0) + unitType(unit.type).attack;
  return [...byTile].map(([tile, units]) => ({
    tile,
    civ: units[0].civ,
    units: units.sort((a, b) => strength(b) - strength(a)),
  }));
}

const SIZE = 1.45;
/** How long a unit takes to walk one tile on screen. */
export const SECONDS_PER_TILE = 0.32;

/** A unit on its way from tile to tile. */
interface Walker {
  figure: Mesh;
  points: { x: number; z: number }[];
  land: Landscape;
  ashore: boolean;
  /** How many tiles it has covered. */
  gone: number;
}

/** Moves one walker on. True once it has arrived. */
function advance(walker: Walker, seconds: number): boolean {
  const { figure, points, land, ashore } = walker;
  walker.gone += seconds / SECONDS_PER_TILE;
  const leg = Math.min(points.length - 2, Math.floor(walker.gone));
  const along = Math.min(1, walker.gone - leg);
  const [a, b] = [points[leg], points[leg + 1]];
  const x = mix(a.x, b.x, along);
  const z = mix(a.z, b.z, along);
  const hop = ashore ? Math.abs(Math.sin(along * Math.PI * 3)) * 0.03 : 0;
  figure.position.set(x, Math.max(0, land.heightAt(x, z)) + hop, z);
  figure.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
  return walker.gone >= points.length - 1;
}

/** The figures on the map. Units inside a city show on its label instead. */
export class UnitFigures {
  readonly group = new Group();
  private material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: DoubleSide });
  private afloat: Mesh[] = [];
  private walkers: Walker[] = [];

  show(view: PlayerView, stacks: Stack[], colors: string[], land: Landscape) {
    this.group.clear();
    this.walkers = [];
    this.afloat = [];
    const cities = new Set(view.cities.map((city) => city.tile));
    for (const { tile, civ, units } of stacks) {
      if (cities.has(tile)) continue;
      const figure = this.figure(units[0].type, colorOf(colors, civ), isLand(view.map, tile));
      const { x, z } = tileCentre(view.map, tile);
      figure.position.set(x, Math.max(0, land.heightAt(x, z)), z);
      if (!isLand(view.map, tile)) this.afloat.push(figure);
    }
  }

  /** Sets one unit walking along a path, beside any others already on their way. */
  walk(unit: Unit, path: number[], color: string, view: PlayerView, land: Landscape) {
    const ashore = isLand(view.map, path[0]);
    const figure = this.figure(unit.type, color, ashore);
    const points = path.map((tile) => tileCentre(view.map, tile));
    this.walkers.push({ figure, points, land, ashore, gone: 0 });
    this.step(0);
  }

  /** Moves everyone walking on. True once all have arrived. */
  step(seconds: number): boolean {
    return this.walkers.map((walker) => advance(walker, seconds)).every(Boolean);
  }

  private figure(type: string, color: string, ashore: boolean): Mesh {
    const figure = new Mesh(unitModel(type, color), this.material);
    figure.rotation.y = ashore ? 0.45 : 1.1;
    figure.scale.setScalar(ashore ? SIZE : SIZE * 0.85);
    figure.castShadow = figure.receiveShadow = true;
    this.group.add(figure);
    return figure;
  }

  /** Ships ride the swell. */
  move(time: number) {
    this.afloat.forEach((ship, i) => {
      ship.position.y = 0.02 + Math.sin(time * 1.2 + i) * 0.015;
      ship.rotation.z = Math.sin(time * 1.4 + i) * 0.05;
    });
  }
}
