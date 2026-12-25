import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { GEO, mat } from '../world/assets';
import { Random } from '../core/Random';
import { brushedMetal, chrome, rubber } from '../world/vehicleMaterials';

/**
 * The "chiva" or ladder bus of the Antioquian countryside: wooden body open on the sides, benches
 * across, every panel painted by hand and the harvest tied to the roof. Front faces -z.
 */
const SCHEMES = [
  ['#c81e2b', '#f6c21c', '#1c5fb0', '#f7f1df', '#1f8f4d'],
  ['#1c5fb0', '#f6c21c', '#c81e2b', '#f7f1df', '#e8792b'],
  ['#f0b51b', '#c81e2b', '#1f8f4d', '#f7f1df', '#1c5fb0'],
];

const textures = new Map<string, THREE.MeshStandardMaterial>();
function panel(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  let m = textures.get(key);
  if (!m) {
    if (typeof document === 'undefined') return new THREE.MeshStandardMaterial();
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d')!);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    textures.set(key, (m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.42 })));
  }
  return m;
}

/** Row of diamonds, rosettes and triangles between two stripes. */
function frieze(g: CanvasRenderingContext2D, x0: number, y: number, w: number, h: number, c: string[]) {
  g.fillStyle = c[0];
  g.fillRect(x0, y, w, h);
  const n = Math.round(w / h);
  const s = w / n;
  for (let i = 0; i < n; i++) {
    const cx = x0 + (i + 0.5) * s;
    const cy = y + h / 2;
    const kite = (k: number, color: string) => {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(cx, cy - h * 0.44 * k);
      g.lineTo(cx + s * 0.46 * k, cy);
      g.lineTo(cx, cy + h * 0.44 * k);
      g.lineTo(cx - s * 0.46 * k, cy);
      g.fill();
    };
    kite(1, c[1]);
    kite(0.72, c[2 + (i % 2) * 2]);
    if (i % 2) {
      for (let p = 0; p < 8; p++) {
        g.fillStyle = c[3];
        g.beginPath();
        g.ellipse(cx + Math.cos((p / 8) * 6.283) * h * 0.13, cy + Math.sin((p / 8) * 6.283) * h * 0.13, h * 0.09, h * 0.045, (p / 8) * 6.283, 0, 7);
        g.fill();
      }
      g.fillStyle = c[1];
      g.beginPath();
      g.arc(cx, cy, h * 0.06, 0, 7);
      g.fill();
    } else kite(0.36, c[3]);
    // corner triangles
    g.fillStyle = c[3];
    for (const sy of [-1, 1]) {
      g.beginPath();
      g.moveTo(cx - s / 2, cy + sy * h * 0.46);
      g.lineTo(cx - s / 2 + s * 0.2, cy + sy * h * 0.46);
      g.lineTo(cx - s / 2, cy + sy * h * 0.22);
      g.fill();
    }
  }
  g.fillStyle = c[3];
  g.fillRect(x0, y, w, 4);
  g.fillRect(x0, y + h - 4, w, 4);
}

export function buildChiva(w: number, d: number, top: number, v: number) {
  const g = new THREE.Group();
  const c = SCHEMES[v % SCHEMES.length];
  const id = v % SCHEMES.length;
  const put = (geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], p: [number, number, number], s: [number, number, number] = [1, 1, 1], r: [number, number, number] = [0, 0, 0]) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(...p);
    o.scale.set(...s);
    o.rotation.set(...r);
    o.castShadow = o.receiveShadow = true;
    g.add(o);
    return o;
  };
  const wood = mat('#8d6238', { rough: 0.85 });
  const solid = (i: number) => mat(c[i], { rough: 0.4 });
  const hood = 1.55; // the bonnet takes the first metre and a half
  const len = d - hood;
  const zc = hood / 2; // centre of the wooden body
  const floor = 0.85;

  const side = panel(`side${id}`, 2048, 256, (k) => {
    frieze(k, 0, 0, 2048, 256, c);
  });
  const fascia = panel(`fascia${id}`, 1024, 64, (k) => {
    k.fillStyle = c[1];
    k.fillRect(0, 0, 1024, 64);
    k.fillStyle = c[0];
    for (let x = 0; x < 1024; x += 32) {
      k.beginPath();
      k.moveTo(x, 64);
      k.lineTo(x + 16, 14);
      k.lineTo(x + 32, 64);
      k.fill();
    }
    k.fillStyle = '#1b1b1b';
    k.font = 'italic 900 44px Georgia, serif';
    k.textAlign = 'center';
    k.strokeStyle = c[3];
    k.lineWidth = 10;
    for (const x of [270, 760]) {
      k.strokeText('La Consentida', x, 46);
      k.fillText('La Consentida', x, 46);
    }
  });
  const tail = panel(`tail${id}`, 512, 640, (k) => {
    k.fillStyle = c[0];
    k.fillRect(0, 0, 512, 640);
    frieze(k, 0, 0, 512, 110, c);
    frieze(k, 0, 530, 512, 110, c);
    // the landscape every chiva carries on its back
    k.save();
    k.beginPath();
    k.roundRect(46, 140, 420, 360, 22);
    k.clip();
    const sky = k.createLinearGradient(0, 140, 0, 360);
    sky.addColorStop(0, '#3f8fd6');
    sky.addColorStop(1, '#fbe3a6');
    k.fillStyle = sky;
    k.fillRect(46, 140, 420, 360);
    k.fillStyle = '#f8d13a';
    k.beginPath();
    k.arc(360, 225, 34, 0, 7);
    k.fill();
    for (const [y, col, a] of [[330, '#5a8f6a', 40], [380, '#3f7a3c', 26], [430, '#7fae3f', 12]] as const) {
      k.fillStyle = col;
      k.beginPath();
      k.moveTo(46, 500);
      for (let x = 46; x <= 466; x += 10) k.lineTo(x, y - Math.sin(x / 47 + y) * a - Math.sin(x / 19) * a * 0.2);
      k.lineTo(466, 500);
      k.fill();
    }
    k.fillStyle = '#fbf7ea';
    k.fillRect(150, 392, 96, 50);
    k.fillStyle = '#b5482a';
    k.beginPath();
    k.moveTo(138, 394);
    k.lineTo(198, 356);
    k.lineTo(258, 394);
    k.fill();
    k.restore();
    k.strokeStyle = c[1];
    k.lineWidth = 12;
    k.strokeRect(46, 140, 420, 360);
  });

  // chassis and floor
  put(GEO.box, mat('#1d1e20', { rough: 0.8 }), [0, 0.62, 0.2], [w * 0.62, 0.24, d - 0.6]);
  put(GEO.box, wood, [0, floor, zc], [w * 0.97, 0.1, len]);
  // painted skirts, the fascia under the roof and the picture at the back
  for (const s of [-1, 1]) {
    put(GEO.plane, side, [s * (w / 2 + 0.004), 0.98, zc], [len, 0.62, 1], [0, (s * Math.PI) / 2, 0]);
    put(GEO.box, solid(0), [s * (w / 2 - 0.03), 0.98, zc], [0.05, 0.62, len]);
    put(GEO.plane, fascia, [s * (w / 2 + 0.054), top - 0.26, zc], [len + 0.2, 0.3, 1], [0, (s * Math.PI) / 2, 0]);
    put(GEO.box, solid(1), [s * (w / 2 + 0.02), top - 0.26, zc], [0.06, 0.32, len + 0.2]);
    // running board
    put(GEO.box, brushedMetal('#9aa0a5', 0.8), [s * (w / 2 + 0.06), 0.62, zc], [0.24, 0.04, len * 0.94]);
  }
  put(GEO.plane, tail, [0, (0.68 + top - 0.1) / 2, d / 2 + 0.006], [w, top - 0.78, 1]);
  put(GEO.box, solid(0), [0, (0.68 + top - 0.1) / 2, d / 2 - 0.03], [w, top - 0.78, 0.06]);
  // roof: slightly arched planks with a rail around it, flat enough to run on
  put(new RoundedBoxGeometry(w + 0.12, 0.12, len + 0.3, 3, 0.05), mat(c[3], { rough: 0.6 }), [0, top - 0.06, zc]);
  // benches and posts
  const rows = 6;
  for (let i = 0; i <= rows; i++) {
    const z = zc - len / 2 + 0.08 + (i / rows) * (len - 0.2);
    for (const s of [-1, 1]) put(GEO.box, solid(i % 2 ? 1 : 4), [s * (w / 2 - 0.04), (1.25 + top - 0.4) / 2, z], [0.08, top - 1.6, 0.08]);
    if (i === rows) break;
    put(GEO.box, wood, [0, 1.3, z + 0.5], [w * 0.92, 0.07, 0.36]);
    put(GEO.box, solid(2 + (i % 2) * 2), [0, 1.62, z + 0.7], [w * 0.92, 0.5, 0.05], [0.12, 0, 0]);
  }
  // bonnet, grille, mudguards and lamps of an old truck
  const zf = -d / 2;
  put(new RoundedBoxGeometry(1.15, 0.72, hood + 0.1, 4, 0.2), solid(0), [0, 1.12, zf + hood / 2 + 0.05]);
  put(new RoundedBoxGeometry(0.86, 0.6, 0.12, 3, 0.05), chrome('#d9dde0', 0.12), [0, 1.08, zf + 0.02]);
  for (let i = 0; i < 7; i++) put(GEO.box, mat('#0c0d0e', { rough: 0.6 }), [0, 0.86 + i * 0.075, zf - 0.045], [0.72, 0.034, 0.02]);
  for (const s of [-1, 1]) {
    const guard = new THREE.CylinderGeometry(0.62, 0.62, 0.5, 26, 1, false, -0.2, Math.PI + 0.4);
    put(guard, solid(2), [s * 0.86, 0.52, zf + 0.72], [1, 1, 1], [Math.PI / 2, 0, Math.PI / 2]);
    put(GEO.sphere, chrome('#e4e7ea', 0.1), [s * 0.72, 1.18, zf + 0.12], [0.15, 0.15, 0.13]);
    put(GEO.cyl, mat('#fff6d8', { emissive: '#ffe9b0', emissiveIntensity: 1.4 }), [s * 0.72, 1.18, zf], [0.12, 0.03, 0.12], [Math.PI / 2, 0, 0]);
    put(GEO.sphere, mat('#b3131b', { emissive: '#ff2418', emissiveIntensity: 0.9 }), [s * 0.92, 0.86, d / 2 + 0.02], [0.09, 0.09, 0.04]);
    put(GEO.box, brushedMetal('#5c6166', 0.6), [s * (w / 2 + 0.16), 1.92, zf + hood + 0.05], [0.2, 0.02, 0.02]);
    put(GEO.rbox, mat('#17181a', { rough: 0.5 }), [s * (w / 2 + 0.26), 1.84, zf + hood + 0.05], [0.16, 0.28, 0.05]);
  }
  put(GEO.rbox, chrome('#cfd4d8', 0.15), [0, 0.6, zf - 0.05], [w * 0.92, 0.18, 0.12]);
  put(GEO.rbox, chrome('#cfd4d8', 0.15), [0, 0.6, d / 2 + 0.06], [w * 0.92, 0.18, 0.1]);
  // split windscreen
  for (const s of [-1, 1]) put(GEO.box, mat('#20303a', { rough: 0.06, metal: 0.4 }), [s * 0.53, 1.98, zf + hood + 0.02], [0.96, 0.72, 0.03]);
  put(GEO.box, solid(0), [0, 1.98, zf + hood + 0.05], [w, 0.92, 0.04]);
  for (const [z, r] of [[zf + 0.72, 0.5], [d / 2 - 1.5, 0.5]] as const) {
    for (const s of [-1, 1]) {
      put(GEO.cyl, rubber(), [s * 0.9, r, z], [r, 0.3, r], [0, 0, Math.PI / 2]);
      put(GEO.cyl, solid(1), [s * 1.06, r, z], [r * 0.52, 0.02, r * 0.52], [0, 0, Math.PI / 2]);
      put(GEO.sphereLow, chrome('#d9dde0', 0.15), [s * 1.07, r, z], [0.06, 0.09, 0.09]);
    }
  }
  // ladder at the back and bundles tied along both edges of the roof
  for (const x of [-0.95, -0.62]) put(GEO.cylLow, brushedMetal('#aab0b5', 0.6), [x, 1.85, d / 2 + 0.1], [0.022, 2.2, 0.022]);
  for (let i = 0; i < 6; i++) put(GEO.cylLow, brushedMetal('#aab0b5', 0.6), [-0.785, 1.0 + i * 0.33, d / 2 + 0.1], [0.018, 0.34, 0.018], [0, 0, Math.PI / 2]);
  const rng = new Random(v + 3);
  for (const s of [-1, 1]) {
    put(GEO.cylLow, solid(1), [s * (w / 2), top + 0.16, zc], [0.02, len, 0.02], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 7; i++) {
      const z = zc - len / 2 + 0.5 + i * ((len - 1) / 6);
      put(GEO.cylLow, solid(1), [s * (w / 2), top + 0.07, z], [0.016, 0.2, 0.016]);
      const kind = rng.next();
      if (kind < 0.4) put(GEO.sphere, mat('#b9935c', { rough: 1 }), [s * (w / 2 - 0.2), top + 0.09, z], [0.19, 0.12, 0.34], [0, rng.range(-0.3, 0.3), 0]);
      else if (kind < 0.8) for (let b = 0; b < 5; b++) put(GEO.capsule, mat(b % 2 ? '#7fa23a' : '#a9b83c', { rough: 0.7 }), [s * (w / 2 - 0.3 + b * 0.05), top + 0.07 + (b % 2) * 0.05, z], [0.032, 0.08, 0.032], [Math.PI / 2, 0, 0.3]);
    }
  }
  return g;
}
