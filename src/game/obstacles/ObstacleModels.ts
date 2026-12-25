import * as THREE from 'three';
import { GEO, mat } from '../world/assets';
import type { Obstacle } from './ObstacleFactory';
import { bystander, rider } from '../characters/crowd';
import { coneGeometry, coneMaterial, potholeMaterial, worksSignMaterial } from '../world/propModels';
import { buildChiva } from './chiva';
import { sharedModel } from './fuse';
import { silleta } from './silleta';
import { barriers, bins, boxes, cafe, fruitCart, stall } from './streetModels';
import { buildBicycle, buildBuseta, buildCar, buildMoto, buildRail } from './vehicles';

/** Procedural, original models for every obstacle. All share cached geometry + materials. */

function box(g: THREE.Group, color: string, sx: number, sy: number, sz: number, x: number, y: number, z: number, o: Parameters<typeof mat>[1] = {}) {
  const m = new THREE.Mesh(GEO.rbox, mat(color, o));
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

function cone(g: THREE.Group, x: number, z: number, scale = 1) {
  const c = new THREE.Mesh(coneGeometry(), coneMaterial());
  c.position.set(x, 0, z);
  c.scale.setScalar(scale);
  c.castShadow = c.receiveShadow = true;
  g.add(c);
  box(g, '#24211f', 0.42 * scale, 0.05, 0.42 * scale, x, 0.025, z, { rough: 0.9 });
}

const CAR_COLORS = ['#e63946', '#f1faee', '#457b9d', '#2a9d8f', '#adb5bd', '#264653', '#6d597a'];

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

let adMat: THREE.Material | null = null;
const adMaterial = (map: THREE.Texture) => (adMat ??= new THREE.MeshStandardMaterial({ map, roughness: 0.6 }));

/** Ready-to-place model; everything of the same kind, variant and size shares its geometry. */
export function buildObstacleModel(o: Obstacle): THREE.Group {
  if (o.def.id === 'muro') return build(o); // every wall has its own length
  return sharedModel(`${o.def.id}|${o.variant}|${o.top.toFixed(2)}`, () => build(o));
}

function build(o: Obstacle): THREE.Group {
  const g = new THREE.Group();
  const v = o.variant;
  const w = o.halfW * 2;
  const d = o.halfD * 2;
  switch (o.def.id) {
    case 'caneca':
      g.add(bins(v));
      break;
    case 'barrera':
    case 'barreraRow': {
      g.add(barriers(w));
      mesh(g, GEO.sphereLow, '#ffcc00', 0.08, 0.08, 0.08, w / 2 - 0.1, 1.05, 0, { emissive: '#ffaa00', emissiveIntensity: 2 });
      break;
    }
    case 'cono': {
      [-0.68, 0, 0.68].forEach((x, i) => cone(g, x, i === 1 ? -0.12 : 0.08, 1.08));
      break;
    }
    case 'caja':
      g.add(boxes(v));
      break;
    case 'carreta':
      g.add(fruitCart());
      break;
    case 'perro': {
      // a "gozque" that stands across the lane
      const dog = rider((['dog0', 'dog1', 'dog2', 'dog3'] as const)[v % 4]);
      dog.scale.setScalar(1.12);
      dog.rotation.y = v % 2 ? 1.2 : -1.1;
      g.add(dog);
      dog.name = 'wag';
      break;
    }
    case 'torniquete': {
      for (const x of [-0.8, 0.8]) box(g, '#9ca3af', 0.35, 1.0, 0.6, x, 0.5, 0, { metal: 0.6, rough: 0.3 });
      for (const x of [-0.4, 0.4]) box(g, '#e5e7eb', 0.45, 0.06, 0.06, x, 0.85, 0, { metal: 0.8, rough: 0.2 });
      box(g, '#16a34a', 0.36, 0.1, 0.6, -0.8, 1.02, 0, { emissive: '#22c55e', emissiveIntensity: 0.8 });
      break;
    }
    case 'hueco': {
      const hole = new THREE.Mesh(GEO.plane, potholeMaterial());
      hole.scale.set(w * 1.08, d * 1.08, 1);
      hole.rotation.set(-Math.PI / 2, 0, v * 0.9);
      hole.position.y = 0.012;
      hole.receiveShadow = true;
      g.add(hole);
      cone(g, -w * 0.5, -d * 0.48);
      // the sign the neighbours put up
      mesh(g, GEO.cylLow, '#7b7f85', 0.02, 1.05, 0.02, w * 0.48, 0.52, -d * 0.46, { metal: 0.6, rough: 0.4 });
      const sign = new THREE.Mesh(GEO.plane, worksSignMaterial());
      sign.scale.set(0.72, 0.72, 1);
      sign.position.set(w * 0.48, 1.08, -d * 0.46 + 0.03);
      sign.castShadow = true;
      g.add(sign);
      break;
    }
    case 'valla': {
      for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) box(g, '#4b5563', 0.12, o.top, 0.12, x, o.top / 2, 0);
      const tex = billboardTexture();
      const board = new THREE.Mesh(GEO.rbox, tex ? adMaterial(tex) : mat('#ff2e88'));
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
      mesh(g, GEO.sphereLow, '#fff7a8', 0.09, 0.09, 0.09, w * 0.2, o.bottom + 0.4, 0, { emissive: '#ffe600', emissiveIntensity: 4 }).name = 'sparks';
      break;
    }
    case 'taxi':
    case 'carro':
      g.add(buildCar(w, d, o.def.id === 'taxi' ? '#ffcc00' : CAR_COLORS[v % CAR_COLORS.length], o.def.id === 'taxi', v));
      break;
    case 'moto':
      g.add(buildMoto(v));
      break;
    case 'ciclista':
      g.add(buildBicycle(v));
      break;
    case 'buseta':
      g.add(buildBuseta(w, d, o.top, v));
      break;
    case 'chiva':
      g.add(buildChiva(w, d, o.top, v));
      break;
    case 'silleta':
      g.add(silleta(v));
      break;
    case 'tren':
    case 'tranvia':
      g.add(buildRail(w, d, o.top, o.def.id === 'tranvia'));
      break;
    case 'puesto': {
      g.add(stall(v));
      const who = bystander([3, 6, 8][v % 3]);
      who.position.set(-0.1, 0, 0.72);
      g.add(who);
      break;
    }
    case 'artista': {
      // street performer greeting the public next to a boombox
      const who = bystander([9, 2, 4][v % 3]);
      who.rotation.y = Math.PI; // towards whoever comes running
      who.position.x = -0.15;
      g.add(who);
      who.name = 'dance';
      box(g, '#111', 0.6, 0.35, 0.25, 0.55, 0.18, -0.3);
      mesh(g, GEO.cyl, '#6b7280', 0.1, 0.05, 0.1, 0.4, 0.2, -0.43).rotation.x = Math.PI / 2;
      mesh(g, GEO.cyl, '#6b7280', 0.1, 0.05, 0.1, 0.7, 0.2, -0.43).rotation.x = Math.PI / 2;
      break;
    }
    case 'mesa':
      g.add(cafe(v));
      break;
    case 'muro': {
      // plastered wall with a painted base, a coping of slabs and a layer of tags
      const wall = (color: string, sw: number, sh: number, sd: number, y: number) => {
        const m = new THREE.Mesh(GEO.box, mat(color, { rough: 0.92 }));
        m.scale.set(sw, sh, sd);
        m.position.y = y;
        m.castShadow = m.receiveShadow = true;
        g.add(m);
        return m;
      };
      wall('#cfc6b8', w, o.top, d, o.top / 2);
      wall('#2f8f9d', w + 0.012, 0.7, d + 0.012, 0.35);
      wall('#e9e2d4', w + 0.016, 0.05, d + 0.016, 0.72);
      wall('#a39a8e', w + 0.16, 0.12, d + 0.1, o.top + 0.0);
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
