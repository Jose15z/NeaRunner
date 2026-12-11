import * as THREE from 'three';
import { GEO, mat } from '../world/assets';
import { fabricSet, patternTexture, type FabricKind } from '../world/textures';
import type { CharacterLook } from '../data/characters';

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
/** Character material with a fabric/skin/hair detail texture tinted by `color`. */
function cloth(color: string, kind: FabricKind) {
  const key = color + kind;
  let m = clothCache.get(key);
  if (!m) {
    const set = fabricSet(kind);
    m = new THREE.MeshStandardMaterial({
      color,
      map: set?.map ?? null,
      normalMap: set?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: set?.roughnessMap ?? null,
      roughness: set ? 1 : 0.8,
    });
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
  const white = mat('#ffffff', { rough: 0.3 });

  const H = look.height ?? 1;
  const belly = look.belly ?? 1;
  const headS = (look.headScale ?? 1.1) * 0.24;

  const root = new THREE.Group();
  const body = joint(root, 0, 0, 0);
  body.scale.setScalar(H);
  const hips = joint(body, 0, 0.92, 0);

  // pelvis
  hips.add(part(GEO.box, look.skirt ? mat(look.skirt) : pants, 0.36, 0.2, 0.24, 0, 0, 0));

  const torso = joint(hips, 0, 0.08, 0);
  // chest / belly
  const chestMat = jacket ?? shirt;
  torso.add(part(GEO.capsule, chestMat, 0.2 * belly, 0.16, 0.15 * belly, 0, 0.26, 0.0));
  if (jacket) {
    // open jacket shows the shirt in front
    torso.add(part(GEO.box, shirt, 0.16, 0.38, 0.05, 0, 0.27, -0.14 * belly));
    if (stripe) {
      torso.add(part(GEO.box, stripe, 0.03, 0.42, 0.31 * belly, 0.2 * belly, 0.27, 0));
      torso.add(part(GEO.box, stripe, 0.03, 0.42, 0.31 * belly, -0.2 * belly, 0.27, 0));
    }
  }
  if (look.apron) torso.add(part(GEO.box, mat(look.apron), 0.3, 0.5, 0.03, 0, 0.12, -0.16 * belly));
  if (look.chain) {
    const chain = new THREE.Mesh(GEO.torus, gold);
    chain.scale.set(0.13, 0.15, 0.13);
    chain.rotation.x = Math.PI / 2.4;
    chain.position.set(0, 0.42, -0.08);
    torso.add(chain);
    torso.add(part(GEO.sphereLow, gold, 0.045, 0.055, 0.02, 0, 0.3, -0.16 * belly));
  }

  if (look.ruana) {
    // paisa poncho: a wide flattened cone over the shoulders with a contrasting border
    const wool = cloth(look.ruana, 'cotton');
    // a square wool blanket draped over the shoulders, covering the arms, with fringe
    torso.add(part(GEO.box, wool, 0.68 * belly, 0.56, 0.38 * belly, 0, 0.19, 0));
    torso.add(part(GEO.sphere, wool, 0.34 * belly, 0.1, 0.19 * belly, 0, 0.47, 0));
    torso.add(part(GEO.box, cloth('#1c1917', 'cotton'), 0.69 * belly, 0.05, 0.385 * belly, 0, -0.07, 0));
    torso.add(part(GEO.box, cloth('#f5f5f4', 'cotton'), 0.685 * belly, 0.03, 0.383 * belly, 0, 0.02, 0));
    for (let i = 0; i < 12; i++) torso.add(part(GEO.box, wool, 0.02, 0.08, 0.02, -0.32 * belly + i * 0.058 * belly, -0.13, -0.19 * belly));
  }
  if (look.carriel) {
    const leather = cloth('#6b3f1d', 'leather');
    const cx = (look.ruana ? 0.38 : 0.3) * belly;
    torso.add(part(GEO.box, leather, 0.07, 0.2, 0.22, cx, -0.05, -0.02));
    torso.add(part(GEO.box, cloth('#3b2412', 'leather'), 0.075, 0.07, 0.23, cx, 0.03, -0.02));
    const strap = part(GEO.box, leather, 0.025, 0.62, 0.03, 0.05, 0.3, -(look.ruana ? 0.2 : 0.16) * belly);
    strap.rotation.z = 0.75;
    torso.add(strap);
  }
  if (look.backpack) {
    const pack = cloth(look.backpack, 'synthetic');
    torso.add(part(GEO.box, pack, 0.34 * belly, 0.42, 0.16, 0, 0.26, 0.2 * belly));
    torso.add(part(GEO.box, pack, 0.26 * belly, 0.18, 0.06, 0, 0.16, 0.29 * belly));
    for (const sx of [-1, 1]) torso.add(part(GEO.box, cloth('#111111', 'synthetic'), 0.04, 0.42, 0.04, sx * 0.12 * belly, 0.3, -0.15 * belly));
  }
  if (look.silleta) {
    // wooden back frame loaded with a dome of flowers (Feria de las Flores)
    const wood = cloth('#8b5a2b', 'leather');
    const back = 0.24 * belly;
    torso.add(part(GEO.box, wood, 0.62, 0.8, 0.05, 0, 0.32, back));
    for (const sx of [-1, 1]) torso.add(part(GEO.box, wood, 0.05, 0.95, 0.05, sx * 0.3, 0.3, back + 0.03));
    torso.add(part(GEO.box, wood, 0.62, 0.05, 0.3, 0, -0.06, back + 0.15));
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
    const ring = new THREE.Mesh(GEO.torus, sc);
    ring.scale.set(0.15, 0.15, 0.28);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.48, 0);
    torso.add(ring);
    torso.add(part(GEO.box, sc, 0.08, 0.3, 0.03, 0.06, 0.32, -0.17 * belly));
  }
  const neck = joint(torso, 0, 0.5, 0);
  neck.add(part(GEO.cyl, skin, 0.06, 0.1, 0.06, 0, 0.03, 0));
  const head = joint(neck, 0, 0.1 + headS * 0.85, 0);
  head.add(part(GEO.sphere, skin, headS, headS * 1.05, headS * 0.98, 0, 0, 0));
  // ears
  head.add(part(GEO.sphereLow, skin, headS * 0.18, headS * 0.28, headS * 0.12, headS * 0.98, 0, 0));
  head.add(part(GEO.sphereLow, skin, headS * 0.18, headS * 0.28, headS * 0.12, -headS * 0.98, 0, 0));
  // nose
  head.add(part(GEO.sphereLow, skin, headS * 0.16, headS * 0.18, headS * 0.2, 0, -headS * 0.08, -headS * 0.98));
  // eyes
  for (const sx of [-1, 1]) {
    head.add(part(GEO.sphereLow, white, headS * 0.17, headS * 0.2, headS * 0.08, sx * headS * 0.36, headS * 0.18, -headS * 0.9));
    head.add(part(GEO.sphereLow, dark, headS * 0.09, headS * 0.11, headS * 0.06, sx * headS * 0.36, headS * 0.17, -headS * 0.96));
  }
  const browL = part(GEO.box, hairM, headS * 0.34, headS * 0.07, headS * 0.06, -headS * 0.36, headS * 0.42, -headS * 0.9);
  const browR = part(GEO.box, hairM, headS * 0.34, headS * 0.07, headS * 0.06, headS * 0.36, headS * 0.42, -headS * 0.9);
  head.add(browL, browR);
  const mouth = part(GEO.box, mat(look.lips ?? '#6b2a1f'), headS * 0.42, headS * 0.08, headS * 0.05, 0, -headS * 0.42, -headS * 0.88);
  mouth.userData.baseY = mouth.scale.y;
  head.add(mouth);
  if (look.mustache) head.add(part(GEO.box, hairM, headS * 0.55, headS * 0.1, headS * 0.08, 0, -headS * 0.28, -headS * 0.94));

  // hair
  const hair = joint(head, 0, 0, 0);
  switch (look.hairStyle) {
    case 'fade':
      hair.add(part(GEO.sphere, hairM, headS * 1.03, headS * 0.6, headS * 1.0, 0, headS * 0.45, 0.01));
      break;
    case 'mohawk':
      hair.add(part(GEO.sphere, hairM, headS * 1.02, headS * 0.45, headS * 1.0, 0, headS * 0.55, 0.02));
      for (let i = 0; i < 5; i++) hair.add(part(GEO.cone, mat('#e6c229', { rough: 0.8 }), headS * 0.16, headS * 0.55, headS * 0.16, 0, headS * 1.05, -headS * 0.6 + i * headS * 0.3));
      break;
    case 'long':
      hair.add(part(GEO.sphere, hairM, headS * 1.1, headS * 0.75, headS * 1.08, 0, headS * 0.35, 0.03));
      hair.add(part(GEO.capsule, hairM, headS * 0.85, headS * 1.6, headS * 0.45, 0, -headS * 1.0, headS * 0.55));
      for (const sx of [-1, 1]) hair.add(part(GEO.capsule, hairM, headS * 0.3, headS * 1.2, headS * 0.3, sx * headS * 0.85, -headS * 0.6, 0.0));
      break;
    case 'curly':
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * Math.PI * 2;
        hair.add(part(GEO.sphereLow, hairM, headS * 0.38, headS * 0.38, headS * 0.38, Math.cos(a) * headS * 0.75, headS * 0.62, Math.sin(a) * headS * 0.75));
      }
      hair.add(part(GEO.sphere, hairM, headS * 0.9, headS * 0.5, headS * 0.9, 0, headS * 0.75, 0));
      break;
    case 'bun':
      hair.add(part(GEO.sphere, hairM, headS * 1.05, headS * 0.7, headS * 1.04, 0, headS * 0.4, 0.03));
      hair.add(part(GEO.sphere, hairM, headS * 0.45, headS * 0.45, headS * 0.45, 0, headS * 0.95, headS * 0.55));
      break;
    case 'braids':
      hair.add(part(GEO.sphere, hairM, headS * 1.03, headS * 0.55, headS * 1.0, 0, headS * 0.5, 0.02));
      for (let i = 0; i < 6; i++) hair.add(part(GEO.capsule, hairM, headS * 0.08, headS * 0.8, headS * 0.08, -headS * 0.5 + i * headS * 0.2, -headS * 0.2, headS * 0.8));
      break;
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
    const visor = part(GEO.box, capM, headS * 1.0, headS * 0.06, headS * 0.9, 0, -headS * 0.05, (look.capBackwards ? 1 : -1) * headS * 1.15);
    cap.add(visor);
    cap.rotation.y = look.capBackwards ? 0.25 : 0;
  }
  if (look.headband && !look.helmet && !look.hat) {
    head.add(part(GEO.cyl, cloth(look.headband, 'cotton'), headS * 1.04, headS * 0.2, headS * 1.02, 0, headS * 0.42, 0.01));
  }
  if (look.helmet) {
    const hm = mat(look.helmet, { rough: 0.25, metal: 0.2 });
    head.add(part(GEO.sphere, hm, headS * 1.18, headS * 1.05, headS * 1.18, 0, headS * 0.25, 0.02));
    head.add(part(GEO.box, mat('#222', { rough: 0.2 }), headS * 1.2, headS * 0.08, headS * 0.1, 0, headS * 0.62, -headS * 1.08));
  }
  if (look.hat === 'aguadeno') {
    const straw = mat('#f1e2b4', { rough: 0.9 });
    head.add(part(GEO.cyl, straw, headS * 1.9, headS * 0.08, headS * 1.9, 0, headS * 0.55, 0));
    head.add(part(GEO.cyl, straw, headS * 0.95, headS * 0.7, headS * 0.95, 0, headS * 0.9, 0));
    head.add(part(GEO.cyl, dark, headS * 0.97, headS * 0.16, headS * 0.97, 0, headS * 0.66, 0));
  }
  if (look.headphones) {
    const hp = mat(look.headphones, { rough: 0.3 });
    const band = new THREE.Mesh(GEO.torus, hp);
    band.scale.set(headS * 1.05, headS * 1.05, headS * 0.6);
    band.position.set(0, headS * 0.1, 0);
    head.add(band);
    for (const sx of [-1, 1]) head.add(part(GEO.cyl, hp, headS * 0.32, headS * 0.2, headS * 0.32, sx * headS * 1.02, 0, 0).rotateZ(Math.PI / 2));
  }
  if (look.glasses) {
    const gm = mat(look.glasses, { rough: 0.1, metal: 0.4 });
    const big = look.bigGlasses ? 1.45 : 1;
    for (const sx of [-1, 1]) head.add(part(GEO.box, gm, headS * 0.44 * big, headS * 0.28 * big, headS * 0.06, sx * headS * 0.37, headS * 0.18, -headS * 1.0));
    head.add(part(GEO.box, gold, headS * 0.25, headS * 0.04, headS * 0.04, 0, headS * 0.25, -headS * 1.0));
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
  const shoulderL = joint(torso, -0.27 * belly, 0.42, 0);
  const shoulderR = joint(torso, 0.27 * belly, 0.42, 0);
  const elbowL = joint(shoulderL, 0, -0.3, 0);
  const elbowR = joint(shoulderR, 0, -0.3, 0);
  for (const [sh, el] of [
    [shoulderL, elbowL],
    [shoulderR, elbowR],
  ] as const) {
    sh.add(part(GEO.capsule, sleeve, 0.075, 0.18, 0.075, 0, -0.14, 0));
    el.add(part(GEO.capsule, look.jacket ? sleeve : skin, 0.065, 0.16, 0.065, 0, -0.12, 0));
    el.add(part(GEO.sphereLow, skin, 0.07, 0.08, 0.07, 0, -0.29, 0));
    if (look.nails) {
      for (let i = 0; i < 3; i++) el.add(part(GEO.cone, mat(look.nails, { rough: 0.2 }), 0.012, 0.06, 0.012, -0.03 + i * 0.03, -0.37, -0.02).rotateX(Math.PI));
    }
  }
  let bag: THREE.Group | undefined;
  if (look.bag) {
    bag = joint(shoulderR, 0.06, -0.05, 0);
    bag.add(part(GEO.box, mat(look.bag, { rough: 0.35, metal: 0.3 }), 0.08, 0.2, 0.26, 0.06, -0.42, 0));
    bag.add(part(GEO.box, gold, 0.01, 0.36, 0.01, 0.03, -0.2, 0));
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
    const thigh = look.skirt ? 0.07 : look.leggings ? 0.08 : 0.1;
    hp.add(part(GEO.capsule, look.skirt ? skin : pants, thigh, 0.24, thigh, 0, -0.2, 0));
    if (look.shorts) hp.add(part(GEO.capsule, pants, 0.11, 0.12, 0.11, 0, -0.12, 0));
    const shin = look.shorts || look.skirt ? 0.065 : look.leggings ? 0.07 : 0.095;
    kn.add(part(GEO.capsule, look.shorts || look.skirt ? skin : pants, shin, 0.24, shin, 0, -0.2, 0));
    // chunky sneakers
    kn.add(part(GEO.box, shoes, 0.15, 0.11, 0.3, 0, -0.43, -0.06));
    kn.add(part(GEO.box, shoeAccent, 0.155, 0.04, 0.31, 0, -0.47, -0.06));
  }
  if (look.skirt) hips.add(part(GEO.cone, mat(look.skirt), 0.3, 0.42, 0.26, 0, -0.18, 0).rotateX(0));

  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true;
  });

  return { root, body, hips, torso, neck, head, shoulderL, shoulderR, elbowL, elbowR, hipL, hipR, kneeL, kneeR, hair, bag, mouth, browL, browR };
}
