import * as THREE from 'three';
import { rider } from '../characters/crowd';
import { carBody } from './bodywork';
import { GEO, mat, roundPolygon, smoothNormals } from '../world/assets';
import { loftProfile, type LoftOpts } from '../world/loft';
import { brushedMetal, carPaint, chrome, glass, plastic, rubber } from '../world/vehicleMaterials';

/**
 * Street vehicles modelled on what actually drives through Medellín: small yellow
 * hatchback taxis, private cars, colourful "busetas" with route boards, the Metro's
 * silver trains, the Ayacucho tram and the 100–150 cc work motorbikes whose riders wear
 * the reflective vest with the plate number. All shapes, liveries and plates are original
 * (no real logos, brands or plate numbers) and are built once and cached.
 */

const geoCache = new Map<string, THREE.BufferGeometry>();
const texCache = new Map<string, THREE.Texture | null>();
const matCache = new Map<string, THREE.Material>();

/**
 * Side-profile polygon (z along the length, y up) turned into a body across the width (x):
 * a smooth loft with curved sides by default, or a bevelled extrusion when `loft` is false
 * (thin flat parts such as a windscreen pane).
 */
function profile(key: string, pts: [number, number][], width: number, bevel = 0.04, loft: LoftOpts | false = {}) {
  const k = key + width.toFixed(2);
  let g = geoCache.get(k);
  if (!g && loft) {
    g = loftProfile(pts, width, loft);
    geoCache.set(k, g);
  }
  if (!g) {
    const shape = new THREE.Shape(roundPolygon(pts, 2, 0.16).map(([z, y]) => new THREE.Vector2(z, y)));
    g = new THREE.ExtrudeGeometry(shape, {
      depth: width - bevel * 2,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 4,
      curveSegments: 6,
    });
    g.rotateY(-Math.PI / 2);
    g.translate((width - bevel * 2) / 2, 0, 0);
    g = smoothNormals(g, 45);
    geoCache.set(k, g);
  }
  return g;
}

function canvasTexture(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  if (texCache.has(key)) return texCache.get(key)!;
  if (typeof document === 'undefined') {
    texCache.set(key, null);
    return null;
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  texCache.set(key, t);
  return t;
}

function texMat(key: string, tex: THREE.Texture | null, fallback: string, o: { rough?: number; metal?: number; emissive?: boolean } = {}) {
  let m = matCache.get(key);
  if (!m) {
    m = tex
      ? new THREE.MeshStandardMaterial({
          map: tex,
          roughness: o.rough ?? 0.5,
          metalness: o.metal ?? 0,
          emissiveMap: o.emissive ? tex : null,
          emissive: o.emissive ? new THREE.Color('#ffffff') : new THREE.Color(0),
          emissiveIntensity: o.emissive ? 0.9 : 0,
        })
      : mat(fallback);
    matCache.set(key, m);
  }
  return m;
}

function add(g: THREE.Object3D, geo: THREE.BufferGeometry, material: THREE.Material, pos: [number, number, number], scale: [number, number, number] = [1, 1, 1], rot: [number, number, number] = [0, 0, 0]) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(...pos);
  m.scale.set(...scale);
  m.rotation.set(...rot);
  m.castShadow = true;
  g.add(m);
  return m;
}

const paint = (c: string) => carPaint(c);
const GLASS = () => glass('#1f2d3a');
const TRIM = () => plastic('#18191b', 0.95);
const CHROME = () => chrome('#d6dade', 0.08);
const RUBBER = () => rubber();
const HEAD = () => mat('#fffbe8', { emissive: '#fff3c4', emissiveIntensity: 1.8, rough: 0.1 });
const TAIL = () => mat('#b91c1c', { emissive: '#ff2a2a', emissiveIntensity: 1.2, rough: 0.2 });

// ── plates ─────────────────────────────────────────────────────────────────────

/** Colombian-style plate: yellow for private cars, white for public service. Letters are invented. */
function plateMat(kind: 'private' | 'public', n: number) {
  const code = kind === 'private' ? ['NEA', 'CUO', 'PAR', 'LUN'][n % 4] : ['TAX', 'SPV', 'TPC', 'BUS'][n % 4];
  const num = String(100 + ((n * 137) % 900));
  const tex = canvasTexture(`plate-${kind}-${n % 8}`, 256, 128, (g) => {
    g.fillStyle = kind === 'private' ? '#f7c600' : '#f4f4f4';
    g.fillRect(0, 0, 256, 128);
    g.strokeStyle = '#111';
    g.lineWidth = 8;
    g.strokeRect(6, 6, 244, 116);
    g.fillStyle = '#111';
    g.font = 'bold 66px "Arial Narrow", Arial, sans-serif';
    g.textAlign = 'center';
    g.fillText(`${code}·${num}`, 128, 82);
    g.font = 'bold 20px Arial, sans-serif';
    g.fillText('MEDELLÍN', 128, 112);
  });
  return texMat(`plate-${kind}-${n % 8}`, tex, '#f7c600', { rough: 0.4 });
}

const TYRE = new THREE.LatheGeometry([[0.62, -0.5], [0.9, -0.52], [0.985, -0.42], [1, -0.25], [1, 0.25], [0.985, 0.42], [0.9, 0.52], [0.62, 0.5]].map(([x, y]) => new THREE.Vector2(x, y)), 36);
/** Five-spoke alloy, unit radius, facing +y. */
const ALLOY = (() => {
  const s = new THREE.Shape().absarc(0, 0, 0.66, 0, Math.PI * 2);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const h = new THREE.Path();
    h.absarc(0, 0, 0.55, a + 0.2, a + Math.PI * 0.4 - 0.2);
    h.absarc(0, 0, 0.2, a + Math.PI * 0.4 - 0.42, a + 0.42, true);
    h.closePath();
    s.holes.push(h);
  }
  return new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 20 }).rotateX(-Math.PI / 2);
})();

function wheel(g: THREE.Object3D, x: number, y: number, z: number, r: number, width: number, hubColor = '#b9bec4') {
  const out = Math.sign(x) || 1;
  const turn: [number, number, number] = [0, 0, (-out * Math.PI) / 2];
  add(g, TYRE, rubber(), [x, y, z], [r, width, r], turn).castShadow = true;
  add(g, GEO.cyl, mat('#141516', { rough: 0.7 }), [x + out * width * 0.12, y, z], [r * 0.63, width * 0.5, r * 0.63], turn);
  add(g, ALLOY, brushedMetal(hubColor, 0.7), [x + out * width * 0.38, y, z], [r, r, r], turn);
}

// ── cars ───────────────────────────────────────────────────────────────────────

/** Compact 5-door hatchback, the typical Medellín taxi/private car silhouette. Front faces -z. */
export function buildCar(w: number, d: number, color: string, taxi: boolean, variant: number) {
  const g = new THREE.Group();
  const z = (t: number) => t * d;
  g.add(carBody(w, d, color, taxi));
  for (const sx of [-1, 1]) {
    // mirrors on short stalks
    add(g, GEO.sphere, paint(color), [sx * (w / 2 + 0.06), 1.03, z(-0.165)], [0.11, 0.075, 0.07]);
    add(g, GEO.rbox, TRIM(), [sx * (w / 2 - 0.03), 0.985, z(-0.16)], [0.12, 0.03, 0.05]);
  }
  const plate = plateMat(taxi ? 'public' : 'private', variant);
  add(g, GEO.rbox, plate, [0, 0.43, z(-0.5) - 0.012], [0.42, 0.14, 0.012]);
  add(g, GEO.rbox, plate, [0, 0.7, z(0.5) + 0.004], [0.42, 0.14, 0.012], [0, Math.PI, 0]);
  if (taxi) {
    const sign = canvasTexture('taxi-sign', 256, 64, (c) => {
      c.fillStyle = '#fefefe';
      c.fillRect(0, 0, 256, 64);
      c.fillStyle = '#111';
      c.font = 'bold 50px Arial, sans-serif';
      c.textAlign = 'center';
      c.fillText('TAXI', 128, 50);
    });
    add(g, GEO.rbox, texMat('taxi-sign', sign, '#ffffff', { emissive: true }), [0, 1.58, z(0.06)], [0.56, 0.15, 0.16]);
    add(g, GEO.rbox, TRIM(), [0, 1.5, z(0.06)], [0.64, 0.03, 0.2]);
  }
  for (const sx of [-1, 1]) for (const t of [-0.31, 0.31]) wheel(g, sx * (w / 2 - 0.1), 0.32, z(t), 0.32, 0.22);
  return g;
}

// ── buseta (urban minibus) ─────────────────────────────────────────────────────

const ROUTES = ['CENTRO · BELÉN', 'ROBLEDO · CENTRO', 'MANRIQUE · PARQUE', 'ENVIGADO · ESTACIÓN', 'LAURELES · CENTRO', 'ARANJUEZ · CENTRO'];
const BUS_LIVERIES: [string, string, string][] = [
  ['#f8f8f5', '#16a34a', '#facc15'],
  ['#fef3c7', '#dc2626', '#1d4ed8'],
  ['#ffffff', '#2563eb', '#f97316'],
  ['#fde047', '#15803d', '#dc2626'],
  ['#f97316', '#1e3a8a', '#fef3c7'],
];

/**
 * Side livery. The canvas right edge is the front of the bus on the kerb side (where the
 * passenger door is) and the canvas left edge is the front on the other side.
 */
function busSideTexture(v: number, door: boolean) {
  const [base, a, b] = BUS_LIVERIES[v % BUS_LIVERIES.length];
  return canvasTexture(`bus-side-${v % BUS_LIVERIES.length}-${door ? 1 : 0}`, 1024, 320, (g) => {
    g.fillStyle = base;
    g.fillRect(0, 0, 1024, 320);
    // decorative swooshes, hand-painted style
    for (const [col, y0, amp] of [
      [a, 230, 30],
      [b, 205, 22],
      [a, 120, 10],
    ] as const) {
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(0, y0);
      for (let x = 0; x <= 1024; x += 16) g.lineTo(x, y0 + Math.sin(x / 140) * amp);
      g.lineTo(1024, y0 + 24);
      for (let x = 1024; x >= 0; x -= 16) g.lineTo(x, y0 + 24 + Math.sin(x / 140 + 0.5) * amp * 0.6);
      g.fill();
    }
    // window band with rubber-framed panes
    g.fillStyle = '#121a22';
    g.fillRect(0, 22, 1024, 92);
    for (let i = 0; i < 7; i++) {
      if (door && i === 6) continue;
      const x = 40 + i * 135;
      const grd = g.createLinearGradient(x, 26, x + 120, 110);
      grd.addColorStop(0, '#6d8295');
      grd.addColorStop(0.5, '#25323f');
      grd.addColorStop(1, '#141c24');
      g.fillStyle = grd;
      g.fillRect(x, 28, 118, 80);
      g.fillStyle = '#0a0d10';
      g.fillRect(x + 57, 28, 4, 80);
    }
    if (door) {
      g.fillStyle = '#1b232b';
      g.fillRect(914, 22, 90, 270);
      g.fillStyle = '#4b5c6c';
      g.fillRect(922, 30, 34, 250);
      g.fillRect(962, 30, 34, 250);
    }
    // company name (invented) and fleet number
    g.fillStyle = '#111';
    g.font = 'bold italic 42px Arial, sans-serif';
    g.fillText('Transportes La Cuota', 260, 182);
    g.font = 'bold 34px Arial, sans-serif';
    g.fillText(`N° ${String(10 + ((v * 37) % 89)).padStart(3, '0')}`, 860, 300);
    // wheel arches
    g.fillStyle = '#101010';
    for (const cx of [210, 820]) {
      g.beginPath();
      g.arc(cx, 330, 80, Math.PI, 0);
      g.fill();
    }
    // grime at the bottom
    const dirt = g.createLinearGradient(0, 320, 0, 250);
    dirt.addColorStop(0, 'rgba(60,50,40,0.45)');
    dirt.addColorStop(1, 'rgba(60,50,40,0)');
    g.fillStyle = dirt;
    g.fillRect(0, 250, 1024, 70);
  });
}

function routeBoardTexture(v: number) {
  return canvasTexture(`route-${v % ROUTES.length}`, 512, 64, (g) => {
    g.fillStyle = '#0b0b0b';
    g.fillRect(0, 0, 512, 64);
    g.fillStyle = '#ffb000';
    g.font = 'bold 40px "Arial Narrow", Arial, sans-serif';
    g.textAlign = 'center';
    g.fillText(ROUTES[v % ROUTES.length], 256, 47);
  });
}

/** Front faces -z. Roof top sits at `top` so the walkable roof matches the collision box. */
export function buildBuseta(w: number, d: number, top: number, v: number) {
  const g = new THREE.Group();
  const [base] = BUS_LIVERIES[v % BUS_LIVERIES.length];
  const bodyH = top - 0.45;
  add(g, GEO.rbox, paint(base), [0, 0.45 + bodyH / 2, 0], [w, bodyH, d]);
  // livery panels on both sides (front of the bus is the left of the canvas on the right side)
  const right = texMat(`bus-side-r-${v % 5}`, busSideTexture(v, true), base, { rough: 0.4 });
  const left = texMat(`bus-side-l-${v % 5}`, busSideTexture(v, false), base, { rough: 0.4 });
  const sideH = bodyH * 0.98;
  add(g, GEO.plane, right, [w / 2 + 0.01, 0.45 + sideH / 2, 0], [d * 0.99, sideH, 1], [0, Math.PI / 2, 0]).castShadow = false;
  add(g, GEO.plane, left, [-w / 2 - 0.01, 0.45 + sideH / 2, 0], [d * 0.99, sideH, 1], [0, -Math.PI / 2, 0]).castShadow = false;
  // windscreen, route board and front mask
  add(g, GEO.rbox, GLASS(), [0, 0.45 + bodyH * 0.66, -d / 2 - 0.02], [w * 0.92, bodyH * 0.42, 0.05]);
  add(g, GEO.rbox, texMat(`route-${v % ROUTES.length}`, routeBoardTexture(v), '#111', { emissive: true }), [0, 0.45 + bodyH * 0.93, -d / 2 - 0.03], [w * 0.86, 0.26, 0.04]);
  add(g, GEO.rbox, TRIM(), [0, 0.42, -d / 2 - 0.08], [w, 0.34, 0.16]);
  add(g, GEO.rbox, TRIM(), [0, 0.42, d / 2 + 0.08], [w, 0.34, 0.16]);
  add(g, GEO.rbox, mat('#222', { rough: 0.5 }), [0, 0.85, -d / 2 - 0.02], [w * 0.5, 0.22, 0.04]);
  for (const sx of [-1, 1]) {
    add(g, GEO.rbox, HEAD(), [sx * w * 0.36, 0.85, -d / 2 - 0.03], [0.32, 0.2, 0.05]);
    add(g, GEO.rbox, TAIL(), [sx * w * 0.4, 1.1, d / 2 + 0.03], [0.2, 0.36, 0.05]);
    // big mirrors on arms
    add(g, GEO.rbox, TRIM(), [sx * (w / 2 + 0.25), 0.45 + bodyH * 0.7, -d / 2 + 0.2], [0.5, 0.04, 0.04]);
    add(g, GEO.rbox, TRIM(), [sx * (w / 2 + 0.48), 0.45 + bodyH * 0.6, -d / 2 + 0.2], [0.06, 0.45, 0.22]);
  }
  // rear window, plate and the roof hatch / rack
  add(g, GEO.rbox, GLASS(), [0, 0.45 + bodyH * 0.68, d / 2 + 0.02], [w * 0.8, bodyH * 0.34, 0.04]);
  add(g, GEO.rbox, plateMat('public', v + 3), [0, 0.72, d / 2 + 0.17], [0.45, 0.15, 0.01], [0, Math.PI, 0]);
  add(g, GEO.rbox, mat('#d1d5db', { rough: 0.4, metal: 0.5 }), [0, top + 0.03, d * 0.1], [w * 0.5, 0.06, 1.2]);
  for (const sx of [-1, 1]) for (const t of [-0.32, 0.3]) wheel(g, sx * (w / 2 - 0.15), 0.48, d * t, 0.48, 0.3, '#9ca3af');
  return g;
}

// ── metro train & tram ─────────────────────────────────────────────────────────

function railSideTexture(tram: boolean) {
  return canvasTexture(`rail-side-${tram ? 'tram' : 'metro'}`, 1024, 256, (g) => {
    // brushed stainless / white body
    const base = g.createLinearGradient(0, 0, 0, 256);
    if (tram) {
      base.addColorStop(0, '#fbfbfb');
      base.addColorStop(1, '#e8eaec');
    } else {
      base.addColorStop(0, '#dfe3e6');
      base.addColorStop(0.5, '#c9ced3');
      base.addColorStop(1, '#b7bdc3');
    }
    g.fillStyle = base;
    g.fillRect(0, 0, 1024, 256);
    if (!tram) {
      for (let y = 0; y < 256; y += 6) {
        g.fillStyle = 'rgba(255,255,255,0.08)';
        g.fillRect(0, y, 1024, 2);
      }
    }
    // windows band
    for (let i = 0; i < 6; i++) {
      const x = 40 + i * 170;
      const grd = g.createLinearGradient(x, 40, x + 140, 130);
      grd.addColorStop(0, '#7e93a6');
      grd.addColorStop(0.5, '#25313d');
      grd.addColorStop(1, '#10161c');
      g.fillStyle = grd;
      g.beginPath();
      g.roundRect(x, 42, 130, 82, 10);
      g.fill();
    }
    // double sliding doors
    for (const x of [175, 685]) {
      g.fillStyle = '#9aa2a9';
      g.fillRect(x - 4, 30, 88, 220);
      g.fillStyle = '#26313b';
      g.fillRect(x + 4, 42, 34, 110);
      g.fillRect(x + 46, 42, 34, 110);
      g.fillStyle = '#6b737b';
      g.fillRect(x + 40, 30, 2, 220);
    }
    // livery stripes: green on the Metro, green + yellow accents on the tram (no logos)
    g.fillStyle = tram ? '#0f8a3c' : '#159447';
    g.fillRect(0, 150, 1024, tram ? 26 : 18);
    g.fillStyle = tram ? '#b6d433' : '#f2c300';
    g.fillRect(0, tram ? 180 : 172, 1024, 6);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(0, 244, 1024, 12);
  });
}

/** Multi-car Metro train or tram. Front faces -z; roof at `top` is walkable. */
export function buildRail(w: number, d: number, top: number, tram: boolean) {
  const g = new THREE.Group();
  const cars = tram ? 2 : 3;
  const gap = 0.35;
  const noseLen = 0.95; // the sloped cab fits inside the collision length
  const carLen = (d - noseLen - gap * (cars - 1)) / cars;
  const floor = tram ? 0.35 : 0.9;
  const bodyH = top - floor - 0.12;
  const bodyCol = tram ? '#f7f8f9' : '#c9ced3';
  const side = texMat(`rail-side-${tram}`, railSideTexture(tram), bodyCol, { rough: tram ? 0.35 : 0.25, metal: tram ? 0.1 : 0.6 });
  for (let c = 0; c < cars; c++) {
    const z = -d / 2 + noseLen + carLen / 2 + c * (carLen + gap);
    add(g, GEO.rbox, paint(bodyCol), [0, floor + bodyH / 2, z], [w, bodyH, carLen]);
    for (const sx of [-1, 1]) {
      const p = add(g, GEO.plane, side, [sx * (w / 2 + 0.01), floor + bodyH / 2, z], [carLen * 0.99, bodyH * 0.98, 1], [0, (sx * Math.PI) / 2, 0]);
      p.castShadow = false;
    }
    // curved roof edge + roof equipment boxes
    add(g, GEO.rbox, paint(bodyCol), [0, top - 0.06, z], [w * 0.9, 0.12, carLen * 0.98]);
    add(g, GEO.rbox, mat('#8d949b', { rough: 0.5, metal: 0.5 }), [0, top + 0.12, z], [w * 0.45, 0.24, carLen * 0.25]);
    // underframe and bogies
    add(g, GEO.rbox, mat('#2b2f33', { rough: 0.8 }), [0, floor - 0.2, z], [w * 0.85, 0.4, carLen * 0.9]);
    if (!tram) {
      for (const t of [-0.35, 0.35]) {
        add(g, GEO.rbox, mat('#1f2326', { rough: 0.8 }), [0, 0.42, z + carLen * t], [w * 0.8, 0.45, 2.2]);
        for (const sx of [-1, 1]) for (const dz of [-0.7, 0.7]) wheel(g, sx * w * 0.38, 0.42, z + carLen * t + dz, 0.4, 0.12, '#555');
      }
    } else {
      // low-floor tram: skirts hide the wheels
      add(g, GEO.rbox, mat('#3a3f44', { rough: 0.6 }), [0, 0.22, z], [w * 0.98, 0.3, carLen * 0.95]);
    }
    // gangway bellows between cars
    if (c < cars - 1) add(g, GEO.rbox, mat('#1c1c1c', { rough: 0.9 }), [0, floor + bodyH / 2, z + carLen / 2 + gap / 2], [w * 0.8, bodyH * 0.85, gap + 0.05]);
  }
  // cab: sloped nose with a big windscreen and headlights
  const zf = -d / 2 + noseLen;
  const nose = profile(
    `rail-nose-${tram}`,
    [
      [0, floor],
      [0, top],
      [-0.25, top - 0.05],
      [-0.9, floor + bodyH * 0.5],
      [-0.95, floor],
    ],
    w,
    0.02,
    { squircle: 6, tumble: 0.12, tuck: 0.02, planTaper: 0.18, endRound: 0.06 },
  );
  add(g, nose, paint(tram ? '#f7f8f9' : '#d8dcdf'), [0, 0, zf]);
  // windscreen lying on the sloped nose
  const A: [number, number] = [-0.25, top - 0.05];
  const B: [number, number] = [-0.9, floor + bodyH * 0.5];
  const dz = B[0] - A[0];
  const dy = B[1] - A[1];
  const len = Math.hypot(dz, dy);
  const n: [number, number] = [dy / len, -dz / len]; // outward (forward and up)
  const lerp = (t: number, o: number): [number, number] => [A[0] + dz * t + n[0] * o, A[1] + dy * t + n[1] * o];
  const wind = profile(`rail-wind-${tram}`, [lerp(0.1, 0.025), lerp(0.85, 0.025), lerp(0.85, 0.06), lerp(0.1, 0.06)], w * 0.84, 0.01, false);
  add(g, wind, GLASS(), [0, 0, zf]);
  add(g, GEO.rbox, mat(tram ? '#0f8a3c' : '#159447'), [0, floor + bodyH * 0.38, zf - 0.97], [w * 0.95, 0.18, 0.04], [-0.08, 0, 0]);
  for (const sx of [-1, 1]) add(g, GEO.rbox, HEAD(), [sx * w * 0.34, floor + bodyH * 0.2, zf - 0.99], [0.32, 0.14, 0.04]);
  // destination display
  const dest = canvasTexture(`dest-${tram}`, 256, 48, (c) => {
    c.fillStyle = '#050505';
    c.fillRect(0, 0, 256, 48);
    c.fillStyle = '#ff9d00';
    c.font = 'bold 30px "Arial Narrow", Arial, sans-serif';
    c.textAlign = 'center';
    c.fillText(tram ? 'ORIENTE' : 'NIQUÍA', 128, 36);
  });
  add(g, GEO.rbox, texMat(`dest-${tram}`, dest, '#111', { emissive: true }), [0, top - 0.2, zf - 0.12], [w * 0.5, 0.2, 0.04]);
  // pantograph
  const pz = tram ? -d * 0.15 : zf + carLen * 0.5;
  add(g, GEO.rbox, mat('#3b3f44', { metal: 0.6, rough: 0.4 }), [0, top + 0.3, pz], [0.05, 0.05, 1.2], [0.5, 0, 0]);
  add(g, GEO.rbox, mat('#3b3f44', { metal: 0.6, rough: 0.4 }), [0, top + 0.6, pz + 0.1], [0.05, 0.05, 1.0], [-0.6, 0, 0]);
  add(g, GEO.rbox, mat('#2b2f33', { metal: 0.6, rough: 0.4 }), [0, top + 0.85, pz - 0.05], [1.3, 0.05, 0.1]);
  return g;
}

// ── work motorbike ─────────────────────────────────────────────────────────────

function vestTexture(v: number) {
  return canvasTexture(`vest-${v % 4}`, 128, 128, (g) => {
    g.fillStyle = '#d7f20f';
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#c9cfd4';
    g.fillRect(0, 30, 128, 12);
    g.fillRect(0, 96, 128, 12);
    g.fillStyle = '#111';
    g.font = 'bold 30px "Arial Narrow", Arial, sans-serif';
    g.textAlign = 'center';
    g.fillText(['NEA27D', 'PAR42C', 'CUO15A', 'LUN88B'][v % 4], 64, 80);
  });
}

/** 125 cc street bike with rider: helmet, reflective vest with the plate number, jeans. Front -z. */
export function buildMoto(v: number) {
  const g = new THREE.Group();
  const col = ['#c1121f', '#111827', '#1d4ed8', '#e5e7eb'][v % 4];
  for (const z of [-0.64, 0.6]) {
    add(g, MOTO_TYRE, RUBBER(), [0, 0.31, z], [1, 1, 1], [0, Math.PI / 2, 0]);
    add(g, ALLOY, brushedMetal('#33363b', 0.6), [0.03, 0.31, z], [0.37, 0.37, 0.37], [0, 0, -Math.PI / 2]);
    add(g, ALLOY, brushedMetal('#33363b', 0.6), [-0.03, 0.31, z], [0.37, 0.37, 0.37], [0, 0, Math.PI / 2]);
  }
  const body = (key: string, pts: [number, number][], width: number, o: LoftOpts = {}) => add(g, profile(`work-${key}`, pts, width, 0.02, { squircle: 3, tumble: 0.22, tuck: 0.2, endRound: 0.22, planTaper: 0.3, ...o }), paint(col), [0, 0, 0]);
  body('tank', [[-0.4, 0.8], [-0.36, 0.97], [-0.12, 1.0], [0.06, 0.9], [0.06, 0.78]], 0.32);
  body('tail', [[0.28, 0.72], [0.3, 0.84], [0.8, 0.94], [0.86, 0.9], [0.6, 0.74]], 0.2);
  body('fender', [[-0.95, 0.56], [-0.8, 0.66], [-0.62, 0.68], [-0.48, 0.62], [-0.62, 0.64], [-0.8, 0.62]], 0.15);
  add(g, profile('work-seat', [[0.0, 0.82], [0.04, 0.9], [0.3, 0.88], [0.74, 0.96], [0.76, 0.9], [0.3, 0.8]], 0.27, 0.02, { squircle: 3, tumble: 0.2, tuck: 0.1, endRound: 0.2, planTaper: 0.3 }), plastic('#141414', 0.9), [0, 0, 0]);
  // engine: crankcase, finned barrel and exhaust
  const alloy = brushedMetal('#8f9499', 0.6);
  add(g, GEO.rbox, alloy, [0, 0.4, 0.02], [0.24, 0.2, 0.36]);
  for (let i = 0; i < 6; i++) add(g, GEO.rbox, brushedMetal('#5b5f64', 0.7), [0, 0.52 + i * 0.035, -0.09 - i * 0.01], [0.2, 0.014, 0.2]);
  add(g, GEO.cyl, alloy, [0.13, 0.4, 0.06], [0.1, 0.04, 0.1], [0, 0, Math.PI / 2]);
  const steel = brushedMetal('#3a3d41', 0.6);
  add(g, GEO.capsule, CHROME(), [0.16, 0.37, 0.52], [0.045, 0.16, 0.045], [Math.PI / 2 - 0.16, 0, 0]);
  add(g, GEO.cylLow, CHROME(), [0.14, 0.31, 0.14], [0.022, 0.5, 0.022], [Math.PI / 2, 0, 0]);
  for (const sx of [-1, 1]) {
    add(g, GEO.cylLow, CHROME(), [sx * 0.085, 0.64, -0.53], [0.02, 0.72, 0.02], [0.32, 0, 0]); // fork
    add(g, GEO.cylLow, steel, [sx * 0.09, 0.34, 0.4], [0.02, 0.46, 0.02], [Math.PI / 2, 0, 0]); // swingarm
    add(g, GEO.cylLow, CHROME(), [sx * 0.12, 0.56, 0.53], [0.022, 0.42, 0.022], [-0.25, 0, 0]); // shock
    add(g, GEO.cylLow, TRIM(), [sx * 0.33, 1.0, -0.3], [0.02, 0.13, 0.02], [0, 0, Math.PI / 2]); // grips
    add(g, GEO.cylLow, TRIM(), [sx * 0.27, 1.1, -0.34], [0.006, 0.2, 0.006], [0, 0, sx * -0.3]);
    add(g, GEO.sphere, TRIM(), [sx * 0.31, 1.21, -0.34], [0.065, 0.045, 0.014]); // mirrors
    add(g, GEO.sphereLow, mat('#ff9d2e', { emissive: '#ff8a00', emissiveIntensity: 0.5 }), [sx * 0.15, 0.86, 0.78], [0.03, 0.02, 0.035]);
    add(g, GEO.rbox, steel, [sx * 0.2, 0.33, -0.12], [0.14, 0.025, 0.05]); // pegs
  }
  add(g, GEO.cylLow, CHROME(), [0, 1.0, -0.36], [0.014, 0.6, 0.014], [0, 0, Math.PI / 2]);
  add(g, GEO.sphere, paint(col), [0, 0.92, -0.52], [0.13, 0.12, 0.12]);
  add(g, GEO.cyl, HEAD(), [0, 0.92, -0.61], [0.09, 0.05, 0.09], [Math.PI / 2, 0, 0]);
  add(g, GEO.rbox, TAIL(), [0, 0.9, 0.87], [0.13, 0.06, 0.03]);
  add(g, GEO.rbox, plateMat('private', v + 5), [0, 0.72, 0.86], [0.22, 0.13, 0.01], [-0.2, Math.PI, 0]);
  const who = rider(v % 2 ? 'moto2' : 'moto1');
  who.position.set(0, 0.95, 0.16);
  g.add(who);
  // the plate number on the back of the vest, as the law asks
  add(who, VEST_BACK, texMat(`vest-${v % 4}`, vestTexture(v), '#d7f20f', { rough: 0.7 }), [0, 0.33, 0.115], [0.3, 0.3, 1], [-0.12, 0, 0]);
  return g;
}

/** Public bicycle of the city's free system, with somebody riding it. */
export function buildBicycle(v: number) {
  const g = new THREE.Group();
  const frame = paint(v % 2 ? '#1f9d63' : '#f07a1a');
  const V = (y: number, z: number, x = 0) => new THREE.Vector3(x, y, z);
  const bar = (a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) => {
    const d = b.clone().sub(a);
    const t = add(g, GEO.cylLow, m, [0, 0, 0], [r, d.length(), r]);
    t.position.copy(a).addScaledVector(d, 0.5);
    t.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    return t;
  };
  const head = V(0.86, -0.42);
  const crank = V(0.3, 0.06);
  const saddle = V(0.98, 0.24);
  for (const z of [-0.55, 0.55]) {
    add(g, BIKE_TYRE, RUBBER(), [0, 0.34, z], [1, 1, 1], [0, Math.PI / 2, 0]);
    add(g, BIKE_RIM, CHROME(), [0, 0.34, z], [1, 1, 1], [0, Math.PI / 2, 0]);
    for (let i = 0; i < 9; i++) add(g, GEO.cylLow, CHROME(), [0, 0.34, z], [0.0025, 0.62, 0.0025], [(i / 9) * Math.PI, 0, 0]).castShadow = false;
    // mudguard
    add(g, BIKE_GUARD, frame, [0, 0.34, z], [1, 1, 1], [0, Math.PI / 2, 0]);
  }
  bar(head, crank, 0.03, frame);
  bar(V(0.7, -0.4), V(0.5, 0.12), 0.024, frame);
  bar(crank, saddle, 0.02, frame);
  for (const x of [-0.045, 0.045]) {
    bar(V(0.34, 0.55, x), V(0.3, 0.06, x), 0.012, frame);
    bar(V(0.34, 0.55, x), V(0.72, 0.18, x), 0.012, frame);
    bar(V(0.34, -0.55, x), V(0.78, -0.44, x), 0.014, frame);
  }
  bar(head, V(1.12, -0.36), 0.016, CHROME());
  bar(V(1.14, -0.33, -0.28), V(1.14, -0.33, 0.28), 0.013, CHROME());
  for (const sx of [-1, 1]) {
    bar(V(1.14, -0.33, sx * 0.27), V(1.12, -0.24, sx * 0.3), 0.017, TRIM());
    add(g, GEO.rbox, TRIM(), [sx * 0.13, sx < 0 ? 0.13 : 0.46, sx < 0 ? 0.02 : 0.0], [0.09, 0.02, 0.08]);
  }
  add(g, GEO.cyl, TRIM(), [0.05, 0.3, 0.06], [0.09, 0.012, 0.09], [0, 0, Math.PI / 2]);
  add(g, profile('bike-saddle', [[0.02, 0.95], [0.04, 1.0], [0.3, 1.02], [0.34, 0.97]], 0.19, 0.02, { squircle: 2.6, tumble: 0.2, tuck: 0.4, endRound: 0.3, planTaper: 0.5 }), plastic('#17181a', 0.8), [0, 0, 0]);
  // front basket
  for (let k = 0; k < 4; k++) add(g, GEO.rbox, frame, [0, 0.86 + k * 0.06, -0.62], [0.34, 0.012, 0.24]).castShadow = k === 3;
  for (const x of [-0.16, -0.05, 0.05, 0.16]) for (const z of [-0.73, -0.51]) add(g, GEO.cylLow, frame, [x, 0.95, z], [0.006, 0.2, 0.006]);
  add(g, GEO.sphereLow, HEAD(), [0, 0.82, -0.78], [0.04, 0.03, 0.03]);
  add(g, GEO.sphereLow, TAIL(), [0, 0.74, 0.86], [0.035, 0.025, 0.02]);
  const who = rider(v % 2 ? 'bici1' : 'bici2');
  who.position.set(0, 1.06, 0.18);
  g.add(who);
  return g;
}
/** Slightly curved patch that wraps the back. */
const VEST_BACK = (() => {
  const g = new THREE.PlaneGeometry(1, 1, 8, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.06 - p.getX(i) ** 2 * 0.24);
  g.computeVertexNormals();
  return g;
})();
const MOTO_TYRE = new THREE.TorusGeometry(0.255, 0.055, 14, 40);
const BIKE_TYRE = new THREE.TorusGeometry(0.32, 0.02, 10, 40);
const BIKE_RIM = new THREE.TorusGeometry(0.298, 0.01, 8, 40);
const BIKE_GUARD = new THREE.CylinderGeometry(0.36, 0.36, 0.055, 24, 1, true, -0.6, 2.4).rotateX(Math.PI / 2);
