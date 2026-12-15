import * as THREE from 'three';
import { vehicleSet, type VehicleSurface } from './textures';

/**
 * Physically based materials for cars and motos, built on the procedural detail maps.
 * They rely on the scene environment map (EnvironmentReflections) for their reflections.
 */
const cache = new Map<string, THREE.Material>();

function once<T extends THREE.Material>(key: string, make: () => T): T {
  let m = cache.get(key) as T | undefined;
  if (!m) {
    m = make();
    cache.set(key, m);
  }
  return m;
}

/** Detail maps of a surface, tiled `repeat` times (clones share the image, only the UV transform differs). */
function maps(kind: VehicleSurface, repeat: [number, number] = [1, 1]) {
  const set = vehicleSet(kind);
  if (!set) return {};
  const tile = (t: THREE.Texture) => {
    if (repeat[0] === 1 && repeat[1] === 1) return t;
    const c = t.clone();
    c.repeat.set(repeat[0], repeat[1]);
    c.needsUpdate = true;
    return c;
  };
  return { normalMap: tile(set.normalMap), roughnessMap: tile(set.roughnessMap), albedo: tile(set.map) };
}

/** Metallic car paint: flaky base coat under a glossy clear coat. `map` carries decals. */
export function carPaint(color: string, map: THREE.Texture | null = null, metal = 0.5) {
  return once(`paint|${color}|${map?.uuid ?? ''}|${metal}`, () => {
    const d = maps('flakes', [4, 4]);
    return new THREE.MeshPhysicalMaterial({
      color,
      map,
      metalness: metal,
      roughness: 1,
      roughnessMap: d.roughnessMap ?? null,
      normalMap: d.normalMap ?? null,
      normalScale: new THREE.Vector2(0.25, 0.25),
      clearcoat: 1,
      clearcoatRoughness: 0.06,
    });
  });
}

/** Tyre rubber. `tread` adds block grooves around a car tyre's side (cylinder UVs). */
export function rubber(tread = false) {
  return once(`rubber|${tread}`, () => {
    const d = maps(tread ? 'tread' : 'rubber', tread ? [3, 1] : [2, 2]);
    return new THREE.MeshStandardMaterial({
      color: '#1c1c1c',
      map: d.albedo ?? null,
      normalMap: d.normalMap ?? null,
      normalScale: new THREE.Vector2(1, 1),
      roughnessMap: d.roughnessMap ?? null,
      roughness: 1,
      envMapIntensity: 0.4,
    });
  });
}

/** Machined aluminium / steel (rims, engine covers, exhaust heat shields). */
export function brushedMetal(color: string, rough = 1) {
  return once(`brushed|${color}|${rough}`, () => {
    const d = maps('brushed', [2, 2]);
    return new THREE.MeshStandardMaterial({
      color,
      map: d.albedo ?? null,
      metalness: 1,
      roughness: rough,
      roughnessMap: d.roughnessMap ?? null,
      normalMap: d.normalMap ?? null,
      normalScale: new THREE.Vector2(0.3, 0.3),
    });
  });
}

/** Polished chrome or gold plating: a near-perfect mirror of the environment. */
export function chrome(color = '#eef0f3', rough = 0.06) {
  return once(`chrome|${color}|${rough}`, () => new THREE.MeshStandardMaterial({ color, metalness: 1, roughness: rough }));
}

/** Stippled moulded plastic for trim, bumpers, fenders and fairings. */
export function plastic(color: string, rough = 1) {
  return once(`plastic|${color}|${rough}`, () => {
    const d = maps('plastic', [3, 3]);
    return new THREE.MeshStandardMaterial({
      color,
      roughness: rough,
      roughnessMap: d.roughnessMap ?? null,
      normalMap: d.normalMap ?? null,
      normalScale: new THREE.Vector2(0.12, 0.12),
    });
  });
}

/** Tinted auto glass: dark, glossy, mostly reflection. */
export function glass(color = '#1d2a36') {
  return once(`glass|${color}`, () => new THREE.MeshPhysicalMaterial({ color, metalness: 0.1, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6 }));
}
