import * as THREE from 'three';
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

function wheel(g: THREE.Object3D, x: number, y: number, z: number, r: number, width: number, hubColor = '#b9bec4') {
  const tire = add(g, GEO.cyl, rubber(true), [x, y, z], [r, width, r], [0, 0, Math.PI / 2]);
  tire.castShadow = true;
  add(g, GEO.cyl, brushedMetal(hubColor, 0.8), [x + Math.sign(x) * (width / 2 + 0.005), y, z], [r * 0.6, 0.02, r * 0.6], [0, 0, Math.PI / 2]);
  add(g, GEO.cylLow, TRIM(), [x + Math.sign(x) * (width / 2 + 0.012), y, z], [r * 0.18, 0.02, r * 0.18], [0, 0, Math.PI / 2]);
}

// ── cars ───────────────────────────────────────────────────────────────────────

/** Compact 5-door hatchback, the typical Medellín taxi/private car silhouette. Front faces -z. */
export function buildCar(w: number, d: number, color: string, taxi: boolean, variant: number) {
  const g = new THREE.Group();
  const L = d;
  const z = (t: number) => t * L;
  // lower body: hood, doors, short rear overhang
  const body = profile(
    'car-body',
    [
      [z(-0.5), 0.28],
      [z(0.5), 0.28],
      [z(0.5), 0.86],
      [z(0.47), 0.95],
      [z(-0.16), 0.92],
      [z(-0.42), 0.8],
      [z(-0.5), 0.64],
    ],
    w,
    0.06,
    { squircle: 5, tumble: 0.1, tuck: 0.04, planTaper: 0.14, endRound: 0.12 },
  );
  add(g, body, paint(color), [0, 0, 0]);
  // greenhouse: windscreen, side glass, steep hatch
  const glass = profile(
    'car-glass',
    [
      [z(-0.15), 0.9],
      [z(0.46), 0.93],
      [z(0.41), 1.39],
      [z(0.03), 1.42],
    ],
    w * 0.88,
    0.03,
    { squircle: 4, tumble: 0.3, tuck: 0, planTaper: 0.1, endRound: 0.15 },
  );
  add(g, glass, GLASS(), [0, 0, 0]);
  // painted roof skin sitting on the glasshouse (the pillars are blacked out, as on modern cars)
  const roof = profile(
    'car-roof',
    [
      [z(0.0), 1.3],
      [z(0.37), 1.31],
      [z(0.33), 1.41],
      [z(0.04), 1.42],
    ],
    w * 0.7,
    0.02,
    { squircle: 4, tumble: 0.15, tuck: 0, planTaper: 0.12, endRound: 0.2 },
  );
  add(g, roof, paint(color), [0, 0.012, 0]);
  for (const sx of [-1, 1]) {
    // side mirror
    add(g, GEO.rbox, paint(color), [sx * (w / 2 + 0.07), 1.0, z(-0.12)], [0.14, 0.1, 0.16]);
    // black wheel arches and side skirt
    for (const t of [-0.31, 0.31]) add(g, GEO.cyl, TRIM(), [sx * (w / 2 - 0.02), 0.36, z(t)], [0.4, 0.06, 0.4], [0, 0, Math.PI / 2]);
    add(g, GEO.rbox, TRIM(), [sx * (w / 2 - 0.01), 0.32, 0], [0.04, 0.1, L * 0.38]);
    // door handles + door seams
    for (const t of [-0.05, 0.25]) add(g, GEO.rbox, CHROME(), [sx * (w / 2 + 0.005), 0.82, z(t)], [0.02, 0.04, 0.16]);
    add(g, GEO.rbox, TRIM(), [sx * (w / 2 + 0.003), 0.62, z(0.05)], [0.01, 0.6, 0.015]);
  }
  // bumpers, grille, lights
  add(g, GEO.rbox, TRIM(), [0, 0.4, z(-0.5) + 0.07], [w * 0.88, 0.2, 0.16]);
  add(g, GEO.rbox, TRIM(), [0, 0.42, z(0.5) - 0.07], [w * 0.88, 0.2, 0.16]);
  add(g, GEO.rbox, mat('#0c0c0d', { rough: 0.4 }), [0, 0.6, z(-0.5) + 0.01], [w * 0.42, 0.14, 0.04]);
  for (const sx of [-1, 1]) {
    add(g, GEO.rbox, HEAD(), [sx * w * 0.34, 0.7, z(-0.48)], [0.36, 0.13, 0.08], [0.4, 0, 0]);
    add(g, GEO.rbox, TAIL(), [sx * w * 0.4, 0.9, z(0.495)], [0.18, 0.26, 0.05]);
  }
  // plates
  const plate = plateMat(taxi ? 'public' : 'private', variant);
  add(g, GEO.rbox, plate, [0, 0.42, z(-0.5) - 0.015], [0.42, 0.14, 0.01]);
  add(g, GEO.rbox, plate, [0, 0.6, z(0.5) - 0.035], [0.42, 0.14, 0.01], [0, Math.PI, 0]);
  if (taxi) {
    // roof sign and the black/white checker strip along the doors
    const sign = canvasTexture('taxi-sign', 256, 64, (c) => {
      c.fillStyle = '#fefefe';
      c.fillRect(0, 0, 256, 64);
      c.fillStyle = '#111';
      c.font = 'bold 50px Arial, sans-serif';
      c.textAlign = 'center';
      c.fillText('TAXI', 128, 50);
    });
    add(g, GEO.rbox, texMat('taxi-sign', sign, '#ffffff', { emissive: true }), [0, 1.56, z(0.2)], [0.6, 0.18, 0.24]);
    const checker = canvasTexture('taxi-checker', 256, 16, (c) => {
      for (let i = 0; i < 32; i++) {
        for (let j = 0; j < 2; j++) {
          c.fillStyle = (i + j) % 2 ? '#111' : '#fff';
          c.fillRect(i * 8, j * 8, 8, 8);
        }
      }
    });
    const cm = texMat('taxi-checker', checker, '#111', { rough: 0.4 });
    for (const sx of [-1, 1]) add(g, GEO.rbox, cm, [sx * (w / 2 + 0.006), 0.7, z(0.05)], [0.01, 0.07, L * 0.62]);
    // company number on the door
    add(g, GEO.rbox, mat('#111'), [w / 2 + 0.008, 0.55, z(-0.05)], [0.01, 0.1, 0.36]);
    add(g, GEO.rbox, mat('#111'), [-w / 2 - 0.008, 0.55, z(-0.05)], [0.01, 0.1, 0.36]);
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
  // wheels with spokes look: tyre torus + hub disc
  for (const z of [-0.62, 0.62]) {
    add(g, GEO.wheel, RUBBER(), [0, 0.34, z], [1, 1, 1.2], [0, Math.PI / 2, 0]);
    add(g, GEO.cyl, CHROME(), [0, 0.34, z], [0.24, 0.04, 0.24], [0, 0, Math.PI / 2]);
    add(g, GEO.cylLow, TRIM(), [0, 0.34, z], [0.06, 0.16, 0.06], [0, 0, Math.PI / 2]);
  }
  // frame, engine, tank, seat, fenders
  add(g, GEO.rbox, mat('#2a2a2a', { rough: 0.5, metal: 0.4 }), [0, 0.5, 0.05], [0.26, 0.32, 0.5]); // engine
  add(g, GEO.cylLow, CHROME(), [0.14, 0.38, 0.35], [0.05, 0.75, 0.05], [Math.PI / 2 - 0.15, 0, 0]); // exhaust
  add(g, GEO.rbox, paint(col), [0, 0.88, -0.12], [0.3, 0.22, 0.5], [0.12, 0, 0]); // tank
  add(g, GEO.rbox, mat('#111', { rough: 0.8 }), [0, 0.9, 0.35], [0.26, 0.1, 0.6]); // seat
  add(g, GEO.rbox, paint(col), [0, 0.78, 0.6], [0.24, 0.12, 0.45]); // tail
  add(g, GEO.rbox, paint(col), [0, 0.66, -0.66], [0.16, 0.05, 0.4]); // front fender
  add(g, GEO.cylLow, CHROME(), [0, 0.7, -0.52], [0.04, 0.8, 0.04], [0.35, 0, 0]); // fork
  add(g, GEO.rbox, TRIM(), [0, 1.08, -0.4], [0.7, 0.04, 0.04]); // handlebar
  add(g, GEO.cyl, HEAD(), [0, 0.98, -0.52], [0.09, 0.08, 0.09], [Math.PI / 2, 0, 0]);
  add(g, GEO.rbox, TAIL(), [0, 0.86, 0.86], [0.12, 0.06, 0.03]);
  add(g, GEO.rbox, plateMat('private', v + 5), [0, 0.72, 0.88], [0.22, 0.12, 0.01], [0, Math.PI, 0]);
  // rider
  const jeans = mat('#2c4a73', { rough: 0.9 });
  for (const sx of [-1, 1]) {
    add(g, GEO.capsule, jeans, [sx * 0.15, 0.95, 0.12], [0.08, 0.22, 0.08], [Math.PI / 2 - 0.2, 0, 0]);
    add(g, GEO.capsule, jeans, [sx * 0.18, 0.62, -0.08], [0.07, 0.2, 0.07], [0.25, 0, 0]);
    add(g, GEO.rbox, mat('#f2f2f2', { rough: 0.7 }), [sx * 0.18, 0.4, -0.15], [0.1, 0.08, 0.22]);
  }
  const vest = texMat(`vest-${v % 4}`, vestTexture(v), '#d7f20f', { rough: 0.7 });
  add(g, GEO.capsule, mat('#334155', { rough: 0.9 }), [0, 1.3, 0.12], [0.2, 0.26, 0.15], [-0.25, 0, 0]);
  add(g, GEO.rbox, vest, [0, 1.32, 0.27], [0.36, 0.42, 0.02], [-0.25, 0, 0]); // vest back with the plate number
  add(g, GEO.rbox, vest, [0, 1.32, -0.02], [0.36, 0.42, 0.02], [-0.25, Math.PI, 0]);
  for (const sx of [-1, 1]) add(g, GEO.capsule, mat('#334155', { rough: 0.9 }), [sx * 0.24, 1.25, -0.15], [0.06, 0.22, 0.06], [1.1, 0, 0]);
  // helmet with visor
  const helmet = ['#facc15', '#f8fafc', '#ef4444', '#111827'][v % 4];
  add(g, GEO.sphere, mat(helmet, { rough: 0.15, metal: 0.2 }), [0, 1.68, 0.02], [0.17, 0.18, 0.2]);
  add(g, GEO.sphere, GLASS(), [0, 1.66, -0.1], [0.13, 0.08, 0.1]);
  return g;
}
