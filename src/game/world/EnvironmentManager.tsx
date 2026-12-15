import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { grassSet } from './textures';
import { EnvironmentReflections } from './EnvironmentReflections';

const GROUND_SIZE = 900;
const GROUND_REPEAT = 150;
import { engine, useGame } from '../core/GameState';
import { ZONES, type ZoneDef } from '../data/levels';
import { Random } from '../core/Random';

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
  };
}

const skyVert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * p;
}`;
const skyFrag = /* glsl */ `
uniform vec3 top;
uniform vec3 horizon;
uniform float night;
uniform float time;
varying vec3 vDir;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
void main() {
  float h = clamp(vDir.y, -0.2, 1.0);
  vec3 col = mix(horizon, top, pow(max(h, 0.0), 0.55));
  // soft clouds
  float c = sin(vDir.x * 7.0 + time * 0.02) * sin(vDir.z * 5.0 - time * 0.015) * 0.5 + 0.5;
  c *= smoothstep(0.05, 0.4, h) * (1.0 - smoothstep(0.4, 0.9, h));
  col = mix(col, vec3(1.0), c * 0.18 * (1.0 - night));
  // stars at night
  if (night > 0.5 && h > 0.1) {
    vec2 g = floor(vDir.xz / max(h, 0.2) * 220.0);
    float s = step(0.996, hash(g));
    col += vec3(s) * 0.8 * night;
  }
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
  const live = useRef<Live>(target(ZONES.centro));

  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          top: { value: new THREE.Color() },
          horizon: { value: new THREE.Color() },
          night: { value: 0 },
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
  const mountainMat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, fog: false, flatShading: true, side: THREE.DoubleSide }), []);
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

    const p = engine.viewPlayer;
    const fog = scene.fog as THREE.Fog;
    fog.color.copy(L.fog);
    fog.near = L.near;
    fog.far = L.far;
    scene.background = L.fog;

    skyMat.uniforms.top.value.copy(L.skyTop);
    skyMat.uniforms.horizon.value.copy(L.skyHorizon);
    skyMat.uniforms.night.value = L.night;
    skyMat.uniforms.time.value += dt;
    sky.current.position.set(p.x, p.y, p.z);

    mountains.current.position.set(p.x, -10, p.z);
    mountainMat.color.copy(L.mountain).lerp(L.skyHorizon, 0.35).multiplyScalar(1.6);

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
    light.position.set(p.x + Math.cos(a) * 30, p.y + Math.sin(a) * 45 + 10, p.z + 20);
    light.target.position.set(p.x, p.y, p.z - 10);
    light.target.updateMatrixWorld();
    light.color.copy(L.sun);
    light.intensity = L.sunI;
    hemi.current.color.copy(L.ambient);
    hemi.current.groundColor.copy(L.mountain).multiplyScalar(0.6);
    // the environment map now supplies most of the sky light, so the hemisphere only fills
    hemi.current.intensity = L.ambI * 0.6;
  });

  const shadowSize = quality === 'high' ? 2048 : 1024;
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
        shadow-camera-left={-28}
        shadow-camera-right={28}
        shadow-camera-top={36}
        shadow-camera-bottom={-24}
        shadow-camera-near={1}
        shadow-camera-far={140}
        shadow-bias={-0.0006}
        shadow-normalBias={0.04}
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

/** A ring of green mountains with brick-coloured barrios climbing the slopes. */
function buildMountains(): THREE.BufferGeometry {
  const rng = new Random(2024);
  const seg = 120;
  const rings = 6;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const green = new THREE.Color('#5e8f45');
  const darkGreen = new THREE.Color('#3f6b30');
  const brick = new THREE.Color('#b8653a');
  const heights: number[] = [];
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    heights.push(70 + Math.sin(a * 3) * 30 + Math.sin(a * 7 + 1) * 18 + rng.range(0, 20));
  }
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    const radius = 330 + t * 120;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const peak = heights[i];
      const h = Math.sin(t * Math.PI) * peak + (t > 0.5 ? peak * 0.2 : 0);
      pos.push(Math.cos(a) * radius, h, Math.sin(a) * radius);
      const c = (t < 0.45 && rng.chance(0.55) ? brick : rng.chance(0.5) ? green : darkGreen).clone();
      c.multiplyScalar(0.85 + rng.next() * 0.3);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let i = 0; i < seg; i++) {
      const a = r * seg + i;
      const b = r * seg + ((i + 1) % seg);
      const c = (r + 1) * seg + i;
      const d = (r + 1) * seg + ((i + 1) % seg);
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
