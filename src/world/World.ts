import {
  ACESFilmicToneMapping, Fog, Group, InstancedMesh, Material, Mesh, PCFSoftShadowMap, PlaneGeometry, Points, Scene, Vector3,
  WebGLRenderer,
} from 'three';
import { tileCentre, tileUnder } from '../rules/map/hex.ts';
import type { PlayerView } from '../rules/sight.ts';
import { Battle } from './battles.ts';
import type { Fight } from './battles.ts';
import { CameraRig } from './camera.ts';
import { buildCities, buildingMaterial } from './cities.ts';
import { buildGround, groundMaterial, groundShadow, heightTexture, riverGeometry } from './ground.ts';
import { colorOf } from './icons.ts';
import { Labels } from './labels.ts';
import type { TileNote } from './labels.ts';
import { Landscape } from './landscape.ts';
import { clamp, mix, smooth } from './maths.ts';
import { makeUniforms, TileTextures } from './shared.ts';
import { Birds, clouds, Daylight, skyDome } from './sky.ts';
import { plantMaterials, Trees } from './trees.ts';
import { stacksIn, UnitFigures } from './units.ts';
import { waterMaterial } from './water.ts';
import { buildWorks } from './works.ts';

/** What the world needs to know about a civ to draw it. */
export interface CivLook {
  color: string;
  era: string;
}

/** A unit's way across the map, from where it stood. */
export interface Walk {
  unit: number;
  path: number[];
}

export interface WorldEvents {
  /** A tile was tapped, or -1 for a tap off the map. */
  onPick: (tile: number) => void;
  /** A tile was pressed and held, or -1 off the map. */
  onHold: (tile: number) => void;
  /** Every fight has been acted out, or skipped. */
  onFought: () => void;
  /** The clock moved on, while it is running. */
  onHour: (hour: number) => void;
}

/** The camera comes this much closer for a fight, and at least this close. */
const CLOSER = 0.6;
const CLOSE_ENOUGH = 12;

/** Slower than this per frame, in seconds, and the picture gets simpler. */
const TOO_SLOW = 0.034;

/** Draws a player's view of the game as a 3D world inside a page element. */
export class World {
  events: WorldEvents;
  running = false;
  private host: HTMLElement;
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private haze = new Fog(0xffffff, 60, 170);
  private uniforms = makeUniforms();
  private daylight = new Daylight();
  private rig: CameraRig;
  private labels = new Labels();
  private tiles = new TileTextures(this.uniforms);
  private figures = new UnitFigures();
  private birds = new Birds();
  private sky = skyDome(this.uniforms);
  private ground = groundMaterial(this.uniforms);
  private groundShadow = groundShadow(this.uniforms);
  private plants = plantMaterials(this.uniforms);
  private buildings = buildingMaterial(this.uniforms);
  private riverWater = waterMaterial(this.uniforms, true);
  private view?: PlayerView;
  private colors: string[] = [];
  /** Units still walking to where the game already has them. */
  private walking = new Set<number>();
  /** Fights still to act out, the one going on first, and the walks that come after. */
  private fights: Fight[] = [];
  private after: Walk[] = [];
  private battle?: Battle;
  /** Where the camera was before the fights, and where they took it. */
  private closeUp?: { back: CameraRig['goal']; at: CameraRig['goal'] };
  private land?: Landscape;
  /** Everything built from the map, rebuilt only when the map changes. */
  private terrain = new Group();
  private trees?: Trees;
  /** Cities and what workers have built, rebuilt with every view. */
  private built = new Group();
  private notes: TileNote[] = [];
  private selected = -1;
  private reach: number[] = [];
  private targets: number[] = [];
  private hour = 16.5;
  private grid = 1;
  private calm: boolean;
  private phone: boolean;
  private pixelRatio: number;
  private shadowAt = new Vector3(Infinity, 0, 0);
  private shadowReach = 0;
  private shadowStale = true;
  private last = 0;
  private pace = 0;
  private frames = 0;
  private resizing: ResizeObserver;

  /** Throws if the browser has no WebGL. */
  constructor(host: HTMLElement, events: WorldEvents) {
    this.host = host;
    this.events = events;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.phone = Math.min(screen.width, screen.height) < 700;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-label', '3D view of the world. Drag to move, pinch or scroll to zoom, tap a tile to look at it, hold one to send the picked unit there.');
    canvas.tabIndex = 0;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.pixelRatio = Math.min(devicePixelRatio || 1, this.phone ? 1.75 : 2);
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    host.append(canvas, this.labels.element);
    this.rig = new CameraRig(
      canvas,
      (x, y) => (this.battle ? this.skipFights() : this.events.onPick(this.tileAt(x, y))),
      (x, y) => (this.battle ? this.skipFights() : this.events.onHold(this.tileAt(x, y))),
    );

    const { sun, soft } = this.daylight;
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(this.phone ? 1536 : 2048);
    sun.shadow.bias = -0.0014;
    sun.shadow.normalBias = 0.05;
    this.scene.fog = this.haze;
    const sea = new Mesh(new PlaneGeometry(900, 900).rotateX(-Math.PI / 2), waterMaterial(this.uniforms, false));
    sea.frustumCulled = false;
    sea.renderOrder = 1;
    this.scene.add(soft, sun, sun.target, this.sky, sea, this.figures.group, this.birds.mesh);
    this.setHour(this.hour);
    this.resizing = new ResizeObserver(this.resize);
    this.resizing.observe(host);
    this.resize();
  }

  /** Shows a view of the game. The land is only rebuilt when the map is a new one. */
  show(view: PlayerView, civs: CivLook[], seed: string) {
    const colors = (this.colors = civs.map((civ) => civ.color));
    this.walking.clear();
    this.clearFights();
    if (view.map !== this.view?.map) this.buildTerrain(view, seed);
    this.view = view;
    const land = this.land!;
    this.tiles.show(view, land, colors);
    this.tiles.mark(this.selected, this.reach, this.targets);

    this.scene.remove(this.built);
    disposeInstances(this.built);
    this.built = new Group().add(
      buildCities(view, civs.map((civ) => civ.era), land, this.buildings),
      buildWorks(view, land, this.buildings),
    );
    this.scene.add(this.built);

    this.showUnits();
    this.birds.circle(view.cities.filter((city) => view.fog[city.tile] === 'visible').map((city) => tileCentre(view.map, city.tile)));
    this.shadowStale = true;
    if (!this.last) {
      this.last = performance.now();
      this.renderer.setAnimationLoop(this.frame);
    }
  }

  /** Acts out what led to the view just shown: each fight in turn, then everyone's walks at once. */
  play(fights: Fight[], walks: Walk[]) {
    if (fights.length && this.view && !this.calm) {
      this.fights = [...fights];
      this.after = walks;
      this.nextFight();
      return;
    }
    this.walk(walks);
    if (fights.length) this.events.onFought();
  }

  /** Goes straight to how the fights ended. */
  private skipFights() {
    const walks = this.after;
    this.clearFights();
    this.showUnits();
    this.walk(walks);
    this.events.onFought();
  }

  private nextFight() {
    const { view, land, rig } = this;
    const [fight] = this.fights;
    if (!fight || !view || !land) return this.skipFights();
    this.battle?.dispose();
    this.battle = new Battle(fight, view, this.colors, land);
    this.scene.add(this.battle.group);
    this.host.append(this.battle.element);
    const back = this.closeUp?.back ?? { ...rig.goal };
    rig.go(this.battle.middle.x, this.battle.middle.z, Math.min(back.distance * CLOSER, CLOSE_ENOUGH));
    this.closeUp = { back, at: { ...rig.goal } };
    this.showUnits();
  }

  private clearFights() {
    this.battle?.dispose();
    this.battle = undefined;
    this.fights = [];
    this.after = [];
    if (!this.closeUp) return;
    const { back, at } = this.closeUp;
    const { goal } = this.rig;
    // A player who has moved the camera meanwhile keeps it where they put it.
    if (goal.x === at.x && goal.z === at.z && goal.distance === at.distance) Object.assign(goal, back);
    this.closeUp = undefined;
  }

  private walk(walks: Walk[]) {
    const { view, land } = this;
    if (!view || !land || this.calm) return;
    const going = walks.flatMap(({ unit: id, path }) => {
      const unit = view.units.find((u) => u.id === id);
      return unit && path.length > 1 ? [{ unit, path }] : [];
    });
    if (!going.length) return;
    this.walking = new Set(going.map(({ unit }) => unit.id));
    this.showUnits();
    for (const { unit, path } of going) this.figures.walk(unit, path, colorOf(this.colors, unit.civ), view, land);
  }

  /** Outlines one tile, and the tiles a unit there could move to or attack. */
  select(tile: number, reach: number[] = [], targets: number[] = []) {
    this.selected = tile;
    this.reach = reach;
    this.targets = targets;
    this.tiles.mark(tile, reach, targets);
  }

  /** Writes what tiles give onto the map, while the player looks inside a city. */
  note(notes: TileNote[]) {
    if (!notes.length && !this.notes.length) return;
    this.notes = notes;
    this.showUnits();
  }

  /** Keeps the middle of the picture clear of what covers the bottom and the left of the screen, in pixels. */
  cover(bottom: number, left: number) {
    this.rig.cover(bottom, left, this.calm);
  }

  lookAt(tile: number, distance?: number, glide = true) {
    if (!this.view) return;
    const { x, z } = tileCentre(this.view.map, tile);
    this.rig.go(x, z, distance, glide && !this.calm);
  }

  zoom(by: number) {
    this.rig.zoom(by);
  }

  setHour(hour: number) {
    this.hour = hour;
    this.daylight.set(hour, this.uniforms, this.haze, this.renderer);
    this.shadowStale = true;
  }

  setGrid(shown: boolean) {
    this.grid = shown ? 1 : 0;
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    this.battle?.dispose();
    this.resizing.disconnect();
    this.rig.dispose();
    disposeInstances(this.scene);
    this.scene.traverse((thing) => {
      if (!(thing instanceof Mesh || thing instanceof Points)) return;
      thing.geometry.dispose();
      for (const material of [thing.material, thing.customDepthMaterial].flat())
        if (material instanceof Material) material.dispose();
    });
    for (const { value } of [this.uniforms.uHeights, this.uniforms.uFog, this.uniforms.uTiles]) value.dispose();
    this.daylight.sun.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
    this.labels.element.remove();
  }

  /** The units standing on the map right now. While fights are acted out, nobody has yet moved or fallen in those still to come. */
  private standing(): PlayerView['units'] {
    const { units } = this.view!;
    const [now, ...later] = this.fights;
    if (!now) return units.filter((unit) => !this.walking.has(unit.id));
    const before = new Map(this.after.map(({ unit, path }) => [unit, path[0]]));
    const fallen = new Map<number, PlayerView['units'][number]>();
    for (const { attacker, defender, from, tile } of later.reverse())
      for (const [side, at] of [[attacker, from], [defender, tile]] as const) {
        before.set(side.id, at);
        if (!units.some(({ id }) => id === side.id)) fallen.set(side.id, { ...side, tile: at, movesLeft: 0, experience: 0, veteran: 0 });
      }
    return [...units, ...fallen.values()]
      .filter(({ id }) => id !== now.attacker.id && id !== now.defender.id)
      .map((unit) => ({ ...unit, tile: before.get(unit.id) ?? unit.tile }));
  }

  /** Puts every unit on its tile, apart from those still on their way or fighting. */
  private showUnits() {
    const { view, land, colors } = this;
    if (!view || !land) return;
    const stacks = stacksIn({ ...view, units: this.standing() });
    this.figures.show(view, stacks, colors, land);
    this.labels.show(view, stacks, colors, land, this.notes, this.notes.length ? this.selected : -1);
  }

  private buildTerrain(view: PlayerView, seed: string) {
    const old = this.terrain;
    this.scene.remove(old);
    this.trees?.dispose();
    for (const thing of old.children)
      if (thing instanceof Points) {
        thing.geometry.dispose();
        (thing.material as Material).dispose();
      } else if (thing !== this.trees?.group) thing.traverse((part) => part instanceof Mesh && part.geometry.dispose());

    const land = new Landscape(view.map, seed, this.phone ? 0.28 : 0.21);
    const { uOrigin, uExtent, uHeights } = this.uniforms;
    uOrigin.value.set(land.minX, land.minZ);
    uExtent.value.set(land.width, land.depth);
    uHeights.value.dispose();
    uHeights.value = heightTexture(land);
    const rivers = new Mesh(riverGeometry(land), this.riverWater);
    rivers.renderOrder = 2;
    this.trees = new Trees(land, seed, this.plants);
    this.terrain = new Group();
    this.terrain.add(buildGround(land, this.ground, this.groundShadow), rivers, this.trees.group, clouds(this.uniforms, land));
    this.scene.add(this.terrain);
    this.land = this.rig.land = land;
  }

  /** The tile drawn at a point on the canvas, or -1. */
  private tileAt(x: number, y: number): number {
    const { view, land } = this;
    if (!view || !land) return -1;
    const place = this.rig.placeAt(x, y, (px, pz) => {
      const under = tileUnder(view.map, px, pz);
      return under < 0 || view.fog[under] === 'unseen' ? 0 : Math.max(0, land.heightAt(px, pz));
    });
    return place ? tileUnder(view.map, place.x, place.z) : -1;
  }

  private resize = () => {
    const { clientWidth: width, clientHeight: height } = this.host;
    if (!width || !height) return;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height);
    this.rig.resize(width, height);
    this.uniforms.uPointScale.value =
      (height * this.pixelRatio) / (2 * Math.tan((this.rig.camera.fov * Math.PI) / 360));
    this.labels.remeasure();
  };

  private frame = (now: number) => {
    const seconds = clamp((now - this.last) / 1000, 0, 0.1);
    this.simplify((now - this.last) / 1000);
    this.last = now;
    const { uniforms, rig } = this;
    if (!this.calm) uniforms.uTime.value += seconds;
    if (this.running) {
      const before = Math.floor(this.hour * 4);
      this.setHour((this.hour + seconds * 0.45) % 24);
      if (Math.floor(this.hour * 4) !== before) this.events.onHour(this.hour);
    }
    uniforms.uGrid.value += (this.grid - uniforms.uGrid.value) * Math.min(1, seconds * 6);
    rig.update(seconds);
    const away = rig.now.distance * rig.pullBack;
    uniforms.uFar.value = smooth(14, 48, rig.now.distance);
    this.haze.near = uniforms.uHazeNear.value = away * 1.1 + 14;
    this.haze.far = uniforms.uHazeFar.value = away * 2.2 + 85;
    this.sky.position.copy(rig.camera.position);
    if (this.walking.size) {
      // A walker's shadow has to keep up with it.
      this.shadowStale = true;
      if (this.figures.step(seconds)) {
        this.walking.clear();
        this.showUnits();
      }
    }
    if (this.battle) {
      this.shadowStale = true;
      if (this.battle.step(seconds)) {
        this.fights.shift();
        this.nextFight();
      }
    }
    this.figures.move(uniforms.uTime.value);
    this.birds.move(uniforms.uTime.value, uniforms.uNight.value);
    this.aimShadows(away);
    this.renderer.render(this.scene, rig.camera);
    this.labels.place(rig.camera, this.host.clientWidth, this.host.clientHeight);
    this.battle?.place(rig.camera, this.host.clientWidth, this.host.clientHeight);
  };

  /** Shadows only cover what is near, and are only redrawn when that or the sun has moved. */
  private aimShadows(away: number) {
    const { now } = this.rig;
    const reach = clamp(away * 0.95, 11, 52);
    const drift = Math.hypot(now.x - this.shadowAt.x, now.z - this.shadowAt.z);
    if (!this.shadowStale && drift < reach * 0.12 && Math.abs(reach - this.shadowReach) < reach * 0.15) return;
    this.shadowAt.set(now.x, 0, now.z);
    this.shadowReach = reach;
    this.shadowStale = false;
    const { sun, direction } = this.daylight;
    const box = sun.shadow.camera;
    box.left = box.bottom = -reach;
    box.right = box.top = reach;
    box.near = 1;
    box.far = 160;
    box.updateProjectionMatrix();
    sun.target.position.copy(this.shadowAt);
    sun.position.copy(this.shadowAt).addScaledVector(direction, 80);
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** On a slow device: a softer picture first, then no shadows, then fewer trees. */
  private simplify(seconds: number) {
    // A long gap is a hidden tab, not a slow one.
    if (seconds > 1) return;
    this.pace = mix(this.pace, seconds, 0.05);
    if (++this.frames < 60 || this.pace < TOO_SLOW) return;
    this.frames = 0;
    this.pace = 0;
    if (this.pixelRatio > 1) {
      this.pixelRatio = Math.max(1, this.pixelRatio - 0.25);
      this.resize();
    } else if (this.daylight.sun.castShadow) this.daylight.sun.castShadow = false;
    else this.trees?.thin(0.5);
  }
}

function disposeInstances(group: Group | Scene) {
  group.traverse((thing) => {
    if (thing instanceof InstancedMesh) thing.dispose();
  });
}
