import * as THREE from 'three';
import { brickTexture, graffitiTexture, railTexture, roadTexture, stairsTexture, windowsLitTexture, windowsTexture } from './assets';

/** Long-lived materials for the merged segment geometry (created lazily on the client). */
let cache: ReturnType<typeof create> | null = null;

function create() {
  const vc = { vertexColors: true } as const;
  return {
    props: new THREE.MeshStandardMaterial({ ...vc, roughness: 0.8 }),
    sidewalk: new THREE.MeshStandardMaterial({ ...vc, roughness: 0.95 }),
    facadeDay: new THREE.MeshStandardMaterial({ ...vc, map: windowsTexture(), roughness: 0.85 }),
    facadeNight: new THREE.MeshStandardMaterial({
      ...vc,
      map: windowsTexture(),
      emissiveMap: windowsLitTexture(),
      emissive: new THREE.Color('#ffd28a'),
      emissiveIntensity: 1.3,
      roughness: 0.8,
    }),
    brick: new THREE.MeshStandardMaterial({ ...vc, map: brickTexture(), roughness: 0.95 }),
    graffiti: new THREE.MeshStandardMaterial({ ...vc, map: graffitiTexture(), roughness: 0.8 }),
    glow: new THREE.MeshBasicMaterial({ ...vc, toneMapped: false }),
    water: new THREE.MeshStandardMaterial({ color: '#5f7d5a', roughness: 0.15, metalness: 0.4, transparent: true, opacity: 0.92 }),
  };
}

export function worldMaterials() {
  if (!cache) cache = create();
  return cache;
}

const roadCache = new Map<string, THREE.MeshStandardMaterial>();
export function roadMaterial(kind: 'asphalt' | 'rails' | 'stairs', tint: string) {
  const key = kind + tint;
  let m = roadCache.get(key);
  if (!m) {
    const map = kind === 'rails' ? railTexture() : kind === 'stairs' ? stairsTexture() : roadTexture();
    m = new THREE.MeshStandardMaterial({
      map,
      color: kind === 'asphalt' ? new THREE.Color(tint).lerp(new THREE.Color('#ffffff'), 0.25) : '#ffffff',
      roughness: kind === 'asphalt' ? 0.92 : 0.9,
    });
    roadCache.set(key, m);
  }
  return m;
}
