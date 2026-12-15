import * as THREE from 'three';
import { GEO, mat, roundPolygon, smoothNormals } from '../world/assets';
import { patternTexture } from '../world/textures';
import { loftProfile, type LoftOpts } from '../world/loft';
import { brushedMetal, carPaint, chrome, plastic as plasticM, rubber as rubberM } from '../world/vehicleMaterials';
import type { MotoDecal, MotoExtra } from '../data/characters';

const decalMats = new Map<string, THREE.Material>();
/** Paint with the skin's decal printed on it (tank, side panels, tail). */
function decalMat(color: string, decal: MotoDecal | undefined, decalColor: string | undefined) {
  if (!decal || decal === 'none') return carPaint(color, null, 0.35);
  const key = `${color}|${decal}|${decalColor}`;
  let m = decalMats.get(key);
  if (!m) {
    const tex = patternTexture(decal, color, decalColor ?? '#ffffff');
    m = carPaint('#ffffff', tex, 0.3);
    decalMats.set(key, m);
  }
  return m;
}

/** Pick a textured physical surface from the simple rough/metal hints of each part. */
function surface(color: string, o: Parameters<typeof mat>[1] = {}): THREE.Material {
  if (o.emissive || o.transparent || o.map || o.side !== undefined) return mat(color, o);
  const metal = o.metal ?? 0;
  const rough = o.rough ?? 0.75;
  if (metal >= 0.9 && rough <= 0.2) return chrome(color, rough * 0.5);
  if (metal >= 0.5) return brushedMetal(color, Math.min(1, rough * 1.6));
  if (rough >= 0.5) return plasticM(color, rough);
  return mat(color, o);
}

function m(g: THREE.Object3D, geo: THREE.BufferGeometry, color: string, s: [number, number, number], p: [number, number, number], o: Parameters<typeof mat>[1] = {}) {
  const mesh = new THREE.Mesh(geo, surface(color, o));
  mesh.scale.set(...s);
  mesh.position.set(...p);
  mesh.castShadow = true;
  g.add(mesh);
  return mesh;
}

/** Cylinder between two points (tubes of the frame, fork legs, shocks). */
function tube(g: THREE.Object3D, material: THREE.Material, r: number, a: THREE.Vector3, b: THREE.Vector3, geo: THREE.BufferGeometry = GEO.cyl) {
  const d = new THREE.Vector3().subVectors(b, a);
  const mesh = new THREE.Mesh(geo, material);
  mesh.scale.set(r, d.length(), r);
  mesh.position.copy(a).addScaledVector(d, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  mesh.castShadow = true;
  g.add(mesh);
  return mesh;
}

/** Side profile (y, z in the moto's frame) extruded symmetrically across x. */
function profile(raw: [number, number][], width: number, bevel = 0.03, loft?: LoftOpts) {
  // a smooth loft for the big rounded parts; plain bevelled extrusions for thin plates
  if (loft) return loftProfile(raw.map(([y, z]) => [z, y] as [number, number]), width, loft);
  const pts = roundPolygon(raw, 2, 0.2);
  const sh = new THREE.Shape();
  // shape x = -z (front to the right), shape y = y
  sh.moveTo(-pts[0][1], pts[0][0]);
  for (const [y, z] of pts.slice(1)) sh.lineTo(-z, y);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 5, curveSegments: 6 });
  geo.translate(0, 0, -(width - bevel * 2) / 2);
  geo.rotateY(Math.PI / 2);
  // ExtrudeGeometry UVs are in shape units; scale them so decals read at a sensible size
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.6, uv.getY(i) * 1.6);
  return smoothNormals(geo, 50);
}

let _plate: THREE.MeshStandardMaterial | null | undefined;
/** Yellow Colombian moto plate with the city underneath (made-up number). */
function plateMat() {
  if (_plate !== undefined) return _plate;
  if (typeof document === 'undefined') return (_plate = null);
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f7c600';
  g.fillRect(0, 0, 256, 160);
  g.strokeStyle = '#111';
  g.lineWidth = 8;
  g.strokeRect(6, 6, 244, 148);
  g.fillStyle = '#111';
  g.textAlign = 'center';
  g.font = 'bold 64px "Arial Black", Arial, sans-serif';
  g.fillText('NEA', 128, 72);
  g.fillText('13C', 128, 128);
  g.font = 'bold 18px Arial, sans-serif';
  g.fillText('MEDELLÍN', 128, 150);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return (_plate = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, metalness: 0.2 }));
}

const KNOB = new THREE.BoxGeometry(1, 1, 1);

/** Knobby trail wheel: tyre, knobs, aluminium rim, spokes, hub and (front) brake disc. */
function wheel(front: boolean, rimColor = '#c9ccd1') {
  const w = new THREE.Group();
  const rubber = rubberM();
  const tire = new THREE.Mesh(GEO.wheel, rubber);
  tire.rotation.y = Math.PI / 2;
  tire.castShadow = true;
  w.add(tire);
  const n = 26;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    for (const sx of [-1, 1]) {
      const k = new THREE.Mesh(KNOB, rubber);
      const r = 0.44;
      k.scale.set(0.06, 0.03, 0.045);
      k.position.set(sx * 0.05, Math.cos(a + (sx > 0 ? 0.07 : 0)) * r, Math.sin(a + (sx > 0 ? 0.07 : 0)) * r);
      k.rotation.x = -(a + (sx > 0 ? 0.07 : 0));
      w.add(k);
    }
  }
  const alu = brushedMetal(rimColor, 0.45);
  const rim = new THREE.Mesh(GEO.torus, alu);
  rim.scale.set(0.27, 0.27, 0.12);
  rim.rotation.y = Math.PI / 2;
  w.add(rim);
  const spokeM = chrome('#d4d4d8', 0.12);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const sx = i % 2 ? 0.035 : -0.035;
    tube(w, spokeM, 0.004, new THREE.Vector3(sx, 0, 0), new THREE.Vector3(sx * 0.3, Math.cos(a) * 0.26, Math.sin(a) * 0.26), GEO.cylLow);
  }
  m(w, GEO.cyl, '#a1a1aa', [0.055, 0.16, 0.055], [0, 0, 0], { metal: 0.8, rough: 0.3 }).rotation.z = Math.PI / 2;
  if (front) {
    const disc = m(w, GEO.cyl, '#9ca3af', [0.14, 0.008, 0.14], [-0.075, 0, 0], { metal: 0.95, rough: 0.35 });
    disc.rotation.z = Math.PI / 2;
    m(w, GEO.rbox, '#1f2937', [0.04, 0.09, 0.07], [-0.085, 0.09, 0.1], { metal: 0.5, rough: 0.4 });
  } else {
    const sprocket = m(w, GEO.cyl, '#52525b', [0.12, 0.012, 0.12], [0.075, 0, 0], { metal: 0.8, rough: 0.4 });
    sprocket.rotation.z = Math.PI / 2;
  }
  return w;
}

/**
 * A dual-purpose 2-stroke "DT"-style trail bike (original design): knobby spoked wheels,
 * long-travel fork with gaiters, finned air-cooled cylinder, expansion chamber, twin
 * shocks with coloured springs, long flat seat, handguards and a yellow plate. Faces -Z.
 */
export function buildMoto(color: string, accent: string, decal?: MotoDecal, decalColor?: string, extras: MotoExtra[] = [], rims?: string) {
  const has = (e: MotoExtra) => extras.includes(e);
  const paint = decalMat(color, decal, decalColor);
  const accentM = carPaint(accent, null, 0.2);
  const plastic = plasticM('#f4f4f5', 0.55);
  const black = plasticM('#18181b', 0.8);
  const chromeM = has('gold') ? chrome('#f2c94c', 0.1) : chrome('#e5e7eb', 0.06);
  const alloy = brushedMetal('#a1a1aa', 0.55);
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const g = new THREE.Group();

  const wheelF = wheel(true, rims);
  const wheelR = wheel(false, rims);
  wheelF.position.set(0, 0.36, -0.72);
  wheelR.position.set(0, 0.36, 0.62);
  g.add(wheelF, wheelR);

  // ── front end: fork with rubber gaiters, triple clamps, bars, handguards
  const head = V(0, 1.06, -0.5);
  for (const sx of [-1, 1]) {
    const axle = V(sx * 0.1, 0.36, -0.72);
    const top = V(sx * 0.1, 1.1, -0.49);
    const mid = axle.clone().lerp(top, 0.42);
    tube(g, black, 0.028, axle, mid);
    tube(g, chromeM, 0.024, mid, axle.clone().lerp(top, 0.55));
    tube(g, mat('#27272a', { rough: 0.9 }), 0.034, axle.clone().lerp(top, 0.55), axle.clone().lerp(top, 0.78), GEO.cylLow);
    tube(g, alloy, 0.03, axle.clone().lerp(top, 0.78), top);
  }
  m(g, GEO.rbox, '#3f3f46', [0.28, 0.04, 0.09], [0, 0.98, -0.53], { metal: 0.7, rough: 0.3 });
  m(g, GEO.rbox, '#3f3f46', [0.28, 0.04, 0.09], [0, 1.1, -0.49], { metal: 0.7, rough: 0.3 });
  // handlebar with crossbar pad, grips, levers and handguards
  const bar = tube(g, chromeM, 0.014, V(-0.38, 1.2, -0.44), V(0.38, 1.2, -0.44));
  bar.name = 'bar';
  for (const sx of [-1, 1]) tube(g, chromeM, 0.014, V(sx * 0.1, 1.12, -0.48), V(sx * 0.2, 1.2, -0.44));
  m(g, GEO.rbox, accent, [0.2, 0.05, 0.05], [0, 1.24, -0.45], { rough: 0.6 });
  for (const sx of [-1, 1]) {
    tube(g, black, 0.022, V(sx * 0.3, 1.2, -0.44), V(sx * 0.42, 1.2, -0.44));
    tube(g, alloy, 0.006, V(sx * 0.22, 1.21, -0.46), V(sx * 0.36, 1.2, -0.52));
    const guard = m(g, GEO.sphere, accent, [0.06, 0.045, 0.11], [sx * 0.4, 1.21, -0.52], { rough: 0.4 });
    guard.material = accentM;
    // mirror on a stalk
    tube(g, black, 0.006, V(sx * 0.26, 1.21, -0.44), V(sx * 0.32, 1.42, -0.42));
    m(g, GEO.cyl, '#27272a', [0.05, 0.015, 0.035], [sx * 0.33, 1.44, -0.42], { metal: 0.3, rough: 0.3 }).rotation.x = Math.PI / 2;
  }
  // front number-plate cowl with round headlight
  const cowl = new THREE.Mesh(profile([[0.9, -0.62], [1.18, -0.56], [1.22, -0.6], [0.88, -0.7]], 0.3, 0.02, { squircle: 3.5, tumble: 0.1, tuck: 0.05, endRound: 0.25, planTaper: 0.2 }), plastic);
  cowl.castShadow = true;
  g.add(cowl);
  m(g, GEO.cyl, '#e5e7eb', [0.085, 0.03, 0.085], [0, 1.04, -0.66], { metal: 0.6, rough: 0.2 }).rotation.x = Math.PI / 2 - 0.3;
  m(g, GEO.cyl, '#fffbe0', [0.07, 0.035, 0.07], [0, 1.04, -0.665], { emissive: '#fff6c0', emissiveIntensity: 3 }).rotation.x = Math.PI / 2 - 0.3;
  // high front fender with a little beak
  const fender = new THREE.Mesh(profile([[0.84, -1.12], [0.9, -0.9], [0.9, -0.5], [0.86, -0.5], [0.85, -0.88], [0.8, -1.1]], 0.17, 0.015), accentM);
  fender.castShadow = true;
  g.add(fender);

  // ── frame: steel cradle in black
  const frameM = carPaint('#1c1c1f', null, 0.3);
  tube(g, frameM, 0.028, head, V(0, 0.92, 0.18));
  tube(g, frameM, 0.03, head.clone().add(V(0, -0.08, 0.02)), V(0, 0.3, -0.14));
  tube(g, frameM, 0.026, V(0, 0.3, -0.14), V(0, 0.28, 0.18));
  tube(g, frameM, 0.026, V(0, 0.28, 0.18), V(0, 0.92, 0.18));
  for (const sx of [-1, 1]) tube(g, frameM, 0.02, V(sx * 0.1, 0.92, 0.18), V(sx * 0.1, 0.98, 0.92));

  // ── engine: crankcase, finned cylinder leaning forward, clutch cover, carb, kickstart
  const engine = new THREE.Group();
  engine.position.set(0, 0.48, 0.0);
  g.add(engine);
  m(engine, GEO.rbox, '#71717a', [0.24, 0.2, 0.34], [0, -0.06, 0.04], { metal: 0.7, rough: 0.35 });
  const cover = m(engine, GEO.cyl, '#d4d4d8', [0.11, 0.04, 0.11], [0.13, -0.05, 0.02], { metal: 0.9, rough: 0.2 });
  cover.rotation.z = Math.PI / 2;
  const cyl = new THREE.Group();
  cyl.position.set(0, 0.08, -0.04);
  cyl.rotation.x = 0.28;
  engine.add(cyl);
  for (let i = 0; i < 7; i++) m(cyl, GEO.rbox, '#52525b', [0.22, 0.014, 0.2], [0, i * 0.03, 0], { metal: 0.75, rough: 0.4 });
  m(cyl, GEO.rbox, '#3f3f46', [0.12, 0.22, 0.12], [0, 0.1, 0], { metal: 0.6, rough: 0.4 });
  m(cyl, GEO.cyl, '#d4d4d8', [0.015, 0.06, 0.015], [0, 0.25, 0], { metal: 0.95, rough: 0.15 });
  m(engine, GEO.cyl, '#a1a1aa', [0.045, 0.12, 0.045], [0, 0.18, 0.16], { metal: 0.8, rough: 0.3 }).rotation.x = Math.PI / 2;
  m(engine, GEO.sphereLow, '#27272a', [0.06, 0.07, 0.08], [0, 0.18, 0.27], { rough: 0.8 });
  tube(engine, chromeM, 0.012, V(0.15, -0.05, 0.12), V(0.17, -0.18, 0.3));

  // ── expansion chamber: header → fat belly → cone → silencer, on the right
  const pipe = new THREE.CatmullRomCurve3([V(0, 0.68, -0.18), V(0.04, 0.62, -0.32), V(0.12, 0.42, -0.3), V(0.17, 0.36, -0.08), V(0.19, 0.4, 0.14), V(0.2, 0.6, 0.38), V(0.2, 0.76, 0.52)]);
  const pipeM = brushedMetal('#4a4a52', 0.6);
  const header = new THREE.Mesh(new THREE.TubeGeometry(pipe, 64, 0.045, 16), pipeM);
  header.castShadow = true;
  g.add(header);
  tube(g, pipeM, 0.075, V(0.17, 0.37, -0.1), V(0.19, 0.44, 0.22), GEO.capsule).scale.y = 0.24;
  tube(g, mat('#d4d4d8', { metal: 0.9, rough: 0.25 }), 0.06, V(0.2, 0.72, 0.48), V(0.2, 0.86, 0.86));
  m(g, GEO.cyl, '#111', [0.03, 0.02, 0.03], [0.2, 0.87, 0.87], { rough: 0.9 }).rotation.x = -1.2;

  // ── swingarm, chain, twin shocks with coloured springs
  for (const sx of [-1, 1]) {
    tube(g, alloy, 0.028, V(sx * 0.1, 0.42, 0.18), V(sx * 0.1, 0.36, 0.62));
    const lo = V(sx * 0.12, 0.38, 0.55);
    const hi = V(sx * 0.12, 0.94, 0.66);
    tube(g, chromeM, 0.016, lo, hi);
    const dir = hi.clone().sub(lo);
    for (let k = 0; k < 8; k++) {
      const ring = new THREE.Mesh(GEO.torus, accentM);
      ring.scale.set(0.035, 0.035, 0.035);
      ring.position.copy(lo).addScaledVector(dir, 0.18 + k * 0.08);
      ring.quaternion.setFromUnitVectors(V(0, 0, 1), dir.clone().normalize());
      g.add(ring);
    }
  }
  tube(g, mat('#3f3f46', { metal: 0.7, rough: 0.5 }), 0.012, V(0.12, 0.42, 0.08), V(0.12, 0.42, 0.62));
  tube(g, mat('#3f3f46', { metal: 0.7, rough: 0.5 }), 0.012, V(0.12, 0.3, 0.08), V(0.12, 0.3, 0.62));

  // ── bodywork: sculpted tank, side covers, long flat seat, tail with taillight
  const tank = new THREE.Mesh(profile([[0.9, -0.46], [1.08, -0.4], [1.08, -0.04], [0.98, 0.16], [0.86, 0.16], [0.82, -0.3]], 0.36, 0.06, { squircle: 2.8, tumble: 0.28, tuck: 0.3, endRound: 0.22, planTaper: 0.3 }), paint);
  tank.castShadow = true;
  g.add(tank);
  m(g, GEO.cyl, '#d4d4d8', [0.04, 0.02, 0.04], [0, 1.075, -0.26], { metal: 0.9, rough: 0.2 });
  for (const sx of [-1, 1]) {
    // number side cover in the skin's paint with a white number oval
    const side = new THREE.Mesh(profile([[0.66, 0.3], [0.94, 0.24], [0.94, 0.62], [0.82, 0.68], [0.66, 0.48]], 0.04, 0.012), paint);
    side.position.x = sx * 0.15;
    side.castShadow = true;
    g.add(side);
    m(g, GEO.sphereLow, '#fafafa', [0.006, 0.075, 0.1], [sx * 0.175, 0.81, 0.45], { rough: 0.4 });
  }
  const seat = new THREE.Mesh(profile([[0.94, 0.0], [1.02, 0.08], [1.0, 0.82], [0.95, 0.88], [0.92, 0.7]], 0.3, 0.05, { squircle: 3.2, tumble: 0.2, tuck: 0.05, endRound: 0.12, planTaper: 0.35 }), plasticM('#1a1a1a', 0.85));
  seat.castShadow = true;
  g.add(seat);
  m(g, GEO.rbox, accent, [0.31, 0.012, 0.6], [0, 0.95, 0.42], { rough: 0.7 });
  const tail = new THREE.Mesh(profile([[0.9, 0.82], [1.0, 0.86], [1.06, 1.15], [1.02, 1.18], [0.9, 1.0]], 0.2, 0.02, { squircle: 3.5, tumble: 0.15, tuck: 0.1, endRound: 0.12, planTaper: 0.4 }), accentM);
  tail.castShadow = true;
  g.add(tail);
  m(g, GEO.rbox, '#b91c1c', [0.1, 0.04, 0.03], [0, 1.01, 1.12], { emissive: '#ff2a2a', emissiveIntensity: 1.5 });
  // plate on its bracket
  const plate = m(g, GEO.box, '#f7c600', [0.2, 0.13, 0.01], [0, 0.9, 1.1]);
  plate.rotation.x = -0.25;
  const pm = plateMat();
  if (pm) {
    (plate as THREE.Mesh).material = [mat('#111'), mat('#111'), mat('#111'), mat('#111'), pm, mat('#111')];
  }
  for (const sx of [-1, 1]) {
    m(g, GEO.sphereLow, '#f59e0b', [0.025, 0.02, 0.03], [sx * 0.13, 0.98, 1.06], { emissive: '#f59e0b', emissiveIntensity: 0.6 });
    // footpegs
    m(g, GEO.rbox, '#52525b', [0.12, 0.025, 0.04], [sx * 0.17, 0.4, 0.14], { metal: 0.7, rough: 0.4 });
  }
  addExtras(g, { has, color, accent, decalColor: decalColor ?? accent, chromeM, black });

  // side stand tucked up
  tube(g, black, 0.012, V(-0.12, 0.38, 0.12), V(-0.16, 0.3, 0.36));
  return { group: g, wheelF, wheelR };
}

interface ExtraCtx {
  has: (e: MotoExtra) => boolean;
  color: string;
  accent: string;
  decalColor: string;
  chromeM: THREE.Material;
  black: THREE.Material;
}

const numberMats = new Map<string, THREE.MeshStandardMaterial | null>();
function numberMat(text: string, bg: string, ink: string) {
  const key = text + bg + ink;
  if (numberMats.has(key)) return numberMats.get(key)!;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = bg;
  g.beginPath();
  g.ellipse(64, 64, 62, 54, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = ink;
  g.font = '900 78px "Arial Black", Impact, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 64, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.4, roughness: 0.4, side: THREE.DoubleSide });
  numberMats.set(key, m);
  return m;
}

const flagMats = new Map<string, THREE.MeshStandardMaterial | null>();
function flagMat(colors: string[], weights: number[]) {
  const key = colors.join() + weights.join();
  if (flagMats.has(key)) return flagMats.get(key)!;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 64;
  const g = c.getContext('2d')!;
  const total = weights.reduce((a, b) => a + b, 0);
  let y = 0;
  colors.forEach((col, i) => {
    const h = (weights[i] / total) * 64;
    g.fillStyle = col;
    g.fillRect(0, y, 96, h + 1);
    y += h;
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, side: THREE.DoubleSide });
  flagMats.set(key, m);
  return m;
}

/** Wavy flag plane on a whip pole. */
function flag(g: THREE.Object3D, m: THREE.Material, x: number, y: number, z: number) {
  const geo = new THREE.PlaneGeometry(0.42, 0.28, 8, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const u = (pos.getX(i) + 0.21) / 0.42;
    pos.setZ(i, Math.sin(u * 5) * 0.04 * u);
  }
  geo.computeVertexNormals();
  const f = new THREE.Mesh(geo, m);
  f.rotation.y = Math.PI / 2;
  f.position.set(x, y, z + 0.21);
  f.castShadow = true;
  g.add(f);
}

/** Skin-specific add-ons: luggage, flags, tassels, race numbers, crash bars, flames… */
function addExtras(g: THREE.Group, c: ExtraCtx) {
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const rack = () => {
    for (const sx of [-1, 1]) tube(g, c.black, 0.012, V(sx * 0.11, 1.0, 0.78), V(sx * 0.11, 1.08, 1.2));
    for (const z of [0.9, 1.05, 1.2]) tube(g, c.black, 0.01, V(-0.11, 1.03 + (z - 0.78) * 0.19, z), V(0.11, 1.03 + (z - 0.78) * 0.19, z));
  };
  if (c.has('trunk')) {
    // top box ("baúl") of the delivery bikes
    rack();
    m(g, GEO.rbox, c.accent, [0.38, 0.28, 0.34], [0, 1.25, 1.05], { rough: 0.45 });
    m(g, GEO.rbox, c.color, [0.385, 0.05, 0.345], [0, 1.33, 1.05], { rough: 0.4 });
    m(g, GEO.rbox, '#dc2626', [0.16, 0.04, 0.01], [0, 1.2, 1.225], { emissive: '#ff2a2a', emissiveIntensity: 0.8 });
    m(g, GEO.rbox, '#a1a1aa', [0.06, 0.03, 0.02], [0, 1.31, 1.225], { metal: 0.8, rough: 0.3 });
  }
  if (c.has('sackRack')) {
    rack();
    const sack = m(g, GEO.sphere, '#b08d57', [0.2, 0.13, 0.2], [0, 1.2, 1.0], { rough: 1 });
    sack.rotation.y = 0.3;
    for (const z of [0.92, 1.08]) {
      const rope = new THREE.Mesh(GEO.torus, mat('#6b4f2a', { rough: 1 }));
      rope.scale.set(0.2, 0.13, 0.1);
      rope.position.set(0, 1.2, z);
      g.add(rope);
    }
    // mud splashes on the fenders and engine
    for (let i = 0; i < 14; i++) {
      const sx = i % 2 ? 1 : -1;
      m(g, GEO.sphereLow, '#5b4630', [0.02, 0.03 + (i % 3) * 0.015, 0.04], [sx * 0.11, 0.5 + (i % 5) * 0.08, -0.9 + i * 0.15], { rough: 1 });
    }
  }
  if (c.has('flowerRack')) {
    // little basket of flowers on the rack and a bouquet on the bars (Feria de las Flores)
    rack();
    m(g, GEO.cyl, '#b7864b', [0.18, 0.1, 0.16], [0, 1.17, 1.02], { rough: 1 });
    const petals = [c.decalColor, '#facc15', '#ffffff', '#f97316', '#a855f7'];
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4;
      const r = 0.05 + (i % 4) * 0.03;
      m(g, GEO.sphereLow, petals[i % petals.length], [0.04, 0.035, 0.04], [Math.cos(a) * r, 1.26 + (i % 3) * 0.02, 1.02 + Math.sin(a) * r], { rough: 0.7 });
    }
    m(g, GEO.sphereLow, '#2f6b2a', [0.16, 0.05, 0.14], [0, 1.22, 1.02], { rough: 0.9 });
    for (let i = 0; i < 6; i++) m(g, GEO.sphereLow, petals[i % petals.length], [0.035, 0.03, 0.035], [-0.07 + (i % 3) * 0.07, 1.27 + Math.floor(i / 3) * 0.04, -0.46], { rough: 0.7 });
  }
  if (c.has('tassels')) {
    // plastic streamers ("flecos") hanging from the grip ends
    const cols = [c.color, c.decalColor, c.accent, '#ffffff'];
    for (const sx of [-1, 1]) {
      m(g, GEO.cyl, c.accent, [0.025, 0.03, 0.025], [sx * 0.46, 1.2, -0.46], { rough: 0.5 }).rotation.z = Math.PI / 2;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const top = V(sx * 0.47, 1.2, -0.46);
        const end = V(sx * (0.52 + Math.cos(a) * 0.05), 0.98, -0.46 + Math.sin(a) * 0.05 + 0.06);
        tube(g, mat(cols[i % cols.length], { rough: 0.4 }), 0.01, top, end, GEO.cylLow);
      }
    }
  }
  if (c.has('flag')) {
    tube(g, c.black, 0.008, V(0.12, 0.98, 0.95), V(0.12, 1.85, 1.05), GEO.cylLow);
    const tri = c.decalColor === '#dc2626';
    const fm = tri ? flagMat(['#facc15', '#1d4ed8', '#dc2626'], [2, 1, 1]) : flagMat([c.color, '#ffffff'], [1, 1]);
    if (fm) flag(g, fm, 0.12, 1.72, 1.03);
  }
  if (c.has('raceNumber')) {
    const nm = numberMat('13', '#ffffff', '#111111');
    if (nm) {
      const front = new THREE.Mesh(GEO.plane, nm);
      front.scale.set(0.16, 0.13, 1);
      front.position.set(0, 1.155, -0.6);
      front.rotation.set(-0.2, Math.PI, 0);
      g.add(front);
      for (const sx of [-1, 1]) {
        const side = new THREE.Mesh(GEO.plane, nm);
        side.scale.set(0.17, 0.14, 1);
        side.position.set(sx * 0.18, 0.81, 0.45);
        side.rotation.y = sx * Math.PI / 2;
        g.add(side);
      }
    }
  }
  if (c.has('crashBars')) {
    for (const sx of [-1, 1]) {
      const pts = [V(sx * 0.06, 0.72, -0.3), V(sx * 0.2, 0.62, -0.28), V(sx * 0.22, 0.42, -0.2), V(sx * 0.14, 0.3, -0.06)];
      const bar = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.016, 12), c.chromeM);
      bar.castShadow = true;
      g.add(bar);
    }
    m(g, GEO.rbox, '#3f3f46', [0.24, 0.02, 0.36], [0, 0.27, 0.02], { metal: 0.7, rough: 0.4 }); // skid plate
  }
  if (c.has('flameTips')) {
    const glow = mat('#ff7a1a', { emissive: '#ff5a00', emissiveIntensity: 2.5 });
    m(g, GEO.cyl, '#111', [0.045, 0.01, 0.045], [0.2, 0.875, 0.875], { emissive: '#ff5a00', emissiveIntensity: 1.5 }).rotation.x = -1.2;
    for (let i = 0; i < 3; i++) {
      const f = new THREE.Mesh(GEO.cone, glow);
      f.scale.set(0.04 - i * 0.01, 0.16 + i * 0.05, 0.04 - i * 0.01);
      f.position.set(0.2, 0.9 + i * 0.02, 0.95 + i * 0.04);
      f.rotation.x = 1.95;
      g.add(f);
    }
  }
  if (c.has('gold')) {
    // gold chain draped on the bars and a jewelled emblem on the tank
    for (let i = 0; i < 12; i++) {
      const link = new THREE.Mesh(GEO.torus, c.chromeM);
      link.scale.setScalar(0.018);
      const t = i / 11;
      link.position.set(-0.2 + t * 0.4, 1.17 - Math.sin(t * Math.PI) * 0.07, -0.47);
      link.rotation.y = i % 2 ? Math.PI / 2 : 0;
      g.add(link);
    }
    for (const sx of [-1, 1]) m(g, GEO.sphereLow, '#e0f2fe', [0.02, 0.035, 0.035], [sx * 0.185, 0.99, -0.26], { metal: 0.2, rough: 0.02, emissive: '#bae6fd', emissiveIntensity: 0.6 });
  }
}

/** Metrocable gondola + hand bar the character hangs from. Local origin at the hands. */
export function buildCableRig() {
  const g = new THREE.Group();
  m(g, GEO.rbox, '#333', [0.9, 0.05, 0.05], [0, 0, 0], { metal: 0.7, rough: 0.3 });
  m(g, GEO.rbox, '#555', [0.05, 0.5, 0.05], [0, 0.25, 0]);
  const cabin = new THREE.Group();
  cabin.position.y = 1.3;
  m(cabin, GEO.rbox, '#f2b705', [1.9, 1.5, 1.9], [0, 0, 0], { rough: 0.3 });
  m(cabin, GEO.rbox, '#0f172a', [1.95, 0.6, 1.95], [0, 0.15, 0], { rough: 0.05, metal: 0.4 });
  m(cabin, GEO.rbox, '#eee', [2.0, 0.12, 2.0], [0, 0.8, 0]);
  m(cabin, GEO.rbox, '#777', [0.08, 1.2, 0.08], [0, 1.4, 0]);
  m(cabin, GEO.rbox, '#444', [0.4, 0.25, 0.6], [0, 2.0, 0]);
  g.add(cabin);
  // short stretch of cable just around the gondola
  m(g, GEO.rbox, '#111', [0.04, 0.04, 14], [0, 3.4, 0]);
  return g;
}
