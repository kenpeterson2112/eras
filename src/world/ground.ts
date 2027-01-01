import {
  BufferAttribute, BufferGeometry, DataTexture, DataUtils, Group, HalfFloatType, LinearFilter, Mesh, MeshDepthMaterial,
  MeshStandardMaterial, RGBADepthPacking, RedFormat,
} from 'three';
import type { Landscape } from './landscape.ts';
import { smooth } from './maths.ts';
import { extend, FOG, MARKS, NOISE } from './shared.ts';
import type { Uniforms } from './shared.ts';

/** Unseen land lies flat, so nothing gives away a mountain range you have not found. */
const FLATTEN = 'transformed.y=mix(-.08,transformed.y,risen(position.xz));';

/** The painted ground: grass, sand, rock and snow from height, slope, warmth and wetness. */
export function groundMaterial(uniforms: Uniforms): MeshStandardMaterial {
  return extend(new MeshStandardMaterial({ roughness: 0.95, metalness: 0 }), uniforms, {
    vertexTop: `${FOG}\nattribute vec2 climate;varying vec2 vClimate;varying vec3 vPlace;varying vec3 vUp;`,
    vertex: `vClimate=climate;vPlace=position;vUp=normal;${FLATTEN}`,
    fragmentTop: `${NOISE}${FOG}
varying vec2 vClimate;varying vec3 vPlace;varying vec3 vUp;uniform float uGrid,uTime,uFar,uNight;${MARKS}
vec3 paint(float r,float g,float b){return pow(vec3(r,g,b),vec3(2.2));}
float hexEdge(vec2 p){p=abs(p);return max(p.x,dot(p,vec2(.5,.8660254)))/.8660254;}
vec3 gGlow;`,
    fragment: `{vec2 p=vPlace.xz;float h=vPlace.y,sl=1.-normalize(vUp).y,n=fbm(p*.9),n2=fbm(p*4.3),n3=valueNoise(p*17.);
float t=vClimate.x+(n-.5)*.12,m=vClimate.y+(n2-.5)*.14;
vec3 g=mix(paint(.68,.66,.33),paint(.40,.56,.22),smoothstep(.3,.55,m));g=mix(g,paint(.20,.43,.17),smoothstep(.55,.85,m));
vec3 sand=mix(paint(.88,.72,.47),paint(.80,.56,.35),n2);sand*=.93+.1*sin((p.x*.7+p.y*1.6+n*5.)*7.);
g=mix(g,sand,smoothstep(.5,.4,m)*smoothstep(.5,.66,t));
g=mix(g,paint(.55,.55,.42),smoothstep(.36,.26,t));
float pool=smoothstep(.86,.97,vClimate.y);
g=mix(g,mix(paint(.33,.40,.22),paint(.10,.22,.22),smoothstep(.5,.62,fbm(p*2.6+9.))),pool*.85);
g*=.78+.44*n2;g*=.92+.16*n3;
vec3 rock=mix(paint(.40,.36,.33),paint(.60,.55,.49),n2);rock*=.8+.35*valueNoise(vec2(h*9.+n*3.,n2*4.));
rock=mix(rock,rock*vec3(1.18,.94,.76),smoothstep(.45,.7,t));
g=mix(g,rock,smoothstep(.15,.3,sl+(n2-.5)*.1));g=mix(g,rock,smoothstep(1.2,1.9,h+(n-.5)*.8));
float snow=smoothstep(1.9,2.5,h+(n2-.5)*1.1+(.5-t)*1.4-sl*.9);
g=mix(g,vec3(.86,.91,.98),snow);
g=mix(paint(.90,.82,.60)*(.88+.2*n3),g,smoothstep(.03,.1,h+(n2-.5)*.05));
g=mix(g,mix(paint(.72,.70,.48),paint(.10,.25,.30),smoothstep(-.1,-1.1,h)),smoothstep(.03,-.05,h));
vec2 hex=hexOf(p),at=p-hexCentre(hex);float edge=hexEdge(at);
vec4 spot=tileAt(hex);float built=mod(spot.a,4.);
if(built>.5&&built<1.5||built>2.5){vec2 c=at*1.7+vec2(.35,.1),plot=floor(c),in_=abs(fract(c)-.5);float pick=hash21(plot+hex*3.1);
float row=.5+.5*sin((pick>.5?at.x:at.y)*62.);vec3 crop=mix(paint(.50,.68,.16),paint(.98,.80,.27),step(.35,fract(pick*7.)));
crop=mix(paint(.40,.26,.13),crop,.25+.75*row)*(.88+.24*n3);
g=mix(g,crop,smoothstep(.95,.88,edge)*smoothstep(.47,.43,max(in_.x,in_.y))*smoothstep(.05,.1,h));
if(built>2.5)g=mix(g,paint(.16,.50,.68),smoothstep(.95,.88,edge)*smoothstep(.40,.45,max(in_.x,in_.y))*smoothstep(.05,.1,h));}
else if(built>1.5)g=mix(g,mix(paint(.36,.25,.19),paint(.62,.38,.21),smoothstep(.6,.9,n3))*(.75+.5*n2),smoothstep(.84,.6,length(at)+(n2-.5)*.3)*.92);
if(spot.a>3.5){vec2 steps[6]=vec2[6](vec2(1,0),vec2(0,1),vec2(-1,1),vec2(-1,0),vec2(0,-1),vec2(1,-1));float away=length(at);
for(int i=0;i<6;i++){if(tileAt(hex+steps[i]).a<3.5)continue;float t=float(i)*1.0471976;vec2 d=vec2(cos(t),sin(t));away=min(away,length(at-d*clamp(dot(at,d),0.,.8661)));}
float dry=smoothstep(-.02,.04,h),wide=away+(n2-.5)*.035-.05*uFar;
g=mix(g,paint(.30,.21,.13),smoothstep(.165,.135,wide)*dry);g=mix(g,paint(.93,.83,.62)*(.82+.3*n3),smoothstep(.125,.095,wide)*dry);}
float town=spot.b*smoothstep(.86,.55,length(at)+(n2-.5)*.25);
g=mix(g,paint(.62,.51,.36)*(.85+.3*n3),town*.85*smoothstep(.04,.1,h));
g*=1.-.3*smoothstep(.5,.68,fbm(p*.07+vec2(uTime*.012,uTime*.005)));
vec2 fog=fogAt(p);g=fogged(g,fog);gGlow=vec3(.003,.004,.01)*(1.-fog.x);
if(h>-.02){float w=mix(.02,.05,uFar);g=mix(g,g*.45+.012*fog.x,smoothstep(1.-w*2.2,1.-w,edge)*uGrid*.5);
vec3 glow;vec4 mark=marksAt(hex,at,edge,glow);g=mix(g,mark.rgb,mark.a);gGlow+=glow*(.4+.3*uNight);}
gGlow+=vec3(1.,.55,.2)*town*uNight*.06*fog.y;
diffuseColor.rgb=g;}`,
    more: (fragment) =>
      fragment
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gGlow;')
        .replace(
          '#include <normal_fragment_maps>',
          `{float e=.05,k=.075+.12*smoothstep(1.,2.2,vPlace.y);vec2 p=vPlace.xz*3.;float a=fbm(p);vec3 b=vec3(fbm(p+vec2(e*3.,0.))-a,0.,fbm(p+vec2(0.,e*3.))-a)/e;normal=normalize(normal-(viewMatrix*vec4(b*k*smoothstep(-.02,.1,vPlace.y),0.)).xyz);}`,
        ),
  });
}

/** Shadows have to follow the flattened land, or hidden mountains would cast them. */
export const groundShadow = (uniforms: Uniforms) =>
  extend(new MeshDepthMaterial({ depthPacking: RGBADepthPacking }), uniforms, { vertexTop: FOG, vertex: FLATTEN });

const CHUNK = 96;

/** The land as a set of square pieces, so only those on screen are drawn. */
export function buildGround(land: Landscape, material: MeshStandardMaterial, shadow: MeshDepthMaterial): Group {
  const { nx, nz, height, warmth, wetness } = land;
  const dx = land.width / (nx - 1);
  const dz = land.depth / (nz - 1);
  const group = new Group();
  for (let j0 = 0; j0 < nz - 1; j0 += CHUNK)
    for (let i0 = 0; i0 < nx - 1; i0 += CHUNK) {
      const across = Math.min(CHUNK, nx - 1 - i0) + 1;
      const down = Math.min(CHUNK, nz - 1 - j0) + 1;
      const position = new Float32Array(across * down * 3);
      const normal = new Float32Array(across * down * 3);
      const climate = new Float32Array(across * down * 2);
      const index = new Uint16Array((across - 1) * (down - 1) * 6);
      for (let j = 0, v = 0; j < down; j++)
        for (let i = 0; i < across; i++, v++) {
          const [I, J] = [i + i0, j + j0];
          const k = J * nx + I;
          position.set([land.xAt(I), height[k], land.zAt(J)], v * 3);
          const a = (height[k - (I ? 1 : 0)] - height[k + (I < nx - 1 ? 1 : 0)]) / (2 * dx);
          const b = (height[k - (J ? nx : 0)] - height[k + (J < nz - 1 ? nx : 0)]) / (2 * dz);
          const l = Math.hypot(a, 1, b);
          normal.set([a / l, 1 / l, b / l], v * 3);
          climate.set([warmth[k], wetness[k]], v * 2);
        }
      for (let j = 0, o = 0; j < down - 1; j++)
        for (let i = 0; i < across - 1; i++, o += 6) {
          const k = j * across + i;
          index.set([k, k + across, k + 1, k + 1, k + across, k + across + 1], o);
        }
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new BufferAttribute(position, 3));
      geometry.setAttribute('normal', new BufferAttribute(normal, 3));
      geometry.setAttribute('climate', new BufferAttribute(climate, 2));
      geometry.setIndex(new BufferAttribute(index, 1));
      const mesh = new Mesh(geometry, material);
      mesh.customDepthMaterial = shadow;
      mesh.receiveShadow = mesh.castShadow = true;
      group.add(mesh);
    }
  return group;
}

/** The land's heights as a texture, for the water to read its depth from. */
export function heightTexture(land: Landscape): DataTexture {
  const texture = new DataTexture(
    Uint16Array.from(land.height, (h) => DataUtils.toHalfFloat(h)), land.nx, land.nz, RedFormat, HalfFloatType,
  );
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.unpackAlignment = 2;
  texture.needsUpdate = true;
  return texture;
}

/** Ribbons of water lying in the river beds. */
export function riverGeometry(land: Landscape): BufferGeometry {
  const position: number[] = [];
  const uv: number[] = [];
  const fade: number[] = [];
  const index: number[] = [];
  for (const river of land.rivers) {
    let length = 0;
    river.forEach(({ x, z, level, width }, i) => {
      const a = river[Math.max(0, i - 1)];
      const b = river[Math.min(river.length - 1, i + 1)];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const l = Math.hypot(dx, dz) || 1;
      if (i) length += Math.hypot(x - river[i - 1].x, z - river[i - 1].z);
      const half = width * 1.5 + 0.05;
      const k = position.length / 3;
      position.push(x - (dz / l) * half, level - 0.03, z + (dx / l) * half);
      position.push(x + (dz / l) * half, level - 0.03, z - (dx / l) * half);
      uv.push(0, length, 1, length);
      // Fades in at the spring and out where it meets the sea.
      const strength = smooth(0, 8, i) * smooth(-0.3, 0, land.heightAt(x, z) + 0.1) * smooth(0, 9, river.length - 1 - i);
      fade.push(strength, strength);
      if (i) index.push(k - 2, k, k - 1, k - 1, k, k + 1);
    });
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geometry.setAttribute('fade', new BufferAttribute(new Float32Array(fade), 1));
  geometry.setIndex(index);
  return geometry;
}
