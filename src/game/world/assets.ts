import * as THREE from 'three';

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
  sphere: new THREE.SphereGeometry(1, 16, 12),
  sphereLow: new THREE.SphereGeometry(1, 8, 6),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 14),
  cylLow: new THREE.CylinderGeometry(1, 1, 1, 7),
  cone: new THREE.ConeGeometry(1, 1, 12),
  capsule: new THREE.CapsuleGeometry(1, 1, 4, 10),
  torus: new THREE.TorusGeometry(1, 0.28, 8, 20),
  wheel: new THREE.TorusGeometry(0.34, 0.11, 8, 18),
  plane: new THREE.PlaneGeometry(1, 1),
  coin: new THREE.CylinderGeometry(0.42, 0.42, 0.1, 18),
};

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

let _windows: THREE.Texture | null | undefined;
let _windowsLit: THREE.Texture | null | undefined;
/** Facade texture: windows with frames and balconies; tinted by vertex colours. */
export function windowsTexture() {
  if (_windows === undefined) makeWindowTextures();
  return _windows!;
}
/** Matching emissive map: only the lit windows (used at night). */
export function windowsLitTexture() {
  if (_windowsLit === undefined) makeWindowTextures();
  return _windowsLit!;
}
function makeWindowTextures() {
  const lit: boolean[] = [];
  const balcony: boolean[] = [];
  for (let i = 0; i < 16; i++) {
    lit.push(Math.random() < 0.35);
    balcony.push(Math.random() < 0.35);
  }
  _windows = canvasTex(256, 256, (g) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`;
      g.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
    }
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const k = y * 4 + x;
        const px = x * 64 + 14;
        const py = y * 64 + 12;
        g.fillStyle = '#d8d0c4';
        g.fillRect(px - 4, py - 4, 44, 46);
        g.fillStyle = lit[k] ? '#ffe9a8' : '#2c3a4a';
        g.fillRect(px, py, 36, 38);
        g.fillStyle = 'rgba(255,255,255,0.25)';
        g.fillRect(px + 2, py + 2, 10, 34);
        g.fillStyle = '#e8e0d0';
        g.fillRect(px + 17, py, 2, 38);
        if (balcony[k]) {
          g.fillStyle = '#3b3b3b';
          g.fillRect(px - 6, py + 30, 48, 3);
          for (let b = 0; b < 8; b++) g.fillRect(px - 6 + b * 6, py + 30, 1.5, 12);
        }
      }
    }
  });
  _windowsLit = canvasTex(256, 256, (g) => {
    g.fillStyle = '#000000';
    g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        if (!lit[y * 4 + x]) continue;
        g.fillStyle = '#ffd98a';
        g.fillRect(x * 64 + 14, y * 64 + 12, 36, 38);
      }
    }
  });
}

let _brick: THREE.Texture | null | undefined;
/** Exposed red brick — the look of Medellín's hillside barrios. */
export function brickTexture() {
  if (_brick !== undefined) return _brick;
  _brick = canvasTex(256, 256, (g) => {
    g.fillStyle = '#c9c0b4';
    g.fillRect(0, 0, 256, 256);
    const bw = 32;
    const bh = 14;
    for (let y = 0; y < 256 / bh + 1; y++) {
      for (let x = -1; x < 256 / bw + 1; x++) {
        const ox = (y % 2) * (bw / 2);
        const v = 0.85 + Math.random() * 0.3;
        g.fillStyle = `rgb(${255 * v},${235 * v},${220 * v})`;
        g.fillRect(x * bw + ox + 1, y * bh + 1, bw - 2, bh - 2);
      }
    }
    // windows
    for (let i = 0; i < 3; i++) {
      g.fillStyle = '#2b3340';
      g.fillRect(30 + i * 80, 60, 34, 40);
      g.fillRect(30 + i * 80, 170, 34, 40);
      g.fillStyle = '#5b7a3a';
      if (Math.random() < 0.5) g.fillRect(26 + i * 80, 100, 42, 6);
    }
  });
  return _brick;
}

let _graffiti: THREE.Texture | null | undefined;
/** Colourful mural texture for Comuna 13 walls. */
export function graffitiTexture() {
  if (_graffiti !== undefined) return _graffiti;
  _graffiti = canvasTex(512, 256, (g) => {
    const cols = ['#ff3d7f', '#ffd23f', '#3ec1d3', '#7ed957', '#ff8a3d', '#a66cff', '#ffffff', '#111111'];
    g.fillStyle = '#f5e6c8';
    g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = cols[i % cols.length];
      g.globalAlpha = 0.85;
      g.beginPath();
      g.ellipse(Math.random() * 512, Math.random() * 256, 20 + Math.random() * 70, 10 + Math.random() * 50, Math.random() * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    // big eye motifs + lettering
    for (let i = 0; i < 3; i++) {
      const x = 80 + i * 170;
      g.fillStyle = '#fff';
      g.beginPath();
      g.ellipse(x, 120, 50, 28, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = cols[i + 2];
      g.beginPath();
      g.arc(x, 120, 20, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#111';
      g.beginPath();
      g.arc(x, 120, 9, 0, Math.PI * 2);
      g.fill();
    }
    g.font = 'bold 54px Impact, sans-serif';
    g.lineWidth = 6;
    g.strokeStyle = '#111';
    const words = ['NEA', 'PARCE', 'C13', 'FLOW', 'BACANO'];
    for (let i = 0; i < 4; i++) {
      const w = words[Math.floor(Math.random() * words.length)];
      const x = Math.random() * 400;
      const y = 50 + Math.random() * 190;
      g.strokeText(w, x, y);
      g.fillStyle = cols[Math.floor(Math.random() * 6)];
      g.fillText(w, x, y);
    }
  });
  return _graffiti;
}

let _road: THREE.Texture | null | undefined;
/** Asphalt with lane markings; UV x spans the road width (0..1), y repeats along the road. */
export function roadTexture() {
  if (_road !== undefined) return _road;
  _road = canvasTex(256, 256, (g) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1600; i++) {
      const v = 200 + Math.random() * 55;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    // patches
    for (let i = 0; i < 4; i++) {
      g.fillStyle = 'rgba(0,0,0,0.08)';
      g.fillRect(Math.random() * 200, Math.random() * 200, 40 + Math.random() * 40, 30 + Math.random() * 40);
    }
    // dashed lane separators at 1/3 and 2/3
    g.fillStyle = '#fff6d8';
    for (const x of [256 * (2.7 / 7.8), 256 * (5.1 / 7.8)]) {
      g.fillRect(x - 3, 20, 6, 110);
    }
    // edge lines
    g.fillStyle = '#ffd34d';
    g.fillRect(4, 0, 5, 256);
    g.fillRect(247, 0, 5, 256);
  });
  return _road;
}

let _rails: THREE.Texture | null | undefined;
/** Ballast + sleepers for metro / tram lanes. */
export function railTexture() {
  if (_rails !== undefined) return _rails;
  _rails = canvasTex(256, 256, (g) => {
    g.fillStyle = '#8a8680';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2500; i++) {
      const v = 90 + Math.random() * 90;
      g.fillStyle = `rgb(${v},${v - 5},${v - 10})`;
      g.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
    }
    for (let lane = 0; lane < 3; lane++) {
      const cx = (lane + 0.5) * (256 / 3);
      for (let y = 0; y < 256; y += 32) {
        g.fillStyle = '#5a4030';
        g.fillRect(cx - 34, y + 4, 68, 12);
      }
      g.fillStyle = '#d0d4d8';
      g.fillRect(cx - 22, 0, 5, 256);
      g.fillRect(cx + 17, 0, 5, 256);
    }
  });
  return _rails;
}

let _stairs: THREE.Texture | null | undefined;
export function stairsTexture() {
  if (_stairs !== undefined) return _stairs;
  _stairs = canvasTex(128, 128, (g) => {
    for (let y = 0; y < 128; y += 16) {
      g.fillStyle = '#d9cbb6';
      g.fillRect(0, y, 128, 12);
      g.fillStyle = '#8f7f6a';
      g.fillRect(0, y + 12, 128, 4);
    }
    g.fillStyle = '#ffcf33';
    g.fillRect(0, 0, 4, 128);
    g.fillRect(124, 0, 4, 128);
  });
  return _stairs;
}
