import * as THREE from 'three';
import { graffitiTexture } from './assets';
import { setTextureQuality, asphaltSet, grassSet, brickSet, concreteSet, facadeSet, railSet, sidewalkSet, stairsSet, usePaintMask, wearSet, type TexSet } from './textures';

/** Long-lived materials for the merged segment geometry (created lazily on the client). */
let cache: ReturnType<typeof create> | null = null;
const roadCache = new Map<string, THREE.MeshStandardMaterial>();

function pbr(set: TexSet | null, normal = 1): Partial<THREE.MeshStandardMaterialParameters> {
  if (!set) return {};
  return {
    map: set.map,
    normalMap: set.normalMap,
    normalScale: new THREE.Vector2(normal, normal),
    roughnessMap: set.roughnessMap,
    roughness: 1,
  };
}

function create() {
  const vc = { vertexColors: true } as const;
  const facade = facadeSet();
  const grass = grassSet();
  // the ground plane slides this texture under the player: the meadow needs its own copy
  const turf = grass && { ...grass, map: grass.map.clone(), normalMap: grass.normalMap.clone(), roughnessMap: grass.roughnessMap.clone() };
  if (turf) for (const t of [turf.map, turf.normalMap, turf.roughnessMap]) t.repeat.set(1, 1);
  return {
    meadow: new THREE.MeshStandardMaterial({ ...vc, ...pbr(turf) }),
    props: new THREE.MeshStandardMaterial({ ...vc, ...pbr(wearSet(), 0.6) }),
    sidewalk: new THREE.MeshStandardMaterial({ ...vc, ...pbr(sidewalkSet()) }),
    concrete: new THREE.MeshStandardMaterial({ ...vc, ...pbr(concreteSet()) }),
    facadeDay: usePaintMask(new THREE.MeshStandardMaterial({ ...vc, ...pbr(facade) }), true),
    facadeNight: usePaintMask(
      new THREE.MeshStandardMaterial({
        ...vc,
        ...pbr(facade),
        emissiveMap: facade?.emissiveMap ?? null,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.95,
      }),
      true,
    ),
    brick: new THREE.MeshStandardMaterial({ ...vc, ...pbr(brickSet()) }),
    graffiti: new THREE.MeshStandardMaterial({ ...vc, map: graffitiTexture(), roughness: 0.8 }),
    glow: new THREE.MeshBasicMaterial({ ...vc, toneMapped: false }),
    water: new THREE.MeshStandardMaterial({ color: '#5f7d5a', roughness: 0.15, metalness: 0.4, transparent: true, opacity: 0.92 }),
  };
}

/** Quality decides the texture resolution; changing it rebuilds every material. */
export function worldMaterials(quality: 'low' | 'medium' | 'high' = 'high') {
  if (setTextureQuality(quality) || !cache) {
    cache = create();
    roadCache.clear();
  }
  return cache;
}

export function roadMaterial(kind: 'asphalt' | 'rails' | 'stairs', tint: string) {
  const key = kind + tint;
  let m = roadCache.get(key);
  if (!m) {
    const set = kind === 'rails' ? railSet() : kind === 'stairs' ? stairsSet() : asphaltSet();
    // keep only the hue of the zone tint so the painted markings stay white
    const c = new THREE.Color(tint);
    const max = Math.max(c.r, c.g, c.b, 0.001);
    c.multiplyScalar(1 / max).lerp(new THREE.Color('#ffffff'), 0.7);
    m = new THREE.MeshStandardMaterial({ ...pbr(set), color: kind === 'asphalt' ? c : '#ffffff' });
    roadCache.set(key, m);
  }
  return m;
}
