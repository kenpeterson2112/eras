import {
  BackSide, BufferGeometry, Color, DirectionalLight, DoubleSide, Float32BufferAttribute, HemisphereLight, InstancedMesh, Mesh,
  MeshBasicMaterial, Object3D, Points, ShaderMaterial, SphereGeometry, Vector3,
} from 'three';
import type { Fog, WebGLRenderer } from 'three';
import type { Landscape } from './landscape.ts';
import { mix, smooth } from './maths.ts';
import { FOG, NOISE } from './shared.ts';
import type { Uniforms } from './shared.ts';

/** The light through a day: hour, sky, horizon, sun colour, sun strength, soft light. */
const DAY = (
  [
    [0, '#0a1734', '#16294a', '#8fb0ff', 0.55, 0.55],
    [4.8, '#142449', '#3a4468', '#8fb0ff', 0.5, 0.55],
    [6.1, '#41639a', '#f0a67c', '#ff9a5c', 1.6, 0.8],
    [7.6, '#4d8fd0', '#f2d3b0', '#ffd3a0', 3, 1],
    [12, '#2f7fd0', '#bfdcec', '#fff4e2', 3.9, 1.15],
    [16, '#3f86cc', '#d8dcd8', '#ffe6bd', 3.6, 1.05],
    [18, '#4c6fae', '#f7ba80', '#ffb066', 2.8, 0.85],
    [19.2, '#33406f', '#d9735b', '#ff7a48', 1.2, 0.7],
    [20.4, '#13224a', '#34406a', '#8fb0ff', 0.45, 0.55],
    [24, '#0a1734', '#16294a', '#8fb0ff', 0.55, 0.55],
  ] as const
).map(([hour, sky, horizon, sun, strength, soft]) => ({
  hour, sky: new Color(sky), horizon: new Color(horizon), sun: new Color(sun), strength, soft,
}));

export class Daylight {
  readonly sun = new DirectionalLight(0xffffff, 3);
  readonly soft = new HemisphereLight(0xffffff, 0x554433, 1);
  readonly direction = new Vector3();

  set(hour: number, uniforms: Uniforms, haze: Fog, renderer: WebGLRenderer) {
    let i = 0;
    while (i < DAY.length - 2 && DAY[i + 1].hour <= hour) i++;
    const [a, b] = [DAY[i], DAY[i + 1]];
    const t = (hour - a.hour) / (b.hour - a.hour);
    uniforms.uSky.value.lerpColors(a.sky, b.sky, t);
    uniforms.uHorizon.value.lerpColors(a.horizon, b.horizon, t);
    this.sun.color.lerpColors(a.sun, b.sun, t);
    this.sun.intensity = mix(a.strength, b.strength, t);
    this.soft.intensity = mix(a.soft, b.soft, t) * 1.5;
    // The sun crosses by day, the moon by night.
    const day = hour > 5.6 && hour < 19.8;
    const p = day ? (hour - 5.6) / 14.2 : ((hour + 4.2) % 24) / 9.8;
    const across = mix(-1.25, 1.25, p);
    this.direction
      .set(Math.sin(across), Math.sin(p * Math.PI) * (day ? 0.98 : 0.8) + 0.1, -0.55 * Math.cos(across))
      .normalize();
    uniforms.uSun.value.copy(this.direction);
    uniforms.uSunColor.value.copy(this.sun.color).multiplyScalar(this.sun.intensity * 0.42);
    const night = 1 - smooth(5.4, 7, hour) * (1 - smooth(18.2, 19.9, hour));
    uniforms.uNight.value = night;
    this.soft.color.copy(uniforms.uSky.value).lerp(new Color(1, 1, 1), 0.35);
    this.soft.groundColor.set('#7a6248').multiplyScalar(0.6);
    haze.color.copy(uniforms.uHorizon.value);
    renderer.toneMappingExposure = mix(0.92, 1.25, night);
  }
}

export const skyDome = (uniforms: Uniforms) =>
  new Mesh(
    new SphereGeometry(300, 32, 20),
    new ShaderMaterial({
      uniforms,
      side: BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 vRay;void main(){vRay=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `${NOISE}varying vec3 vRay;uniform vec3 uSun,uSunColor,uSky,uHorizon;uniform float uNight;void main(){vec3 v=normalize(vRay);vec3 c=mix(uHorizon,uSky,smoothstep(.0,.42,v.y));float s=max(dot(v,uSun),0.);c+=uSunColor*(pow(s,900.)*6.+pow(s,12.)*.18);vec2 q=v.xz/(abs(v.y)+.35)*70.;float star=hash21(floor(q));c+=uNight*step(.992,star)*smoothstep(.45,.05,length(fract(q)-.5))*smoothstep(.05,.3,v.y);gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    }),
  );

/** Soft clouds drifting east over the known world. */
export function clouds(uniforms: Uniforms, land: Landscape): Points {
  const position: number[] = [];
  const offset: number[] = [];
  const seed: number[] = [];
  // Only for looks, so these may differ every time.
  const spread = () => Math.random() + Math.random() - 1;
  for (let i = 0; i < (land.width * land.depth) / 330; i++) {
    const x = land.minX + Math.random() * land.width;
    const y = 8.2 + Math.random() * 1.6;
    const z = land.minZ + Math.random() * land.depth;
    for (let k = 0; k < 13; k++) {
      position.push(x, y + Math.random() * 0.9, z);
      offset.push(spread() * 5.5, spread() * 2.4);
      seed.push(Math.random());
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('offset', new Float32BufferAttribute(offset, 2));
  geometry.setAttribute('seed', new Float32BufferAttribute(seed, 1));
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `${FOG}attribute float seed;attribute vec2 offset;uniform float uTime,uFar,uPointScale;varying float vAlpha,vSeed;
void main(){vec3 p=position;float from=mod(p.x+uTime*.22-uOrigin.x,uExtent.x);p.x=from+uOrigin.x;vSeed=seed;p.xz+=offset;vec4 m=viewMatrix*vec4(p,1.);
vAlpha=.62*smoothstep(9.,24.,-m.z)*smoothstep(0.,12.,min(from,uExtent.x-from))*mix(.25,1.,uFar)*fogAt(p.xz).x;gl_PointSize=min(uPointScale*(2.2+seed*2.4)/-m.z,900.);gl_Position=projectionMatrix*m;}`,
    fragmentShader: `${NOISE}varying float vAlpha,vSeed;uniform vec3 uSunColor,uSky,uHorizon;void main(){if(vAlpha<.004)discard;vec2 q=gl_PointCoord-.5;float n=fbm(q*5.+vSeed*40.);float k=smoothstep(1.,.15,length(q)*2.+n*.55-.2);
gl_FragColor=vec4(uSunColor*.23*(.75-q.y*.7)+uSky*.38+uHorizon*.12,k*vAlpha);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 4;
  return points;
}

const FLOCK = 12;

/** Flocks circling over cities by day. */
export class Birds {
  readonly mesh: InstancedMesh;
  private homes: { x: number; z: number }[] = [];
  private spot = new Object3D();

  constructor() {
    const wings = new BufferGeometry();
    wings.setAttribute(
      'position',
      new Float32BufferAttribute([0, 0, 0.12, 0, 0, -0.08, -0.24, 0, -0.05, 0, 0, 0.12, 0.24, 0, -0.05, 0, 0, -0.08], 3),
    );
    this.mesh = new InstancedMesh(wings, new MeshBasicMaterial({ color: 0xf7f4ea, side: DoubleSide }), FLOCK * 3);
    this.mesh.frustumCulled = false;
  }

  circle(homes: { x: number; z: number }[]) {
    this.homes = homes.slice(0, 3);
    this.mesh.count = this.homes.length * FLOCK;
  }

  move(time: number, night: number) {
    this.mesh.visible = night < 0.7 && this.homes.length > 0;
    this.homes.forEach((home, f) => {
      for (let k = 0; k < FLOCK; k++) {
        const turn = time * (0.16 + 0.02 * f) + f * 2;
        const wing = Math.ceil(k / 2) * (k % 2 ? 1 : -1);
        const angle = turn - Math.abs(wing) * 0.055;
        const radius = 2.6 + f * 0.5 + wing * 0.2;
        this.spot.position.set(
          home.x + Math.cos(angle) * radius, 2.6 + f * 0.4 + Math.sin(time + k) * 0.08, home.z + Math.sin(angle) * radius,
        );
        this.spot.rotation.set(0, -turn, Math.sin(time * 7 + k) * 0.25);
        this.spot.scale.set(0.34 + 0.1 * Math.sin(time * 9 + k * 1.7), 0.45, 0.4);
        this.spot.updateMatrix();
        this.mesh.setMatrixAt(f * FLOCK + k, this.spot.matrix);
      }
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
