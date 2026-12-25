import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { GEO, mat } from '../world/assets';
import { loftProfile } from '../world/loft';
import { gondola } from '../world/propModels';
import { brushedMetal, chrome, plastic } from '../world/vehicleMaterials';
import { buildMoto } from '../characters/buildVehicles';
import { sharedModel } from '../obstacles/fuse';
import type { PowerUpType } from './CollectibleManager';

/** Power-ups modelled as the real object, at pocket size. */

function put(g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], p: [number, number, number] = [0, 0, 0], s: [number, number, number] = [1, 1, 1], r: [number, number, number] = [0, 0, 0]) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(...p);
  o.scale.set(...s);
  o.rotation.set(...r);
  o.castShadow = true;
  g.add(o);
  return o;
}

function printed(w: number, h: number, rough: number, draw: (g: CanvasRenderingContext2D) => void) {
  if (typeof document === 'undefined') return new THREE.MeshStandardMaterial();
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return new THREE.MeshPhysicalMaterial({ map: t, roughness: rough, clearcoat: rough < 0.5 ? 0.8 : 0 });
}

function card() {
  const g = new THREE.Group();
  const face = printed(512, 324, 0.3, (k) => {
    const bg = k.createLinearGradient(0, 0, 512, 324);
    bg.addColorStop(0, '#0f8a4a');
    bg.addColorStop(0.55, '#19a7c9');
    bg.addColorStop(1, '#1b5fb8');
    k.fillStyle = bg;
    k.fillRect(0, 0, 512, 324);
    // skyline and cable cars
    k.fillStyle = 'rgba(255,255,255,0.16)';
    for (let i = 0; i < 16; i++) k.fillRect(i * 34, 250 - ((i * 53) % 90), 27, 200);
    k.strokeStyle = 'rgba(255,255,255,0.6)';
    k.lineWidth = 3;
    k.beginPath();
    k.moveTo(0, 150);
    k.lineTo(512, 78);
    k.stroke();
    k.fillStyle = '#ffd23f';
    for (const x of [150, 340]) {
      k.beginPath();
      k.roundRect(x, 158 - x * 0.14, 36, 30, 7);
      k.fill();
    }
    k.fillStyle = '#fff';
    k.font = 'italic 900 52px Arial, sans-serif';
    k.fillText('La Tarjetica', 30, 64);
    k.font = '700 26px "Courier New", monospace';
    k.fillText('3130 0050 2024 0000', 30, 292);
  });
  const edge = plastic('#e9eef0', 0.4);
  put(g, new RoundedBoxGeometry(0.96, 0.61, 0.028, 3, 0.013), edge);
  for (const s of [0, Math.PI]) put(g, GEO.plane, face, [0, 0, s ? -0.0155 : 0.0155], [0.93, 0.58, 1], [0, s, 0]);
  return g;
}

/** Half-moon pastry with a crimped border and a blistered crust. */
function empanada() {
  const g = new THREE.Group();
  const geo = new THREE.SphereGeometry(1, 56, 28);
  const p = geo.attributes.position;
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const a = Math.atan2(v.y, v.x);
    const rim = Math.hypot(v.x, v.y);
    // lower half folded straight, thin border all along the curve
    const y = v.y < 0 ? v.y * 0.16 : v.y * 0.92;
    const crimp = rim > 0.86 && v.y > -0.1 ? Math.sin(a * 34) * 0.018 : 0;
    const body = rim > 0.86 ? 0.045 : 0.045 + 0.24 * Math.sqrt(Math.max(0, 1 - (rim / 0.86) ** 2)) * (0.75 + v.y * 0.3);
    const blister = Math.sin(v.x * 21 + v.y * 9) * Math.sin(v.y * 26 - v.x * 6) * 0.008;
    p.setXYZ(i, v.x * 0.52 * (1 + crimp), y * 0.52 * (1 + crimp) - 0.18, Math.sign(v.z) * body + blister);
    const toast = 0.5 + 0.5 * Math.sin(v.x * 9 + 1.3) * Math.sin(v.y * 11 + v.x * 4);
    c.set('#e0a13c').lerp(new THREE.Color('#a9591b'), toast * 0.45 + (rim > 0.86 ? 0.3 : 0));
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  put(g, geo, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.5 }));
  // little cup of ají
  put(g, new THREE.CylinderGeometry(0.11, 0.085, 0.12, 20), plastic('#f2efe8', 0.4), [0.42, -0.24, 0.16]);
  put(g, GEO.cyl, mat('#5f8f2c', { rough: 0.25 }), [0.42, -0.183, 0.16], [0.1, 0.008, 0.1]);
  for (let i = 0; i < 7; i++) put(g, GEO.box, mat(i % 2 ? '#c8291e' : '#dfe8c4', { rough: 0.4 }), [0.42 + Math.cos(i * 2.2) * 0.055, -0.176, 0.16 + Math.sin(i * 2.2) * 0.055], [0.02, 0.01, 0.014], [0, i, 0]);
  return g;
}

function coffee() {
  const g = new THREE.Group();
  const china = new THREE.MeshPhysicalMaterial({ color: '#f6f2ea', roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05 });
  const lathe = (pts: [number, number][]) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 40);
  put(g, lathe([[0, -0.2], [0.13, -0.2], [0.15, -0.17], [0.23, -0.06], [0.265, 0.1], [0.275, 0.19], [0.265, 0.195], [0.25, 0.1], [0.215, -0.04], [0.12, -0.15], [0, -0.16]]), china);
  put(g, lathe([[0, -0.235], [0.2, -0.235], [0.24, -0.225], [0.43, -0.165], [0.435, -0.155], [0.42, -0.155], [0.23, -0.205], [0, -0.21]]), china);
  put(g, new THREE.TorusGeometry(0.085, 0.021, 10, 24, Math.PI * 1.25), china, [0.27, 0.05, 0], [1, 1, 1], [0, 0, -1.95]);
  put(g, GEO.cyl, mat('#2a1409', { rough: 0.08 }), [0, 0.12, 0], [0.252, 0.004, 0.252]);
  put(g, new THREE.TorusGeometry(0.235, 0.011, 6, 32), mat('#8a5426', { rough: 0.3 }), [0, 0.121, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
  const steam = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.2, depthWrite: false });
  for (const [x, k] of [[-0.07, 1], [0.06, -1]] as const) {
    const path = new THREE.CatmullRomCurve3([0, 1, 2, 3].map((i) => new THREE.Vector3(x + Math.sin(i * 1.7) * 0.05 * k, 0.16 + i * 0.11, 0)));
    put(g, new THREE.TubeGeometry(path, 16, 0.018, 6), steam).castShadow = false;
  }
  return g;
}

/** Chrome bus horn: two trumpets on a bracket. */
function horn() {
  const g = new THREE.Group();
  const steel = chrome('#e6e9ec', 0.08);
  const trumpet = new THREE.LatheGeometry([[0.028, 0], [0.032, 0.3], [0.045, 0.52], [0.085, 0.68], [0.16, 0.76], [0.172, 0.765], [0.15, 0.75], [0.07, 0.67]].map(([x, y]) => new THREE.Vector2(x, y)), 32);
  put(g, trumpet, steel, [-0.42, 0.09, 0], [1, 1, 1], [0, 0, -Math.PI / 2]);
  put(g, trumpet, steel, [-0.34, -0.12, 0], [0.85, 0.85, 0.85], [0, 0, -Math.PI / 2]);
  put(g, GEO.capsule, plastic('#b3161d', 0.35), [-0.44, -0.01, 0], [0.075, 0.09, 0.075]);
  put(g, GEO.rbox, brushedMetal('#555a60', 0.6), [-0.12, -0.02, 0], [0.05, 0.3, 0.12]);
  return g;
}

/** High-top sneaker with little wings. */
function sneaker() {
  const g = new THREE.Group();
  const shoe = (x: number, turn: number) => {
    const s = new THREE.Group();
    const upper = plastic('#6c4cf0', 0.55);
    const white = plastic('#f4f2ee', 0.5);
    put(s, loftProfile([[-0.36, -0.13], [-0.36, -0.06], [-0.28, 0.0], [-0.1, 0.07], [0.02, 0.2], [0.03, 0.33], [0.23, 0.36], [0.26, 0.12], [0.27, -0.13]], 0.25, { squircle: 2.6, tumble: 0.3, tuck: 0.05, planTaper: 0.3, endRound: 0.3 }), upper);
    put(s, loftProfile([[-0.4, -0.2], [-0.41, -0.13], [-0.33, -0.09], [0.0, -0.1], [0.28, -0.08], [0.31, -0.13], [0.29, -0.2]], 0.29, { squircle: 3, tumble: 0.05, tuck: 0.1, planTaper: 0.3, endRound: 0.35 }), white);
    put(s, GEO.sphere, white, [0, -0.07, -0.3], [0.112, 0.06, 0.1]);
    for (let i = 0; i < 5; i++) put(s, GEO.capsule, white, [0, 0.035 + i * 0.062, -0.155 + i * 0.036], [0.01, 0.045, 0.01], [0, 0, Math.PI / 2]);
    put(s, GEO.cyl, mat('#16131f', { rough: 0.9 }), [0, 0.345, 0.13], [0.085, 0.02, 0.075]);
    for (const k of [-1, 1]) {
      // side stripe and wing feathers
      put(s, GEO.rbox, mat('#ffd23f', { rough: 0.4 }), [k * 0.121, 0.03, 0.02], [0.012, 0.05, 0.26], [0.45, 0, 0]);
      for (let f = 0; f < 4; f++) put(s, GEO.sphere, white, [k * (0.15 + f * 0.035), 0.2 + f * 0.045, 0.2 + f * 0.045], [0.018, 0.035, 0.15 - f * 0.018], [0.55 + f * 0.13, k * 0.45, 0]);
    }
    s.position.x = x;
    s.rotation.y = turn;
    g.add(s);
  };
  shoe(-0.19, 0.1);
  shoe(0.19, -0.1);
  return g;
}

/** Wad of notes with its paper band and a receipt stamped as paid. */
function payment() {
  const g = new THREE.Group();
  const note = printed(512, 232, 0.75, (k) => {
    k.fillStyle = '#7fb08a';
    k.fillRect(0, 0, 512, 232);
    k.strokeStyle = 'rgba(20,70,50,0.35)';
    for (let i = 0; i < 40; i++) {
      k.beginPath();
      for (let x = 0; x <= 512; x += 8) k.lineTo(x, i * 6 + Math.sin(x / 26 + i * 0.5) * 7);
      k.stroke();
    }
    k.fillStyle = '#e8efe0';
    k.beginPath();
    k.ellipse(380, 116, 74, 88, 0, 0, 7);
    k.fill();
    k.fillStyle = '#285a43';
    k.font = '900 74px Arial, sans-serif';
    k.fillText('100', 28, 92);
    k.font = '700 26px Arial, sans-serif';
    k.fillText('MIL PESITOS', 28, 132);
    k.fillText('BANCO DE LA NEA', 28, 204);
    // a little bird instead of a portrait
    k.beginPath();
    k.ellipse(380, 124, 34, 24, -0.4, 0, 7);
    k.ellipse(408, 96, 15, 13, 0, 0, 7);
    k.fill();
  });
  const edge = printed(64, 64, 0.8, (k) => {
    k.fillStyle = '#dfe8d9';
    k.fillRect(0, 0, 64, 64);
    k.fillStyle = 'rgba(40,80,55,0.45)';
    for (let i = 0; i < 64; i += 3) k.fillRect(0, i, 64, 1);
  });
  for (let i = 0; i < 3; i++) put(g, GEO.box, [edge, edge, note, note, edge, edge], [i * 0.015, -0.2 + i * 0.1, i * -0.012], [0.86, 0.085, 0.4], [0, (i - 1) * 0.09, 0]);
  put(g, GEO.box, mat('#c8261c', { rough: 0.7 }), [0.01, -0.1, -0.01], [0.13, 0.3, 0.43]);
  const receipt = printed(256, 340, 0.8, (k) => {
    k.fillStyle = '#fbfaf5';
    k.fillRect(0, 0, 256, 340);
    k.fillStyle = '#222';
    k.textAlign = 'center';
    k.font = '900 26px Arial, sans-serif';
    k.fillText('CUOTA', 128, 42);
    k.font = '18px "Courier New", monospace';
    ['Pañales', 'Lonchera', 'Uniforme', 'Arriendo'].forEach((l, i) => k.fillText(`${l} ....... $$`, 128, 84 + i * 28));
    k.save();
    k.translate(128, 246);
    k.rotate(-0.25);
    k.strokeStyle = k.fillStyle = '#1f9a4c';
    k.lineWidth = 7;
    k.strokeRect(-98, -36, 196, 66);
    k.font = '900 46px Arial, sans-serif';
    k.fillText('ABONO', 0, 14);
    k.restore();
  });
  // two sheets back to back, so the text is never mirrored
  const sheet = new THREE.PlaneGeometry(0.42, 0.56);
  for (const turn of [0, Math.PI]) put(g, sheet, receipt, [0, 0.33, turn ? -0.002 : 0.002], [1, 1, 1], [0, turn, turn ? -0.1 : 0.1]);
  return g;
}

export function buildPickupModel(type: PowerUpType): THREE.Group {
  return sharedModel(`pickup-${type}`, () => {
    switch (type) {
      case 'metrocable': {
        const g = new THREE.Group();
        const c = gondola('#e9ab12');
        c.scale.setScalar(0.4);
        c.position.y = -0.2;
        g.add(c);
        put(g, GEO.cylLow, brushedMetal('#33373c', 0.6), [0, 0.66, 0], [0.016, 1.5, 0.016], [Math.PI / 2, 0, 0]);
        return g;
      }
      case 'moto': {
        const g = new THREE.Group();
        const m = buildMoto('#d62828', '#ffd23f').group;
        m.scale.setScalar(0.55);
        m.position.y = -0.4;
        g.add(m);
        return g;
      }
      case 'tarjeta':
        return card();
      case 'empanada':
        return empanada();
      case 'tintico':
        return coffee();
      case 'pito':
        return horn();
      case 'tenis':
        return sneaker();
      case 'abono':
        return payment();
    }
  });
}
