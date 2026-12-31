import { Vector3 } from 'three';
import type { Camera } from 'three';
import { content, unitType } from '../rules/content/index.ts';
import { tileCentre } from '../rules/map/hex.ts';
import type { PlayerView } from '../rules/sight.ts';
import { colorOf, unitIcon } from './icons.ts';
import type { Landscape } from './landscape.ts';
import type { Stack } from './units.ts';

interface Label {
  /** Lower goes first when there is not room for all. */
  rank: number;
  element: HTMLElement;
  /** The middle of its tile, on the ground. */
  at: Vector3;
  /** Sits on the near side of the tile rather than in the middle. */
  low: boolean;
  width: number;
  height: number;
  /** The widest it may be drawn, in pixels, so it stays on its own tile. */
  room: number;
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
  /** Another of the player's cities that works this tile now. */
  by?: string;
  /** The player chose this tile. */
  pinned: boolean;
}

/** How far a label sits from the middle of its tile towards the camera, and how wide it may be there. A tile's radius is 1. */
const NEAR_SIDE = 0.55;
const WIDEST = 1.45;
/** With less room than this, in pixels, a city label shows only its size. */
const NAME_NEEDS = 62;

const SVG = 'http://www.w3.org/2000/svg';

function element(name: string, className: string, text = ''): HTMLElement {
  const out = document.createElement(name);
  out.className = className;
  out.textContent = text;
  return out;
}

function badge({ units, civ }: Stack, colors: string[]): HTMLElement {
  const out = element('span', 'unit-badge');
  out.style.setProperty('--civ', colorOf(colors, civ));
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', unitIcon(unitType(units[0].type).kind));
  path.setAttribute('fill-rule', 'evenodd');
  svg.append(path);
  out.append(svg);
  const [{ hitPoints, veteran }] = units;
  out.classList.toggle('veteran', veteran > 0);
  if (hitPoints < content.rules.combat.hitPoints) {
    const health = element('i', 'health');
    health.style.setProperty('--health', `${(100 * hitPoints) / content.rules.combat.hitPoints}%`);
    out.append(health);
  }
  if (units.length > 1) out.append(element('b', '', String(units.length)));
  return out;
}

function noteLabel(note: TileNote): HTMLElement {
  const out = element('span', `tile-note${note.worked ? ' worked' : ''}${note.pinned ? ' pinned' : ''}`);
  for (const key of ['food', 'wood', 'ore'] as const) if (note[key]) out.append(element('b', key, String(note[key])));
  if (note.by) out.append(element('small', '', note.by));
  return out;
}

/**
 * City names, unit badges and tile notes, drawn as page elements so the text stays sharp.
 * Each keeps within its own tile, so none ever hides or blocks the tile behind it.
 */
export class Labels {
  readonly element = element('div', 'world-labels');
  private labels: Label[] = [];
  private spot = new Vector3();
  private edge = new Vector3();
  private right = new Vector3();
  private towards = new Vector3();

  constructor() {
    this.element.setAttribute('aria-hidden', 'true');
  }

  /** `inside` is the tile of a city being looked into, which needs no label. */
  show(view: PlayerView, stacks: Stack[], colors: string[], land: Landscape, notes: TileNote[], inside: number) {
    this.labels = [];
    const add = (tile: number, rank: number, label: HTMLElement, low = true) => {
      const { x, z } = tileCentre(view.map, tile);
      const at = new Vector3(x, Math.max(0, land.heightAt(x, z)), z);
      this.labels.push({ rank, element: label, at, low, width: 0, height: 0, room: 0, box: null });
    };
    for (const note of notes) add(note.tile, -1, noteLabel(note), false);
    const garrisons = new Map(stacks.map((stack) => [stack.tile, stack]));
    for (const city of view.cities) {
      const label = element('div', 'city-label');
      label.style.setProperty('--civ', colors[city.civ]);
      label.append(element('b', '', String(city.size)), element('span', '', city.name));
      const garrison = garrisons.get(city.tile);
      if (garrison) label.append(badge(garrison, colors));
      garrisons.delete(city.tile);
      if (city.tile !== inside) add(city.tile, city.civ === view.civ ? 0 : 2, label);
    }
    for (const stack of garrisons.values()) add(stack.tile, stack.civ === view.civ ? 1 : 3, badge(stack, colors));
    this.labels.sort((a, b) => a.rank - b.rank);
    this.element.replaceChildren(...this.labels.map((label) => label.element));
  }

  /** Text can change size when the screen does. */
  remeasure() {
    for (const label of this.labels) label.width = 0;
  }

  place(camera: Camera, width: number, height: number) {
    const placed: Label[] = [];
    const { right, towards, spot, edge } = this;
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    towards.setFromMatrixColumn(camera.matrixWorld, 2).setY(0).normalize();
    for (const label of this.labels) {
      spot.copy(label.at).addScaledVector(towards, label.low ? NEAR_SIDE : 0);
      edge.copy(spot).addScaledVector(right, WIDEST / 2).project(camera);
      const { x: u, y: v, z: depth } = spot.project(camera);
      const room = Math.round(Math.abs(edge.x - u) * width);
      if (label.low && Math.abs(room - label.room) > 1) {
        label.room = room;
        label.element.style.maxWidth = `${room}px`;
        label.element.classList.toggle('short', room < NAME_NEEDS);
        label.width = 0;
      }
      if (!label.width) {
        label.width = label.element.offsetWidth;
        label.height = label.element.offsetHeight;
      }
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
}
