import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GEO, mat } from '../world/assets';
import { fabricSet, patternTexture, type FabricKind } from '../world/textures';
import type { CharacterLook } from '../data/characters';
import { browShape, earShape, organicLimb, sculptedHead, sculptedTorso } from './anatomy';

/** Joints of the procedural rig. Every joint is a Group rotated by the animation system. */
export interface Rig {
  root: THREE.Group; // at the feet, faces -Z
  body: THREE.Group; // whole-body offset (bob, lean, roll)
  hips: THREE.Group;
  torso: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  shoulderL: THREE.Group;
  shoulderR: THREE.Group;
  elbowL: THREE.Group;
  elbowR: THREE.Group;
  hipL: THREE.Group;
  hipR: THREE.Group;
  kneeL: THREE.Group;
  kneeR: THREE.Group;
  hair?: THREE.Group;
  bag?: THREE.Group;
  mouth: THREE.Mesh;
  /** follows the mouth opening (moves down) */
  lowerLip?: THREE.Group;
  browL: THREE.Mesh;
  browR: THREE.Mesh;
}

function part(geo: THREE.BufferGeometry, material: THREE.Material, sx: number, sy: number, sz: number, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

function joint(parent: THREE.Object3D, x: number, y: number, z: number) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

const clothCache = new Map<string, THREE.MeshStandardMaterial>();
/**
 * Character material with a fabric/skin/hair detail texture tinted by `color`, using the
 * physical model where it reads as real:
 *  - woven fabrics get sheen (the soft bright rim real cloth shows at grazing angles)
 *  - hair gets anisotropic highlights stretched along the strands
 *  - skin gets a faint warm emissive in the shadows as a cheap stand-in for light
 *    scattering under the skin, plus a little sheen for the oily highlight
 *  - leather/synthetic get a thin clear coat
 */
function cloth(color: string, kind: FabricKind) {
  const key = color + kind;
  let m = clothCache.get(key);
  if (!m) {
    const set = fabricSet(kind);
    const c = new THREE.Color(color);
    const p = new THREE.MeshPhysicalMaterial({
      color,
      map: set?.map ?? null,
      normalMap: set?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: set?.roughnessMap ?? null,
      roughness: set ? 1 : 0.8,
    });
    if (kind === 'denim' || kind === 'cotton') {
      p.sheen = 0.8;
      p.sheenRoughness = 0.7;
      p.sheenColor = c.clone().lerp(new THREE.Color('#ffffff'), 0.35);
    } else if (kind === 'hair') {
      // the strand relief is subtle: at full strength it reads as blocky bumps on small heads
      p.normalScale.set(0.3, 0.3);
      p.anisotropy = 0.7;
      p.anisotropyRotation = Math.PI / 2;
      p.sheen = 0.4;
      p.sheenRoughness = 0.4;
      p.sheenColor = c.clone().lerp(new THREE.Color('#ffffff'), 0.25);
    } else if (kind === 'skin') {
      p.emissive = c.clone().lerp(new THREE.Color('#c0392b'), 0.35);
      p.emissiveIntensity = 0.06;
      p.normalScale.set(0.3, 0.3);
      p.sheen = 0.25;
      p.sheenRoughness = 0.5;
      p.sheenColor = new THREE.Color('#ffd9c7');
    } else {
      p.clearcoat = kind === 'leather' ? 0.3 : 0.06;
      p.clearcoatRoughness = 0.45;
    }
    m = p;
    clothCache.set(key, m);
  }
  return m;
}

const printCache = new Map<string, THREE.MeshStandardMaterial>();
/** Printed fabric: the pattern gives the colour, the cotton set gives the weave relief. */
function printed(base: string, accent: string, pattern: string) {
  const key = `${base}|${accent}|${pattern}`;
  let m = printCache.get(key);
  if (!m) {
    const set = fabricSet('cotton');
    m = new THREE.MeshStandardMaterial({
      map: patternTexture(pattern, base, accent),
      normalMap: set?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 0.85,
    });
    printCache.set(key, m);
  }
  return m;
}

/** Smooth body shapes built once and shared by every character. */
const SHAPES = {
  torso: sculptedTorso(),
  head: sculptedHead(),
  ear: earShape(),
  browL: browShape(-1),
  browR: browShape(1),
};

const bandCache = new Map<string, THREE.BufferGeometry>();
/** A strip of the sculpted torso surface (see sculptedTorso), cached per shape. */
function torsoBand(phi: number, width: number, y0: number, y1: number, lift: number) {
  const key = [phi, width, y0, y1, lift].join('|');
  let g = bandCache.get(key);
  if (!g) {
    g = sculptedTorso({ phi, width, y0, y1, lift });
    bandCache.set(key, g);
  }
  return g;
}

/** Eyelids: caps of a unit sphere that wrap the eyeball from above and below. */
const LID_UPPER = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, 1.18);
const LID_LOWER = new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, Math.PI - 0.95, 0.95);
/** Thin dark band along the edge of the upper lid (lashes, read at a distance). */
const LASH = new THREE.SphereGeometry(1, 28, 2, 0, Math.PI * 2, 1.08, 0.12);

/** Headphone band: the upper half of a thin ring, from one ear over the head to the other. */
const HEADBAND_ARC = new THREE.TorusGeometry(1, 0.05, 8, 40, Math.PI);

/** One link of a gold curb chain (unit torus, scaled per link). */
const LINK = new THREE.TorusGeometry(1, 0.32, 6, 12);

function shade(color: string, k: number) {
  return '#' + new THREE.Color(color).multiplyScalar(k).getHexString();
}

const printCacheTex = new Map<string, THREE.MeshStandardMaterial | null>();
/** Screen-printed text/number on a transparent canvas (shirt graphics). */
function printMat(text: string, ink: string, big: boolean) {
  const key = `${text}|${ink}|${big}`;
  if (printCacheTex.has(key)) return printCacheTex.get(key)!;
  if (typeof document === 'undefined') {
    printCacheTex.set(key, null);
    return null;
  }
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const g = c.getContext('2d')!;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = big ? 130 : 96;
  g.font = `900 ${size}px "Arial Black", Impact, sans-serif`;
  while (g.measureText(text).width > 228 && size > 20) {
    size -= 4;
    g.font = `900 ${size}px "Arial Black", Impact, sans-serif`;
  }
  g.lineJoin = 'round';
  g.lineWidth = 12;
  g.strokeStyle = '#ffffff';
  g.strokeText(text, 128, 84);
  g.fillStyle = ink;
  g.fillText(text, 128, 84);
  // cracked-print texture: knock out a few specks
  g.globalCompositeOperation = 'destination-out';
  let seed = text.length * 97 + 13;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) g.fillRect(rnd() * 256, rnd() * 160, 1.5 + rnd() * 2, 1 + rnd());
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.4, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 });
  printCacheTex.set(key, m);
  return m;
}

/** Rope-soled espadrille ("alpargata") with a canvas upper and laces crossing the ankle. */
function alpargata(parent: THREE.Object3D, upper: THREE.Material, y: number, z: number) {
  const g = new THREE.Group();
  g.position.set(0, y, z);
  g.scale.set(0.9, 1, 0.86);
  parent.add(g);
  const jute = mat('#c9a66b', { rough: 1 });
  const sole = part(GEO.capsule, jute, 0.07, 0.17, 0.03, 0, -0.04, 0);
  sole.rotation.x = Math.PI / 2;
  sole.scale.set(0.07, 0.17, 0.03);
  g.add(sole);
  for (let i = 0; i < 5; i++) g.add(part(GEO.rbox, mat('#a8844d', { rough: 1 }), 0.142, 0.006, 0.01, 0, -0.04, -0.14 + i * 0.07));
  const up = part(GEO.sphere, upper, 0.068, 0.05, 0.15, 0, 0.0, -0.03);
  g.add(up);
  const black = mat('#111111', { rough: 0.7 });
  for (let i = 0; i < 3; i++) {
    const lace = new THREE.Mesh(GEO.torus, black);
    lace.scale.set(0.07, 0.07, 0.04);
    lace.rotation.x = Math.PI / 2 + (i - 1) * 0.25;
    lace.position.set(0, 0.06 + i * 0.04, 0.03);
    lace.castShadow = true;
    g.add(lace);
  }
  return g;
}

/** Chunky sneaker: rounded upper, white midsole, toe cap, laces, side swoosh and heel tab. */
function sneaker(parent: THREE.Object3D, upper: THREE.Material, accent: THREE.Material, y: number, z: number) {
  const g = new THREE.Group();
  g.position.set(0, y, z);
  g.scale.set(0.88, 0.94, 0.84); // real shoe size, not clown shoes
  parent.add(g);
  const sole = mat('#f5f5f4', { rough: 0.6 });
  const upperM = part(GEO.capsule, upper, 0.075, 0.18, 0.08, 0, 0.03, 0);
  upperM.rotation.x = Math.PI / 2;
  upperM.scale.set(0.075, 0.16, 0.07);
  g.add(upperM);
  g.add(part(GEO.sphere, upper, 0.075, 0.07, 0.09, 0, 0.06, 0.06)); // ankle collar
  const mid = part(GEO.capsule, sole, 0.082, 0.2, 0.04, 0, -0.03, 0);
  mid.rotation.x = Math.PI / 2;
  mid.scale.set(0.082, 0.19, 0.035);
  g.add(mid);
  g.add(part(GEO.rbox, mat('#27272a', { rough: 0.9 }), 0.15, 0.015, 0.33, 0, -0.06, 0));
  g.add(part(GEO.sphereLow, accent, 0.07, 0.045, 0.06, 0, 0.0, -0.13)); // toe cap
  for (const sx of [-1, 1]) {
    const sw = part(GEO.rbox, accent, 0.006, 0.03, 0.16, sx * 0.077, 0.02, 0.0);
    sw.rotation.x = 0.35;
    g.add(sw);
  }
  for (let i = 0; i < 3; i++) g.add(part(GEO.rbox, mat('#fafafa', { rough: 0.5 }), 0.07, 0.012, 0.014, 0, 0.085 - i * 0.012, -0.03 - i * 0.04));
  g.add(part(GEO.rbox, accent, 0.04, 0.06, 0.02, 0, 0.08, 0.16)); // heel tab
  return g;
}

/**
 * Builds a stylised, slightly big-headed character from primitives. Proportions are
 * exaggerated on purpose (cartoon look); all accessories come from `look`.
 */
export function buildHumanoid(look: CharacterLook): Rig {
  const skin = cloth(look.skin, 'skin');
  const shirt = look.shirtPattern ? printed(look.shirt, look.patternColor ?? '#ffffff', look.shirtPattern) : cloth(look.shirt, 'cotton');
  const jacket = look.jacket ? cloth(look.jacket, 'synthetic') : null;
  const stripe = look.jacketStripe ? cloth(look.jacketStripe, 'synthetic') : null;
  const pants = cloth(look.pants, look.shorts ? 'cotton' : 'denim');
  const shoes = cloth(look.shoes, 'leather');
  const shoeAccent = cloth(look.shoeAccent ?? look.shoes, 'synthetic');
  const hairM = cloth(look.hair, 'hair');
  const gold = mat('#ffc928', { rough: 0.25, metal: 0.9 });
  const dark = mat('#141414', { rough: 0.4 });

  const H = look.height ?? 1;
  const belly = look.belly ?? 1;
  // about six heads tall: still a touch heroic, but no longer the big cartoon head
  const headS = (look.headScale ?? 1.1) * 0.24 * 0.62;

  const root = new THREE.Group();
  const body = joint(root, 0, 0, 0);
  body.scale.setScalar(H);
  const hips = joint(body, 0, 0.92, 0);

  // pelvis: rounded, with a belt and buckle on trousers
  hips.add(part(GEO.sphere, look.skirt ? mat(look.skirt) : pants, 0.2, 0.13, 0.14, 0, 0.0, 0));
  hips.add(part(GEO.cyl, look.skirt ? mat(look.skirt) : pants, 0.19, 0.12, 0.135, 0, 0.05, 0));
  if (!look.skirt && !look.leggings) {
    hips.add(part(GEO.cyl, cloth('#2a1a10', 'leather'), 0.195, 0.04, 0.14, 0, 0.1, 0));
    hips.add(part(GEO.rbox, look.chain ? gold : mat('#a1a1aa', { metal: 0.85, rough: 0.3 }), 0.06, 0.045, 0.012, 0, 0.1, -0.142));
  }

  const torso = joint(hips, 0, 0.08, 0);
  // chest / belly: smooth revolved torso, a belly bulge for the bigger characters
  const chestMat = jacket ?? shirt;
  torso.add(part(SHAPES.torso, chestMat, 0.215 * belly, 0.5, 0.155 * belly, 0, 0.0, 0));
  if (belly > 1.05) torso.add(part(GEO.sphere, chestMat, 0.2 * belly, 0.2, 0.15 * belly, 0, 0.17, -0.02 * belly));
  // shirt hem and crew neck
  torso.add(part(GEO.cyl, cloth(shade(look.shirt, 0.82), 'cotton'), 0.19 * belly, 0.035, 0.137 * belly, 0, 0.01, 0));
  const collar = new THREE.Mesh(GEO.torus, cloth(shade(jacket ? look.jacket! : look.shirt, 0.8), 'cotton'));
  collar.scale.set(0.085, 0.07, 0.08);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.49, 0);
  torso.add(collar);
  if (jacket) {
    // open zip jacket: the shirt shows in the opening, zipper tapes on both edges, a
    // turned-up collar around the neck and side stripes — all following the torso surface
    const T = (geo: THREE.BufferGeometry, m: THREE.Material) => torso.add(part(geo, m, 0.215 * belly, 0.5, 0.155 * belly, 0, 0, 0));
    T(torsoBand(Math.PI, 0.9, 0.06, 0.93, 0.008), shirt);
    const zip = mat('#9ca3af', { metal: 0.8, rough: 0.3 });
    for (const sx of [-1, 1]) {
      T(torsoBand(Math.PI + sx * 0.47, 0.05, 0.05, 0.92, 0.022), zip);
      torso.add(part(GEO.rbox, cloth(shade(look.jacket!, 0.75), 'synthetic'), 0.07, 0.008, 0.02, sx * 0.14 * belly, 0.16, -0.155 * belly));
    }
    T(torsoBand(0, Math.PI * 2 - 0.95, 0.84, 1.0, 0.07), cloth(shade(look.jacket!, 0.9), 'synthetic'));
    torso.add(part(GEO.cyl, cloth(shade(look.jacket!, 0.7), 'synthetic'), 0.195 * belly, 0.05, 0.14 * belly, 0, 0.02, 0));
    if (stripe) {
      for (const phi of [Math.PI / 2, (Math.PI * 3) / 2]) T(torsoBand(phi, 0.2, 0.08, 0.9, 0.014), stripe);
    }
  }
  if (look.apron) {
    // curved cotton apron: bib on the chest, flared skirt, pocket, lace hem, neck strap and bow
    const am = cloth(look.apron, 'cotton').clone();
    am.side = THREE.DoubleSide;
    const bib = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true, Math.PI - 0.55, 1.1), am);
    bib.scale.set(0.215 * belly, 0.24, 0.16 * belly);
    bib.position.set(0, 0.3, 0);
    bib.castShadow = true;
    torso.add(bib);
    const skirtA = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.25, 1, 28, 1, true, Math.PI - 0.95, 1.9), am);
    skirtA.scale.set(0.2 * belly, 0.42, 0.15 * belly);
    skirtA.position.set(0, -0.04, -0.004);
    skirtA.castShadow = true;
    torso.add(skirtA);
    const trim = mat('#ffffff', { rough: 0.8 });
    for (let i = 0; i < 9; i++) {
      const a = Math.PI - 0.9 + (i / 8) * 1.8;
      torso.add(part(GEO.sphereLow, trim, 0.025, 0.02, 0.012, Math.sin(a) * 0.25 * belly, -0.25, Math.cos(a) * 0.19 * belly));
    }
    torso.add(part(GEO.rbox, cloth(shade(look.apron, 0.85), 'cotton'), 0.14, 0.09, 0.01, 0, 0.0, -0.165 * belly));
    torso.add(part(GEO.rbox, trim, 0.14, 0.01, 0.012, 0, 0.045, -0.167 * belly));
    for (const sx of [-1, 1]) {
      const st = part(GEO.rbox, am, 0.025, 0.2, 0.015, sx * 0.07, 0.48, -0.1 * belly);
      st.rotation.z = sx * 0.35;
      torso.add(st);
    }
    for (const sx of [-1, 1]) torso.add(part(GEO.sphere, am, 0.05, 0.035, 0.02, sx * 0.04, 0.17, 0.165 * belly));
    for (const sx of [-1, 1]) torso.add(part(GEO.rbox, am, 0.025, 0.12, 0.01, sx * 0.04, 0.1, 0.167 * belly).rotateZ(sx * 0.3));
  }
  if (look.chain) {
    // curb chain: small interlocking links around the neck, draping into a V on the chest
    const front = 0.168 * belly + 0.012;
    const path: THREE.Vector3[] = [];
    for (let i = 0; i < 24; i++) {
      const t = (i / 24) * Math.PI * 2;
      const c = Math.cos(t);
      path.push(new THREE.Vector3(Math.sin(t) * 0.105, 0.5 - 0.24 * Math.pow(Math.max(c, 0), 1.4), c > 0 ? -c * front : -c * 0.085));
    }
    const curve = new THREE.CatmullRomCurve3(path, true);
    const n = 56;
    const X = new THREE.Vector3(1, 0, 0);
    for (let i = 0; i < n; i++) {
      const link = new THREE.Mesh(LINK, gold);
      link.position.copy(curve.getPointAt(i / n));
      link.quaternion.setFromUnitVectors(X, curve.getTangentAt(i / n));
      if (i % 2) link.rotateX(Math.PI / 2);
      link.scale.set(0.011, 0.0072, 0.0072);
      torso.add(link);
    }
    const low = curve.getPointAt(0);
    torso.add(part(GEO.sphereLow, gold, 0.03, 0.038, 0.012, 0, low.y - 0.035, low.z - 0.008));
  }

  if (look.ruana) {
    // paisa poncho: a wide flattened cone over the shoulders with a contrasting border
    const wool = cloth(look.ruana, 'cotton');
    // a square wool blanket draped over the shoulders, covering the arms, with fringe
    torso.add(part(GEO.rbox, wool, 0.68 * belly, 0.56, 0.38 * belly, 0, 0.19, 0));
    torso.add(part(GEO.sphere, wool, 0.34 * belly, 0.1, 0.19 * belly, 0, 0.47, 0));
    torso.add(part(GEO.rbox, cloth('#1c1917', 'cotton'), 0.69 * belly, 0.05, 0.385 * belly, 0, -0.07, 0));
    torso.add(part(GEO.rbox, cloth('#f5f5f4', 'cotton'), 0.685 * belly, 0.03, 0.383 * belly, 0, 0.02, 0));
    for (let i = 0; i < 12; i++) torso.add(part(GEO.rbox, wool, 0.02, 0.08, 0.02, -0.32 * belly + i * 0.058 * belly, -0.13, -0.19 * belly));
  }
  if (look.carriel) {
    const leather = cloth('#6b3f1d', 'leather');
    const cx = (look.ruana ? 0.38 : 0.3) * belly;
    torso.add(part(GEO.rbox, leather, 0.07, 0.2, 0.22, cx, -0.05, -0.02));
    torso.add(part(GEO.rbox, cloth('#3b2412', 'leather'), 0.075, 0.07, 0.23, cx, 0.03, -0.02));
    const strap = part(GEO.rbox, leather, 0.025, 0.62, 0.03, 0.05, 0.3, -(look.ruana ? 0.2 : 0.16) * belly);
    strap.rotation.z = 0.75;
    torso.add(strap);
  }
  if (look.backpack) {
    const pack = cloth(look.backpack, 'synthetic');
    torso.add(part(GEO.rbox, pack, 0.34 * belly, 0.42, 0.16, 0, 0.26, 0.2 * belly));
    torso.add(part(GEO.rbox, pack, 0.26 * belly, 0.18, 0.06, 0, 0.16, 0.29 * belly));
    for (const sx of [-1, 1]) torso.add(part(GEO.rbox, cloth('#111111', 'synthetic'), 0.04, 0.42, 0.04, sx * 0.12 * belly, 0.3, -0.15 * belly));
  }
  if (look.silleta) {
    // wooden back frame loaded with a dome of flowers (Feria de las Flores)
    const wood = cloth('#8b5a2b', 'leather');
    const back = 0.24 * belly;
    torso.add(part(GEO.rbox, wood, 0.62, 0.8, 0.05, 0, 0.32, back));
    for (const sx of [-1, 1]) torso.add(part(GEO.rbox, wood, 0.05, 0.95, 0.05, sx * 0.3, 0.3, back + 0.03));
    torso.add(part(GEO.rbox, wood, 0.62, 0.05, 0.3, 0, -0.06, back + 0.15));
    const petals = [look.patternColor ?? '#e11d48', '#facc15', '#ffffff', '#f97316', '#a855f7', '#ec4899', look.patternColor ?? '#e11d48'];
    // green foliage dome, then flowers scattered over its surface
    torso.add(part(GEO.sphere, mat('#2f6b2a', { rough: 0.85 }), 0.32, 0.44, 0.13, 0, 0.36, back + 0.06));
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 34; k++) {
      const u = rnd() * 2 - 1;
      const v = rnd() * 2 - 1;
      if (u * u + v * v > 1) continue;
      const depth = Math.sqrt(1 - u * u - v * v);
      const r = 0.045 + rnd() * 0.04;
      const fl = part(GEO.sphereLow, mat(petals[k % petals.length], { rough: 0.7 }), r, r, r * 0.55, u * 0.3, 0.36 + v * 0.42, back + 0.06 + depth * 0.13);
      torso.add(fl);
      if (k % 3 === 0) torso.add(part(GEO.sphereLow, mat('#facc15', { rough: 0.6 }), r * 0.35, r * 0.35, r * 0.3, u * 0.3, 0.36 + v * 0.42, back + 0.09 + depth * 0.13 + r * 0.4));
    }
    for (let i = 0; i < 7; i++) {
      const leaf = part(GEO.cone, mat('#3f8f3a', { rough: 0.8 }), 0.045, 0.24, 0.02, -0.27 + i * 0.09, 0.82, back + 0.05);
      leaf.rotation.z = (i - 3) * 0.18;
      torso.add(leaf);
    }
  }
  if (look.scarf) {
    const sc = cloth(look.scarf, 'cotton');
    // knitted scarf wrapped snugly once around the neck, both ends hanging down the chest
    const ring = new THREE.Mesh(GEO.torus, sc);
    ring.scale.set(0.098, 0.088, 0.2);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.5, -0.004);
    torso.add(ring);
    for (const [x, len, tilt] of [
      [0.045, 0.24, 0.08],
      [0.085, 0.19, -0.05],
    ] as const) {
      const end = part(GEO.rbox, sc, 0.06, len, 0.022, x, 0.47 - len / 2, -0.158 * belly);
      end.rotation.set(-0.2, 0, tilt);
      torso.add(end);
    }
  }
  // ── per-character signature pieces
  if (look.print) {
    const R = 0.155 * belly;
    if (look.print.front && !look.jacket && !look.apron && !look.vest) {
      const pm = printMat(look.print.front, look.print.ink, false);
      if (pm) {
        const p = new THREE.Mesh(GEO.plane, pm);
        p.scale.set(0.22 * belly, 0.14, 1);
        p.position.set(0, 0.32, -R * 1.0 - 0.004);
        p.rotation.y = Math.PI;
        torso.add(p);
      }
    }
    if (look.print.back && !look.silleta && !look.backpack) {
      const pm = printMat(look.print.back, look.print.ink, true);
      if (pm) {
        const p = new THREE.Mesh(GEO.plane, pm);
        p.scale.set(0.28 * belly, 0.18, 1);
        p.position.set(0, 0.3, R * 1.0 + 0.004);
        torso.add(p);
      }
    }
  }
  if (look.vest) {
    // hi-vis vest: shell over the torso, reflective bands and the plate printed on the back
    const vm = mat(look.vest, { rough: 0.55, emissive: look.vest, emissiveIntensity: 0.15 });
    torso.add(part(SHAPES.torso, vm, 0.226 * belly, 0.46, 0.165 * belly, 0, 0.04, 0));
    const refl = mat('#e5e7eb', { metal: 0.6, rough: 0.2, emissive: '#ffffff', emissiveIntensity: 0.2 });
    for (const y of [0.14, 0.26]) torso.add(part(GEO.cyl, refl, 0.205 * belly, 0.025, 0.152 * belly, 0, y, 0));
    const pm = printMat('NEA 13C', '#111111', false);
    if (pm) {
      const p = new THREE.Mesh(GEO.plane, pm);
      p.scale.set(0.3 * belly, 0.13, 1);
      p.position.set(0, 0.38, 0.172 * belly);
      torso.add(p);
    }
  }
  if (look.fannyPack) {
    // "canguro" worn across the chest
    const fm = cloth(look.fannyPack, 'synthetic');
    // the strap is a closed loop hugging the torso on a tilted plane (left shoulder → right hip)
    const k = 0.62;
    const yc = 0.28;
    const rx = (look.jacket ? 0.25 : 0.232) * belly;
    const rz = (look.jacket ? 0.2 : 0.182) * belly;
    const loop: THREE.Vector3[] = [];
    for (let i = 0; i < 36; i++) {
      const t = (i / 36) * Math.PI * 2;
      const x = Math.cos(t) * rx;
      loop.push(new THREE.Vector3(x, yc + k * x, Math.sin(t) * rz));
    }
    const strap = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(loop, true), 72, 0.011, 6, true), cloth('#111111', 'synthetic'));
    strap.castShadow = true;
    torso.add(strap);
    // pouch on the front of the chest, following the strap's angle
    const pouch = new THREE.Group();
    pouch.position.set(0, yc, -rz - 0.03);
    pouch.rotation.z = Math.atan(k);
    torso.add(pouch);
    const body = part(GEO.capsule, fm, 0.048, 0.07, 0.032, 0, 0, 0);
    body.rotation.z = Math.PI / 2;
    pouch.add(body);
    pouch.add(part(GEO.rbox, mat('#27272a', { rough: 0.6 }), 0.2, 0.006, 0.008, 0, 0.014, -0.03)); // zipper track
    pouch.add(part(GEO.rbox, mat('#d4d4d8', { metal: 0.9, rough: 0.25 }), 0.012, 0.022, 0.006, 0.06, 0.004, -0.034)); // zipper pull
    pouch.add(part(GEO.rbox, cloth(shade(look.fannyPack, 0.6), 'synthetic'), 0.05, 0.026, 0.006, -0.04, -0.016, -0.03)); // logo patch
  }
  if (look.towel) {
    // small driver's towel folded over the right shoulder
    const tw = cloth(look.towel, 'cotton');
    torso.add(part(GEO.rbox, tw, 0.14, 0.03, 0.36 * belly, 0.17 * belly, 0.5, 0));
    torso.add(part(GEO.rbox, tw, 0.13, 0.2, 0.025, 0.17 * belly, 0.4, -0.18 * belly));
    torso.add(part(GEO.rbox, tw, 0.13, 0.26, 0.025, 0.17 * belly, 0.37, 0.18 * belly));
    for (const z of [-0.18, 0.18]) torso.add(part(GEO.rbox, cloth('#2563eb', 'cotton'), 0.132, 0.02, 0.027, 0.17 * belly, z < 0 ? 0.33 : 0.28, z * belly));
  }
  if (look.bling) {
    const med = part(GEO.cyl, gold, 0.075, 0.015, 0.075, 0, 0.26, -0.175 * belly);
    med.rotation.x = Math.PI / 2;
    torso.add(med);
    torso.add(part(GEO.rbox, mat('#f8fafc', { metal: 0.3, rough: 0.05, emissive: '#bfdbfe', emissiveIntensity: 0.4 }), 0.04, 0.04, 0.01, 0, 0.26, -0.185 * belly).rotateZ(Math.PI / 4));
  }

  const neck = joint(torso, 0, 0.5, 0);
  neck.add(part(organicLimb(0.064, 0.09, 'neck', 1, 0, 1), skin, 1, 1, 1, 0, 0.05, 0));
  const head = joint(neck, 0, 0.055 + headS * 0.9, -0.012);
  head.add(part(SHAPES.head, skin, headS, headS * 1.05, headS * 0.98, 0, 0, 0));
  // ears
  for (const sx of [-1, 1]) head.add(part(SHAPES.ear, skin, sx * headS * 0.1, headS * 0.24, headS * 0.15, sx * headS * 0.95, 0, headS * 0.02));
  // (the nose is sculpted into the head mesh)
  // eyes: an eyeball sitting in the sculpted socket, a slightly domed iris and pupil, skin
  // eyelids wrapping the top and bottom (so only an almond of white shows), a dark lash
  // line on the upper lid and a tiny catch-light
  const iris = mat(look.eyes ?? '#5a3a1e', { rough: 0.25 });
  const sclera = mat('#f4efe9', { rough: 0.35 });
  const shine = mat('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.8 });
  for (const sx of [-1, 1]) {
    const eye = joint(head, sx * headS * 0.33, headS * 0.15, -headS * 0.76);
    eye.add(part(GEO.sphere, sclera, headS * 0.15, headS * 0.15, headS * 0.12, 0, 0, 0));
    eye.add(part(GEO.sphere, iris, headS * 0.075, headS * 0.075, headS * 0.03, -sx * headS * 0.006, -headS * 0.004, -headS * 0.105));
    eye.add(part(GEO.sphereLow, dark, headS * 0.034, headS * 0.034, headS * 0.012, -sx * headS * 0.006, -headS * 0.004, -headS * 0.132));
    eye.add(part(GEO.sphereLow, shine, headS * 0.014, headS * 0.014, headS * 0.008, -sx * headS * 0.03, headS * 0.025, -headS * 0.136));
    const upper = part(LID_UPPER, skin, headS * 0.162, headS * 0.162, headS * 0.132, 0, 0, 0);
    upper.rotation.x = -0.08;
    eye.add(upper);
    const lash = part(LASH, dark, headS * 0.166, headS * 0.166, headS * 0.136, 0, 0, 0);
    lash.rotation.x = -0.08;
    eye.add(lash);
    const lower = part(LID_LOWER, skin, headS * 0.158, headS * 0.158, headS * 0.128, 0, 0, 0);
    lower.rotation.x = 0.2;
    eye.add(lower);
  }
  if (look.facePaint) {
    const fp = mat(look.facePaint, { rough: 0.6 });
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 2; k++) {
        const st = part(GEO.rbox, fp, headS * 0.24, headS * 0.045, headS * 0.04, sx * headS * 0.47, -headS * (0.06 + k * 0.11), -headS * 0.825);
        st.rotation.y = sx * 0.5;
        st.rotation.z = sx * 0.15;
        head.add(st);
      }
    }
  }
  const browL = part(SHAPES.browL, hairM, headS * 0.3, headS * 0.05, headS * 0.05, -headS * 0.33, headS * 0.35, -headS * 0.855);
  const browR = part(SHAPES.browR, hairM, headS * 0.3, headS * 0.05, headS * 0.05, headS * 0.33, headS * 0.35, -headS * 0.855);
  head.add(browL, browR);
  // lips: a thinner upper lip and a fuller lower one in a natural tone taken from the skin
  // (or the character's lipstick); the dark mouth sits behind them and the lower lip drops
  // when the mouth opens
  const lipTone = look.lips ?? '#' + new THREE.Color(look.skin).lerp(new THREE.Color('#9b3b3b'), 0.4).multiplyScalar(0.82).getHexString();
  const lipM = cloth(lipTone, 'skin');
  head.add(part(GEO.sphere, lipM, headS * 0.17, headS * 0.034, headS * 0.042, 0, -headS * 0.405, -headS * 0.862));
  const lowerLip = joint(head, 0, -headS * 0.468, -headS * 0.855);
  lowerLip.add(part(GEO.sphere, lipM, headS * 0.155, headS * 0.044, headS * 0.048, 0, 0, 0));
  lowerLip.userData.baseY = lowerLip.position.y;
  lowerLip.userData.drop = headS * 0.09;
  const mouth = part(GEO.sphereLow, mat('#3b1210', { rough: 0.9 }), headS * 0.15, headS * 0.03, headS * 0.03, 0, -headS * 0.44, -headS * 0.835);
  mouth.userData.baseY = mouth.scale.y;
  head.add(mouth);
  if (look.mustache) head.add(part(GEO.rbox, hairM, headS * 0.55, headS * 0.1, headS * 0.08, 0, -headS * 0.28, -headS * 0.94));

  // hair
  const hair = joint(head, 0, 0, 0);
  switch (look.hairStyle) {
    case 'fade': {
      // short top, skin-fade sides, sideburns and a crisp line-up
      hair.add(part(GEO.sphere, hairM, headS * 1.02, headS * 0.55, headS * 1.0, 0, headS * 0.5, 0.01));
      const fadeM = mat(look.hair, { rough: 0.95, opacity: 0.45 });
      hair.add(part(GEO.sphere, fadeM, headS * 1.015, headS * 0.75, headS * 1.0, 0, headS * 0.22, 0.02));
      for (const sx of [-1, 1]) hair.add(part(GEO.rbox, hairM, headS * 0.06, headS * 0.32, headS * 0.16, sx * headS * 0.96, headS * 0.05, -headS * 0.18));
      hair.add(part(GEO.rbox, hairM, headS * 0.9, headS * 0.06, headS * 0.08, 0, headS * 0.72, -headS * 0.78));
      break;
    }
    case 'mohawk': {
      // shaved sides with a design line, tall twisted crest with bleached tips
      hair.add(part(GEO.sphere, mat(look.hair, { rough: 0.95, opacity: 0.5 }), headS * 1.015, headS * 0.62, headS * 1.0, 0, headS * 0.42, 0.02));
      hair.add(part(GEO.rbox, hairM, headS * 0.42, headS * 0.35, headS * 1.7, 0, headS * 0.85, 0.02));
      const tip = mat('#f2d14b', { rough: 0.7 });
      for (let i = 0; i < 6; i++) {
        const z = -headS * 0.75 + i * headS * 0.3;
        const tuft = part(GEO.cone, hairM, headS * 0.17, headS * 0.42, headS * 0.17, 0, headS * 1.15, z);
        tuft.rotation.x = 0.25;
        hair.add(tuft);
        hair.add(part(GEO.cone, tip, headS * 0.09, headS * 0.2, headS * 0.09, 0, headS * 1.42, z + headS * 0.06).rotateX(0.25));
      }
      for (const sx of [-1, 1]) {
        const line = part(GEO.rbox, mat('#3a2a20', { rough: 0.9 }), headS * 0.02, headS * 0.04, headS * 0.5, sx * headS * 0.99, headS * 0.42, headS * 0.05);
        line.rotation.x = 0.35;
        hair.add(line);
      }
      break;
    }
    case 'long':
      hair.add(part(GEO.sphere, hairM, headS * 1.1, headS * 0.75, headS * 1.08, 0, headS * 0.35, 0.03));
      hair.add(part(GEO.capsule, hairM, headS * 0.85, headS * 1.6, headS * 0.45, 0, -headS * 1.0, headS * 0.55));
      for (const sx of [-1, 1]) hair.add(part(GEO.capsule, hairM, headS * 0.3, headS * 1.2, headS * 0.3, sx * headS * 0.85, -headS * 0.6, 0.0));
      // layered locks and a side-swept fringe
      for (let i = 0; i < 7; i++) hair.add(part(GEO.capsule, hairM, headS * 0.17, headS * 1.3, headS * 0.12, -headS * 0.66 + i * headS * 0.22, -headS * 1.1 - (i % 2) * headS * 0.15, headS * 0.85));
      {
        const fringe = part(GEO.capsule, hairM, headS * 0.2, headS * 0.55, headS * 0.12, -headS * 0.35, headS * 0.62, -headS * 0.82);
        fringe.rotation.z = 1.1;
        hair.add(fringe);
      }
      break;
    case 'curly': {
      // tight coils: a dense shell of small curls instead of a few big balls
      hair.add(part(GEO.sphere, hairM, headS * 1.03, headS * 0.62, headS * 1.01, 0, headS * 0.48, 0.01));
      let seed = 31;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const curls: THREE.BufferGeometry[] = [];
      const m4 = new THREE.Matrix4();
      for (let i = 0; i < 110; i++) {
        const a = rnd() * Math.PI * 2;
        const up = 0.12 + rnd() * 0.88;
        const r = Math.sqrt(1 - up * up);
        const cz = Math.sin(a) * r;
        if (cz < -0.5 && up < 0.6) continue; // keep the forehead clear
        const k = headS * (0.075 + rnd() * 0.05);
        m4.compose(new THREE.Vector3(Math.cos(a) * r * headS * 1.06, headS * (0.36 + up * 0.68), cz * headS * 1.06), new THREE.Quaternion(), new THREE.Vector3(k, k, k));
        curls.push(GEO.sphereLow.clone().applyMatrix4(m4));
      }
      // one mesh for all the curls keeps it to a single draw call
      const merged = mergeGeometries(curls);
      curls.forEach((c) => c.dispose());
      if (merged) hair.add(part(merged, hairM, 1, 1, 1));
      break;
    }
    case 'bun':
      hair.add(part(GEO.sphere, hairM, headS * 1.05, headS * 0.7, headS * 1.04, 0, headS * 0.4, 0.03));
      hair.add(part(GEO.sphere, hairM, headS * 0.45, headS * 0.45, headS * 0.45, 0, headS * 0.95, headS * 0.55));
      {
        const tie = new THREE.Mesh(GEO.torus, mat(look.headband ?? '#e11d48', { rough: 0.5 }));
        tie.scale.setScalar(headS * 0.3);
        tie.position.set(0, headS * 0.78, headS * 0.42);
        tie.rotation.x = -0.9;
        hair.add(tie);
        // a few loose strands framing the face
        for (const sx of [-1, 1]) hair.add(part(GEO.capsule, hairM, headS * 0.05, headS * 0.25, headS * 0.05, sx * headS * 0.82, headS * 0.0, -headS * 0.45));
      }
      break;
    case 'braids': {
      // cornrows on top running back into long box braids with coloured beads
      hair.add(part(GEO.sphere, hairM, headS * 1.02, headS * 0.55, headS * 1.0, 0, headS * 0.5, 0.02));
      const groove = mat(look.skin, { rough: 0.8 });
      for (let i = 0; i < 5; i++) hair.add(part(GEO.rbox, groove, headS * 0.025, headS * 0.03, headS * 1.6, -headS * 0.4 + i * headS * 0.2, headS * 1.0 - Math.abs(i - 2) * headS * 0.07, headS * 0.05));
      const beads = ['#facc15', '#ef4444', '#22c55e', '#ffffff'];
      for (let i = 0; i < 8; i++) {
        const x = -headS * 0.62 + i * headS * 0.18;
        const br = part(GEO.capsule, hairM, headS * 0.075, headS * 1.0, headS * 0.075, x, -headS * 0.35, headS * 0.82);
        br.rotation.x = 0.12;
        hair.add(br);
        hair.add(part(GEO.sphereLow, mat(beads[i % beads.length], { rough: 0.3, metal: 0.2 }), headS * 0.1, headS * 0.12, headS * 0.1, x, -headS * 1.35, headS * 0.94));
      }
      break;
    }
    case 'ponytail': {
      hair.add(part(GEO.sphere, hairM, headS * 1.05, headS * 0.72, headS * 1.04, 0, headS * 0.35, 0.03));
      const tail = part(GEO.capsule, hairM, headS * 0.22, headS * 0.9, headS * 0.22, 0, headS * 0.15, headS * 1.25);
      tail.rotation.x = 0.55;
      hair.add(tail);
      hair.add(part(GEO.sphereLow, look.headband ? mat(look.headband) : hairM, headS * 0.2, headS * 0.2, headS * 0.2, 0, headS * 0.55, headS * 0.98));
      break;
    }
    case 'bald':
      break;
  }
  if (look.cap) {
    const capM = mat(look.cap, { rough: 0.6 });
    const cap = joint(head, 0, headS * 0.45, 0);
    cap.add(part(GEO.sphere, capM, headS * 1.06, headS * 0.62, headS * 1.06, 0, 0.0, 0));
    cap.add(part(GEO.sphereLow, capM, headS * 0.12, headS * 0.08, headS * 0.12, 0, headS * 0.6, 0)); // button
    cap.add(part(GEO.cyl, mat(shade(look.cap, 0.7), { rough: 0.6 }), headS * 1.07, headS * 0.08, headS * 1.07, 0, -headS * 0.02, 0)); // band
    const visor = part(GEO.cyl, capM, headS * 0.62, headS * 0.05, headS * 0.55, 0, -headS * 0.04, (look.capBackwards ? 1 : -1) * headS * 1.02);
    visor.rotation.x = (look.capBackwards ? -1 : 1) * 0.12;
    cap.add(visor);
    cap.rotation.y = look.capBackwards ? 0.25 : 0;
  }
  if (look.headband && !look.helmet && !look.hat) {
    head.add(part(GEO.cyl, cloth(look.headband, 'cotton'), headS * 1.04, headS * 0.2, headS * 1.02, 0, headS * 0.42, 0.01));
  }
  if (look.helmet) {
    const hm = mat(look.helmet, { rough: 0.25, metal: 0.2 });
    head.add(part(GEO.sphere, hm, headS * 1.18, headS * 1.05, headS * 1.18, 0, headS * 0.25, 0.02));
    head.add(part(GEO.rbox, mat('#222', { rough: 0.2 }), headS * 1.2, headS * 0.08, headS * 0.1, 0, headS * 0.62, -headS * 1.08));
    // flip-up smoked visor, centre stripe and the plate number on the back (Colombian rule)
    const visor = part(GEO.sphere, mat('#1e293b', { rough: 0.05, metal: 0.5, opacity: 0.55 }), headS * 1.0, headS * 0.45, headS * 0.5, 0, headS * 0.55, -headS * 0.85);
    visor.rotation.x = -0.6;
    head.add(visor);
    head.add(part(GEO.rbox, mat(shade(look.helmet, 0.6), { rough: 0.3 }), headS * 0.2, headS * 0.04, headS * 2.2, 0, headS * 1.29, 0.02).rotateX(0));
    const hp = printMat('NEA13C', '#111111', false);
    if (hp) {
      const back = new THREE.Mesh(GEO.plane, hp);
      back.scale.set(headS * 1.1, headS * 0.55, 1);
      back.position.set(0, headS * 0.35, headS * 1.2);
      head.add(back);
    }
  }
  if (look.hat === 'aguadeno') {
    const straw = mat('#f1e2b4', { rough: 0.9 });
    head.add(part(GEO.cyl, straw, headS * 1.9, headS * 0.08, headS * 1.9, 0, headS * 0.55, 0));
    head.add(part(GEO.cyl, straw, headS * 0.95, headS * 0.7, headS * 0.95, 0, headS * 0.9, 0));
    head.add(part(GEO.cyl, dark, headS * 0.97, headS * 0.16, headS * 0.97, 0, headS * 0.66, 0));
  }
  if (look.headphones) {
    const hp = mat(look.headphones, { rough: 0.3 });
    // slim headband arching over the top from ear to ear, padded ear cups
    const band = new THREE.Mesh(HEADBAND_ARC, hp);
    band.scale.set(headS * 1.12, headS * 1.12, headS * 1.12);
    band.position.set(0, headS * 0.08, headS * 0.05);
    head.add(band);
    for (const sx of [-1, 1]) {
      head.add(part(GEO.cyl, hp, headS * 0.3, headS * 0.14, headS * 0.34, sx * headS * 1.04, 0, headS * 0.03).rotateZ(Math.PI / 2));
      head.add(part(GEO.cyl, mat('#1f2937', { rough: 0.9 }), headS * 0.26, headS * 0.06, headS * 0.3, sx * headS * 0.97, 0, headS * 0.03).rotateZ(Math.PI / 2));
    }
  }
  if (look.glasses) {
    const gm = mat(look.glasses, { rough: 0.1, metal: 0.4 });
    const big = look.bigGlasses ? 1.45 : 1;
    for (const sx of [-1, 1]) {
      const lens = part(GEO.cyl, gm, headS * 0.24 * big, headS * 0.04, headS * 0.17 * big, sx * headS * 0.37, headS * 0.18, -headS * 1.02);
      lens.rotation.x = Math.PI / 2;
      head.add(lens);
      const rim = new THREE.Mesh(GEO.torus, gold);
      rim.scale.set(headS * 0.24 * big, headS * 0.17 * big, headS * 0.08);
      rim.position.set(sx * headS * 0.37, headS * 0.18, -headS * 1.03);
      head.add(rim);
      head.add(part(GEO.rbox, gold, headS * 0.03, headS * 0.03, headS * 0.9, sx * headS * 0.62, headS * 0.22, -headS * 0.55)); // temple arm
    }
    head.add(part(GEO.rbox, gold, headS * 0.25, headS * 0.04, headS * 0.04, 0, headS * 0.25, -headS * 1.03));
  }
  if (look.earrings) {
    for (const sx of [-1, 1]) {
      const ring = new THREE.Mesh(GEO.torus, gold);
      ring.scale.setScalar(headS * 0.22);
      ring.position.set(sx * headS * 1.02, -headS * 0.42, 0);
      ring.rotation.y = Math.PI / 2;
      head.add(ring);
    }
  }

  // arms
  const sleeve = jacket ?? shirt;
  // shoulders sit just inside the torso edge so the arm grows out of it instead of hanging beside it
  const shoulderL = joint(torso, -0.248 * belly, 0.39, 0.005);
  const shoulderR = joint(torso, 0.248 * belly, 0.39, 0.005);
  const elbowL = joint(shoulderL, 0, -0.3, 0);
  const elbowR = joint(shoulderR, 0, -0.3, 0);
  for (const [sh, el] of [
    [shoulderL, elbowL],
    [shoulderR, elbowR],
  ] as const) {
    // upper arm and forearm overlap at the elbow, and the forearm reaches the wrist
    sh.add(part(organicLimb(0.062, 0.28, 'upperArm', look.jacket ? 0.45 : 1, look.jacket ? 0.04 : 0), look.jacket ? sleeve : skin, 1, 1, 1, 0, -0.16, 0));
    if (!look.jacket && !look.ruana) {
      // short t-shirt sleeve with a hem
      // short sleeve that hugs the arm and opens slightly at the hem, not a puffed ball
      sh.add(part(organicLimb(0.07, 0.13, 'plain', 0, 0.012, 0.95), sleeve, 1, 1, 1, 0, -0.07, 0));
      sh.add(part(GEO.cyl, cloth(shade(look.shirt, 0.82), 'cotton'), 0.071, 0.016, 0.068, 0, -0.16, 0));
    }
    // elbow joint: hides the seam between upper arm and forearm when the arm bends
    el.add(part(GEO.sphere, look.jacket ? sleeve : skin, 0.045, 0.048, 0.045, 0, 0.0, 0));
    el.add(part(organicLimb(0.054, 0.24, 'foreArm', look.jacket ? 0.45 : 1, look.jacket ? 0.045 : 0), look.jacket ? sleeve : skin, 1, 1, 1, 0, -0.12, 0));
    if (look.jacket) el.add(part(GEO.cyl, cloth(shade(look.jacket, 0.7), 'synthetic'), 0.055, 0.05, 0.055, 0, -0.24, 0));
    // hand: padded palm, four slightly curled fingers of different lengths and a thumb
    // hand at real size (about as long as the face): a flatter palm, a wrist that blends into
    // the forearm, fingers in two joints curling a little more at the tips, and a thumb
    el.add(part(GEO.sphere, skin, 0.034, 0.03, 0.022, 0, -0.27, 0)); // wrist
    el.add(part(GEO.sphere, skin, 0.045, 0.056, 0.021, 0, -0.315, 0));
    const lengths = [0.04, 0.047, 0.045, 0.036];
    lengths.forEach((fl, i) => {
      const x = -0.03 + i * 0.02;
      const f = joint(el, x, -0.36, 0.002);
      f.rotation.x = 0.3;
      f.rotation.z = (i - 1.5) * -0.05;
      const a = fl * 0.55;
      f.add(part(organicLimb(0.0105, a, 'plain', 0, 0, 0.85), skin, 1, 1, 1, 0, -a / 2 - 0.004, 0));
      const tip = joint(f, 0, -a - 0.004, 0);
      tip.rotation.x = 0.45;
      const b = fl - a;
      tip.add(part(organicLimb(0.009, b, 'plain', 0, 0, 0.85), skin, 1, 1, 1, 0, -b / 2, 0));
      if (look.nails) tip.add(part(GEO.sphereLow, mat(look.nails, { rough: 0.2 }), 0.008, 0.011, 0.004, 0, -b + 0.002, -0.007));
    });
    const thumb = joint(el, 0.04, -0.3, -0.014);
    thumb.rotation.set(0.5, 0, 0.5);
    thumb.add(part(organicLimb(0.012, 0.036, 'plain', 0, 0, 0.85), skin, 1, 1, 1, 0, -0.024, 0));
  }
  if (look.watch) {
    elbowL.add(part(GEO.cyl, mat('#111111', { rough: 0.6 }), 0.05, 0.03, 0.05, 0, -0.25, 0));
    const face = part(GEO.rbox, mat(look.watch, { rough: 0.2, emissive: look.watch, emissiveIntensity: 0.5 }), 0.035, 0.035, 0.012, 0, -0.25, -0.05);
    elbowL.add(face);
  }
  if (look.bling) {
    for (const el of [elbowL, elbowR]) el.add(part(GEO.cyl, gold, 0.05, 0.02, 0.05, 0, -0.33, 0));
  }
  if (look.tray) {
    // wicker basket of fresh empanadas with a checked cloth
    const basket = joint(elbowL, 0, -0.36, -0.12);
    basket.add(part(GEO.cyl, mat('#b7864b', { rough: 1 }), 0.16, 0.08, 0.12, 0, 0, 0));
    basket.add(part(GEO.cyl, mat('#8a5f2f', { rough: 1 }), 0.165, 0.02, 0.125, 0, 0.04, 0));
    const handle = new THREE.Mesh(GEO.torus, mat('#8a5f2f', { rough: 1 }));
    handle.scale.set(0.15, 0.14, 0.1);
    handle.position.y = 0.04;
    handle.castShadow = true;
    basket.add(handle);
    basket.add(part(GEO.rbox, mat('#ef4444', { rough: 0.8 }), 0.22, 0.01, 0.16, 0.02, 0.045, 0.02).rotateY(0.3));
    const crust = mat('#e0a04a', { rough: 0.7 });
    for (let i = 0; i < 5; i++) {
      const e = part(GEO.sphere, crust, 0.055, 0.03, 0.035, -0.08 + i * 0.04, 0.07, -0.02 + (i % 2) * 0.05);
      e.rotation.y = i * 0.7;
      basket.add(e);
    }
  }
  if (look.umbrella) {
    // closed umbrella hanging by its hook from the forearm
    const u = joint(elbowL, -0.07, -0.16, 0);
    const hook = new THREE.Mesh(GEO.torus, mat('#5a3416', { rough: 0.5 }));
    hook.scale.set(0.045, 0.045, 0.05);
    hook.castShadow = true;
    u.add(hook);
    u.add(part(GEO.cyl, mat('#71717a', { metal: 0.8, rough: 0.3 }), 0.008, 0.2, 0.008, 0.045, -0.1, 0));
    u.add(part(GEO.cone, mat(look.umbrella, { rough: 0.6 }), 0.035, 0.5, 0.035, 0.045, -0.42, 0).rotateX(Math.PI));
    u.add(part(GEO.cyl, mat(look.umbrella, { rough: 0.6 }), 0.012, 0.03, 0.012, 0.045, -0.32, 0));
  }
  let bag: THREE.Group | undefined;
  if (look.bag) {
    bag = joint(shoulderR, 0.06, -0.05, 0);
    bag.add(part(GEO.rbox, mat(look.bag, { rough: 0.35, metal: 0.3 }), 0.08, 0.2, 0.26, 0.06, -0.42, 0));
    bag.add(part(GEO.rbox, gold, 0.01, 0.36, 0.01, 0.03, -0.2, 0));
  }

  // legs
  const hipL = joint(hips, -0.11, -0.05, 0);
  const hipR = joint(hips, 0.11, -0.05, 0);
  const kneeL = joint(hipL, 0, -0.42, 0);
  const kneeR = joint(hipR, 0, -0.42, 0);
  for (const [hp, kn] of [
    [hipL, kneeL],
    [hipR, kneeR],
  ] as const) {
    // baggy pants
    // under shorts or a skirt the thigh is bare skin, at a real leg's width
    const bareThigh = look.skirt || look.shorts;
    const thigh = bareThigh ? 0.074 : look.leggings ? 0.08 : 0.1;
    // thigh and shin both reach into the knee so the leg reads as one continuous piece
    hp.add(part(organicLimb(thigh, 0.4, 'thigh', bareThigh ? 1 : look.leggings ? 0.8 : 0.35, 0, 0.94), bareThigh ? skin : pants, 1, 1, 1, 0, -0.23, 0));
    if (look.shorts) {
      // shorts leg ending just above the knee with a slim folded hem
      hp.add(part(organicLimb(0.1, 0.2, 'plain', 0, 0.015, 0.94), pants, 1, 1, 1, 0, -0.11, 0));
      hp.add(part(GEO.cyl, cloth(shade(look.pants, 0.8), 'cotton'), 0.083, 0.018, 0.079, 0, -0.21, 0));
    }
    // a rounded kneecap bridges thigh and shin so bending never opens a gap
    if (bareThigh) kn.add(part(GEO.sphere, skin, 0.054, 0.062, 0.056, 0, 0.0, -0.003));
    const shin = look.shorts || look.skirt ? 0.065 : look.leggings ? 0.07 : 0.092;
    const bare = look.shorts || look.skirt;
    kn.add(part(organicLimb(shin, 0.33, 'shin', bare ? 1 : look.leggings ? 0.8 : 0.3, bare || look.leggings ? 0 : 0.035, 0.94), bare ? skin : pants, 1, 1, 1, 0, -0.155, 0));
    if (!look.shorts && !look.skirt && !look.leggings) {
      // baggy jean hem stacked on the sneaker
      kn.add(part(GEO.cyl, pants, 0.1, 0.06, 0.1, 0, -0.34, 0));
    } else {
      kn.add(part(GEO.cyl, mat('#fafafa', { rough: 0.8 }), 0.06, 0.06, 0.06, 0, -0.35, 0)); // socks
    }
    if (look.alpargatas) alpargata(kn, cloth(look.shoes, 'cotton'), -0.42, -0.05);
    else sneaker(kn, shoes, shoeAccent, -0.42, -0.05);
  }
  if (look.skirt) hips.add(part(GEO.cone, mat(look.skirt), 0.3, 0.42, 0.26, 0, -0.18, 0).rotateX(0));

  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true;
  });

  return { root, body, hips, torso, neck, head, shoulderL, shoulderR, elbowL, elbowR, hipL, hipR, kneeL, kneeR, hair, bag, mouth, lowerLip, browL, browR };
}
