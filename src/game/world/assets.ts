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
