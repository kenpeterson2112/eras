import { DoubleSide, ShaderMaterial } from 'three';
import { FOG, MARKS, NOISE } from './shared.ts';
import type { Uniforms } from './shared.ts';

/** Sea and river water, with foam at the shore, reflections and sun glints. */
export function waterMaterial(uniforms: Uniforms, river: boolean): ShaderMaterial {
  return new ShaderMaterial({
    uniforms,
    transparent: true,
    side: DoubleSide,
    depthWrite: !river,
    defines: river ? { RIVER: 1 } : {},
    vertexShader: `varying vec3 vPlace;varying vec2 vFlow;varying float vFade;
#ifdef RIVER
attribute float fade;
#endif
void main(){vFade=1.;
#ifdef RIVER
vFade=fade;
#endif
vPlace=(modelMatrix*vec4(position,1.)).xyz;vFlow=uv;gl_Position=projectionMatrix*viewMatrix*vec4(vPlace,1.);}`,
    fragmentShader: `${NOISE}${FOG}
varying vec3 vPlace;varying vec2 vFlow;varying float vFade;uniform sampler2D uHeights;uniform float uTime,uNight,uHazeNear,uHazeFar,uFar;uniform vec3 uSun,uSunColor,uSky,uHorizon;${MARKS}
float wave(vec2 p){
#ifdef RIVER
return valueNoise(vec2(vFlow.x*3.,vFlow.y*4.-uTime*1.6))*.6+valueNoise(vec2(vFlow.x*7.,vFlow.y*9.-uTime*2.6))*.4;
#else
return valueNoise(p*.9+uTime*vec2(.22,.13))*.5+valueNoise(p*2.3-uTime*vec2(.2,.32))*.3+valueNoise(p*5.6+uTime*vec2(-.4,.3))*.2;
#endif
}
void main(){vec2 p=vPlace.xz,uv=(p-uOrigin)/uExtent;float dist=length(cameraPosition-vPlace);
vec2 o=abs(uv-.5);float inside=1.-smoothstep(.485,.5,max(o.x,o.y));
float depth=mix(2.,-texture2D(uHeights,clamp(uv,0.,1.)).r,inside);
float e=.12,a=wave(p),k=.17/(1.+dist*.05);vec3 N=normalize(vec3((a-wave(p+vec2(e,0.)))/e*k,1.,(a-wave(p+vec2(0.,e)))/e*k));
vec3 V=normalize(cameraPosition-vPlace);float fresnel=.03+.75*pow(1.-max(dot(N,V),0.),4.);
float day=max(.05,smoothstep(-.12,.3,uSun.y));vec2 fog=fogAt(p);
#ifdef RIVER
vec3 col=vec3(.03,.21,.26)*(.8+.4*a);float alpha=.9*vFade,foam=smoothstep(.72,.9,a)*.25*alpha;
#else
vec3 col=mix(vec3(.055,.42,.42),vec3(.012,.16,.25),smoothstep(.08,.8,depth));col=mix(col,vec3(.004,.045,.105),smoothstep(.6,2.1,depth+(fbm(p*.12)-.5)*.6));
float alpha=mix(.45,1.,smoothstep(.0,.7,depth));
float s=depth*9.-uTime*.55+fbm(p*1.5)*2.2;float foam=smoothstep(.72,.98,sin(s*2.2)*.5+.5)*smoothstep(.4,.05,depth)*smoothstep(.35,.6,fbm(p*2.6+uTime*.05));foam=max(foam,smoothstep(.07,.0,depth+fbm(p*3.+uTime*.1)*.05-.02));
foam+=smoothstep(.76,.86,wave(p*1.4))*.16*smoothstep(1.,2.,depth);
#endif
vec3 lit=col*(uSunColor*.55+uSky*.75)*day;vec3 mirror=mix(uHorizon,uSky,clamp(reflect(-V,N).y*1.6,0.,1.));
lit=mix(lit,mirror*.9,fresnel);float glint=pow(max(dot(normalize(uSun+V),N),0.),420.);lit+=uSunColor*min(glint,.6)*.75*smoothstep(-.02,.1,uSun.y);
lit=mix(lit,(uSunColor*.4+uSky*.6)*day,clamp(foam,0.,1.)*.85);
lit=fogged(lit,fog)+vec3(.003,.004,.01)*(1.-fog.x);foam*=fog.x;
#ifdef RIVER
alpha*=fog.x;
#else
alpha=mix(1.,alpha,fog.x);
vec2 hex=hexOf(p),at=p-hexCentre(hex);vec2 q=abs(at);vec3 glow;
vec4 mark=marksAt(hex,at,max(q.x,dot(q,vec2(.5,.8660254)))/.8660254,glow);lit=mix(lit,mark.rgb*(.12+.85*day),mark.a*.8);alpha=max(alpha,mark.a);
#endif
float haze=smoothstep(uHazeNear,uHazeFar,dist);lit=mix(lit,uHorizon,haze);
#ifndef RIVER
alpha=max(alpha,max(haze,foam));
#endif
gl_FragColor=vec4(lit,alpha);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
}
