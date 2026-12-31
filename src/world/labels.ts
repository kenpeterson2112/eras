import { Vector3 } from 'three';
import type { Camera } from 'three';
import { unitType } from '../rules/content/index.ts';
import { tileCentre } from '../rules/map/hex.ts';
import type { PlayerView } from '../rules/sight.ts';
import { unitIcon } from './icons.ts';
import type { Landscape } from './landscape.ts';
import type { Stack } from './units.ts';

interface Label {
  tile: number;
  /** Lower goes first when there is not room for all. */
  rank: number;
  element: HTMLElement;
  at: Vector3;
  width: number;
  height: number;
  /** Where it was last drawn, or null while hidden. */
  box: { x: number; y: number } | null;
}

/** What a tile would give a city, shown on the map while the player looks inside that city. */
export interface TileNote {
  tile: number;
  food: number;
  wood: number;
  ore: number;
  /** A citizen works here. */
  worked: boolean;
  /** The player chose this tile. */
  pinned: boolean;
}

const SVG = 'http://www.w3.org/2000/svg';

function element(name: string, className: string, text = ''): HTMLElement {
  const out = document.createElement(name);
  out.className = className;
  out.textContent = text;
  return out;
}

function badge({ units, civ }: Stack, colors: string[]): HTMLElement {
  const out = element('span', 'unit-badge');
  out.style.setProperty('--civ', colors[civ]);
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', unitIcon(unitType(units[0].type).kind));
  path.setAttribute('fill-rule', 'evenodd');
  svg.append(path);
  out.append(svg);
  if (units.length > 1) out.append(element('b', '', String(units.length)));
  return out;
}

function noteLabel(note: TileNote): HTMLElement {
  const out = element('span', `tile-note${note.worked ? ' worked' : ''}${note.pinned ? ' pinned' : ''}`);
  for (const key of ['food', 'wood', 'ore'] as const) if (note[key]) out.append(element('b', key, String(note[key])));
  return out;
}

/** City names, unit badges and tile notes, drawn as page elements so the text stays sharp. */
export class Labels {
  readonly element = element('div', 'world-labels');
  private labels: Label[] = [];
  private spot = new Vector3();

  constructor() {
    this.element.setAttribute('aria-hidden', 'true');
  }

  show(view: PlayerView, stacks: Stack[], colors: string[], land: Landscape, notes: TileNote[] = []) {
    this.labels = [];
    const add = (tile: number, rank: number, label: HTMLElement, above: number) => {
      const { x, z } = tileCentre(view.map, tile);
      const at = new Vector3(x, Math.max(0, land.heightAt(x, z)) + above, z);
      this.labels.push({ tile, rank, element: label, at, width: 0, height: 0, box: null });
    };
    for (const note of notes) add(note.tile, -1, noteLabel(note), 0.1);
    const garrisons = new Map(stacks.map((stack) => [stack.tile, stack]));
    for (const city of view.cities) {
      const label = element('div', 'city-label');
      label.style.setProperty('--civ', colors[city.civ]);
      label.append(element('b', '', String(city.size)), element('span', '', city.name));
      const inside = garrisons.get(city.tile);
      if (inside) label.append(badge(inside, colors));
      garrisons.delete(city.tile);
      add(city.tile, city.civ === view.civ ? 0 : 2, label, 0.75);
    }
    for (const stack of garrisons.values()) add(stack.tile, stack.civ === view.civ ? 1 : 3, badge(stack, colors), 0.72);
    this.labels.sort((a, b) => a.rank - b.rank);
    this.element.replaceChildren(...this.labels.map((label) => label.element));
  }

  /** Text can change size when the screen does. */
  remeasure() {
    for (const label of this.labels) label.width = 0;
  }

  place(camera: Camera, width: number, height: number) {
    const placed: Label[] = [];
    for (const label of this.labels) {
      if (!label.width) {
        label.width = label.element.offsetWidth;
        label.height = label.element.offsetHeight;
      }
      this.spot.copy(label.at).project(camera);
      const { x: u, y: v, z: depth } = this.spot;
      const x = (u * 0.5 + 0.5) * width - label.width / 2;
      const y = (0.5 - v * 0.5) * height - label.height;
      const shown =
        depth < 1 &&
        Math.abs(u) < 1.05 &&
        Math.abs(v) < 1.05 &&
        !placed.some(
          (other) =>
            x < other.box!.x + other.width + 3 &&
            other.box!.x < x + label.width + 3 &&
            y < other.box!.y + other.height + 3 &&
            other.box!.y < y + label.height + 3,
        );
      if (shown !== !!label.box) label.element.style.visibility = shown ? 'visible' : 'hidden';
      label.box = shown ? { x, y } : null;
      if (!shown) continue;
      placed.push(label);
      label.element.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    }
  }

  /** The tile whose label is at this point on the screen, or -1. */
  tileAt(x: number, y: number): number {
    const hit = this.labels.find(
      ({ box, width, height }) => box && x >= box.x && x <= box.x + width && y >= box.y && y <= box.y + height,
    );
    return hit ? hit.tile : -1;
  }
}
