import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Random } from '../core/Random';
import { brushedMetal, plastic, rubber } from '../world/vehicleMaterials';

/** Things that live on the street: bins, rubbish bags, cardboard, fruit carts, stalls, parasols and plastic chairs. */

function once<T>(make: () => T) {
  let v: T | undefined;
  return () => (v ??= make());
}

function painted(w: number, h: number, rough: number, draw: (g: CanvasRenderingContext2D, rng: Random) => void, o: THREE.MeshStandardMaterialParameters = {}) {
  if (typeof document === 'undefined') return new THREE.MeshStandardMaterial({ roughness: rough });
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, new Random(w * 31 + h));
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map, roughness: rough, ...o });
}

function put(g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], x: number, y: number, z: number, s: [number, number, number] = [1, 1, 1], r: [number, number, number] = [0, 0, 0]) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.scale.set(...s);
  o.rotation.set(...r);
  o.castShadow = o.receiveShadow = true;
  g.add(o);
  return o;
}

const CYL = new THREE.CylinderGeometry(1, 1, 1, 20);
const BOX = new THREE.BoxGeometry(1, 1, 1);

// ── bins and rubbish ─────────────────────────────────────────────────────────

const binBody = once(() => {
  const g = new RoundedBoxGeometry(0.58, 0.9, 0.66, 3, 0.05);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 0.8 + (p.getY(i) / 0.9 + 0.5) * 0.2; // narrower at the bottom
    p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
});
const binLid = once(() => {
  const g = new RoundedBoxGeometry(0.62, 0.09, 0.74, 3, 0.04);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + (1 - (p.getX(i) / 0.31) ** 2) * 0.03 + p.getZ(i) * -0.05);
  g.computeVertexNormals();
  return g;
});
const bagGeo = once(() => {
  const g = new THREE.SphereGeometry(1, 30, 22);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const a = Math.atan2(v.z, v.x);
    const fold = Math.sin(a * 9 + v.y * 3) * 0.05 * (0.4 + Math.max(0, v.y)) + Math.sin(a * 4 + v.y * 7) * 0.05 + Math.sin(v.x * 9 + v.z * 7) * 0.02;
    const neck = v.y > 0.72 ? 1 - (v.y - 0.72) * 2.6 : 1;
    const r = 1 + fold;
    p.setXYZ(i, v.x * r * neck, Math.max(-0.62, v.y > 0.72 ? v.y + (v.y - 0.72) * 1.3 : v.y * r), v.z * r * neck);
  }
  g.computeVertexNormals();
  return g;
});

export function bins(v: number) {
  const g = new THREE.Group();
  // the colours of the recycling code: green organic, white recyclable, black the rest
  const colours = [['#1d6b3a', '#d9dcd8'], ['#23272b', '#1d6b3a'], ['#d9dcd8', '#23272b']][v % 3];
  colours.forEach((c, i) => {
    const b = new THREE.Group();
    b.position.set(i ? 0.38 : -0.38, 0, i ? 0.05 : -0.04);
    b.rotation.y = i ? -0.16 : 0.08;
    const m = plastic(c, 0.6);
    put(b, binBody(), m, 0, 0.5, 0);
    put(b, binLid(), m, 0, 0.97, 0);
    put(b, BOX, m, 0, 0.9, 0.36, [0.5, 0.05, 0.05]);
    put(b, BOX, m, 0, 0.62, -0.3, [0.4, 0.02, 0.03]);
    for (const sx of [-1, 1]) put(b, CYL, rubber(), sx * 0.22, 0.1, 0.27, [0.1, 0.06, 0.1], [0, 0, Math.PI / 2]);
    g.add(b);
  });
  const bag = once(() => new THREE.MeshPhysicalMaterial({ color: '#15171a', roughness: 0.32, clearcoat: 0.4, clearcoatRoughness: 0.3 }))();
  put(g, bagGeo(), bag, 0.05, 0.2, -0.52, [0.3, 0.32, 0.27], [0, v, 0]);
  if (v % 2) put(g, bagGeo(), bag, -0.5, 0.16, -0.5, [0.24, 0.26, 0.22], [0, v * 2, 0]);
  return g;
}

// ── cardboard ────────────────────────────────────────────────────────────────

const cardboard = once(() =>
  painted(256, 256, 0.92, (g, rng) => {
    g.fillStyle = '#b48a5c';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 128; i++) {
      g.fillStyle = `rgba(80,50,20,${rng.range(0.02, 0.09)})`;
      g.fillRect(0, i * 2, 256, 1);
    }
    g.fillStyle = 'rgba(214,190,150,0.85)';
    g.fillRect(108, 0, 40, 256);
    g.strokeStyle = 'rgba(50,30,10,0.55)';
    g.lineWidth = 2;
    g.strokeRect(2, 2, 252, 252);
    g.fillStyle = 'rgba(60,30,15,0.8)';
    g.font = '900 30px Arial, sans-serif';
    g.save();
    g.translate(24, 210);
    g.fillText('FRÁGIL', 0, 0);
    g.restore();
    g.fillText('↑↑', 190, 60);
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(60,40,20,${rng.range(0.03, 0.12)})`;
      g.fillRect(rng.range(0, 256), rng.range(0, 256), rng.range(2, 22), rng.range(1, 5));
    }
  }),
);

export function boxes(v: number) {
  const g = new THREE.Group();
  const m = cardboard();
  put(g, BOX, m, -0.4, 0.26, 0, [0.74, 0.52, 0.72], [0, 0.07, 0]);
  put(g, BOX, m, 0.38, 0.23, 0.04, [0.68, 0.46, 0.7], [0, -0.12, 0]);
  const t = put(g, BOX, m, -0.08, 0.71, 0, [0.62, 0.4, 0.58], [0, 0.35 + v * 0.1, 0]);
  // open flaps of the box on top
  for (const s of [-1, 1]) put(t, BOX, m, s * 0.62, 0.53, 0, [0.42, 0.02, 0.98], [0, 0, s * -0.5]);
  return g;
}

// ── fruit cart ───────────────────────────────────────────────────────────────

const planks = once(() =>
  painted(256, 256, 0.85, (g, rng) => {
    for (let i = 0; i < 4; i++) {
      const t = rng.range(0.85, 1.1);
      g.fillStyle = `rgb(${140 * t},${98 * t},${60 * t})`;
      g.fillRect(0, i * 64, 256, 64);
      for (let k = 0; k < 26; k++) {
        g.fillStyle = `rgba(50,28,12,${rng.range(0.05, 0.22)})`;
        g.fillRect(rng.range(-40, 200), i * 64 + rng.range(0, 62), rng.range(40, 240), 1.3);
      }
      g.fillStyle = 'rgba(20,10,5,0.75)';
      g.fillRect(0, i * 64 + 61, 256, 3);
      for (const x of [14, 242]) {
        g.beginPath();
        g.arc(x, i * 64 + 32, 3, 0, 7);
        g.fill();
      }
    }
  }),
);

const FRUIT: [string, [number, number, number]][] = [
  ['#e2a32b', [0.075, 0.062, 0.062]], // mango
  ['#c23a2a', [0.06, 0.056, 0.06]], // apple
  ['#4e6b2c', [0.062, 0.062, 0.085]], // avocado
  ['#e07b24', [0.06, 0.058, 0.06]], // orange
  ['#7d2f4c', [0.045, 0.045, 0.045]], // plum
];
/** A heap of fruit in rows of different kinds, merged into one vertex-coloured mesh. */
const fruitHeap = once(() => {
  const rng = new Random(8);
  const parts: THREE.BufferGeometry[] = [];
  const base = new THREE.SphereGeometry(1, 10, 8);
  const col = new THREE.Color();
  FRUIT.forEach(([c, s], k) => {
    for (let i = 0; i < 26; i++) {
      const layer = Math.floor(i / 12);
      const f = base.clone();
      f.scale(...s);
      f.rotateY(rng.range(0, 6));
      f.translate(-0.52 + k * 0.26 + ((i % 3) - 1) * 0.075 * (1 - layer * 0.25), 0.05 + layer * 0.075 + rng.range(0, 0.015), (Math.floor((i % 12) / 3) - 1.5) * 0.24 * (1 - layer * 0.14) + rng.range(-0.02, 0.02));
      col.set(c).multiplyScalar(rng.range(0.75, 1.15));
      const a = new Float32Array(f.attributes.position.count * 3);
      for (let j = 0; j < a.length; j += 3) a.set([col.r, col.g, col.b], j);
      f.setAttribute('color', new THREE.BufferAttribute(a, 3));
      parts.push(f);
    }
  });
  return mergeGeometries(parts);
});
const fruitMat = once(() => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.4 }));

const spokedWheel = once(() => {
  const parts: THREE.BufferGeometry[] = [new THREE.TorusGeometry(0.3, 0.012, 8, 32), new THREE.CylinderGeometry(0.03, 0.03, 0.08, 10).rotateX(Math.PI / 2)];
  for (let i = 0; i < 9; i++) parts.push(new THREE.CylinderGeometry(0.004, 0.004, 0.6, 5).rotateZ((i / 9) * Math.PI));
  return mergeGeometries(parts);
});
const wheelTyre = once(() => new THREE.TorusGeometry(0.325, 0.024, 10, 36));

function cartWheels(g: THREE.Group, x: number, z = 0) {
  for (const s of [-1, 1]) {
    put(g, wheelTyre(), rubber(), s * x, 0.35, z, [1, 1, 1], [0, Math.PI / 2, 0]);
    put(g, spokedWheel(), brushedMetal('#b9bec4', 0.6), s * x, 0.35, z, [1, 1, 1], [0, Math.PI / 2, 0]);
  }
}

export function fruitCart() {
  const g = new THREE.Group();
  const wood = planks();
  put(g, BOX, wood, 0, 0.72, 0, [1.4, 0.06, 1.15]);
  for (const s of [-1, 1]) {
    put(g, BOX, wood, 0, 0.8, s * 0.57, [1.42, 0.2, 0.035]);
    put(g, BOX, wood, s * 0.7, 0.8, 0, [0.035, 0.2, 1.15]);
    put(g, CYL, wood, s * 0.45, 0.72, 0.85, [0.022, 0.6, 0.022], [Math.PI / 2 - 0.12, 0, 0]);
    put(g, BOX, wood, s * 0.5, 0.36, 0.45, [0.05, 0.72, 0.05]);
  }
  put(g, CYL, brushedMetal('#6d7277', 0.7), 0, 0.35, -0.1, [0.02, 1.5, 0.02], [0, 0, Math.PI / 2]);
  cartWheels(g, 0.77, -0.1);
  put(g, fruitHeap(), fruitMat(), 0, 0.75, 0, [1.02, 1, 1.05]);
  return g;
}

// ── parasols ─────────────────────────────────────────────────────────────────

/** Eight-panel canopy with sagging edges and a valance; two colours alternate by panel. */
export const parasol = once(() => {
  const n = 8;
  const seg = n * 6;
  const rows = [0.02, 0.35, 0.68, 1, 1.005];
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  rows.forEach((r, j) => {
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const u = ((i / seg) * n) % 1; // position inside the panel
      const sag = Math.sin(u * Math.PI);
      const rr = r * (1 - sag * 0.055 * r);
      const y = 0.42 * (1 - r ** 1.5) - sag * 0.035 * r - (j === 4 ? 0.13 + Math.sin(u * Math.PI) * 0.035 : 0);
      pos.push(Math.cos(a) * rr, y, Math.sin(a) * rr);
      const light = Math.floor((Math.min(i, seg - 1) / seg) * n) % 2;
      const c = light ? 1 : 0;
      col.push(c, c, c);
    }
  });
  const w = seg + 1;
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < seg; i++) idx.push(j * w + i, j * w + i + 1, (j + 1) * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
});
const canopies = new Map<string, THREE.Material>();
/** Vertex colour picks between the two fabric colours. */
function canopy(a: string, b: string) {
  const key = a + b;
  let m = canopies.get(key) as THREE.MeshStandardMaterial;
  if (!m) {
    m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
      s.uniforms.a = { value: new THREE.Color(a) };
      s.uniforms.b = { value: new THREE.Color(b) };
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 a;\nuniform vec3 b;')
        .replace('#include <color_fragment>', 'diffuseColor.rgb = mix(a, b, step(0.5, vColor.r));')
        // the sun shines through the cloth
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.12;');
    };
    m.customProgramCacheKey = () => 'canopy';
    canopies.set(key, m);
  }
  return m;
}
function umbrella(g: THREE.Group, x: number, z: number, h: number, r: number, a: string, b: string) {
  put(g, CYL, brushedMetal('#c9ccd0', 0.6), x, h / 2, z, [0.022, h, 0.022]);
  put(g, parasol(), canopy(a, b), x, h - 0.12, z, [r, 1, r], [0.04, 0.3, 0.03]);
  for (let i = 0; i < 4; i++) put(g, CYL, brushedMetal('#8b8f94', 0.7), x, h - 0.06, z, [0.007, r * 1.9, 0.007], [Math.PI / 2, 0, (i / 4) * Math.PI]).castShadow = false;
}

// ── stall ────────────────────────────────────────────────────────────────────

const stallFront = [
  ['EMPANADAS', 'con ají · 2.500', '#c8261c', '#ffd34a'],
  ['MANGO BICHE', 'sal, limón y pimienta', '#1f7a3f', '#ffe27a'],
  ['OBLEAS', 'arequipe y queso', '#7a3b8f', '#ffe9c4'],
].map(([name, sub, bg, ink]) =>
  once(() =>
    painted(512, 256, 0.5, (g, rng) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, 512, 256);
      g.strokeStyle = ink;
      g.lineWidth = 6;
      g.strokeRect(14, 14, 484, 228);
      g.fillStyle = ink;
      g.textAlign = 'center';
      g.font = 'italic 900 66px "Arial Black", Impact, sans-serif';
      g.fillText(name, 256, 118, 460);
      g.fillStyle = '#fff';
      g.font = '700 38px Arial, sans-serif';
      g.fillText(sub, 256, 185, 440);
      for (let i = 0; i < 160; i++) {
        g.fillStyle = `rgba(20,10,5,${rng.range(0.02, 0.12)})`;
        g.fillRect(rng.range(0, 512), 256 - rng.next() ** 2 * 200, rng.range(2, 40), rng.range(1, 4));
      }
    }),
  ),
);
const pane = once(() => new THREE.MeshPhysicalMaterial({ color: '#dfeef2', transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0, side: THREE.DoubleSide, depthWrite: false }));

/** Push-cart stall with its sign, glass display and parasol. */
export function stall(v: number) {
  const g = new THREE.Group();
  const steel = brushedMetal('#c3c7ca', 0.55);
  const sign = stallFront[v % 3]();
  put(g, BOX, [steel, steel, steel, steel, sign, sign], 0, 0.62, 0, [1.5, 0.68, 0.8]);
  put(g, BOX, steel, 0, 0.98, 0, [1.62, 0.04, 0.92]);
  cartWheels(g, 0.8, 0.12);
  // glass display with the goods inside
  const glass = put(g, BOX, pane(), -0.2, 1.19, 0, [0.98, 0.38, 0.6]);
  glass.castShadow = false;
  put(g, BOX, steel, -0.2, 1.39, 0, [1.02, 0.025, 0.64]);
  for (const x of [-0.69, 0.29]) for (const z of [-0.3, 0.3]) put(g, BOX, steel, x, 1.19, z, [0.02, 0.4, 0.02]);
  put(g, fruitHeap(), v % 3 ? fruitMat() : golden(), -0.2, 1.0, 0, [0.68, 0.9, 0.5]);
  put(g, CYL, plastic('#c8261c', 0.4), 0.52, 1.1, -0.2, [0.035, 0.2, 0.035]);
  put(g, CYL, plastic('#e0b321', 0.4), 0.62, 1.1, -0.16, [0.035, 0.2, 0.035]);
  put(g, CYL, steel, 0.52, 1.12, 0.18, [0.13, 0.24, 0.13]);
  const [a, b] = [['#d5281e', '#f4efe4'], ['#1f8a4a', '#f2c52e'], ['#2f62b5', '#f4efe4']][v % 3];
  umbrella(g, 0.35, 0.1, 2.55, 1.15, a, b);
  return g;
}
const golden = once(() => new THREE.MeshStandardMaterial({ color: '#c98a34', roughness: 0.65 }));

// ── café ─────────────────────────────────────────────────────────────────────

/** The white one-piece plastic chair of every corner shop. */
const chairGeo = once(() => {
  const parts: THREE.BufferGeometry[] = [];
  const box = (sx: number, sy: number, sz: number, x: number, y: number, z: number, rx = 0) => parts.push(new RoundedBoxGeometry(sx, sy, sz, 2, Math.min(sx, sy, sz) * 0.45).rotateX(rx).translate(x, y, z));
  box(0.46, 0.035, 0.44, 0, 0.44, 0);
  for (let i = 0; i < 5; i++) box(0.06, 0.4, 0.022, -0.17 + i * 0.085, 0.67, 0.235, 0.18);
  box(0.48, 0.08, 0.03, 0, 0.89, 0.275, 0.18);
  for (const s of [-1, 1]) {
    box(0.05, 0.44, 0.04, s * 0.21, 0.22, -0.2, 0.06);
    box(0.05, 0.92, 0.045, s * 0.225, 0.45, 0.225, 0.12);
    box(0.05, 0.03, 0.44, s * 0.235, 0.64, 0.02);
    box(0.045, 0.22, 0.04, s * 0.23, 0.54, -0.18);
  }
  return mergeGeometries(parts);
});

export function cafe(v: number) {
  const g = new THREE.Group();
  const white = plastic('#ece9e2', 0.5);
  const top = plastic(['#b3261e', '#ece9e2', '#e0a81c'][v % 3], 0.45);
  put(g, CYL, top, 0, 0.73, 0, [0.46, 0.03, 0.46]);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.78;
    put(g, CYL, white, Math.cos(a) * 0.3, 0.36, Math.sin(a) * 0.3, [0.022, 0.72, 0.022], [Math.sin(a) * 0.16, 0, -Math.cos(a) * 0.16]);
  }
  for (const [x, z, r] of [[-0.68, 0.05, 1.75], [0.68, -0.05, -1.4], [0.05, 0.62, 0.2]]) put(g, chairGeo(), white, x, 0, z, [1, 1, 1], [0, r, 0]);
  // two coffees and an empanada plate
  for (const [x, z] of [[-0.18, 0.1], [0.2, -0.08]]) {
    put(g, CYL, white, x, 0.785, z, [0.034, 0.07, 0.034]);
    put(g, CYL, plastic('#24130a', 0.2), x, 0.821, z, [0.029, 0.002, 0.029]).castShadow = false;
  }
  put(g, CYL, white, 0.02, 0.752, 0.2, [0.11, 0.01, 0.11]);
  const [a, b] = [['#d5281e', '#f4efe4'], ['#e8b11d', '#f4efe4'], ['#1f7a4a', '#f4efe4']][v % 3];
  umbrella(g, 0, 0, 2.35, 1.12, a, b);
  return g;
}

// ── roadworks ────────────────────────────────────────────────────────────────

const barrierGeo = once(() => {
  const s = new THREE.Shape(([[-0.25, 0], [0.25, 0], [0.25, 0.16], [0.12, 0.36], [0.085, 0.92], [0.05, 0.97], [-0.05, 0.97], [-0.085, 0.92], [-0.12, 0.36], [-0.25, 0.16]] as const).map(([x, y]) => new THREE.Vector2(x, y)));
  s.holes.push(new THREE.Path().absellipse(0, 0.12, 0.09, 0.04, 0, Math.PI * 2, false, 0));
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.94, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.03, bevelSegments: 3 });
  return g.translate(0, 0, -0.47).rotateY(Math.PI / 2);
});
const reflective = once(() =>
  painted(256, 64, 0.35, (g) => {
    g.fillStyle = '#f2f2ee';
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#e0401a';
    for (let x = -64; x < 280; x += 64) {
      g.beginPath();
      g.moveTo(x, 64);
      g.lineTo(x + 32, 64);
      g.lineTo(x + 80, 0);
      g.lineTo(x + 48, 0);
      g.fill();
    }
  }),
);

/** Row of water-filled plastic barriers ("maletines") filling `w` metres. */
export function barriers(w: number) {
  const g = new THREE.Group();
  const n = Math.max(1, Math.round(w / 1.05));
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / n;
    const s = w / n / 1.02;
    put(g, barrierGeo(), plastic(i % 2 ? '#e9e7e0' : '#e8590f', 0.55), x, 0, 0, [s, 1, 1], [0, 0, 0]);
    for (const k of [-1, 1]) put(g, BOX, reflective(), x, 0.66, k * 0.112, [0.7 * s, 0.17, 0.006], [k * -0.062, 0, 0]).castShadow = false;
  }
  return g;
}
