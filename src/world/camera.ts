import { PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from 'three';
import type { Landscape } from './landscape.ts';
import { clamp, mix, smooth } from './maths.ts';

const NEAREST = 5;
const FARTHEST = 72;
/** How far a finger may wander and still count as a tap, in pixels. */
const TAP_SLOP = 8;
/** How long a finger rests on one spot before it counts as a hold, in milliseconds. */
const HOLD = 450;

interface Aim {
  x: number;
  z: number;
  distance: number;
  yaw: number;
}

/** The camera and every way to steer it: drag, pinch, twist, wheel and keys. */
export class CameraRig {
  readonly camera = new PerspectiveCamera(38, 1, 0.3, 400);
  /** Where the camera is now, easing towards its goal. */
  readonly now: Aim = { x: 0, z: 0, distance: 22, yaw: 0.3 };
  readonly goal: Aim = { ...this.now };
  /** Pulls back a little on tall screens, so as much of the world fits across. */
  pullBack = 1;
  land?: Landscape;
  private y = 0;
  /** Pixels hidden at the bottom and the left of the screen: now, and where that is heading. */
  private covered = { now: { bottom: 0, left: 0 }, goal: { bottom: 0, left: 0 } };
  private canvas: HTMLCanvasElement;
  private onTap: (x: number, y: number) => void;
  private onHold: (x: number, y: number) => void;
  private holding?: ReturnType<typeof setTimeout>;
  private fingers = new Map<number, { x: number; y: number }>();
  private pinch?: { length: number; angle: number };
  private moved = 0;
  private keys = new Set<string>();
  private listening = new AbortController();
  private raycaster = new Raycaster();

  constructor(canvas: HTMLCanvasElement, onTap: (x: number, y: number) => void, onHold: (x: number, y: number) => void) {
    this.canvas = canvas;
    this.onTap = onTap;
    this.onHold = onHold;
    const { signal } = this.listening;
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
    canvas.addEventListener('pointerdown', this.press, { signal });
    canvas.addEventListener('pointermove', this.drag, { signal });
    canvas.addEventListener('pointerup', this.lift, { signal });
    canvas.addEventListener('pointercancel', this.lift, { signal });
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0014));
      },
      { signal, passive: false },
    );
    addEventListener(
      'keydown',
      (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).matches?.('input, textarea, select')) return;
        this.keys.add(e.key.toLowerCase());
      },
      { signal },
    );
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()), { signal });
    addEventListener('blur', () => this.keys.clear(), { signal });
  }

  dispose() {
    clearTimeout(this.holding);
    this.listening.abort();
  }

  zoom(by: number) {
    this.goal.distance = clamp(this.goal.distance * by, NEAREST, FARTHEST);
  }

  /** Goes to a place, at once or gliding. */
  go(x: number, z: number, distance = this.goal.distance, glide = true) {
    Object.assign(this.goal, { x, z, distance: clamp(distance, NEAREST, FARTHEST) });
    if (!glide) {
      Object.assign(this.now, this.goal);
      this.y = this.groundAt(x, z);
    }
  }

  /** Moves the picture clear of what covers the bottom and the left of the screen. */
  cover(bottom: number, left: number, atOnce = false) {
    this.covered.goal = { bottom, left };
    if (atOnce) this.covered.now = { bottom, left };
  }

  resize(width: number, height: number) {
    const { camera } = this;
    camera.aspect = width / height;
    this.pullBack = camera.aspect < 1 ? mix(1.35, 1, clamp((camera.aspect - 0.45) / 0.55)) : 1;
    camera.updateProjectionMatrix();
  }

  update(seconds: number) {
    this.steerByKeys(seconds);
    const { now, goal, camera, land } = this;
    if (land) {
      goal.x = clamp(goal.x, land.minX + 2, land.minX + land.width - 2);
      goal.z = clamp(goal.z, land.minZ + 2, land.minZ + land.depth - 2);
    }
    const ease = 1 - Math.exp(-seconds * 9);
    for (const key of ['x', 'z', 'distance', 'yaw'] as const) now[key] += (goal[key] - now[key]) * ease;
    const { covered, canvas } = this;
    for (const side of ['bottom', 'left'] as const) covered.now[side] += (covered.goal[side] - covered.now[side]) * ease;
    const { bottom, left } = covered.now;
    const { clientWidth: width, clientHeight: height } = canvas;
    if (Math.max(bottom, left) < 0.5 && !covered.goal.bottom && !covered.goal.left) camera.clearViewOffset();
    else camera.setViewOffset(width, height, -left / 2, bottom / 2, width, height);
    this.y += (this.groundAt(now.x, now.z) - this.y) * (1 - Math.exp(-seconds * 3));
    // Low and close for looking around, high and steep for the whole map.
    const tilt = mix(0.5, 1.08, Math.sqrt(smooth(NEAREST, 60, now.distance)));
    const away = now.distance * this.pullBack;
    const { position } = camera;
    position.set(
      now.x + Math.sin(now.yaw) * Math.cos(tilt) * away,
      this.y + Math.sin(tilt) * away,
      now.z + Math.cos(now.yaw) * Math.cos(tilt) * away,
    );
    position.y = Math.max(position.y, this.groundAt(position.x, position.z) + 0.9);
    camera.lookAt(now.x, this.y + 0.3, now.z);
    camera.updateMatrixWorld();
  }

  /** The place under a point on the canvas, following the real shape of the land. */
  placeAt(px: number, py: number, heightAt: (x: number, z: number) => number): { x: number; z: number } | null {
    const { origin, direction } = this.ray(px, py);
    const at = (t: number) => ({ x: origin.x + direction.x * t, z: origin.z + direction.z * t });
    const under = (t: number) => {
      const { x, z } = at(t);
      return origin.y + direction.y * t < heightAt(x, z);
    };
    const STEP = 0.12;
    for (let t = 0; t < 260; t += STEP) {
      if (!under(t)) continue;
      let above = t - STEP;
      let below = t;
      for (let i = 0; i < 6; i++) {
        const middle = (above + below) / 2;
        if (under(middle)) below = middle;
        else above = middle;
      }
      return at(below);
    }
    return null;
  }

  private ray(px: number, py: number) {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    this.raycaster.setFromCamera(new Vector2((px / width) * 2 - 1, 1 - (py / height) * 2), this.camera);
    return this.raycaster.ray;
  }

  private groundAt = (x: number, z: number) => Math.max(0, this.land?.heightAt(x, z) ?? 0);

  private press = (e: PointerEvent) => {
    this.canvas.setPointerCapture(e.pointerId);
    this.fingers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    // A second finger means this is no longer a tap.
    this.moved = this.fingers.size === 1 ? 0 : TAP_SLOP;
    this.pinch = undefined;
    clearTimeout(this.holding);
    const { offsetX: x, offsetY: y } = e;
    if (this.fingers.size === 1 && e.button === 0)
      this.holding = setTimeout(() => {
        // Lifting the finger afterwards is not a tap as well.
        this.moved = TAP_SLOP;
        this.onHold(x, y);
      }, HOLD);
  };

  private drag = (e: PointerEvent) => {
    const from = this.fingers.get(e.pointerId);
    if (!from) return;
    const to = { x: e.offsetX, y: e.offsetY };
    if (this.fingers.size === 1) {
      const travelled = Math.hypot(to.x - from.x, to.y - from.y);
      if (this.moved < TAP_SLOP && travelled < TAP_SLOP) return;
      this.moved = TAP_SLOP;
      clearTimeout(this.holding);
      if (e.buttons & 2 || e.shiftKey) this.goal.yaw -= (to.x - from.x) * 0.006;
      else this.pan(from, to);
    }
    this.fingers.set(e.pointerId, to);
    if (this.fingers.size === 2) this.twist();
  };

  /** Slides the world so the spot under the finger stays under it. */
  private pan(from: { x: number; y: number }, to: { x: number; y: number }) {
    const level = new Plane(new Vector3(0, 1, 0), -this.y);
    const a = this.ray(from.x, from.y).intersectPlane(level, new Vector3());
    const b = this.ray(to.x, to.y).intersectPlane(level, new Vector3());
    if (!a || !b) return;
    // Near the horizon a small drag is a huge distance, so keep it sensible.
    const step = a.sub(b).clampLength(0, this.now.distance * 0.5);
    this.goal.x += step.x;
    this.goal.z += step.z;
  }

  private twist() {
    const [a, b] = [...this.fingers.values()];
    const length = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    if (this.pinch) {
      this.zoom(this.pinch.length / length);
      const turn = angle - this.pinch.angle;
      this.goal.yaw += Math.atan2(Math.sin(turn), Math.cos(turn));
    }
    this.pinch = { length, angle };
  }

  private lift = (e: PointerEvent) => {
    if (!this.fingers.delete(e.pointerId)) return;
    clearTimeout(this.holding);
    this.pinch = undefined;
    if (e.type === 'pointerup' && this.moved < TAP_SLOP && !this.fingers.size) this.onTap(e.offsetX, e.offsetY);
  };

  private steerByKeys(seconds: number) {
    if (!this.keys.size) return;
    const held = (...names: string[]) => (names.some((name) => this.keys.has(name)) ? 1 : 0);
    const right = held('d', 'arrowright') - held('a', 'arrowleft');
    const down = held('s', 'arrowdown') - held('w', 'arrowup');
    const speed = this.now.distance * seconds * 0.9;
    const [cos, sin] = [Math.cos(this.now.yaw), Math.sin(this.now.yaw)];
    this.goal.x += (right * cos + down * sin) * speed;
    this.goal.z += (down * cos - right * sin) * speed;
    this.goal.yaw += (held('e') - held('q')) * seconds * 1.5;
    this.zoom(Math.exp((held('-') - held('+', '=')) * seconds * 1.5));
  }
}
