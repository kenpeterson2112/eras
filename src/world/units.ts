import { DoubleSide, Group, Mesh, MeshStandardMaterial } from 'three';
import { unitType } from '../rules/content/index.ts';
import { tileCentre } from '../rules/map/hex.ts';
import { isLand } from '../rules/map/map.ts';
import type { PlayerView } from '../rules/sight.ts';
import type { Unit } from '../rules/state.ts';
import type { Landscape } from './landscape.ts';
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
  const strength = (unit: Unit) => unitType(unit.type).attack ?? 0;
  return [...byTile].map(([tile, units]) => ({
    tile,
    civ: units[0].civ,
    units: units.sort((a, b) => strength(b) - strength(a)),
  }));
}

const SIZE = 1.45;

/** The figures on the map. Units inside a city show on its label instead. */
export class UnitFigures {
  readonly group = new Group();
  private material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: DoubleSide });
  private afloat: Mesh[] = [];

  show(view: PlayerView, stacks: Stack[], colors: string[], land: Landscape) {
    this.group.clear();
    this.afloat = [];
    const cities = new Set(view.cities.map((city) => city.tile));
    for (const { tile, civ, units } of stacks) {
      if (cities.has(tile)) continue;
      const figure = new Mesh(unitModel(units[0].type, colors[civ]), this.material);
      const { x, z } = tileCentre(view.map, tile);
      const ashore = isLand(view.map, tile);
      figure.position.set(x, ashore ? land.heightAt(x, z) : 0, z);
      figure.rotation.y = ashore ? 0.45 : 1.1;
      figure.scale.setScalar(ashore ? SIZE : SIZE * 0.85);
      figure.castShadow = figure.receiveShadow = true;
      if (!ashore) this.afloat.push(figure);
      this.group.add(figure);
    }
  }

  /** Ships ride the swell. */
  move(time: number) {
    this.afloat.forEach((ship, i) => {
      ship.position.y = 0.02 + Math.sin(time * 1.2 + i) * 0.015;
      ship.rotation.z = Math.sin(time * 1.4 + i) * 0.05;
    });
  }
}
