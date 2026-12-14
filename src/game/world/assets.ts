import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Shared geometry/material caches. Every mesh in the game reuses these, so creating a
 * new segment never allocates new GPU programs and only a few new buffers.
 */
const matCache = new Map<string, THREE.Material>();

export interface MatOpts {
  rough?: number;
  metal?: number;
  emissive?: string;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  flat?: boolean;
  side?: THREE.Side;
  vertexColors?: boolean;
  map?: THREE.Texture | null;
}

export function mat(color: string, o: MatOpts = {}): THREE.MeshStandardMaterial {
  const key = `${color}|${o.rough ?? 0.75}|${o.metal ?? 0}|${o.emissive ?? ''}|${o.emissiveIntensity ?? 0}|${o.opacity ?? 1}|${o.flat ? 1 : 0}|${o.side ?? 0}|${o.vertexColors ? 1 : 0}|${o.map?.uuid ?? ''}`;
  let m = matCache.get(key) as THREE.MeshStandardMaterial | undefined;
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: o.vertexColors ? '#ffffff' : color,
      roughness: o.rough ?? 0.75,
      metalness: o.metal ?? 0,
      emissive: o.emissive ? new THREE.Color(o.emissive) : new THREE.Color(0),
      emissiveIntensity: o.emissiveIntensity ?? 0,
      transparent: !!o.transparent || (o.opacity ?? 1) < 1,
      opacity: o.opacity ?? 1,
      flatShading: !!o.flat,
      side: o.side ?? THREE.FrontSide,
      vertexColors: !!o.vertexColors,
      map: o.map ?? null,
    });
    matCache.set(key, m);
  }
  return m;
}

export const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  /** Box with softened edges for props, characters and vehicles (radius is relative to the unit box). */
  rbox: new RoundedBoxGeometry(1, 1, 1, 3, 0.12),
  sphere: new THREE.SphereGeometry(1, 32, 24),
  sphereLow: new THREE.SphereGeometry(1, 16, 12),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 28),
  cylLow: new THREE.CylinderGeometry(1, 1, 1, 12),
  cone: new THREE.ConeGeometry(1, 1, 24),
  capsule: new THREE.CapsuleGeometry(1, 1, 8, 20),
  torus: new THREE.TorusGeometry(1, 0.28, 14, 36),
  wheel: new THREE.TorusGeometry(0.34, 0.11, 14, 32),
  plane: new THREE.PlaneGeometry(1, 1),
  coin: new THREE.CylinderGeometry(0.42, 0.42, 0.1, 32),
};

/**
 * Chaikin corner cutting: rounds a polygon's corners so extruded side profiles read
 * as moulded plastic/metal instead of cut cardboard. Each pass doubles the points.
 */
export function roundPolygon<T extends [number, number]>(pts: T[], passes = 2, cut = 0.22): T[] {
  let out = pts;
  for (let p = 0; p < passes; p++) {
    const next: T[] = [];
    for (let i = 0; i < out.length; i++) {
      const a = out[i];
      const b = out[(i + 1) % out.length];
      next.push([a[0] + (b[0] - a[0]) * cut, a[1] + (b[1] - a[1]) * cut] as T);
      next.push([a[0] + (b[0] - a[0]) * (1 - cut), a[1] + (b[1] - a[1]) * (1 - cut)] as T);
    }
    out = next;
  }
  return out;
}

/** Smooth normals across soft edges while keeping real creases (faces meeting at > angle) sharp. */
export function smoothNormals(geo: THREE.BufferGeometry, creaseDeg = 40) {
  return toCreasedNormals(geo, THREE.MathUtils.degToRad(creaseDeg));
}

// ── procedural textures (no external files needed) ─────────────────────────────

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = true): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

let _graffiti: THREE.Texture | null | undefined;
/**
 * Comuna 13 style street mural (original artwork): a sky-to-sunset background band,
 * a big face with a patterned headwrap, a toucan, flowers and a hummingbird, chunky
 * outlined lettering with highlights, paint drips and small tags, over a stucco wall.
 */
export function graffitiTexture() {
  if (_graffiti !== undefined) return _graffiti;
  _graffiti = canvasTex(1024, 512, (g) => {
    let seed = 1337;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const W = 1024;
    const H = 512;
    // stucco wall
    g.fillStyle = '#efe4cf';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 4000; i++) {
      g.fillStyle = `rgba(0,0,0,${rnd() * 0.06})`;
      g.fillRect(rnd() * W, rnd() * H, 2, 2);
    }
    // background band: wavy sky → sunset
    const bg = g.createLinearGradient(0, 40, 0, 470);
    bg.addColorStop(0, '#2bb5d8');
    bg.addColorStop(0.55, '#ff9f45');
    bg.addColorStop(1, '#ff3d7f');
    g.fillStyle = bg;
    g.beginPath();
    g.moveTo(0, 60);
    for (let x = 0; x <= W; x += 32) g.lineTo(x, 50 + Math.sin(x / 90) * 14);
    g.lineTo(W, 470);
    for (let x = W; x >= 0; x -= 32) g.lineTo(x, 470 + Math.sin(x / 70) * 10);
    g.closePath();
    g.fill();
    // hills of the barrio with little houses
    g.fillStyle = '#2e7d4f';
    g.beginPath();
    g.moveTo(0, 470);
    for (let x = 0; x <= W; x += 16) g.lineTo(x, 380 - Math.sin(x / 160) * 50 - Math.sin(x / 47) * 8);
    g.lineTo(W, 470);
    g.fill();
    for (let i = 0; i < 70; i++) {
      const x = rnd() * W;
      const y = 360 + rnd() * 90 - Math.sin(x / 160) * 50;
      g.fillStyle = ['#d9653b', '#f4d35e', '#ffffff', '#ee964b', '#3a86ff'][i % 5];
      g.fillRect(x, y, 14, 10);
      g.fillStyle = '#2b2b2b';
      g.fillRect(x + 4, y + 3, 4, 4);
    }
    // big face with patterned headwrap (left)
    const fx = 230;
    const fy = 230;
    g.fillStyle = '#8a4b2a';
    g.beginPath();
    g.ellipse(fx, fy, 105, 130, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#a35d36';
    g.beginPath();
    g.ellipse(fx - 25, fy - 20, 60, 85, -0.2, 0, Math.PI * 2);
    g.fill();
    // headwrap
    g.fillStyle = '#ffd23f';
    g.beginPath();
    g.ellipse(fx, fy - 115, 120, 70, 0, Math.PI, Math.PI * 2);
    g.fill();
    for (let i = 0; i < 9; i++) {
      g.fillStyle = ['#ff3d7f', '#3ec1d3', '#111'][i % 3];
      g.beginPath();
      g.arc(fx - 95 + i * 24, fy - 140 + Math.sin(i) * 8, 7, 0, Math.PI * 2);
      g.fill();
    }
    // closed eyes, lips, earring
    g.strokeStyle = '#1b0f08';
    g.lineWidth = 6;
    for (const ex of [-40, 40]) {
      g.beginPath();
      g.arc(fx + ex, fy - 10, 20, 0.1, Math.PI - 0.1);
      g.stroke();
    }
    g.fillStyle = '#d7263d';
    g.beginPath();
    g.ellipse(fx, fy + 65, 32, 14, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#ffd23f';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(fx + 108, fy + 40, 14, 0, Math.PI * 2);
    g.stroke();
    // toucan on the right
    const tx = 950;
    const ty = 230;
    g.fillStyle = '#111';
    g.beginPath();
    g.ellipse(tx, ty + 40, 55, 85, 0.2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff6d5';
    g.beginPath();
    g.ellipse(tx - 25, ty - 5, 28, 32, 0, 0, Math.PI * 2);
    g.fill();
    const beak = g.createLinearGradient(tx - 125, ty, tx - 30, ty);
    beak.addColorStop(0, '#d7263d');
    beak.addColorStop(0.5, '#ff9f1c');
    beak.addColorStop(1, '#7ed957');
    g.fillStyle = beak;
    g.beginPath();
    g.moveTo(tx - 40, ty - 25);
    g.quadraticCurveTo(tx - 110, ty - 40, tx - 125, ty + 5);
    g.quadraticCurveTo(tx - 90, ty + 10, tx - 40, ty + 10);
    g.fill();
    g.fillStyle = '#3ec1d3';
    g.beginPath();
    g.arc(tx - 25, ty - 10, 11, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#111';
    g.beginPath();
    g.arc(tx - 25, ty - 10, 5, 0, Math.PI * 2);
    g.fill();
    // flowers + hummingbird
    const petals = ['#ff3d7f', '#ffd23f', '#a66cff', '#ffffff', '#ff8a3d'];
    for (let i = 0; i < 16; i++) {
      const x = 380 + rnd() * 380;
      const y = 330 + rnd() * 120;
      const r = 14 + rnd() * 16;
      g.fillStyle = petals[i % petals.length];
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        g.beginPath();
        g.ellipse(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.5, r * 0.28, a, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#5a2d0c';
      g.beginPath();
      g.arc(x, y, r * 0.25, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#16a085';
    g.beginPath();
    g.ellipse(690, 120, 34, 14, -0.4, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#3ec1d3';
    g.beginPath();
    g.ellipse(680, 100, 30, 8, -1.1, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#111';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(660, 132);
    g.lineTo(620, 150);
    g.stroke();
    // chunky lettering with outline, shadow and highlight
    const word = ['COMUNA 13', 'PARCHE', 'BARRIO', 'TRECE'][Math.floor(rnd() * 4)];
    g.font = 'bold 96px Impact, "Arial Black", sans-serif';
    g.textAlign = 'center';
    g.lineJoin = 'round';
    const lx = 560;
    const ly = 250;
    g.fillStyle = '#111';
    g.fillText(word, lx + 8, ly + 8);
    g.lineWidth = 18;
    g.strokeStyle = '#111';
    g.strokeText(word, lx, ly);
    const lg = g.createLinearGradient(0, ly - 100, 0, ly);
    lg.addColorStop(0, '#ffe66d');
    lg.addColorStop(0.5, '#ff8a3d');
    lg.addColorStop(1, '#ff3d7f');
    g.fillStyle = lg;
    g.fillText(word, lx, ly);
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(255,255,255,0.8)';
    g.strokeText(word, lx - 3, ly - 4);
    // drips
    for (let i = 0; i < 40; i++) {
      const x = rnd() * W;
      const y = 60 + rnd() * 380;
      const len = 10 + rnd() * 45;
      g.fillStyle = petals[i % petals.length];
      g.globalAlpha = 0.8;
      g.fillRect(x, y, 3, len);
      g.beginPath();
      g.arc(x + 1.5, y + len, 3, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    // small tags along the bottom
    g.font = 'italic bold 26px "Comic Sans MS", cursive';
    for (let i = 0; i < 7; i++) {
      g.save();
      g.translate(40 + i * 145 + rnd() * 30, 490 - rnd() * 10);
      g.rotate((rnd() - 0.5) * 0.3);
      g.fillStyle = ['#111', '#1d4ed8', '#c1121f'][i % 3];
      g.fillText(['nea', 'zr7', 'parce', 'kno', 'lu13', 'flow', 'mk'][i], 0, 0);
      g.restore();
    }
    // weathering
    for (let i = 0; i < 120; i++) {
      g.fillStyle = `rgba(239,228,207,${0.3 + rnd() * 0.5})`;
      g.beginPath();
      g.arc(rnd() * W, rnd() * H, 1 + rnd() * 4, 0, Math.PI * 2);
      g.fill();
    }
  });
  return _graffiti;
}
