import * as THREE from 'three';
import { GEO, mat } from '../world/assets';
import type { Obstacle } from './ObstacleFactory';

/** Procedural, original models for every obstacle. All share cached geometry + materials. */

function box(g: THREE.Group, color: string, sx: number, sy: number, sz: number, x: number, y: number, z: number, o: Parameters<typeof mat>[1] = {}) {
  const m = new THREE.Mesh(GEO.box, mat(color, o));
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  m.castShadow = true;
  g.add(m);
  return m;
}

function mesh(g: THREE.Group, geo: THREE.BufferGeometry, color: string, sx: number, sy: number, sz: number, x: number, y: number, z: number, o: Parameters<typeof mat>[1] = {}) {
  const m = new THREE.Mesh(geo, mat(color, o));
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  m.castShadow = true;
  g.add(m);
  return m;
}

function wheels(g: THREE.Group, w: number, len: number, r = 0.38) {
  for (const sx of [-1, 1]) {
    for (const sz of [-len * 0.32, len * 0.32]) {
      const wh = mesh(g, GEO.cyl, '#1a1a1a', r, 0.26, r, sx * w * 0.5, r, sz, { rough: 0.9 });
      wh.rotation.z = Math.PI / 2;
    }
  }
}

const CAR_COLORS = ['#e63946', '#f1faee', '#457b9d', '#2a9d8f', '#adb5bd', '#264653', '#6d597a'];
const BUS_COLORS: [string, string][] = [
  ['#ffffff', '#16a34a'],
  ['#fef3c7', '#dc2626'],
  ['#ffffff', '#2563eb'],
  ['#fde047', '#15803d'],
  ['#f97316', '#1e3a8a'],
];

let adTexture: THREE.Texture | null = null;
function billboardTexture() {
  if (adTexture || typeof document === 'undefined') return adTexture;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d')!;
  const grd = g.createLinearGradient(0, 0, 512, 256);
  grd.addColorStop(0, '#ff2e88');
  grd.addColorStop(1, '#ffd23f');
  g.fillStyle = grd;
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#111';
  g.font = 'bold 58px Impact, sans-serif';
  g.textAlign = 'center';
  g.fillText('¿DEBE LA CUOTA?', 256, 95);
  g.font = 'bold 40px Impact, sans-serif';
  g.fillStyle = '#fff';
  g.fillText('¡CORRA, NEA, CORRA!', 256, 160);
  g.font = '28px sans-serif';
  g.fillStyle = '#111';
  g.fillText('Abogados "El Cobro Fácil"', 256, 215);
  adTexture = new THREE.CanvasTexture(c);
  adTexture.colorSpace = THREE.SRGBColorSpace;
  return adTexture;
}

export function buildObstacleModel(o: Obstacle): THREE.Group {
  const g = new THREE.Group();
  const v = o.variant;
  const w = o.halfW * 2;
  const d = o.halfD * 2;
  switch (o.def.id) {
    case 'caneca': {
      for (const sx of [-0.4, 0.4]) {
        const col = v % 2 ? '#15803d' : '#1f2937';
        mesh(g, GEO.cyl, col, 0.36, 0.9, 0.36, sx, 0.45, 0, { rough: 0.5 });
        mesh(g, GEO.cyl, '#111', 0.38, 0.08, 0.38, sx, 0.93, 0);
      }
      mesh(g, GEO.sphereLow, '#222', 0.25, 0.2, 0.25, 0, 0.15, -0.5);
      break;
    }
    case 'barrera':
    case 'barreraRow': {
      const n = Math.max(1, Math.round(w / 1.2));
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + (i + 0.5) * (w / n);
        box(g, i % 2 ? '#ffffff' : '#ff6a00', w / n - 0.05, 0.28, 0.12, x, 0.85, 0);
        box(g, i % 2 ? '#ff6a00' : '#ffffff', w / n - 0.05, 0.28, 0.12, x, 0.5, 0);
      }
      for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) box(g, '#444', 0.1, 1, 0.5, x, 0.5, 0);
      mesh(g, GEO.sphereLow, '#ffcc00', 0.08, 0.08, 0.08, w / 2 - 0.1, 1.05, 0, { emissive: '#ffaa00', emissiveIntensity: 2 });
      break;
    }
    case 'cono': {
      for (const x of [-0.65, 0, 0.65]) {
        mesh(g, GEO.cone, '#ff6a00', 0.25, 0.75, 0.25, x, 0.38, 0);
        mesh(g, GEO.cyl, '#ffffff', 0.17, 0.12, 0.17, x, 0.45, 0);
        box(g, '#222', 0.5, 0.04, 0.5, x, 0.02, 0);
      }
      break;
    }
    case 'caja': {
      box(g, '#c19a6b', 0.75, 0.5, 0.75, -0.38, 0.25, 0);
      box(g, '#b08458', 0.7, 0.45, 0.7, 0.38, 0.22, 0.05);
      box(g, '#c9a57a', 0.65, 0.42, 0.65, -0.1, 0.71, 0.0);
      break;
    }
    case 'carreta': {
      box(g, '#8b5a2b', 1.4, 0.15, 1.2, 0, 0.75, 0);
      box(g, '#6b4423', 1.4, 0.35, 0.08, 0, 0.9, 0.6);
      box(g, '#6b4423', 1.4, 0.35, 0.08, 0, 0.9, -0.6);
      const fruits = ['#ffcc00', '#ff4d4d', '#7ed957', '#ff9f1c', '#e84393'];
      for (let i = 0; i < 9; i++) mesh(g, GEO.sphereLow, fruits[(i + v) % fruits.length], 0.17, 0.17, 0.17, -0.5 + (i % 3) * 0.5, 0.95, -0.4 + Math.floor(i / 3) * 0.4);
      for (const sx of [-0.75, 0.75]) {
        const wh = mesh(g, GEO.torus, '#333', 0.32, 0.32, 0.32, sx, 0.35, 0);
        wh.rotation.y = Math.PI / 2;
      }
      break;
    }
    case 'perro': {
      const fur = ['#a16207', '#f5deb3', '#1f1f1f', '#d4a373'][v % 4];
      mesh(g, GEO.capsule, fur, 0.22, 0.6, 0.22, 0, 0.3, 0).rotation.x = Math.PI / 2;
      mesh(g, GEO.sphereLow, fur, 0.2, 0.18, 0.22, 0, 0.42, -0.5);
      mesh(g, GEO.sphereLow, '#111', 0.05, 0.05, 0.05, 0, 0.42, -0.72);
      mesh(g, GEO.cone, fur, 0.07, 0.14, 0.05, -0.1, 0.6, -0.48);
      mesh(g, GEO.cone, fur, 0.07, 0.14, 0.05, 0.1, 0.6, -0.48);
      for (const [x, z] of [[-0.14, -0.3], [0.14, -0.3], [-0.14, 0.3], [0.14, 0.3]]) mesh(g, GEO.cylLow, fur, 0.05, 0.3, 0.05, x, 0.15, z);
      g.userData.wag = mesh(g, GEO.capsule, fur, 0.04, 0.25, 0.04, 0, 0.45, 0.48);
      break;
    }
    case 'torniquete': {
      for (const x of [-0.8, 0.8]) box(g, '#9ca3af', 0.35, 1.0, 0.6, x, 0.5, 0, { metal: 0.6, rough: 0.3 });
      for (const x of [-0.4, 0.4]) box(g, '#e5e7eb', 0.45, 0.06, 0.06, x, 0.85, 0, { metal: 0.8, rough: 0.2 });
      box(g, '#16a34a', 0.36, 0.1, 0.6, -0.8, 1.02, 0, { emissive: '#22c55e', emissiveIntensity: 0.8 });
      break;
    }
    case 'hueco': {
      const hole = mesh(g, GEO.cyl, '#0b0b0b', w * 0.42, 0.02, d * 0.42, 0, 0.02, 0, { rough: 1 });
      hole.castShadow = false;
      mesh(g, GEO.torus, '#3a3a3a', w * 0.42, d * 0.42, 0.12, 0, 0.04, 0).rotation.x = Math.PI / 2;
      mesh(g, GEO.cone, '#ff6a00', 0.18, 0.6, 0.18, -w * 0.48, 0.3, -d * 0.45);
      mesh(g, GEO.cone, '#ff6a00', 0.18, 0.6, 0.18, w * 0.48, 0.3, -d * 0.45);
      // a little sign on a stick
      box(g, '#ffd21f', 0.6, 0.45, 0.04, w * 0.48, 0.9, -d * 0.45);
      break;
    }
    case 'valla': {
      for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) box(g, '#4b5563', 0.12, o.top, 0.12, x, o.top / 2, 0);
      const tex = billboardTexture();
      const board = new THREE.Mesh(GEO.box, tex ? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }) : mat('#ff2e88'));
      board.scale.set(w, o.top - o.bottom, 0.12);
      board.position.set(0, (o.top + o.bottom) / 2, 0);
      board.castShadow = true;
      g.add(board);
      box(g, '#111', w + 0.1, 0.08, 0.16, 0, o.bottom, 0);
      break;
    }
    case 'cable': {
      for (const x of [-w / 2 - 0.3, w / 2 + 0.3]) box(g, '#4b5563', 0.16, 3.2, 0.16, x, 1.6, 0);
      for (let k = 0; k < 3; k++) {
        const c = box(g, '#111', w + 0.6, 0.07, 0.07, 0, o.bottom + 0.35 + k * 0.18, 0);
        c.position.y -= 0;
      }
      // warning flags hanging down: slide under them
      for (let i = 0; i < 9; i++) {
        const x = -w / 2 + 0.4 + (i * (w - 0.8)) / 8;
        mesh(g, GEO.cone, i % 2 ? '#ffd21f' : '#ff2e2e', 0.16, 0.35, 0.04, x, o.bottom + 0.15, 0).rotation.x = Math.PI;
      }
      g.userData.sparks = mesh(g, GEO.sphereLow, '#fff7a8', 0.09, 0.09, 0.09, w * 0.2, o.bottom + 0.4, 0, { emissive: '#ffe600', emissiveIntensity: 4 });
      break;
    }
    case 'taxi':
    case 'carro': {
      const body = o.def.id === 'taxi' ? '#ffd000' : CAR_COLORS[v % CAR_COLORS.length];
      box(g, body, w, 0.7, d, 0, 0.6, 0, { rough: 0.35, metal: 0.3 });
      box(g, body, w * 0.9, 0.55, d * 0.5, 0, 1.2, 0.2, { rough: 0.35, metal: 0.3 });
      box(g, '#1e293b', w * 0.92, 0.42, d * 0.42, 0, 1.2, 0.2, { rough: 0.1, metal: 0.5 });
      box(g, '#fffbe0', 0.4, 0.15, 0.05, -w * 0.32, 0.7, -d / 2, { emissive: '#fff3b0', emissiveIntensity: 1.5 });
      box(g, '#fffbe0', 0.4, 0.15, 0.05, w * 0.32, 0.7, -d / 2, { emissive: '#fff3b0', emissiveIntensity: 1.5 });
      if (o.def.id === 'taxi') {
        box(g, '#111', 0.7, 0.2, 0.3, 0, 1.55, 0.2);
        box(g, '#111', w + 0.02, 0.12, d * 0.8, 0, 0.62, 0);
      }
      wheels(g, w, d, 0.34);
      break;
    }
    case 'moto': {
      const col = ['#dc2626', '#111827', '#2563eb', '#f59e0b'][v % 4];
      box(g, col, 0.3, 0.4, 1.2, 0, 0.7, 0, { rough: 0.3, metal: 0.4 });
      for (const z of [-0.65, 0.65]) {
        const wh = mesh(g, GEO.wheel, '#111', 1, 1, 1, 0, 0.36, z);
        wh.rotation.y = Math.PI / 2;
      }
      // rider with helmet
      mesh(g, GEO.capsule, '#334155', 0.2, 0.35, 0.18, 0, 1.2, 0.1);
      mesh(g, GEO.sphere, ['#facc15', '#f8fafc', '#ef4444'][v % 3], 0.2, 0.2, 0.2, 0, 1.65, 0, { rough: 0.2 });
      box(g, '#fffbe0', 0.18, 0.12, 0.05, 0, 0.9, -0.62, { emissive: '#fff3b0', emissiveIntensity: 2 });
      break;
    }
    case 'buseta': {
      const [base, stripe] = BUS_COLORS[v % BUS_COLORS.length];
      box(g, base, w, 2.4, d, 0, 1.55, 0, { rough: 0.45 });
      box(g, stripe, w + 0.02, 0.35, d, 0, 1.0, 0);
      box(g, stripe, w + 0.02, 0.12, d, 0, 2.55, 0);
      box(g, '#1e293b', w + 0.03, 0.8, d * 0.85, 0, 2.0, 0.3, { rough: 0.1, metal: 0.5 });
      box(g, '#1e293b', w * 0.9, 0.9, 0.05, 0, 2.0, -d / 2, { rough: 0.1, metal: 0.5 });
      // route sign above the windscreen
      box(g, '#111', w * 0.8, 0.3, 0.06, 0, 2.65, -d / 2 - 0.01, { emissive: '#ffb000', emissiveIntensity: 1.2 });
      box(g, '#fffbe0', 0.35, 0.2, 0.05, -w * 0.35, 0.75, -d / 2, { emissive: '#fff3b0', emissiveIntensity: 1.5 });
      box(g, '#fffbe0', 0.35, 0.2, 0.05, w * 0.35, 0.75, -d / 2, { emissive: '#fff3b0', emissiveIntensity: 1.5 });
      box(g, '#94a3b8', w * 0.9, 0.08, d * 0.7, 0, 2.82, 0.4, { metal: 0.6 });
      wheels(g, w, d, 0.48);
      break;
    }
    case 'tren':
    case 'tranvia': {
      const tram = o.def.id === 'tranvia';
      const base = tram ? '#f8fafc' : '#e5e7eb';
      const stripe = tram ? '#dc2626' : '#15803d';
      const cars = tram ? 2 : 3;
      const carLen = d / cars - 0.3;
      for (let c = 0; c < cars; c++) {
        const z = -d / 2 + carLen / 2 + c * (carLen + 0.3);
        box(g, base, w, 2.9, carLen, 0, 1.85, z, { rough: 0.35, metal: 0.2 });
        box(g, '#0f172a', w + 0.02, 0.9, carLen * 0.85, 0, 2.3, z, { rough: 0.1, metal: 0.5 });
        box(g, stripe, w + 0.03, 0.25, carLen, 0, 1.3, z);
        box(g, '#6b7280', w * 0.9, 0.4, carLen * 0.9, 0, 0.3, z);
      }
      // rounded nose with windscreen and headlights
      mesh(g, GEO.sphere, base, w / 2, 1.4, 0.8, 0, 1.9, -d / 2 + 0.1, { rough: 0.35 });
      box(g, '#0f172a', w * 0.8, 0.9, 0.1, 0, 2.3, -d / 2 - 0.55, { rough: 0.1, metal: 0.5 });
      box(g, '#fffbe0', 0.3, 0.18, 0.08, -0.7, 1.1, -d / 2 - 0.5, { emissive: '#fffbe0', emissiveIntensity: 3 });
      box(g, '#fffbe0', 0.3, 0.18, 0.08, 0.7, 1.1, -d / 2 - 0.5, { emissive: '#fffbe0', emissiveIntensity: 3 });
      if (tram) {
        box(g, '#334155', 0.08, 0.8, 0.08, 0, 3.6, 0);
        box(g, '#334155', 1.4, 0.06, 0.1, 0, 4.0, 0);
      }
      break;
    }
    case 'puesto': {
      box(g, '#2563eb', w * 0.9, 0.9, d * 0.8, 0, 0.45, 0);
      box(g, '#fef3c7', w * 0.95, 0.1, d * 0.85, 0, 0.95, 0);
      const goods = ['#ff4d4d', '#ffcc00', '#7ed957', '#ff9f1c'];
      for (let i = 0; i < 6; i++) mesh(g, GEO.sphereLow, goods[i % 4], 0.14, 0.14, 0.14, -0.6 + (i % 3) * 0.6, 1.1, -0.3 + Math.floor(i / 3) * 0.6);
      mesh(g, GEO.cylLow, '#444', 0.04, 2.3, 0.04, 0, 1.15, 0);
      mesh(g, GEO.cone, ['#ff2e88', '#ffd23f', '#3ec1d3'][v % 3], 1.3, 0.5, 1.3, 0, 2.3, 0);
      break;
    }
    case 'artista': {
      // street performer: breakdancer frozen mid-move with a boombox
      const shirt = ['#ff2e88', '#3ec1d3', '#ffd23f'][v % 3];
      mesh(g, GEO.capsule, '#1f2937', 0.13, 0.5, 0.13, -0.15, 0.55, 0);
      mesh(g, GEO.capsule, '#1f2937', 0.13, 0.5, 0.13, 0.15, 0.55, 0);
      mesh(g, GEO.capsule, shirt, 0.25, 0.4, 0.2, 0, 1.2, 0);
      mesh(g, GEO.sphere, '#8d5a3b', 0.22, 0.24, 0.22, 0, 1.75, 0);
      mesh(g, GEO.sphere, '#111', 0.23, 0.12, 0.23, 0, 1.88, 0);
      const armL = mesh(g, GEO.capsule, shirt, 0.07, 0.4, 0.07, -0.4, 1.5, 0);
      armL.rotation.z = 1.2;
      g.userData.dance = armL;
      box(g, '#111', 0.6, 0.35, 0.25, 0.55, 0.18, -0.3);
      mesh(g, GEO.cyl, '#6b7280', 0.1, 0.05, 0.1, 0.4, 0.2, -0.43).rotation.x = Math.PI / 2;
      mesh(g, GEO.cyl, '#6b7280', 0.1, 0.05, 0.1, 0.7, 0.2, -0.43).rotation.x = Math.PI / 2;
      break;
    }
    case 'mesa': {
      for (const x of [-0.5, 0.5]) {
        mesh(g, GEO.cyl, '#f5f5f5', 0.4, 0.05, 0.4, x, 0.75, 0);
        mesh(g, GEO.cylLow, '#555', 0.04, 0.75, 0.04, x, 0.37, 0);
        box(g, '#e11d48', 0.4, 0.05, 0.4, x, 0.45, 0.5);
        box(g, '#e11d48', 0.4, 0.5, 0.05, x, 0.7, 0.7);
      }
      mesh(g, GEO.cylLow, '#555', 0.04, 1.2, 0.04, 0, 1.3, 0);
      mesh(g, GEO.cone, '#facc15', 1.0, 0.35, 1.0, 0, 1.95, 0);
      break;
    }
    case 'muro': {
      box(g, '#d6cfc4', w, o.top, d, 0, o.top / 2, 0, { rough: 0.95 });
      box(g, '#ff2e88', w + 0.02, 0.5, d, 0, 0.8, 0);
      box(g, '#3ec1d3', w + 0.02, 0.3, d, 0, 1.5, 0);
      box(g, '#9a9187', w + 0.2, 0.2, d, 0, o.top, 0);
      break;
    }
    case 'rampa': {
      const len = d;
      const hyp = Math.hypot(len, o.top);
      const ang = Math.atan2(o.top, len);
      const slab = box(g, '#ffd21f', w, 0.12, hyp, 0, o.top / 2, 0, { rough: 0.6 });
      slab.rotation.x = ang;
      // chevrons on the ramp
      for (let i = 0; i < 4; i++) {
        const c = box(g, '#111', w * 0.8, 0.13, 0.3, 0, (o.top * (i + 0.5)) / 4 + 0.02, len / 2 - ((i + 0.5) * len) / 4);
        c.rotation.x = ang;
      }
      // side supports
      for (const sx of [-w / 2 + 0.05, w / 2 - 0.05]) {
        const s = box(g, '#6b7280', 0.08, o.top, 0.08, sx, o.top / 2, -len / 2 + 0.1);
        s.castShadow = false;
      }
      break;
    }
    default:
      box(g, '#ff00ff', w, o.top, d, 0, o.top / 2, 0);
  }
  return g;
}
