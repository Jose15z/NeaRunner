import * as THREE from 'three';
import { Random } from '../core/Random';

/**
 * Procedural PBR texture sets (albedo + normal + roughness) painted on canvases from
 * real-world references of Medellín streets: worn asphalt with patches and cracks,
 * concrete sidewalk tiles with the yellow tactile guide, exposed "ladrillo farol" with
 * concrete beams, stucco facades with aluminium windows and iron grilles, ballast and
 * concrete sleepers for the Metro. Everything is generated at runtime: no image files.
 *
 * Each set paints three layers in the same coordinate space:
 *  - albedo (sRGB colour)
 *  - height (grey, converted to a tangent-space normal map with a wrapping Sobel filter)
 *  - rough  (R = paint mask for vertex-colour tinting, G = roughness)
 */

export interface TexSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
  emissiveMap?: THREE.Texture;
}

type Ctx = CanvasRenderingContext2D;

interface Layers {
  w: number;
  h: number;
  albedo: Ctx;
  height: Ctx;
  rough: Ctx;
  rng: Random;
}

const cache = new Map<string, TexSet | null>();

// ── tileable value noise ───────────────────────────────────────────────────────

function hash(ix: number, iy: number, seed: number) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Value noise that tiles with integer period `px` × `py` cells. */
function vnoise(x: number, y: number, px: number, py: number, seed: number) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const xa = ((x0 % px) + px) % px;
  const xb = (xa + 1) % px;
  const ya = ((y0 % py) + py) % py;
  const yb = (ya + 1) % py;
  const a = hash(xa, ya, seed);
  const b = hash(xb, ya, seed);
  const c = hash(xa, yb, seed);
  const d = hash(xb, yb, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/** Fractal noise in 0..1, tileable over the unit square (u, v in 0..1). */
export function fbm(u: number, v: number, cells: number, octaves: number, seed: number, cellsY = cells) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let cx = cells;
  let cy = cellsY;
  for (let o = 0; o < octaves; o++) {
    sum += vnoise(u * cx, v * cy, cx, cy, seed + o * 101) * amp;
    norm += amp;
    amp *= 0.5;
    cx *= 2;
    cy *= 2;
  }
  return sum / norm;
}

// ── canvas helpers ─────────────────────────────────────────────────────────────

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d', { willReadFrequently: true })!;
}

/** Run `fn` on every pixel of a layer: fn returns [r,g,b] in 0..255. */
function perPixel(g: Ctx, fn: (u: number, v: number, x: number, y: number, r: number, gg: number, b: number) => [number, number, number]) {
  const { width: w, height: h } = g.canvas;
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const out = fn(x / w, y / h, x, y, d[i], d[i + 1], d[i + 2]);
      d[i] = out[0];
      d[i + 1] = out[1];
      d[i + 2] = out[2];
      d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
}

const clamp255 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

/** Rough layer colour: R = paint mask (255 = take vertex colour), G = roughness. */
function roughStyle(rough: number, paint = 1) {
  return `rgb(${Math.round(paint * 255)},${Math.round(rough * 255)},0)`;
}

function grey(v: number) {
  const c = Math.round(clamp255(v * 255));
  return `rgb(${c},${c},${c})`;
}

/** Fill the same rect on all three layers. */
function rectAll(L: Layers, x: number, y: number, w: number, h: number, albedo: string | null, height: number | null, rough: [number, number] | null) {
  if (albedo) {
    L.albedo.fillStyle = albedo;
    L.albedo.fillRect(x, y, w, h);
  }
  if (height !== null) {
    L.height.fillStyle = grey(height);
    L.height.fillRect(x, y, w, h);
  }
  if (rough) {
    L.rough.fillStyle = roughStyle(rough[0], rough[1]);
    L.rough.fillRect(x, y, w, h);
  }
}

/** Sobel normal map from the height layer (wraps at the edges so it stays tileable). */
function heightToNormal(g: Ctx, strength: number): HTMLCanvasElement {
  const { width: w, height: h } = g.canvas;
  const src = g.getImageData(0, 0, w, h).data;
  const out = canvas(w, h);
  const img = out.createImageData(w, h);
  const d = img.data;
  const H = (x: number, y: number) => src[((((y + h) % h) * w + ((x + w) % w)) * 4)] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx =
        H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1) - (H(x - 1, y - 1) + 2 * H(x - 1, y) + H(x - 1, y + 1));
      const dy =
        H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1) - (H(x - 1, y - 1) + 2 * H(x, y - 1) + H(x + 1, y - 1));
      let nx = -dx * strength;
      let ny = dy * strength; // canvas y goes down, texture v goes up
      let nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;
      const i = (y * w + x) * 4;
      d[i] = (nx * 0.5 + 0.5) * 255;
      d[i + 1] = (ny * 0.5 + 0.5) * 255;
      d[i + 2] = (nz * 0.5 + 0.5) * 255;
      d[i + 3] = 255;
    }
  }
  out.putImageData(img, 0, 0);
  return out.canvas;
}

function toTex(c: HTMLCanvasElement, srgb: boolean) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Global texture resolution scale; set from the quality setting before the first build. */
let texScale = 1;
let texQuality = '';
/** Switch the texture resolution; returns true when the caches had to be rebuilt. */
export function setTextureQuality(q: 'low' | 'medium' | 'high') {
  if (q === texQuality) return false;
  const first = texQuality === '';
  texQuality = q;
  texScale = q === 'low' ? 0.5 : 1;
  for (const set of cache.values()) {
    if (!set) continue;
    for (const t of [set.map, set.normalMap, set.roughnessMap, set.emissiveMap]) t?.dispose();
  }
  cache.clear();
  return !first;
}

function makeSet(w0: number, h0: number, seed: number, normalStrength: number, paint: (L: Layers) => void): TexSet | null {
  if (typeof document === 'undefined') return null;
  const w = Math.max(64, Math.round(w0 * texScale));
  const h = Math.max(64, Math.round(h0 * texScale));
  const L: Layers = { w, h, albedo: canvas(w, h), height: canvas(w, h), rough: canvas(w, h), rng: new Random(seed) };
  L.albedo.fillStyle = '#ffffff';
  L.albedo.fillRect(0, 0, w, h);
  L.height.fillStyle = grey(0.5);
  L.height.fillRect(0, 0, w, h);
  L.rough.fillStyle = roughStyle(0.85);
  L.rough.fillRect(0, 0, w, h);
  // drawing in a 0..w0 coordinate space regardless of the actual resolution
  for (const g of [L.albedo, L.height, L.rough]) g.setTransform(w / w0, 0, 0, h / h0, 0, 0);
  const Lv: Layers = { ...L, w: w0, h: h0 };
  paint(Lv);
  for (const g of [L.albedo, L.height, L.rough]) g.setTransform(1, 0, 0, 1, 0, 0);
  return {
    map: toTex(L.albedo.canvas, true),
    normalMap: toTex(heightToNormal(L.height, normalStrength * texScale), false),
    roughnessMap: toTex(L.rough.canvas, false),
  };
}

/** Multiply noise into albedo, height and roughness at once (resolution independent). */
function grain(L: Layers, opts: { cells: number; cellsY?: number; oct: number; seed: number; albedo: number; height: number; rough: number; speckle?: number }) {
  const sp = opts.speckle ?? 0;
  const cy = opts.cellsY ?? opts.cells;
  const n1 = (u: number, v: number) => fbm(u, v, opts.cells, opts.oct, opts.seed, cy);
  perPixel(L.albedo, (u, v, x, y, r, g, b) => {
    const n = n1(u, v) - 0.5;
    const s = sp ? (hash(x, y, opts.seed + 7) - 0.5) * sp : 0;
    const k = 1 + n * opts.albedo + s;
    return [clamp255(r * k), clamp255(g * k), clamp255(b * k)];
  });
  perPixel(L.height, (u, v, x, y, r) => {
    const n = n1(u, v) - 0.5;
    const s = sp ? (hash(x, y, opts.seed + 7) - 0.5) * sp : 0;
    const c = clamp255(r + (n * opts.height + s * opts.height * 0.6) * 255);
    return [c, c, c];
  });
  if (opts.rough) {
    perPixel(L.rough, (u, v, _x, _y, r, g) => {
      const n = n1(u + 0.37, v + 0.71) - 0.5;
      return [r, clamp255(g + n * opts.rough * 255), 0];
    });
  }
}

/** A wobbly hand-drawn crack (polyline random walk) on albedo + height. */
function crack(L: Layers, x: number, y: number, len: number, dir: number, width: number) {
  const pts: [number, number][] = [[x, y]];
  let a = dir;
  let px = x;
  let py = y;
  for (let i = 0; i < len; i++) {
    // ragged steps around a steady direction: asphalt breaks, it does not curl
    a = dir + L.rng.range(-0.95, 0.95);
    px += Math.cos(a) * 3.2;
    py += Math.sin(a) * 3.2;
    pts.push([px, py]);
  }
  for (const [g, style] of [
    [L.albedo, 'rgba(20,20,20,0.6)'],
    [L.height, grey(0.18)],
  ] as const) {
    g.strokeStyle = style;
    g.lineWidth = width * 0.42;
    g.lineCap = 'round';
    g.lineJoin = 'bevel';
    g.beginPath();
    pts.forEach(([qx, qy], i) => (i ? g.lineTo(qx, qy) : g.moveTo(qx, qy)));
    g.stroke();
  }
}

// ── the sets ───────────────────────────────────────────────────────────────────

function cached(key: string, make: () => TexSet | null) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key)!;
}

/**
 * Asphalt road, 7.8 m wide (u) × 24 m long (v). Three lanes with Colombian markings:
 * white dashed lane separators and continuous white edge lines, tyre tracks polished
 * by traffic, darker repair patches ("bacheo"), cracks, oil drips and aggregate.
 */
export function asphaltSet() {
  return cached('asphalt', () =>
    makeSet(512, 1024, 11, 2.2, (L) => {
      const { w, h } = L;
      rectAll(L, 0, 0, w, h, '#5d5e62', 0.5, [0.9, 0]);
      grain(L, { cells: 6, cellsY: 12, oct: 5, seed: 3, albedo: 0.35, height: 0.12, rough: 0.12, speckle: 0.32 });
      // tyre tracks: slightly darker & smoother bands in each lane
      const laneW = w / 3;
      for (let lane = 0; lane < 3; lane++) {
        for (const off of [-0.27, 0.27]) {
          const cx = laneW * (lane + 0.5) + off * laneW;
          const grd = L.albedo.createLinearGradient(cx - 18, 0, cx + 18, 0);
          grd.addColorStop(0, 'rgba(0,0,0,0)');
          grd.addColorStop(0.5, 'rgba(20,20,24,0.22)');
          grd.addColorStop(1, 'rgba(0,0,0,0)');
          L.albedo.fillStyle = grd;
          L.albedo.fillRect(cx - 18, 0, 36, h);
          L.rough.fillStyle = 'rgba(0,140,0,0.35)';
          L.rough.fillRect(cx - 10, 0, 20, h);
        }
        // oil drips in the middle of the lane
        for (let k = 0; k < 7; k++) {
          const ox = laneW * (lane + 0.5) + L.rng.range(-10, 10);
          const oy = L.rng.range(0, h);
          L.albedo.fillStyle = `rgba(15,12,10,${L.rng.range(0.15, 0.35)})`;
          L.albedo.beginPath();
          L.albedo.ellipse(ox, oy, L.rng.range(4, 12), L.rng.range(6, 18), 0, 0, Math.PI * 2);
          L.albedo.fill();
          L.rough.fillStyle = 'rgba(255,60,0,0.5)';
          L.rough.beginPath();
          L.rough.ellipse(ox, oy, 8, 12, 0, 0, Math.PI * 2);
          L.rough.fill();
        }
      }
      // repair patches: darker fresher asphalt with a raised seam
      for (let k = 0; k < 5; k++) {
        const pw = L.rng.range(50, 150);
        const ph = L.rng.range(60, 200);
        const px = L.rng.range(10, w - pw - 10);
        const py = L.rng.range(0, h - ph);
        L.height.strokeStyle = grey(0.62);
        L.height.lineWidth = 3;
        L.height.strokeRect(px, py, pw, ph);
        rectAll(L, px, py, pw, ph, `rgba(40,40,44,${L.rng.range(0.18, 0.32)})`, null, null);
        L.albedo.strokeStyle = 'rgba(15,15,15,0.3)';
        L.albedo.lineWidth = 2;
        L.albedo.strokeRect(px, py, pw, ph);
      }
      for (let k = 0; k < 9; k++) crack(L, L.rng.range(0, w), L.rng.range(0, h), L.rng.int(10, 30), L.rng.range(0, Math.PI * 2), L.rng.range(1, 2.4));
      // markings (painted after the wear so they sit on top, then worn by noise)
      const paint = (x: number, y: number, pw: number, ph: number) => {
        rectAll(L, x, y, pw, ph, '#eceae2', 0.6, [0.55, 0]);
      };
      const lineW = (0.13 / 7.8) * w;
      for (const fx of [2.7 / 7.8, 5.1 / 7.8]) {
        // dashes: 4.5 m painted, 7.5 m gap (two dashes per 24 m)
        for (const y0 of [60, 60 + h / 2]) paint(fx * w - lineW / 2, y0, lineW, (4.5 / 24) * h);
      }
      paint(0.03 * w, 0, lineW, h);
      paint(0.97 * w - lineW, 0, lineW, h);
      // wear the paint: grime + scuffs over the lines
      perPixel(L.albedo, (u, v, x, y, r, g, b) => {
        if (r < 160) return [r, g, b];
        const n = fbm(u, v, 10, 4, 77, 20);
        const s = hash(x, y, 91);
        const k = n < 0.36 || s < 0.06 ? 0.55 : 0.9 + n * 0.12;
        return [r * k, g * k, b * k * 0.98];
      });
    }),
  );
}

/**
 * Concrete sidewalk tiles (3.2 m across × 3 m along): 40 cm slabs with joints,
 * tile-to-tile tint variation, stains, chewing gum spots and the yellow tactile guide strip.
 */
export function sidewalkSet() {
  return cached('sidewalk', () =>
    makeSet(512, 480, 21, 2.6, (L) => {
      const { w, h } = L;
      const tile = w / 8; // 40 cm
      rectAll(L, 0, 0, w, h, '#77746e', 0.35, [0.95, 1]);
      for (let ty = 0; ty < h / tile; ty++) {
        for (let tx = 0; tx < 8; tx++) {
          const tactile = tx === 3 || tx === 4;
          const v = L.rng.range(0.86, 1.06);
          const base = tactile ? [225, 180, 40] : [205, 200, 190];
          const col = `rgb(${base[0] * v | 0},${base[1] * v | 0},${base[2] * v | 0})`;
          rectAll(L, tx * tile + 1.5, ty * tile + 1.5, tile - 3, tile - 3, col, 0.62, tactile ? [0.75, 0.35] : [0.88, 1]);
          if (tactile) {
            // raised guide bars along the walking direction
            for (let k = 0; k < 4; k++) {
              const bx = tx * tile + 6 + k * ((tile - 12) / 3.4);
              rectAll(L, bx, ty * tile + 5, 5, tile - 10, null, 0.85, null);
              L.albedo.fillStyle = 'rgba(255,240,170,0.35)';
              L.albedo.fillRect(bx, ty * tile + 5, 2, tile - 10);
            }
          }
        }
      }
      grain(L, { cells: 8, oct: 5, seed: 5, albedo: 0.28, height: 0.06, rough: 0.1, speckle: 0.18 });
      // dark grime collecting in the joints and stains
      for (let k = 0; k < 14; k++) {
        const r = L.rng.range(8, 40);
        const grd = L.albedo.createRadialGradient(0, 0, 0, 0, 0, r);
        grd.addColorStop(0, `rgba(40,35,30,${L.rng.range(0.1, 0.3)})`);
        grd.addColorStop(1, 'rgba(40,35,30,0)');
        L.albedo.save();
        L.albedo.translate(L.rng.range(0, w), L.rng.range(0, h));
        L.albedo.fillStyle = grd;
        L.albedo.fillRect(-r, -r, r * 2, r * 2);
        L.albedo.restore();
      }
      for (let k = 0; k < 40; k++) {
        L.albedo.fillStyle = `rgba(30,30,30,${L.rng.range(0.2, 0.5)})`;
        L.albedo.beginPath();
        L.albedo.arc(L.rng.range(0, w), L.rng.range(0, h), L.rng.range(1, 2.5), 0, Math.PI * 2);
        L.albedo.fill();
      }
      for (let k = 0; k < 3; k++) crack(L, L.rng.range(0, w), L.rng.range(0, h), L.rng.int(4, 10), L.rng.range(0, 6.28), 1.2);
    }),
  );
}

/** Cast concrete (4 × 4 m): formwork board lines, tie holes, rain streaks and moss at the bottom. */
export function concreteSet() {
  return cached('concrete', () =>
    makeSet(512, 512, 31, 1.8, (L) => {
      const { w, h } = L;
      rectAll(L, 0, 0, w, h, '#c4c1ba', 0.5, [0.92, 1]);
      grain(L, { cells: 5, oct: 6, seed: 9, albedo: 0.32, height: 0.1, rough: 0.08, speckle: 0.12 });
      // formwork lines every 1.2 m and tie holes
      for (let y = 0; y < h; y += (1.2 / 4) * h) {
        rectAll(L, 0, y, w, 2, 'rgba(70,68,64,0.35)', 0.38, null);
        for (let x = 40; x < w; x += 128) {
          L.albedo.fillStyle = 'rgba(50,50,50,0.55)';
          L.albedo.beginPath();
          L.albedo.arc(x, y + 38, 3.5, 0, Math.PI * 2);
          L.albedo.fill();
          L.height.fillStyle = grey(0.2);
          L.height.beginPath();
          L.height.arc(x, y + 38, 3.5, 0, Math.PI * 2);
          L.height.fill();
        }
      }
      // rain streaks running down
      for (let k = 0; k < 26; k++) {
        const x = L.rng.range(0, w);
        const len = L.rng.range(60, 260);
        const y = L.rng.range(0, h);
        const grd = L.albedo.createLinearGradient(0, y, 0, y + len);
        grd.addColorStop(0, `rgba(55,50,45,${L.rng.range(0.12, 0.28)})`);
        grd.addColorStop(1, 'rgba(55,50,45,0)');
        L.albedo.fillStyle = grd;
        L.albedo.fillRect(x, y, L.rng.range(3, 12), len);
      }
      for (let k = 0; k < 4; k++) crack(L, L.rng.range(0, w), L.rng.range(0, h), L.rng.int(6, 16), Math.PI / 2 + L.rng.range(-0.4, 0.4), 1.4);
    }),
  );
}

/**
 * Exposed red "ladrillo farol" over a concrete frame — the look of the barrios on the
 * slopes of the Aburrá valley (8 × 8 m: two floors, two bays). Concrete columns and floor
 * beams, thick grey mortar, iron-framed windows, some with grilles, mortar smears.
 */
export function brickSet() {
  return cached('brick', () =>
    makeSet(512, 512, 41, 3.0, (L) => {
      const { w, h } = L;
      const px = w / 8; // px per metre
      rectAll(L, 0, 0, w, h, '#8f8a82', 0.3, [0.95, 1]);
      const bw = 0.3 * px;
      const bh = 0.1 * px;
      const rows = Math.ceil(h / bh);
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (bw / 2);
        for (let c = -1; c < w / bw + 1; c++) {
          const v = L.rng.range(0.78, 1.12);
          const burnt = L.rng.chance(0.08) ? 0.72 : 1;
          const col = `rgb(${(178 * v * burnt) | 0},${(84 * v * burnt) | 0},${(46 * v * burnt) | 0})`;
          rectAll(L, c * bw + off + 1, r * bh + 1, bw - 2, bh - 2, col, 0.62 + L.rng.range(-0.04, 0.04), [0.9, 1]);
        }
      }
      grain(L, { cells: 8, oct: 4, seed: 13, albedo: 0.25, height: 0.05, rough: 0, speckle: 0.2 });
      // concrete frame: columns at the bay edges, beams at each floor slab
      for (const cx of [0, w / 2]) rectAll(L, cx - 0.14 * px, 0, 0.28 * px, h, '#a9a59d', 0.72, [0.9, 1]);
      for (const by of [0, h / 2]) rectAll(L, 0, by, w, 0.3 * px, '#b3afa6', 0.74, [0.9, 1]);
      // windows: iron frames, glass, some grilles (2 per floor per bay)
      for (let floor = 0; floor < 2; floor++) {
        for (let bay = 0; bay < 2; bay++) {
          const x0 = bay * (w / 2) + 0.9 * px;
          const y0 = floor * (h / 2) + 1.0 * px;
          const ww = 1.4 * px;
          const wh = 1.3 * px;
          if (L.rng.chance(0.15)) continue; // unfinished, bricked opening
          rectAll(L, x0 - 3, y0 - 3, ww + 6, wh + 6, '#2a2a2a', 0.4, [0.5, 0]);
          const glass = L.albedo.createLinearGradient(x0, y0, x0 + ww, y0 + wh);
          glass.addColorStop(0, '#5d7288');
          glass.addColorStop(1, '#1f2a36');
          L.albedo.fillStyle = glass;
          L.albedo.fillRect(x0, y0, ww, wh);
          L.height.fillStyle = grey(0.22);
          L.height.fillRect(x0, y0, ww, wh);
          L.rough.fillStyle = roughStyle(0.12, 0);
          L.rough.fillRect(x0, y0, ww, wh);
          rectAll(L, x0 + ww / 2 - 1.5, y0, 3, wh, '#2a2a2a', 0.4, [0.5, 0]);
          if (L.rng.chance(0.55)) {
            for (let k = 1; k < 7; k++) rectAll(L, x0 + (k * ww) / 7, y0, 2, wh, '#1c1c1c', 0.55, [0.45, 0]);
          }
          // concrete sill
          rectAll(L, x0 - 6, y0 + wh + 2, ww + 12, 5, '#b9b5ad', 0.78, [0.9, 1]);
        }
      }
      // mortar smears
      for (let k = 0; k < 18; k++) {
        L.albedo.fillStyle = `rgba(150,145,135,${L.rng.range(0.2, 0.5)})`;
        L.albedo.beginPath();
        L.albedo.ellipse(L.rng.range(0, w), L.rng.range(0, h), L.rng.range(6, 24), L.rng.range(3, 10), L.rng.range(0, 3), 0, Math.PI * 2);
        L.albedo.fill();
      }
    }),
  );
}

type Lit = { x: number; y: number; w: number; h: number; col: string };

/** Run `fn` with all three layers translated to (ox, oy) and clipped to a 512² quadrant. */
function inQuadrant(L: Layers, ox: number, oy: number, fn: () => void) {
  for (const g of [L.albedo, L.height, L.rough]) {
    g.save();
    g.translate(ox, oy);
    g.beginPath();
    g.rect(0, 0, 512, 512);
    g.clip();
  }
  fn();
  for (const g of [L.albedo, L.height, L.rough]) g.restore();
}

function glassFill(L: Layers, x: number, y: number, w: number, h: number, dark = 1) {
  const glass = L.albedo.createLinearGradient(x, y, x + w * 0.6, y + h);
  glass.addColorStop(0, dark < 1 ? '#a9c0d4' : '#8fa9c2');
  glass.addColorStop(0.45, '#3c5066');
  glass.addColorStop(1, '#1b2531');
  L.albedo.fillStyle = glass;
  L.albedo.fillRect(x, y, w, h);
  L.height.fillStyle = grey(0.2);
  L.height.fillRect(x, y, w, h);
  L.rough.fillStyle = roughStyle(0.08, 0);
  L.rough.fillRect(x, y, w, h);
}

/** Painted stucco ("pañete") apartment block: aluminium windows, grilles, balconies, AC units. */
function paintStucco(L: Layers, lit: Lit[], ox: number, oy: number) {
  const w = 512;
  const h = 512;
  const bay = w / 4;
  const floor = h / 4;
  rectAll(L, 0, 0, w, h, '#f1ece4', 0.5, [0.92, 1]);
  for (let f = 0; f < 4; f++) {
    const y = f * floor;
    rectAll(L, 0, y, w, 7, '#d8d2c8', 0.75, [0.85, 1]);
    rectAll(L, 0, y + 7, w, 2, 'rgba(60,55,50,0.25)', 0.4, null);
  }
  for (let f = 0; f < 4; f++) {
    for (let b = 0; b < 4; b++) {
      const kind = L.rng.pick(['slide', 'slide', 'grille', 'balcony', 'curtain'] as const);
      const ww = bay * L.rng.range(0.5, 0.62);
      const wh = floor * (kind === 'balcony' ? 0.7 : 0.5);
      const x0 = b * bay + (bay - ww) / 2;
      const y0 = f * floor + floor * (kind === 'balcony' ? 0.18 : 0.26);
      const st = L.albedo.createLinearGradient(0, y0 + wh, 0, y0 + wh + floor * 0.6);
      st.addColorStop(0, 'rgba(70,62,55,0.32)');
      st.addColorStop(1, 'rgba(70,62,55,0)');
      L.albedo.fillStyle = st;
      L.albedo.fillRect(x0 + 4, y0 + wh, ww - 8, floor * 0.6);
      rectAll(L, x0 - 4, y0 - 4, ww + 8, wh + 8, '#cfcac2', 0.3, [0.6, 0]);
      const night = L.rng.chance(0.38);
      const curtain = kind === 'curtain' || L.rng.chance(0.25);
      const curtainCol = L.rng.pick(['#e9d5a1', '#c94f4f', '#5b7fb8', '#e6e6e6', '#d98ad1']);
      glassFill(L, x0, y0, ww, wh);
      if (curtain) {
        rectAll(L, x0, y0, ww, wh, curtainCol, null, [0.5, 0]);
        for (let k = 0; k < ww; k += 6) {
          L.albedo.fillStyle = 'rgba(0,0,0,0.12)';
          L.albedo.fillRect(x0 + k, y0, 2, wh);
        }
      }
      if (night) lit.push({ x: ox + x0, y: oy + y0, w: ww, h: wh, col: curtain ? curtainCol : L.rng.pick(['#ffd58a', '#ffe7b8', '#cfe6ff']) });
      const alu = '#b9bec4';
      rectAll(L, x0, y0, ww, 3, alu, 0.45, [0.35, 0]);
      rectAll(L, x0, y0 + wh - 3, ww, 3, alu, 0.45, [0.35, 0]);
      rectAll(L, x0, y0, 3, wh, alu, 0.45, [0.35, 0]);
      rectAll(L, x0 + ww - 3, y0, 3, wh, alu, 0.45, [0.35, 0]);
      rectAll(L, x0 + ww / 2 - 1.5, y0, 3, wh, alu, 0.45, [0.35, 0]);
      if (kind === 'grille') {
        const iron = L.rng.pick(['#1d1d1d', '#f2f2f2', '#2f5d3a']);
        for (let k = 0; k <= 8; k++) rectAll(L, x0 + (k * ww) / 8 - 1, y0 - 2, 2.2, wh + 4, iron, 0.8, [0.5, 0]);
        rectAll(L, x0 - 2, y0 + wh * 0.5 - 1, ww + 4, 2.2, iron, 0.8, [0.5, 0]);
        L.albedo.strokeStyle = iron;
        L.height.strokeStyle = grey(0.8);
        for (const g of [L.albedo, L.height]) {
          g.lineWidth = 1.6;
          g.beginPath();
          for (let k = 0; k < 4; k++) {
            const cx = x0 + ((k + 0.5) * ww) / 4;
            const cy = y0 + wh * 0.25;
            g.moveTo(cx, cy - 8);
            g.lineTo(cx + 8, cy);
            g.lineTo(cx, cy + 8);
            g.lineTo(cx - 8, cy);
            g.closePath();
          }
          g.stroke();
        }
      }
      if (kind === 'balcony') {
        const ry = y0 + wh * 0.55;
        rectAll(L, x0 - 8, y0 + wh, ww + 16, 6, '#d6d0c6', 0.85, [0.85, 1]);
        rectAll(L, x0 - 8, ry, ww + 16, 3, '#2b2b2b', 0.85, [0.45, 0]);
        for (let k = 0; k <= 14; k++) rectAll(L, x0 - 8 + (k * (ww + 16)) / 14, ry, 1.6, wh * 0.45, '#2b2b2b', 0.82, [0.45, 0]);
        if (L.rng.chance(0.6)) {
          L.albedo.fillStyle = '#3f7d3a';
          L.albedo.beginPath();
          L.albedo.ellipse(x0 + ww * 0.2, ry - 6, 9, 10, 0, 0, Math.PI * 2);
          L.albedo.fill();
        }
      } else {
        rectAll(L, x0 - 6, y0 + wh + 3, ww + 12, 5, '#e2ddd4', 0.82, [0.85, 1]);
      }
      if (L.rng.chance(0.14)) {
        const ax = x0 + ww + 6;
        const ay = y0 + wh * 0.5;
        rectAll(L, ax, ay, 26, 18, '#dadcdf', 0.85, [0.5, 0]);
        for (let k = 0; k < 5; k++) rectAll(L, ax + 3, ay + 3 + k * 3, 20, 1, '#8d9297', 0.75, null);
      }
    }
  }
}

/**
 * Face-brick apartment block, the Laureles / Estadio look: small dark-red bricks in
 * stretcher bond, white concrete floor bands, wide ribbon windows with white frames and
 * glass balcony fronts. Not tinted by the building colour (natural brick).
 */
function paintFaceBrick(L: Layers, lit: Lit[], ox: number, oy: number) {
  const w = 512;
  const floor = 128;
  rectAll(L, 0, 0, w, 512, '#9c938a', 0.32, [0.92, 0]);
  const bw = 0.24 * (512 / 12);
  const bh = 0.075 * (512 / 12);
  for (let r = 0; r < 512 / bh + 1; r++) {
    const off = (r % 2) * (bw / 2);
    for (let c = -1; c < w / bw + 1; c++) {
      const v = L.rng.range(0.82, 1.1);
      rectAll(L, c * bw + off + 0.6, r * bh + 0.6, bw - 1.2, bh - 1.2, `rgb(${(150 * v) | 0},${(66 * v) | 0},${(44 * v) | 0})`, 0.6, [0.9, 0]);
    }
  }
  for (let f = 0; f < 4; f++) {
    const y = f * floor;
    rectAll(L, 0, y, w, 12, '#ecebe6', 0.8, [0.85, 0]);
    rectAll(L, 0, y + 12, w, 2, 'rgba(0,0,0,0.25)', 0.4, null);
    // ribbon window across two bays, with a glass balcony on alternate floors
    for (const half of [0, 1]) {
      const x0 = half * 256 + 26;
      const ww = 204;
      const y0 = y + 34;
      const wh = 62;
      rectAll(L, x0 - 5, y0 - 5, ww + 10, wh + 10, '#f4f4f2', 0.55, [0.5, 0]);
      glassFill(L, x0, y0, ww, wh);
      for (let k = 1; k < 4; k++) rectAll(L, x0 + (k * ww) / 4 - 2, y0, 4, wh, '#f4f4f2', 0.55, [0.5, 0]);
      if (L.rng.chance(0.35)) lit.push({ x: ox + x0, y: oy + y0, w: ww, h: wh, col: L.rng.pick(['#ffe2a8', '#fff1d0', '#d6e9ff']) });
      if ((f + half) % 2 === 0) {
        L.albedo.fillStyle = 'rgba(160,200,220,0.45)';
        L.albedo.fillRect(x0 - 10, y0 + wh * 0.45, ww + 20, wh * 0.55 + 14);
        rectAll(L, x0 - 10, y0 + wh * 0.45, ww + 20, 3, '#d1d5db', 0.85, [0.3, 0]);
        L.rough.fillStyle = roughStyle(0.1, 0);
        L.rough.fillRect(x0 - 10, y0 + wh * 0.45, ww + 20, wh * 0.55 + 14);
      }
    }
  }
}

/**
 * Republican-era house front (Centro, Prado, Ayacucho): tall wooden doors and windows
 * with louvred shutters, moulded cornices and pilasters, small wrought-iron balconies.
 * The stucco takes the building colour; wood and iron keep their own.
 */
function paintColonial(L: Layers, lit: Lit[], ox: number, oy: number) {
  const w = 512;
  const floor = 256; // two tall floors of ~6 m
  rectAll(L, 0, 0, w, 512, '#f4efe6', 0.5, [0.92, 1]);
  for (let f = 0; f < 2; f++) {
    const y = f * floor;
    // cornice with dentils
    rectAll(L, 0, y, w, 18, '#e7e1d6', 0.85, [0.88, 1]);
    rectAll(L, 0, y + 18, w, 4, 'rgba(0,0,0,0.28)', 0.3, null);
    for (let x = 4; x < w; x += 14) rectAll(L, x, y + 22, 7, 7, '#ebe5da', 0.75, [0.88, 1]);
    rectAll(L, 0, y + floor - 22, w, 10, '#e2dcd0', 0.7, [0.88, 1]); // sill band
    // pilasters
    for (let x = 0; x < w; x += 128) rectAll(L, x, y + 30, 14, floor - 52, '#ebe6dc', 0.68, [0.9, 1]);
    const wood = L.rng.pick(['#2f5d3a', '#6b3f1d', '#1e3a5f', '#7a2e2e']);
    for (let b = 0; b < 4; b++) {
      const x0 = b * 128 + 36;
      const ww = 62;
      const y0 = y + 54;
      const wh = floor - 96;
      // moulded frame
      rectAll(L, x0 - 9, y0 - 12, ww + 18, wh + 14, '#e9e3d8', 0.72, [0.85, 1]);
      rectAll(L, x0 - 14, y0 - 22, ww + 28, 10, '#e3ddd1', 0.82, [0.85, 1]);
      const open = L.rng.chance(0.35);
      if (open) {
        glassFill(L, x0, y0, ww, wh);
        rectAll(L, x0 - 24, y0, 22, wh, wood, 0.7, [0.6, 0]);
        rectAll(L, x0 + ww + 2, y0, 22, wh, wood, 0.7, [0.6, 0]);
        if (L.rng.chance(0.6)) lit.push({ x: ox + x0, y: oy + y0, w: ww, h: wh, col: '#ffcf87' });
      } else {
        rectAll(L, x0, y0, ww, wh, wood, 0.45, [0.6, 0]);
        // louvres
        for (let k = 6; k < wh - 4; k += 7) {
          rectAll(L, x0 + 4, y0 + k, ww - 8, 3, 'rgba(0,0,0,0.35)', 0.35, null);
          rectAll(L, x0 + 4, y0 + k - 2, ww - 8, 2, 'rgba(255,255,255,0.12)', 0.6, null);
        }
        rectAll(L, x0 + ww / 2 - 1.5, y0, 3, wh, 'rgba(0,0,0,0.4)', 0.4, null);
      }
      if (f === 1 || L.rng.chance(0.4)) {
        // wrought-iron balcony
        const by = y0 + wh * 0.62;
        rectAll(L, x0 - 16, y0 + wh - 2, ww + 32, 7, '#cfc8bb', 0.9, [0.85, 1]);
        rectAll(L, x0 - 16, by, ww + 32, 3, '#161616', 0.85, [0.45, 0]);
        for (let k = 0; k <= 12; k++) rectAll(L, x0 - 16 + (k * (ww + 32)) / 12, by, 1.8, wh * 0.38, '#161616', 0.85, [0.45, 0]);
        L.albedo.strokeStyle = '#161616';
        L.albedo.lineWidth = 1.4;
        for (let k = 0; k < 4; k++) {
          L.albedo.beginPath();
          L.albedo.arc(x0 - 6 + k * ((ww + 12) / 3), by + wh * 0.19, 6, 0, Math.PI * 2);
          L.albedo.stroke();
        }
      }
    }
  }
  // damp and soot near the bottom of each floor
  for (let f = 0; f < 2; f++) {
    const grd = L.albedo.createLinearGradient(0, (f + 1) * floor, 0, (f + 1) * floor - 60);
    grd.addColorStop(0, 'rgba(80,70,60,0.28)');
    grd.addColorStop(1, 'rgba(80,70,60,0)');
    L.albedo.fillStyle = grd;
    L.albedo.fillRect(0, (f + 1) * floor - 60, w, 60);
  }
}

/** Modern El Poblado tower: glass curtain wall with spandrel bands and slim mullions. */
function paintCurtainWall(L: Layers, lit: Lit[], ox: number, oy: number) {
  const w = 512;
  const floor = 128;
  rectAll(L, 0, 0, w, 512, '#e8e6e1', 0.5, [0.6, 1]);
  for (let f = 0; f < 4; f++) {
    const y = f * floor;
    rectAll(L, 0, y, w, 26, '#e4e2dc', 0.6, [0.55, 1]);
    rectAll(L, 0, y + 26, w, 2, 'rgba(0,0,0,0.3)', 0.4, null);
    const y0 = y + 28;
    const wh = floor - 28;
    const sky = L.albedo.createLinearGradient(0, y0, w, y0 + wh);
    sky.addColorStop(0, '#9fb9cf');
    sky.addColorStop(0.35, '#4d6c87');
    sky.addColorStop(0.7, '#2a3e52');
    sky.addColorStop(1, '#5d7c96');
    L.albedo.fillStyle = sky;
    L.albedo.fillRect(0, y0, w, wh);
    L.height.fillStyle = grey(0.35);
    L.height.fillRect(0, y0, w, wh);
    L.rough.fillStyle = roughStyle(0.05, 0);
    L.rough.fillRect(0, y0, w, wh);
    for (let x = 0; x < w; x += 64) {
      rectAll(L, x, y0, 4, wh, '#9aa3ab', 0.6, [0.3, 0]);
      if (L.rng.chance(0.3)) lit.push({ x: ox + x + 4, y: oy + y0, w: 60, h: wh, col: L.rng.pick(['#fff1d0', '#e6f0ff']) });
      if (L.rng.chance(0.2)) {
        // blinds half drawn
        L.albedo.fillStyle = 'rgba(230,225,215,0.75)';
        L.albedo.fillRect(x + 4, y0, 60, wh * L.rng.range(0.2, 0.6));
      }
    }
    rectAll(L, 0, y0 + wh * 0.5, w, 3, '#9aa3ab', 0.6, [0.3, 0]);
  }
}

export const FACADE_STYLES = { stucco: 0, faceBrick: 1, colonial: 2, curtain: 3 } as const;
export type FacadeStyle = keyof typeof FACADE_STYLES;

/**
 * Facade atlas, 2 × 2 styles of 12 × 12 m each: painted stucco block, face brick,
 * republican house front and glass curtain wall. Sampled with `atlasMaterial`, which
 * tiles inside the chosen quadrant. R channel of the rough map = paint mask.
 */
export function facadeSet() {
  return cached('facade-atlas', () => {
    const lit: Lit[] = [];
    const painters = [paintStucco, paintFaceBrick, paintColonial, paintCurtainWall];
    const set = makeSet(1024, 1024, 51, 2.4, (L) => {
      painters.forEach((paint, i) => {
        const ox = (i % 2) * 512;
        const oy = Math.floor(i / 2) * 512;
        inQuadrant(L, ox, oy, () => paint(L, lit, ox, oy));
      });
      grain(L, { cells: 14, oct: 6, seed: 17, albedo: 0.12, height: 0.06, rough: 0.05, speckle: 0.05 });
    });
    if (set) {
      const size = Math.round(1024 * texScale);
      const e = canvas(size, size);
      e.fillStyle = '#000';
      e.fillRect(0, 0, size, size);
      e.setTransform(texScale, 0, 0, texScale, 0, 0);
      for (const l of lit) {
        // a lit room, not a white panel: lamp glow near the ceiling, curtains and furniture below
        const x = l.x + 3;
        const y = l.y + 3;
        const w = l.w - 6;
        const h = l.h - 6;
        const lamp = e.createRadialGradient(x + w * (0.3 + ((l.x * 7) % 40) / 100), y + h * 0.2, 2, x + w / 2, y + h * 0.35, Math.max(w, h) * 0.85);
        lamp.addColorStop(0, l.col);
        lamp.addColorStop(0.45, 'rgba(190,130,70,0.75)');
        lamp.addColorStop(1, 'rgba(60,35,22,0.9)');
        e.fillStyle = lamp;
        e.fillRect(x, y, w, h);
        e.fillStyle = 'rgba(25,14,10,0.6)';
        e.fillRect(x + w * (((l.x * 3 + l.y) % 50) / 100), y + h * 0.68, w * 0.38, h * 0.32);
        e.fillStyle = 'rgba(120,70,45,0.55)';
        const side = (l.x + l.y) % 3;
        if (side < 2) e.fillRect(side ? x : x + w * 0.74, y, w * 0.26, h);
      }
      set.emissiveMap = toTex(e.canvas, true);
    }
    return set;
  });
}

/** UV offset of a style's quadrant in the atlas (canvas row 0 is the top = v 0.5..1). */
export function facadeAtlasOffset(style: FacadeStyle): [number, number] {
  const i = FACADE_STYLES[style];
  return [(i % 2) * 0.5, 0.5 - Math.floor(i / 2) * 0.5];
}

/** Ballast and concrete sleepers with three pairs of polished steel rails (one per lane). */
export function railSet() {
  return cached('rails', () =>
    makeSet(512, 512, 61, 3.2, (L) => {
      const { w, h } = L;
      rectAll(L, 0, 0, w, h, '#7d776f', 0.4, [0.97, 1]);
      // ballast stones
      for (let k = 0; k < 2600; k++) {
        const x = L.rng.range(0, w);
        const y = L.rng.range(0, h);
        const r = L.rng.range(2, 5.5);
        const v = L.rng.range(0.55, 1.1);
        L.albedo.fillStyle = `rgb(${(150 * v) | 0},${(144 * v) | 0},${(134 * v) | 0})`;
        L.albedo.beginPath();
        L.albedo.ellipse(x, y, r, r * L.rng.range(0.6, 1), L.rng.range(0, 3), 0, Math.PI * 2);
        L.albedo.fill();
        const hg = L.height.createRadialGradient(x, y, 0, x, y, r);
        hg.addColorStop(0, grey(0.75));
        hg.addColorStop(1, grey(0.4));
        L.height.fillStyle = hg;
        L.height.beginPath();
        L.height.arc(x, y, r, 0, Math.PI * 2);
        L.height.fill();
      }
      const laneW = w / 3;
      for (let lane = 0; lane < 3; lane++) {
        const cx = (lane + 0.5) * laneW;
        for (let y = 0; y < h; y += h / 8) {
          rectAll(L, cx - laneW * 0.44, y + 8, laneW * 0.88, 22, '#a7a39c', 0.7, [0.85, 1]);
          L.albedo.fillStyle = 'rgba(60,55,50,0.25)';
          L.albedo.fillRect(cx - laneW * 0.44, y + 26, laneW * 0.88, 4);
          // rail clips
          for (const s of [-1, 1]) rectAll(L, cx + s * laneW * 0.24 - 6, y + 12, 12, 14, '#3a3a3a', 0.8, [0.5, 0]);
        }
        for (const s of [-1, 1]) {
          const rx = cx + s * laneW * 0.24 - 4;
          rectAll(L, rx - 2, 0, 12, h, '#4a4540', 0.85, [0.6, 0]);
          rectAll(L, rx, 0, 8, h, '#d9dde1', 0.95, [0.18, 0]);
          L.albedo.fillStyle = 'rgba(120,70,40,0.35)';
          L.albedo.fillRect(rx - 2, 0, 2, h);
          L.albedo.fillRect(rx + 8, 0, 2, h);
        }
      }
    }),
  );
}

/** Concrete stair steps ("escalinatas") with a painted yellow nosing on each step. */
export function stairsSet() {
  return cached('stairs', () =>
    makeSet(256, 256, 71, 4, (L) => {
      const { w, h } = L;
      const step = h / 8;
      for (let k = 0; k < 8; k++) {
        const y = k * step;
        const grd = L.height.createLinearGradient(0, y, 0, y + step);
        grd.addColorStop(0, grey(0.85));
        grd.addColorStop(0.8, grey(0.55));
        grd.addColorStop(1, grey(0.2));
        L.height.fillStyle = grd;
        L.height.fillRect(0, y, w, step);
        rectAll(L, 0, y, w, step - 4, '#cbc4b8', null, [0.9, 1]);
        rectAll(L, 0, y + step - 4, w, 4, '#77706a', null, [0.9, 1]);
        rectAll(L, 0, y, w, 4, '#e8b923', null, [0.6, 0.2]);
      }
      grain(L, { cells: 6, oct: 5, seed: 23, albedo: 0.25, height: 0.05, rough: 0.08, speckle: 0.15 });
      rectAll(L, 0, 0, 6, h, '#e8b923', null, null);
      rectAll(L, w - 6, 0, 6, h, '#e8b923', null, null);
    }),
  );
}

/** Subtle generic wear for vertex-coloured props: painted-metal/plastic grime and scratches. */
export function wearSet() {
  return cached('wear', () =>
    makeSet(256, 256, 81, 1.2, (L) => {
      rectAll(L, 0, 0, L.w, L.h, '#ffffff', 0.5, [0.7, 1]);
      grain(L, { cells: 4, oct: 5, seed: 29, albedo: 0.16, height: 0.04, rough: 0.25, speckle: 0.05 });
      for (let k = 0; k < 25; k++) {
        L.albedo.strokeStyle = `rgba(255,255,255,${L.rng.range(0.1, 0.25)})`;
        L.albedo.lineWidth = 0.8;
        const x = L.rng.range(0, L.w);
        const y = L.rng.range(0, L.h);
        L.albedo.beginPath();
        L.albedo.moveTo(x, y);
        L.albedo.lineTo(x + L.rng.range(-20, 20), y + L.rng.range(-6, 6));
        L.albedo.stroke();
      }
      // dirt gathering at the bottom of each face
      const grd = L.albedo.createLinearGradient(0, L.h, 0, L.h * 0.75);
      grd.addColorStop(0, 'rgba(60,50,40,0.22)');
      grd.addColorStop(1, 'rgba(60,50,40,0)');
      L.albedo.fillStyle = grd;
      L.albedo.fillRect(0, L.h * 0.75, L.w, L.h * 0.25);
    }),
  );
}

/** Tropical grass and bare earth for the valley floor around the city. */
export function grassSet() {
  return cached('grass', () =>
    makeSet(256, 256, 91, 1.5, (L) => {
      rectAll(L, 0, 0, L.w, L.h, '#ffffff', 0.5, [0.95, 1]);
      perPixel(L.albedo, (u, v, x, y) => {
        const n = fbm(u, v, 4, 5, 41);
        const blade = hash(x, y, 5);
        const dirt = n < 0.4 ? (0.4 - n) * 2.5 : 0;
        const g = 0.75 + blade * 0.35;
        const r = 0.75 + dirt * 0.5;
        return [clamp255(200 * r * g), clamp255(220 * g * (1 - dirt * 0.3)), clamp255(170 * g * (1 - dirt * 0.4))];
      });
      grain(L, { cells: 8, oct: 3, seed: 43, albedo: 0, height: 0.1, rough: 0.05, speckle: 0.4 });
    }),
  );
}

const ATLAS_K = '0.492';
function atlasChunk(chunk: string) {
  return chunk.replace(/texture2D\( (\w+), (v\w+Uv) \)/g, `textureGrad( $1, atlasUv( $2 ), dFdx( $2 ) * ${ATLAS_K}, dFdy( $2 ) * ${ATLAS_K} )`);
}

/**
 * Make vertex colours tint only where the rough map's R channel says so (the paint mask),
 * so glass, aluminium and iron keep their own colour on tinted facades. With `atlas`, the
 * geometry's `atlas` attribute picks a 2 × 2 atlas quadrant and the UVs tile inside it.
 */
export function usePaintMask(m: THREE.MeshStandardMaterial, atlas = false) {
  m.onBeforeCompile = (shader) => {
    const paint = `#if defined( USE_COLOR ) && defined( USE_ROUGHNESSMAP )
        float paintMask = texture2D( roughnessMap, vRoughnessMapUv ).r;
        diffuseColor.rgb *= mix( vec3( 1.0 ), vColor.rgb, paintMask );
      #elif defined( USE_COLOR )
        diffuseColor.rgb *= vColor.rgb;
      #endif`;
    let fs = shader.fragmentShader.replace('#include <color_fragment>', atlas ? atlasChunk(paint) : paint);
    if (atlas) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 atlas;\nvarying vec2 vAtlas;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvAtlas = atlas;');
      fs = fs.replace(
        '#include <common>',
        `#include <common>\nvarying vec2 vAtlas;\nvec2 atlasUv( vec2 uv ) { return vAtlas + 0.004 + fract( uv ) * ${ATLAS_K}; }`,
      );
      for (const name of ['map_fragment', 'roughnessmap_fragment', 'normal_fragment_maps', 'emissivemap_fragment'] as const) {
        fs = fs.replace(`#include <${name}>`, atlasChunk(THREE.ShaderChunk[name]));
      }
    }
    shader.fragmentShader = fs;
  };
  m.customProgramCacheKey = () => (atlas ? 'paintmask-atlas' : 'paintmask');
  return m;
}

// ── character fabrics ──────────────────────────────────────────────────────────

export type FabricKind = 'denim' | 'cotton' | 'leather' | 'hair' | 'skin' | 'synthetic';

/**
 * Tileable fabric / material detail for characters: twill denim with fading, knitted
 * cotton, grained leather for sneakers, strand-like hair and soft skin. Near-white albedo
 * so the material colour of each character tints it.
 */
export function fabricSet(kind: FabricKind) {
  return cached(`fabric-${kind}`, () =>
    makeSet(256, 256, 101 + kind.length, kind === 'skin' ? 0.5 : 1.8, (L) => {
      const { w, h } = L;
      rectAll(L, 0, 0, w, h, '#ffffff', 0.5, [0.85, 1]);
      if (kind === 'denim') {
        // diagonal twill ridges, lighter weft, fading noise
        for (let i = -h; i < w; i += 3) {
          for (const [g, style] of [
            [L.albedo, 'rgba(255,255,255,0.35)'],
            [L.height, grey(0.75)],
          ] as const) {
            g.strokeStyle = style;
            g.lineWidth = 1;
            g.beginPath();
            g.moveTo(i, h);
            g.lineTo(i + h, 0);
            g.stroke();
          }
        }
        grain(L, { cells: 3, oct: 4, seed: 7, albedo: 0.4, height: 0.05, rough: 0.05, speckle: 0.15 });
      } else if (kind === 'cotton') {
        for (let y = 0; y < h; y += 2) rectAll(L, 0, y, w, 1, 'rgba(0,0,0,0.06)', 0.4, null);
        for (let x = 0; x < w; x += 2) {
          L.albedo.fillStyle = 'rgba(0,0,0,0.04)';
          L.albedo.fillRect(x, 0, 1, h);
        }
        grain(L, { cells: 4, oct: 3, seed: 9, albedo: 0.12, height: 0.06, rough: 0.05, speckle: 0.1 });
      } else if (kind === 'leather' || kind === 'synthetic') {
        rectAll(L, 0, 0, w, h, null, null, [kind === 'leather' ? 0.45 : 0.35, 1]);
        grain(L, { cells: 16, oct: 3, seed: 11, albedo: 0.08, height: 0.25, rough: 0.15, speckle: 0.05 });
        if (kind === 'synthetic') {
          // stitched panel lines
          for (const y of [h * 0.3, h * 0.7]) rectAll(L, 0, y, w, 1.5, 'rgba(0,0,0,0.2)', 0.3, null);
        }
      } else if (kind === 'hair') {
        for (let k = 0; k < 600; k++) {
          const x = L.rng.range(0, w);
          const y = L.rng.range(0, h);
          const len = L.rng.range(6, 22);
          const v = L.rng.range(0.6, 1.15);
          L.albedo.strokeStyle = `rgba(${255 * v},${255 * v},${255 * v},0.5)`;
          L.albedo.lineWidth = 1;
          L.albedo.beginPath();
          L.albedo.moveTo(x, y);
          L.albedo.lineTo(x + L.rng.range(-2, 2), y + len);
          L.albedo.stroke();
          L.height.strokeStyle = grey(L.rng.range(0.3, 0.8));
          L.height.beginPath();
          L.height.moveTo(x, y);
          L.height.lineTo(x, y + len);
          L.height.stroke();
        }
        grain(L, { cells: 4, oct: 2, seed: 13, albedo: 0.15, height: 0, rough: 0.2 });
      } else {
        // skin: soft mottling and very fine pores, slightly lower roughness
        rectAll(L, 0, 0, w, h, null, null, [0.55, 1]);
        grain(L, { cells: 5, oct: 4, seed: 15, albedo: 0.08, height: 0.04, rough: 0.12, speckle: 0.05 });
        // pores: tiny dimples that catch the light and break up the highlight
        for (let k = 0; k < 1400; k++) {
          const x = L.rng.range(0, w);
          const y = L.rng.range(0, h);
          L.height.fillStyle = grey(L.rng.range(0.44, 0.48));
          L.height.fillRect(x, y, 1, 1);
          L.rough.fillStyle = roughStyle(L.rng.range(0.62, 0.75));
          L.rough.fillRect(x, y, 1.5, 1.5);
        }
        // faint redness and freckle-like mottling (multiplied into the skin colour)
        for (let k = 0; k < 60; k++) {
          L.albedo.fillStyle = `rgba(190,90,80,${L.rng.range(0.03, 0.07)})`;
          L.albedo.beginPath();
          L.albedo.arc(L.rng.range(0, w), L.rng.range(0, h), L.rng.range(4, 18), 0, Math.PI * 2);
          L.albedo.fill();
        }
      }
    }),
  );
}

// ── vehicle surfaces ───────────────────────────────────────────────────────────

export type VehicleSurface = 'flakes' | 'rubber' | 'tread' | 'brushed' | 'plastic';

/**
 * Detail maps for cars and motos. Albedo stays near white so the part colour tints it.
 *  - flakes: metallic paint base (tiny sparkling flakes under the clear coat)
 *  - rubber: fine moulded grain; tread: rubber + grooves along a car tyre's side UVs
 *  - brushed: aluminium/steel with machining streaks along u
 *  - plastic: stippled black trim, bumpers and fairings
 */
export function vehicleSet(kind: VehicleSurface) {
  return cached(`vehicle-${kind}`, () =>
    makeSet(kind === 'tread' ? 512 : 256, kind === 'tread' ? 128 : 256, 131 + kind.length * 7, kind === 'flakes' ? 0.8 : kind === 'brushed' ? 1.2 : 2.4, (L) => {
      const { w, h } = L;
      if (kind === 'flakes') {
        rectAll(L, 0, 0, w, h, '#ffffff', 0.5, [0.42, 1]);
        grain(L, { cells: 6, oct: 3, seed: 3, albedo: 0.05, height: 0.02, rough: 0.08, speckle: 0.5 });
      } else if (kind === 'rubber' || kind === 'tread') {
        rectAll(L, 0, 0, w, h, '#ffffff', 0.55, [0.92, 1]);
        if (kind === 'tread') {
          // block tread: a centre groove, a lateral groove pair every block, sipes in between
          rectAll(L, 0, h * 0.47, w, h * 0.06, '#9a9a9a', 0.15, [0.98, 1]);
          for (let x = 0; x < w; x += 16) {
            for (const [y0, y1, dx] of [[0, h * 0.47, 5], [h * 0.53, h, -5]] as const) {
              for (const [g, style, lw] of [[L.albedo, '#9a9a9a', 3], [L.height, grey(0.15), 3]] as const) {
                g.strokeStyle = style;
                g.lineWidth = lw;
                g.beginPath();
                g.moveTo(x, y0);
                g.lineTo(x + dx, y1);
                g.stroke();
              }
            }
            L.height.strokeStyle = grey(0.4);
            L.height.lineWidth = 1;
            L.height.beginPath();
            L.height.moveTo(x + 8, h * 0.12);
            L.height.lineTo(x + 9, h * 0.38);
            L.height.moveTo(x + 8, h * 0.62);
            L.height.lineTo(x + 7, h * 0.88);
            L.height.stroke();
          }
        }
        grain(L, { cells: 12, oct: 3, seed: 5, albedo: 0.18, height: 0.05, rough: 0.06, speckle: 0.12 });
      } else if (kind === 'brushed') {
        rectAll(L, 0, 0, w, h, '#ffffff', 0.5, [0.32, 1]);
        for (let k = 0; k < 900; k++) {
          const y = L.rng.range(0, h);
          const x = L.rng.range(-w * 0.2, w);
          const len = L.rng.range(w * 0.2, w * 0.9);
          const v = L.rng.range(0.82, 1);
          L.albedo.fillStyle = `rgba(${255 * v},${255 * v},${255 * v},0.35)`;
          L.albedo.fillRect(x, y, len, 1);
          L.height.fillStyle = grey(L.rng.range(0.42, 0.58));
          L.height.fillRect(x, y, len, 1);
          L.rough.fillStyle = roughStyle(L.rng.range(0.22, 0.42));
          L.rough.fillRect(x, y, len, 1);
        }
      } else {
        rectAll(L, 0, 0, w, h, '#ffffff', 0.5, [0.62, 1]);
        grain(L, { cells: 32, oct: 2, seed: 9, albedo: 0.03, height: 0.2, rough: 0.08, speckle: 0.1 });
      }
    }),
  );
}

// ── printed patterns (shirts, moto decals) ─────────────────────────────────────

const patternCache = new Map<string, THREE.Texture | null>();

function drawFlower(g: Ctx, x: number, y: number, r: number, petal: string, centre: string) {
  g.fillStyle = petal;
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    g.beginPath();
    g.ellipse(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.5, r * 0.32, a, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = centre;
  g.beginPath();
  g.arc(x, y, r * 0.25, 0, Math.PI * 2);
  g.fill();
}

/**
 * Colour texture with a printed pattern: jersey stripes, plaid flannel, floral blouse,
 * camouflage, tropical shirt, pinstripes — and the moto decals (flames, checker…).
 */
export function patternTexture(kind: string, base: string, accent: string): THREE.Texture | null {
  const key = `${kind}|${base}|${accent}`;
  if (patternCache.has(key)) return patternCache.get(key)!;
  if (typeof document === 'undefined') return null;
  const S = 256;
  const g = canvas(S, S);
  const rng = new Random(kind.length * 977 + base.charCodeAt(1) * 31 + accent.charCodeAt(2));
  g.fillStyle = base;
  g.fillRect(0, 0, S, S);
  switch (kind) {
    case 'jersey':
    case 'stripes': {
      const n = kind === 'jersey' ? 8 : 16;
      const w = kind === 'jersey' ? S / n / 2 : 3;
      g.fillStyle = accent;
      for (let i = 0; i < n; i++) g.fillRect(i * (S / n), 0, w, S);
      if (kind === 'jersey') {
        // thin piping between the stripes and a mesh texture
        g.fillStyle = 'rgba(255,255,255,0.25)';
        for (let i = 0; i < n; i++) g.fillRect(i * (S / n) + w, 0, 2, S);
        for (let y = 0; y < S; y += 4) for (let x = (y / 4) % 2 ? 0 : 2; x < S; x += 4) {
          g.fillStyle = 'rgba(0,0,0,0.07)';
          g.fillRect(x, y, 1.5, 1.5);
        }
      }
      break;
    }
    case 'plaid': {
      g.globalAlpha = 0.55;
      g.fillStyle = accent;
      for (let i = 0; i < 4; i++) {
        g.fillRect(i * 64 + 10, 0, 22, S);
        g.fillRect(0, i * 64 + 10, S, 22);
      }
      g.globalAlpha = 0.35;
      g.fillStyle = '#ffffff';
      for (let i = 0; i < 4; i++) {
        g.fillRect(i * 64 + 44, 0, 4, S);
        g.fillRect(0, i * 64 + 44, S, 4);
      }
      g.globalAlpha = 1;
      break;
    }
    case 'floral':
    case 'flowers': {
      for (let k = 0; k < 26; k++) {
        const x = rng.range(0, S);
        const y = rng.range(0, S);
        const r = rng.range(12, 24);
        g.fillStyle = '#2f7d32';
        g.beginPath();
        g.ellipse(x + r * 0.6, y + r * 0.5, r * 0.45, r * 0.18, 0.6, 0, Math.PI * 2);
        g.fill();
        for (const [dx, dy] of [[0, 0], [S, 0], [0, S], [-S, 0], [0, -S]]) drawFlower(g, x + dx, y + dy, r, k % 3 === 0 ? '#ffffff' : accent, '#facc15');
      }
      break;
    }
    case 'camo': {
      const cols = [accent, '#6b5b3a', '#1f2a14'];
      for (let k = 0; k < 60; k++) {
        g.fillStyle = cols[k % 3];
        g.beginPath();
        const x = rng.range(0, S);
        const y = rng.range(0, S);
        for (let a = 0; a < 7; a++) {
          const ang = (a / 7) * Math.PI * 2;
          const r = rng.range(10, 26);
          const px = x + Math.cos(ang) * r;
          const py = y + Math.sin(ang) * r;
          if (a) g.lineTo(px, py);
          else g.moveTo(px, py);
        }
        g.fill();
      }
      break;
    }
    case 'tropical': {
      for (let k = 0; k < 14; k++) {
        const x = rng.range(0, S);
        const y = rng.range(0, S);
        const a = rng.range(0, Math.PI * 2);
        g.save();
        g.translate(x, y);
        g.rotate(a);
        g.fillStyle = '#166534';
        g.beginPath();
        g.ellipse(0, 0, 34, 12, 0, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.35)';
        g.lineWidth = 1.5;
        for (let i = -3; i <= 3; i++) {
          g.beginPath();
          g.moveTo(i * 8, 0);
          g.lineTo(i * 8 + 6, -10);
          g.stroke();
        }
        g.restore();
        drawFlower(g, rng.range(0, S), rng.range(0, S), rng.range(10, 18), accent, '#fff7ed');
      }
      break;
    }
    case 'flames': {
      g.fillStyle = accent;
      for (let k = 0; k < 7; k++) {
        const y0 = 40 + k * 30;
        g.beginPath();
        g.moveTo(0, y0);
        g.quadraticCurveTo(S * 0.45, y0 - 30, S * 0.75 + rng.range(-20, 30), y0 - 4);
        g.quadraticCurveTo(S * 0.5, y0 + 6, 0, y0 + 22);
        g.fill();
      }
      g.fillStyle = '#facc15';
      for (let k = 0; k < 7; k++) {
        const y0 = 46 + k * 30;
        g.beginPath();
        g.moveTo(0, y0);
        g.quadraticCurveTo(S * 0.3, y0 - 14, S * 0.5, y0);
        g.quadraticCurveTo(S * 0.3, y0 + 6, 0, y0 + 10);
        g.fill();
      }
      break;
    }
    case 'checker': {
      g.fillStyle = accent;
      for (let y = 0; y < 2; y++) for (let x = 0; x < 16; x++) if ((x + y) % 2) g.fillRect(x * 16, 110 + y * 16, 16, 16);
      break;
    }
    case 'tricolor': {
      // yellow / blue / red bands, original arrangement (no emblem)
      g.fillStyle = base;
      g.fillRect(0, 0, S, S / 2);
      g.fillStyle = '#1d4ed8';
      g.fillRect(0, S / 2, S, S / 4);
      g.fillStyle = accent;
      g.fillRect(0, (S * 3) / 4, S, S / 4);
      break;
    }
  }
  const t = toTex(g.canvas, true);
  patternCache.set(key, t);
  return t;
}
