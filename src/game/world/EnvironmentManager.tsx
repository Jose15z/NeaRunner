import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { grassSet } from './textures';
import { windTime } from './foliage';
import { EnvironmentReflections } from './EnvironmentReflections';

const GROUND_SIZE = 900;
const GROUND_REPEAT = 150;
import { engine, useGame } from '../core/GameState';
import { ZONES, type ZoneDef } from '../data/levels';

/**
 * Sky, fog, sun, ambient light and the mountains around the Aburrá valley.
 * When the zone changes every value blends smoothly to the new palette.
 */
interface Live {
  skyTop: THREE.Color;
  skyHorizon: THREE.Color;
  fog: THREE.Color;
  sun: THREE.Color;
  ambient: THREE.Color;
  mountain: THREE.Color;
  sunI: number;
  ambI: number;
  near: number;
  far: number;
  sunAngle: number;
  night: number;
  rain: number;
}

function target(z: ZoneDef): Live {
  return {
    skyTop: new THREE.Color(z.sky[0]),
    skyHorizon: new THREE.Color(z.sky[1]),
    fog: new THREE.Color(z.fog),
    sun: new THREE.Color(z.sun),
    ambient: new THREE.Color(z.ambient),
    mountain: new THREE.Color(z.mountain),
    sunI: z.sunIntensity,
    ambI: z.ambientIntensity,
    near: z.fogNear,
    far: z.fogFar,
    sunAngle: z.sunAngle,
    night: z.night ? 1 : 0,
    rain: 0,
  };
}

const skyVert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const skyFrag = /* glsl */ `
uniform vec3 top;
uniform vec3 horizon;
uniform vec3 sunColor;
uniform vec3 sunDir;
uniform float night;
uniform float cover;
uniform float time;
varying vec3 vDir;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
}
float fbm(vec2 p){
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 5; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; }
  return s;
}
void main() {
  vec3 d = normalize(vDir);
  float h = max(d.y, 0.0);
  vec3 col = mix(horizon, top, pow(h, 0.55));
  float sun = max(dot(d, sunDir), 0.0);
  // haze around the sun and the disk itself
  col += sunColor * (pow(sun, 6.0) * 0.10 + pow(sun, 60.0) * 0.22) * (1.0 - night * 0.8);
  col += sunColor * smoothstep(0.99955, 0.99975, sun) * mix(6.0, 1.2, night);
  // cumulus over the valley: noise on a flat layer, lit from the side of the sun
  if (h > 0.015) {
    vec2 p = d.xz / (h + 0.12) * 1.15 + vec2(time * 0.006, time * 0.003);
    float n = fbm(p);
    float lit = fbm(p + sunDir.xz * 0.16);
    float c = smoothstep(0.62 - cover * 0.34, 0.86 - cover * 0.3, n) * smoothstep(0.015, 0.16, h);
    float shadow = clamp(0.62 + (n - lit) * 2.4, 0.25, 1.15);
    vec3 cloud = mix(mix(top, horizon, 0.6) * 0.62, vec3(1.0) * 0.92 + sunColor * 0.12, shadow);
    cloud *= mix(1.0, 0.16, night) * (1.0 - cover * 0.35);
    col = mix(col, cloud, c * 0.9);
  }
  if (night > 0.5 && h > 0.05) {
    vec2 g = d.xz / max(h, 0.2) * 160.0;
    float s = step(0.9965, hash(floor(g))) * smoothstep(0.5, 0.0, length(fract(g) - 0.5));
    col += vec3(s) * night;
  }
  // fine grain hides the banding of the gradient
  col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`;

export function EnvironmentManager() {
  const { scene } = useThree();
  const quality = useGame((s) => s.save.settings.quality);
  const sun = useRef<THREE.DirectionalLight>(null!);
  const hemi = useRef<THREE.HemisphereLight>(null!);
  const sky = useRef<THREE.Mesh>(null!);
  const mountains = useRef<THREE.Group>(null!);
  const ground = useRef<THREE.Mesh>(null!);
  const shadowSize = quality === 'high' ? 4096 : 2048;
  const live = useRef<Live>(target(ZONES.centro));

  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          top: { value: new THREE.Color() },
          horizon: { value: new THREE.Color() },
          night: { value: 0 },
          cover: { value: 0.25 },
          sunColor: { value: new THREE.Color() },
          sunDir: { value: new THREE.Vector3(0, 1, 0) },
          time: { value: 0 },
        },
        vertexShader: skyVert,
        fragmentShader: skyFrag,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    [],
  );

  const mountainGeo = useMemo(() => buildMountains(), []);
  const mountainMat = useMemo(() => mountainMaterial(), []);
  const groundMat = useMemo(() => {
    const g = grassSet();
    const m = new THREE.MeshStandardMaterial({ color: '#6d8b4f', roughness: 1 });
    if (g) {
      for (const t of [g.map, g.normalMap, g.roughnessMap]) t.repeat.set(GROUND_REPEAT, GROUND_REPEAT);
      m.map = g.map;
      m.normalMap = g.normalMap;
      m.roughnessMap = g.roughnessMap;
    }
    return m;
  }, []);

  useEffect(() => {
    scene.fog = new THREE.Fog('#f3cfa2', 70, 230);
    return () => {
      scene.fog = null;
    };
  }, [scene]);

  useFrame((_, dt) => {
    const L = live.current;
    const T = target(ZONES[engine.zone]);
    const k = 1 - Math.exp(-dt * 0.9);
    L.skyTop.lerp(T.skyTop, k);
    L.skyHorizon.lerp(T.skyHorizon, k);
    L.fog.lerp(T.fog, k);
    L.sun.lerp(T.sun, k);
    L.ambient.lerp(T.ambient, k);
    L.mountain.lerp(T.mountain, k);
    L.sunI += (T.sunI - L.sunI) * k;
    L.ambI += (T.ambI - L.ambI) * k;
    L.near += (T.near - L.near) * k;
    L.far += (T.far - L.far) * k;
    L.sunAngle += (T.sunAngle - L.sunAngle) * k;
    L.night += (T.night - L.night) * k;

    L.rain += ((engine.raining ? 1 : 0) - L.rain) * k;

    const p = engine.viewPlayer;
    const fog = scene.fog as THREE.Fog;
    // a shower greys everything out and brings the horizon closer
    const grey = L.rain * 0.72;
    storm.set(L.night > 0.5 ? '#1c1b2c' : '#8f9aa4');
    fog.color.copy(L.fog).lerp(storm, grey);
    fog.near = L.near * (1 - L.rain * 0.55);
    fog.far = L.far * (1 - L.rain * 0.3);
    scene.background = fog.color;

    skyMat.uniforms.top.value.copy(L.skyTop).lerp(storm, grey * 0.9);
    skyMat.uniforms.horizon.value.copy(L.skyHorizon).lerp(storm, grey);
    skyMat.uniforms.cover.value = 0.25 + L.rain * 0.75;
    skyMat.uniforms.night.value = L.night;
    skyMat.uniforms.time.value += dt;
    windTime.value += dt;
    sky.current.position.set(p.x, p.y, p.z);

    mountains.current.position.set(p.x, -10, p.z);
    // air between here and the hills: they fade towards the colour of the horizon
    mountainMat.color.setScalar(1 - L.night * 0.75);
    mountainMat.emissive.copy(L.fog).multiplyScalar(0.2 * (1 - L.night * 0.6));

    ground.current.position.set(p.x, -1.55, p.z);
    // keep the grass texture locked to the world while the ground plane follows the player
    if (groundMat.map) {
      const ox = (p.x / GROUND_SIZE) * GROUND_REPEAT;
      const oy = (-p.z / GROUND_SIZE) * GROUND_REPEAT;
      for (const t of [groundMat.map, groundMat.normalMap, groundMat.roughnessMap]) t?.offset.set(ox, oy);
    }
    groundMat.color.copy(L.mountain).multiplyScalar(0.9);

    // sun follows the player so the shadow map always covers the action
    const light = sun.current;
    const a = L.sunAngle;
    sunOffset.set(Math.cos(a) * 30, Math.sin(a) * 45 + 10, 30);
    skyMat.uniforms.sunDir.value.copy(sunOffset).normalize();
    skyMat.uniforms.sunColor.value.copy(L.sun);
    // the area covered by the shadow map moves in whole texels, otherwise every edge shimmers
    const centre = snapToTexel(tmpCentre.set(p.x - Math.sin(p.heading) * 12, p.y, p.z - Math.cos(p.heading) * 12), sunOffset, SHADOW_AREA / shadowSize);
    light.position.copy(centre).add(sunOffset);
    light.target.position.copy(centre);
    light.target.updateMatrixWorld();
    light.color.copy(L.sun);
    light.intensity = L.sunI * (1 - L.rain * 0.68);
    hemi.current.color.copy(L.ambient);
    hemi.current.groundColor.copy(L.mountain).multiplyScalar(0.6);
    // the environment map now supplies most of the sky light, so the hemisphere only fills
    hemi.current.intensity = L.ambI * (0.6 + L.rain * 0.22);
  });

  return (
    <>
      <EnvironmentReflections />
      <hemisphereLight ref={hemi} args={['#bcd2ff', '#556b2f', 0.9]} />
      <directionalLight
        ref={sun}
        castShadow={quality !== 'low'}
        intensity={2.5}
        shadow-mapSize-width={shadowSize}
        shadow-mapSize-height={shadowSize}
        shadow-camera-left={-SHADOW_AREA / 2}
        shadow-camera-right={SHADOW_AREA / 2}
        shadow-camera-top={SHADOW_AREA / 2}
        shadow-camera-bottom={-SHADOW_AREA / 2}
        shadow-camera-near={1}
        shadow-camera-far={140}
        shadow-bias={-0.00035}
        shadow-normalBias={0.025}
        shadow-radius={quality === 'high' ? 2.5 : 1.6}
      />
      <mesh ref={sky} material={skyMat} frustumCulled={false} renderOrder={-10}>
        <sphereGeometry args={[480, 32, 16]} />
      </mesh>
      <group ref={mountains}>
        <mesh geometry={mountainGeo} material={mountainMat} />
      </group>
      <mesh ref={ground} rotation={[-Math.PI / 2, 0, 0]} material={groundMat} receiveShadow>
        <planeGeometry args={[GROUND_SIZE, GROUND_SIZE]} />
      </mesh>
    </>
  );
}

/** metres covered by the sun's shadow map, centred a little ahead of the player */
const SHADOW_AREA = 56;
const storm = new THREE.Color();
const sunOffset = new THREE.Vector3();
const tmpCentre = new THREE.Vector3();
const lightX = new THREE.Vector3();
const lightY = new THREE.Vector3();
const lightZ = new THREE.Vector3();

function snapToTexel(p: THREE.Vector3, toLight: THREE.Vector3, texel: number) {
  lightZ.copy(toLight).normalize();
  lightX.set(0, 1, 0).cross(lightZ).normalize();
  lightY.copy(lightZ).cross(lightX);
  const x = Math.round(p.dot(lightX) / texel) * texel;
  const y = Math.round(p.dot(lightY) / texel) * texel;
  const z = p.dot(lightZ);
  return p.copy(lightX).multiplyScalar(x).addScaledVector(lightY, y).addScaledVector(lightZ, z);
}

/** Forest, clearings and the brick neighbourhoods that climb the slopes, painted per pixel. */
function mountainMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, fog: false, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float slopeT;\nvarying vec3 vHill;\nvarying float vT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHill = position;\nvT = slopeT;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vHill;
        varying float vT;
        float mh( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
        float mn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
          return mix( mix( mh( i ), mh( i + vec2( 1, 0 ) ), f.x ), mix( mh( i + vec2( 0, 1 ) ), mh( i + vec2( 1, 1 ) ), f.x ), f.y ); }`,
      )
      .replace(
        '#include <color_fragment>',
        `vec2 hp = vec2( atan( vHill.z, vHill.x ) * 360.0, vHill.y );
        float wood = mn( hp * 0.35 ) * 0.5 + mn( hp * 0.9 ) * 0.3 + mn( hp * 2.2 ) * 0.2;
        vec3 forest = mix( vec3( 0.045, 0.10, 0.035 ), vec3( 0.16, 0.25, 0.075 ), wood );
        forest = mix( forest, vec3( 0.26, 0.30, 0.12 ), smoothstep( 0.55, 0.75, mn( hp * 0.06 + 7.0 ) ) * 0.7 );
        // houses: small blocks in rows, each with its own wall colour, roof line and windows
        vec2 cell = hp / vec2( 2.6, 1.9 );
        cell.x += mh( vec2( floor( cell.y ), 3.0 ) ) * 5.0;
        vec2 id = floor( cell ), f = fract( cell );
        float r = mh( id );
        vec3 wall = r < 0.55 ? mix( vec3( 0.40, 0.17, 0.09 ), vec3( 0.52, 0.26, 0.15 ), mh( id + 5.0 ) ) : r < 0.75 ? vec3( 0.62, 0.55, 0.44 ) : r < 0.85 ? vec3( 0.55, 0.42, 0.13 ) : r < 0.93 ? vec3( 0.22, 0.38, 0.44 ) : vec3( 0.50, 0.24, 0.24 );
        wall *= 0.75 + 0.35 * f.y;
        wall = mix( wall, vec3( 0.20, 0.17, 0.16 ), step( 0.82, f.y ) );
        vec2 wn = fract( f * vec2( 3.0, 1.6 ) );
        wall = mix( wall, vec3( 0.07, 0.07, 0.08 ), step( 0.3, wn.x ) * step( wn.x, 0.62 ) * step( 0.3, wn.y ) * step( wn.y, 0.72 ) * step( f.y, 0.8 ) );
        float barrio = smoothstep( 0.40, 0.52, mn( hp * 0.035 + 2.0 ) * 0.8 + mn( hp * 0.2 ) * 0.25 + 0.22 - vHill.y * 0.0085 );
        barrio *= step( 0.12, mh( id + 9.0 ) );
        diffuseColor.rgb *= mix( forest, wall, barrio ) * 2.2;`,
      );
  };
  return m;
}

/** Ridges of the Aburrá valley: two overlapping ranges with spurs and gullies. */
function buildMountains(): THREE.BufferGeometry {
  const seg = 240;
  const rings = 16;
  const pos: number[] = [];
  const st: number[] = [];
  const idx: number[] = [];
  const ridge = (a: number, r: number) => 88 + Math.sin(a * 3 + r) * 24 + Math.sin(a * 7 + 1 + r * 2) * 14 + Math.sin(a * 17 + r * 5) * 6 + Math.sin(a * 31) * 3;
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const spur = Math.sin(a * 23 + Math.sin(a * 5) * 3) * 0.5 + Math.sin(a * 41 + 2) * 0.25;
      const radius = 325 + t * 125 + spur * 16 * (1 - t);
      const up = Math.pow(Math.sin(Math.min(1, t * 1.12) * Math.PI * 0.5), 1.25);
      const h = up * ridge(a, t * 1.3) + spur * 7 * Math.sin(t * Math.PI);
      pos.push(Math.cos(a) * radius, h, Math.sin(a) * radius);
      st.push(t);
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      const a = r * seg + i;
      const b = r * seg + j;
      idx.push(a, a + seg, b, b, a + seg, b + seg);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('slopeT', new THREE.Float32BufferAttribute(st, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
