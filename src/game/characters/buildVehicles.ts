import * as THREE from 'three';
import { GEO, mat } from '../world/assets';
import { patternTexture } from '../world/textures';
import type { MotoDecal } from '../data/characters';

const decalMats = new Map<string, THREE.MeshStandardMaterial>();
/** Paint with the skin's decal printed on it (tank, side panels, tail). */
function decalMat(color: string, decal: MotoDecal | undefined, decalColor: string | undefined) {
  if (!decal || decal === 'none') return mat(color, { rough: 0.25, metal: 0.3 });
  const key = `${color}|${decal}|${decalColor}`;
  let m = decalMats.get(key);
  if (!m) {
    const tex = patternTexture(decal, color, decalColor ?? '#ffffff');
    m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.25, metalness: 0.3 });
    decalMats.set(key, m);
  }
  return m;
}

function m(g: THREE.Object3D, geo: THREE.BufferGeometry, color: string, s: [number, number, number], p: [number, number, number], o: Parameters<typeof mat>[1] = {}) {
  const mesh = new THREE.Mesh(geo, mat(color, o));
  mesh.scale.set(...s);
  mesh.position.set(...p);
  mesh.castShadow = true;
  g.add(mesh);
  return mesh;
}

/** A dual-purpose 2-stroke "DT"-style motorcycle (original design). Faces -Z. */
export function buildMoto(color: string, accent: string, decal?: MotoDecal, decalColor?: string) {
  const paint = decalMat(color, decal, decalColor);
  const g = new THREE.Group();
  const chrome = { metal: 0.9, rough: 0.2 } as const;
  const wheelF = new THREE.Group();
  const wheelR = new THREE.Group();
  wheelF.position.set(0, 0.36, -0.72);
  wheelR.position.set(0, 0.36, 0.62);
  for (const w of [wheelF, wheelR]) {
    const tire = new THREE.Mesh(GEO.wheel, mat('#151515', { rough: 0.9 }));
    tire.rotation.y = Math.PI / 2;
    tire.castShadow = true;
    w.add(tire);
    m(w, GEO.cyl, '#bbb', [0.1, 0.1, 0.1], [0, 0, 0], chrome).rotation.z = Math.PI / 2;
    for (let i = 0; i < 3; i++) m(w, GEO.box, '#999', [0.02, 0.6, 0.02], [0, 0, 0]).rotation.x = (i * Math.PI) / 3;
    g.add(w);
  }
  // high mudguard (the trail-bike look) + tank + seat
  m(g, GEO.box, accent, [0.16, 0.04, 0.6], [0, 0.82, -0.8], { rough: 0.4 });
  const tank = m(g, GEO.box, color, [0.34, 0.3, 0.55], [0, 0.88, -0.2]);
  tank.material = paint;
  // side number panels under the seat
  for (const sx of [-1, 1]) {
    const panel = m(g, GEO.box, color, [0.02, 0.2, 0.36], [sx * 0.16, 0.72, 0.42]);
    panel.material = paint;
  }
  m(g, GEO.box, accent, [0.36, 0.06, 0.4], [0, 0.95, -0.2]);
  m(g, GEO.box, '#111', [0.28, 0.1, 0.75], [0, 0.88, 0.3], { rough: 0.8 });
  m(g, GEO.box, color, [0.22, 0.12, 0.35], [0, 0.85, 0.75]).material = paint;
  // frame / engine
  m(g, GEO.box, '#2a2a2a', [0.26, 0.3, 0.45], [0, 0.5, 0.0], { metal: 0.5, rough: 0.4 });
  m(g, GEO.cyl, '#3a3a3a', [0.04, 0.9, 0.04], [0.1, 0.62, -0.55], chrome).rotation.x = -0.35;
  m(g, GEO.cyl, '#3a3a3a', [0.04, 0.9, 0.04], [-0.1, 0.62, -0.55], chrome).rotation.x = -0.35;
  // expansion-chamber exhaust
  const ex = m(g, GEO.capsule, '#4a4a4a', [0.07, 0.4, 0.07], [0.2, 0.45, 0.3], chrome);
  ex.rotation.x = Math.PI / 2;
  // handlebar + headlight + number plate
  m(g, GEO.box, '#222', [0.75, 0.04, 0.04], [0, 1.12, -0.6], chrome);
  m(g, GEO.box, '#fff', [0.28, 0.24, 0.05], [0, 1.0, -0.72], { rough: 0.5 });
  m(g, GEO.cyl, '#fffbe0', [0.07, 0.04, 0.07], [0, 1.02, -0.75], { emissive: '#fff6c0', emissiveIntensity: 3 }).rotation.x = Math.PI / 2;
  m(g, GEO.box, '#facc15', [0.22, 0.12, 0.02], [0, 0.78, 0.94]);
  return { group: g, wheelF, wheelR };
}

/** Metrocable gondola + hand bar the character hangs from. Local origin at the hands. */
export function buildCableRig() {
  const g = new THREE.Group();
  m(g, GEO.box, '#333', [0.9, 0.05, 0.05], [0, 0, 0], { metal: 0.7, rough: 0.3 });
  m(g, GEO.box, '#555', [0.05, 0.5, 0.05], [0, 0.25, 0]);
  const cabin = new THREE.Group();
  cabin.position.y = 1.3;
  m(cabin, GEO.box, '#f2b705', [1.9, 1.5, 1.9], [0, 0, 0], { rough: 0.3 });
  m(cabin, GEO.box, '#0f172a', [1.95, 0.6, 1.95], [0, 0.15, 0], { rough: 0.05, metal: 0.4 });
  m(cabin, GEO.box, '#eee', [2.0, 0.12, 2.0], [0, 0.8, 0]);
  m(cabin, GEO.box, '#777', [0.08, 1.2, 0.08], [0, 1.4, 0]);
  m(cabin, GEO.box, '#444', [0.4, 0.25, 0.6], [0, 2.0, 0]);
  g.add(cabin);
  // short stretch of cable just around the gondola
  m(g, GEO.box, '#111', [0.04, 0.04, 14], [0, 3.4, 0]);
  return g;
}
