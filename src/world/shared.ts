import {
  Color, DataTexture, LinearFilter, RGBAFormat, RGFormat, UnsignedByteType, Vector2, Vector3,
} from 'three';
import type { IUniform, Material, Texture } from 'three';
import { axial, tileCount, SQRT3 } from '../rules/map/hex.ts';
import type { PlayerView } from '../rules/sight.ts';
import type { Landscape } from './landscape.ts';

const MAX_CIVS = 8;

const blank = () => {
  const texture = new DataTexture(new Uint8Array(4), 1, 1);
  texture.needsUpdate = true;
  return texture;
};

/** Values every material reads, so one change reaches the whole world. */
export function makeUniforms() {
  return {
    uTime: { value: 0 },
    uNight: { value: 0 },
    uSun: { value: new Vector3(0, 1, 0) },
    uSunColor: { value: new Color() },
    uSky: { value: new Color() },
    uHorizon: { value: new Color() },
    /** How far out the camera is, 0 to 1. */
    uFar: { value: 0 },
    uGrid: { value: 1 },
    uHazeNear: { value: 60 },
    uHazeFar: { value: 170 },
    uPointScale: { value: 900 },
    /** North-west corner and size of the landscape. */
    uOrigin: { value: new Vector2() },
    uExtent: { value: new Vector2(1, 1) },
    uTileGrid: { value: new Vector2(1, 1) },
    uHeights: { value: blank() as Texture },
    uFog: { value: blank() as Texture },
    uTiles: { value: blank() as Texture },
    uCivs: { value: Array.from({ length: MAX_CIVS }, () => new Color()) },
    uSelected: { value: new Vector2(-99, -99) },
  };
}
export type Uniforms = ReturnType<typeof makeUniforms>;

export const NOISE = /* glsl */ `
float hash21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float valueNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return valueNoise(p)*.5+valueNoise(p*2.03+7.)*.27+valueNoise(p*4.1+3.)*.15+valueNoise(p*8.2)*.08;}`;

/** Fog of war: x is how well known a place is, y whether it is in sight now. */
export const FOG = /* glsl */ `
uniform sampler2D uFog;uniform vec2 uOrigin,uExtent;
vec2 fogAt(vec2 p){vec2 f=texture2D(uFog,(p-uOrigin)/uExtent).rg;return vec2(smoothstep(.42,.78,f.x),smoothstep(.25,.75,f.y));}
float risen(vec2 p){return smoothstep(.3,.7,texture2D(uFog,(p-uOrigin)/uExtent).r);}
vec3 fogged(vec3 c,vec2 f){vec3 dim=mix(vec3(dot(c,vec3(.3,.55,.15))),c,.5)*vec3(.3,.33,.42);return mix(dim,c,f.y)*f.x;}`;

/** What is on each tile: owner, whether it is in reach (1) or can be attacked (2), whether it holds a city, and what workers built there. */
export const TILES = /* glsl */ `
uniform sampler2D uTiles;uniform vec2 uTileGrid;
vec2 hexOf(vec2 p){float r=p.y/1.5,q=p.x/1.7320508-r*.5;vec3 c=vec3(q,-q-r,r),R=floor(c+.5),d=abs(R-c);if(d.x>d.y&&d.x>d.z)R.x=-R.y-R.z;else if(d.y<=d.z)R.z=-R.x-R.y;return R.xz;}
vec2 hexCentre(vec2 h){return vec2(1.7320508*(h.x+h.y*.5),1.5*h.y);}
vec4 tileAt(vec2 h){float c=h.x+(h.y-mod(h.y,2.))*.5;if(c<0.||h.y<0.||c>=uTileGrid.x||h.y>=uTileGrid.y)return vec4(0.);return floor(texelFetch(uTiles,ivec2(int(c+.5),int(h.y+.5)),0)*255.+.5);}
`;

/** Lines drawn on the ground: borders, the tiles in reach and the selected tile. */
export const MARKS = /* glsl */ `${TILES}
uniform vec2 uSelected;uniform vec3 uCivs[${MAX_CIVS}];
vec4 marksAt(vec2 h,vec2 at,float edge,out vec3 glow){
 vec4 here=tileAt(h);vec3 c=vec3(0.);float a=0.;glow=vec3(0.);
 vec2 steps[6]=vec2[6](vec2(1,0),vec2(0,1),vec2(-1,1),vec2(-1,0),vec2(0,-1),vec2(1,-1));
 float wide=mix(.055,.11,uFar);
 bool foe=here.g>1.5;vec3 line=foe?vec3(1.,.36,.25):vec3(.6,1.,1.);
 if(here.g>.5){c=foe?vec3(1.,.25,.15):vec3(.5,.95,1.);a=foe?.32:.16;}
 for(int i=0;i<6;i++){float t=float(i)*1.0471976;float e=.8660254-dot(at,vec2(cos(t),sin(t)));if(e>.3)continue;vec4 next=tileAt(h+steps[i]);
  if(here.r>.5&&next.r!=here.r){vec3 civ=uCivs[int(here.r)-1];float s=max(.92*smoothstep(wide,wide*.6,e),.3*smoothstep(.3,.0,e));if(s>a){a=s;c=civ;}glow+=civ*s*.3;}
  if(here.g>.5&&(foe?next.g<1.5:next.g<.5)){float s=smoothstep(.12,.085,e)*smoothstep(.035,.06,e);if(s>.01){c=mix(c,line,s);a=max(a,s*.95);glow+=line*line*.5*s;}}
 }
 if(distance(h,uSelected)<.1){float s=smoothstep(.8,.92,edge);c=mix(c,vec3(1.,.66,.12),s);a=max(a,s);glow+=vec3(1.,.55,.08)*s*.45;}
 return vec4(c,a);}`;

/** Adds our own code to one of Three's lit materials. */
export function extend<M extends Material>(
  material: M,
  uniforms: Record<string, IUniform>,
  code: { vertexTop: string; vertex: string; fragmentTop?: string; fragment?: string; more?: (fragment: string) => string },
): M {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader =
      code.vertexTop + '\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${code.vertex}`);
    let fragment =
      (code.fragmentTop ?? '') +
      '\n' +
      shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n${code.fragment ?? ''}`);
    if (code.more) fragment = code.more(fragment);
    shader.fragmentShader = fragment;
  };
  material.customProgramCacheKey = () => code.vertexTop + code.vertex + (code.fragment ?? '');
  return material;
}

/** How each improvement is painted on the ground. A road adds 4. */
const PAINTED: Record<string, number> = { farm: 1, mine: 2, irrigation: 3 };
const ROAD = 4;

/** Writes what each tile shows into textures: its owner, whether it is in reach, what is built there, and its fog. */
export class TileTextures {
  private uniforms: Uniforms;
  private view?: PlayerView;

  constructor(uniforms: Uniforms) {
    this.uniforms = uniforms;
  }

  show(view: PlayerView, landscape: Landscape, colors: string[]) {
    this.view = view;
    const { map } = view;
    const { uTiles, uFog, uTileGrid, uCivs } = this.uniforms;
    colors.forEach((color, civ) => uCivs.value[civ].set(color));
    uTileGrid.value.set(map.columns, map.rows);

    const tiles = new Uint8Array(tileCount(map) * 4);
    view.owners.forEach((owner, tile) => (tiles[tile * 4] = owner + 1));
    for (const city of view.cities) {
      tiles[city.tile * 4 + 2] = 1;
      tiles[city.tile * 4 + 3] = ROAD;
    }
    for (const [tile, { improvement, road }] of Object.entries(view.works))
      tiles[Number(tile) * 4 + 3] = (PAINTED[improvement ?? ''] ?? 0) + (road ? ROAD : 0);
    uTiles.value.dispose();
    uTiles.value = new DataTexture(tiles, map.columns, map.rows, RGBAFormat, UnsignedByteType);
    uTiles.value.needsUpdate = true;

    uFog.value.dispose();
    uFog.value = fogTexture(view, landscape);
  }

  mark(selected: number, reach: Iterable<number>, targets: Iterable<number>) {
    if (!this.view) return;
    const texture = this.uniforms.uTiles.value as DataTexture;
    const tiles = texture.image.data as unknown as Uint8Array;
    for (let i = 1; i < tiles.length; i += 4) tiles[i] = 0;
    for (const tile of reach) tiles[tile * 4 + 1] = 1;
    for (const tile of targets) tiles[tile * 4 + 1] = 2;
    texture.needsUpdate = true;
    if (selected < 0) this.uniforms.uSelected.value.set(-99, -99);
    else {
      const { q, r } = axial(this.view.map, selected);
      this.uniforms.uSelected.value.set(q, r);
    }
  }
}

function fogTexture(view: PlayerView, land: Landscape): DataTexture {
  const { map, fog } = view;
  const nx = Math.ceil(land.width * 4);
  const nz = Math.ceil(land.depth * 4);
  // Past the rim is as unknown as anything else, unless nothing is hidden at all.
  const beyond = fog.every((f) => f === 'visible') ? 255 : 0;
  let known = new Uint8Array(nx * nz);
  let seen = new Uint8Array(nx * nz);
  for (let j = 0, k = 0; j < nz; j++)
    for (let i = 0; i < nx; i++, k++) {
      const x = land.minX + ((i + 0.5) / nx) * land.width;
      const z = land.minZ + ((j + 0.5) / nz) * land.depth;
      let nearest = Infinity;
      let tile = -1;
      const row0 = Math.round(z / 1.5);
      for (let row = row0 - 1; row <= row0 + 1; row++) {
        const column = Math.round(x / SQRT3 - (row & 1) / 2);
        const away = (SQRT3 * (column + (row & 1) / 2) - x) ** 2 + (1.5 * row - z) ** 2;
        if (away >= nearest) continue;
        nearest = away;
        const on = row >= 0 && column >= 0 && row < map.rows && column < map.columns;
        tile = on ? row * map.columns + column : -1;
      }
      known[k] = tile < 0 ? beyond : fog[tile] === 'unseen' ? 0 : 255;
      seen[k] = tile < 0 ? beyond : fog[tile] === 'visible' ? 255 : 0;
    }
  if (!beyond) {
    known = blur(known, nx, nz);
    seen = blur(seen, nx, nz);
  }
  const data = new Uint8Array(nx * nz * 2);
  for (let k = 0; k < known.length; k++) {
    data[k * 2] = known[k];
    data[k * 2 + 1] = seen[k];
  }
  const texture = new DataTexture(data, nx, nz, RGFormat, UnsignedByteType);
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

function blur(values: Uint8Array<ArrayBuffer>, nx: number, nz: number): Uint8Array<ArrayBuffer> {
  const pass = (from: Uint8Array<ArrayBuffer>, step: number, along: (k: number) => number, length: number) => {
    const out = new Uint8Array(from.length);
    for (let k = 0; k < from.length; k++) {
      const at = along(k);
      let sum = 0;
      for (let d = -2; d <= 2; d++) sum += from[k + step * (Math.min(length - 1, Math.max(0, at + d)) - at)];
      out[k] = sum / 5;
    }
    return out;
  };
  return pass(pass(values, 1, (k) => k % nx, nx), nx, (k) => Math.floor(k / nx), nz);
}
