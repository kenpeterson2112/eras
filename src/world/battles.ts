import { ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, OctahedronGeometry, Vector3 } from 'three';
import type { Camera } from 'three';
import { content, unitType } from '../rules/content/index.ts';
import { tileCentre } from '../rules/map/hex.ts';
import type { PlayerView } from '../rules/sight.ts';
import { colorOf } from './icons.ts';
import type { Landscape } from './landscape.ts';
import { clamp, mix, smooth } from './maths.ts';
import { unitModel } from './models/units.ts';

interface Side {
  id: number;
  civ: number;
  type: string;
  /** Before the fight. */
  hitPoints: number;
}

/** One fight, as the rules settled it. */
export interface Fight {
  attacker: Side;
  defender: Side;
  /** Where the attacker stood. */
  from: number;
  /** Where the defender stands. */
  tile: number;
  /** Shot from a distance, so nobody closes in and nobody falls. */
  shot: boolean;
  /** Who landed each blow: true for the attacker. In a shot, which arrows hit. */
  blows: boolean[];
  /** The most a shot took off the defender. */
  damage?: number;
  /** The attacker won and takes the ground. */
  advances: boolean;
}

/** How long each part of a fight lasts, in seconds. */
const CLOSING = 0.5;
const BLOW = 0.26;
const ENDING = 0.85;
const FLIGHT = 0.42;

const SIZE = 1.45;
/** How far apart the two stand while they trade blows. */
const REACH = 0.82;
/** How far out from the middle of a city its people fight. */
const GATES = 0.78;
const SPARKS = 7;

const part = (time: number, start: number, length: number) => clamp((time - start) / length);

/** One of the two on the field, with a bar for the life it has left. */
class Contender {
  readonly figure: Mesh;
  readonly bar = document.createElement('i');
  readonly home: Vector3;

  constructor(side: Side, color: string, material: MeshStandardMaterial, home: Vector3, facing: number) {
    this.home = home;
    this.figure = new Mesh(unitModel(side.type, color), material);
    this.figure.rotation.set(0, facing, 0, 'YXZ');
    this.figure.scale.setScalar(SIZE);
    this.figure.castShadow = this.figure.receiveShadow = true;
    this.bar.className = 'battle-health';
    this.bar.style.setProperty('--civ', color);
  }
}

/** Plays one fight on the map: closing in, blow by blow, and the loser going down. */
export class Battle {
  readonly group = new Group();
  readonly element = document.createElement('div');
  /** The middle of the fight. */
  readonly middle: { x: number; z: number };
  private fight: Fight;
  private land: Landscape;
  private attacker: Contender;
  private defender: Contender;
  private figures = new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: DoubleSide });
  private glow = new MeshBasicMaterial({ color: '#ffd873' });
  private wood = new MeshBasicMaterial({ color: '#4a2f1a' });
  private sparks: Mesh[] = [];
  private arrows: Mesh[] = [];
  /** From the attacker to the defender. */
  private ahead: Vector3;
  private time = 0;
  private spot = new Vector3();

  constructor(fight: Fight, view: PlayerView, colors: string[], land: Landscape) {
    this.fight = fight;
    this.land = land;
    const centre = (tile: number) => {
      const { x, z } = tileCentre(view.map, tile);
      return new Vector3(x, 0, z);
    };
    const [from, to] = [centre(fight.from), centre(fight.tile)];
    this.ahead = to.clone().sub(from).normalize();
    this.middle = { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 };
    // Nobody could be seen among the houses.
    const inCity = (tile: number) => view.cities.some((city) => city.tile === tile);
    if (inCity(fight.from)) from.addScaledVector(this.ahead, GATES);
    if (inCity(fight.tile)) to.addScaledVector(this.ahead, -GATES);
    const facing = Math.atan2(this.ahead.x, this.ahead.z);
    this.attacker = new Contender(fight.attacker, colorOf(colors, fight.attacker.civ), this.figures, from, facing);
    this.defender = new Contender(fight.defender, colorOf(colors, fight.defender.civ), this.figures, to, facing + Math.PI);
    const spark = new OctahedronGeometry(0.045);
    this.sparks = Array.from({ length: SPARKS }, () => new Mesh(spark, this.glow));
    if (fight.shot) {
      const stone = unitType(fight.attacker.type).kind === 'siege';
      const arrow = stone ? new OctahedronGeometry(0.07, 1) : new CylinderGeometry(0.011, 0.011, 0.34, 5).rotateX(Math.PI / 2);
      const tip = new ConeGeometry(0.028, 0.08, 5).rotateX(Math.PI / 2).translate(0, 0, 0.2);
      this.arrows = fight.blows.map(() => {
        const shaft = new Mesh(arrow, this.wood);
        if (!stone) shaft.add(new Mesh(tip, this.glow));
        return shaft;
      });
    }
    this.group.add(this.attacker.figure, this.defender.figure, ...this.sparks, ...this.arrows);
    this.element.className = 'world-labels';
    this.element.append(this.attacker.bar, this.defender.bar);
    this.step(0);
  }

  /** Moves the fight on. True once it is over. */
  step(seconds: number): boolean {
    this.time += seconds;
    const { time, fight, attacker, defender } = this;
    const { damagePerRound, hitPoints } = content.rules.combat;
    const opening = fight.shot ? CLOSING * 0.6 : CLOSING;
    const strikes = opening + fight.blows.length * BLOW + (fight.shot ? FLIGHT : 0);
    const ending = part(time, strikes, fight.shot ? ENDING / 2 : ENDING);
    const gap = attacker.home.distanceTo(defender.home);

    // How far each is along the line between them, from where it started.
    let mine = fight.shot ? 0 : smooth(0, 1, part(time, 0, opening)) * Math.max(0, gap - REACH);
    let theirs = 0;
    const left = [fight.attacker.hitPoints, fight.defender.hitPoints];
    let hit = { along: 1, at: attacker.home };
    fight.blows.forEach((ours, i) => {
      const start = opening + i * BLOW;
      const landing = fight.shot ? start + FLIGHT : start + BLOW * 0.45;
      const swing = Math.sin(Math.PI * part(time, start, BLOW));
      const recoil = Math.sin(Math.PI * part(time, landing, BLOW * 0.8));
      if (fight.shot) {
        mine -= swing * 0.05;
        this.fly(this.arrows[i], part(time, start, FLIGHT), ours, i);
      } else if (ours) mine += swing * 0.26;
      else theirs -= swing * 0.26;
      if (fight.shot && !ours) return;
      if (ours) theirs += recoil * 0.09;
      else mine -= recoil * 0.09;
      if (time < landing) return;
      left[ours ? 1 : 0] -= damagePerRound;
      hit = { along: part(time, landing, 0.3), at: ours ? defender.home : attacker.figure.position };
    });

    if (fight.damage !== undefined) left[1] = Math.max(left[1], fight.defender.hitPoints - fight.damage);
    const won = left[1] <= 0;
    if (!fight.shot && ending > 0) {
      const back = smooth(0.35, 1, ending);
      if (won) mine = fight.advances ? mix(mine, gap, back) : mix(mine, 0, back);
      this.fall(won ? defender : attacker, ending);
    }
    this.stand(attacker, mine);
    this.stand(defender, theirs);
    if (!fight.shot && ending > 0) (won ? attacker : defender).figure.position.y += Math.abs(Math.sin(ending * Math.PI * 2)) * 0.1 * (1 - ending);
    this.burst(hit.at, hit.along);
    [attacker, defender].forEach(({ bar }, i) => bar.style.setProperty('--health', `${(100 * Math.max(0, left[i])) / hitPoints}%`));
    return ending >= 1;
  }

  /** Keeps the bars over the two of them. */
  place(camera: Camera, width: number, height: number) {
    for (const { figure, bar } of [this.attacker, this.defender]) {
      const { x, y, z } = this.spot.copy(figure.position).setY(figure.position.y + 0.72).project(camera);
      bar.style.visibility = z < 1 ? 'visible' : 'hidden';
      bar.style.transform = `translate(${((x * 0.5 + 0.5) * width).toFixed(1)}px,${((0.5 - y * 0.5) * height).toFixed(1)}px) translate(-50%,-100%)`;
    }
  }

  dispose() {
    this.group.removeFromParent();
    this.element.remove();
    // Unit models are shared with the rest of the map.
    for (const thing of [...this.sparks, ...this.arrows, ...this.arrows.flatMap((arrow) => arrow.children as Mesh[])]) thing.geometry.dispose();
    for (const material of [this.figures, this.glow, this.wood]) material.dispose();
  }

  private stand({ figure, home }: Contender, along: number) {
    figure.position.copy(home).addScaledVector(this.ahead, along);
    figure.position.y = this.ground(figure.position);
  }

  private ground = ({ x, z }: Vector3) => Math.max(0, this.land.heightAt(x, z));

  private fall({ figure, bar }: Contender, ending: number) {
    figure.rotation.x = -smooth(0, 0.45, ending) * (Math.PI / 2);
    figure.scale.setScalar(SIZE * (1 - smooth(0.6, 1, ending)));
    bar.style.opacity = String(1 - ending);
  }

  /** An arrow on its arc. One that misses comes down beside its target. */
  private fly(arrow: Mesh, along: number, hits: boolean, i: number) {
    arrow.visible = along > 0 && along < 1;
    if (!arrow.visible) return;
    const at = (share: number, out: Vector3) => {
      out.lerpVectors(this.attacker.home, this.defender.home, share);
      const aside = hits ? (i - 1) * 0.04 : 0.32 * share * (i % 2 ? 1 : -1);
      out.x += this.ahead.z * aside;
      out.z -= this.ahead.x * aside;
      const lift = mix(this.ground(this.attacker.home), this.ground(this.defender.home), share);
      out.y = lift + 0.32 + Math.sin(Math.PI * share) * 0.65 - (hits ? 0 : 0.3 * share);
      return out;
    };
    at(along, arrow.position);
    arrow.lookAt(at(along + 0.03, this.spot));
  }

  /** Sparks fly out from the last blow that landed. */
  private burst(from: Vector3, along: number) {
    const y = this.ground(from) + 0.34;
    this.sparks.forEach((spark, i) => {
      spark.visible = along < 1;
      const turn = (i / SPARKS) * Math.PI * 2;
      const out = 0.06 + along * 0.32;
      spark.position.set(from.x + Math.cos(turn) * out, y + Math.sin(i * 2.4) * 0.16 + along * 0.14, from.z + Math.sin(turn) * out);
      spark.scale.setScalar(1.2 * (1 - along));
    });
  }
}
