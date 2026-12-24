import * as THREE from 'three';

/**
 * Car bodies as one continuous skin: cross-sections along the length, blended smoothly, with the
 * glass, lights, door gaps and trim painted by projection (side, top, front and rear views).
 */

type Curve = [number, number][];
/** Monotone interpolation of (t, value) keys. */
function along(c: Curve, t: number) {
  for (let i = 1; i < c.length; i++) {
    if (t <= c[i][0]) {
      const k = (t - c[i - 1][0]) / (c[i][0] - c[i - 1][0]);
      return c[i - 1][1] + (c[i][1] - c[i - 1][1]) * (k * k * (3 - 2 * k) * 0.45 + k * 0.55);
    }
  }
  return c[c.length - 1][1];
}

// everything as a function of t: 0 = front bumper, 1 = rear bumper (heights in metres for a 1.5 m car)
const TOP: Curve = [[0, 0.6], [0.02, 0.7], [0.07, 0.83], [0.16, 0.93], [0.25, 0.99], [0.29, 1.05], [0.42, 1.39], [0.5, 1.465], [0.62, 1.49], [0.8, 1.46], [0.9, 1.4], [0.945, 1.3], [0.985, 0.98], [1, 0.84]];
const BELT: Curve = [[0, 0.58], [0.06, 0.76], [0.2, 0.87], [0.35, 0.92], [0.7, 0.97], [0.93, 1.0], [1, 0.82]];
const BOTTOM: Curve = [[0, 0.32], [0.05, 0.22], [0.15, 0.2], [0.85, 0.2], [0.95, 0.26], [1, 0.36]];
const HALF: Curve = [[0, 0.72], [0.02, 0.82], [0.07, 0.93], [0.17, 0.985], [0.4, 1], [0.75, 1], [0.92, 0.965], [0.98, 0.89], [1, 0.82]];
const ROOF: Curve = [[0, 0.82], [0.24, 0.83], [0.32, 0.77], [0.45, 0.71], [0.8, 0.7], [0.93, 0.7], [1, 0.76]];

const ATLAS = 1024;
/** Rectangles of the atlas (pixels): side and top share the length axis. */
const R = { side: [0, 0, 1024, 366], top: [0, 366, 1024, 330], front: [0, 700, 420, 320], rear: [430, 700, 420, 320] } as const;

let bodyGeo: THREE.BufferGeometry | null = null;
/** Unit body: x -0.5..0.5, y in metres (0..1.5), z -0.5 (front) .. 0.5. */
function carBodyGeometry() {
  if (bodyGeo) return bodyGeo;
  const nz = 72;
  const half = 17;
  const ring = half * 2;
  const pos: number[] = [];
  for (let i = 0; i <= nz; i++) {
    // denser at both ends, where the shape turns
    const u = i / nz;
    const t = u - Math.sin(u * Math.PI * 2) * 0.11;
    const top = along(TOP, t);
    const belt = Math.min(along(BELT, t), top - 0.03);
    const bot = along(BOTTOM, t);
    const w = along(HALF, t) * 0.5;
    const wr = Math.min(along(ROOF, t) * 0.5, w * 0.94);
    const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
    const sec: [number, number][] = [
      [0, bot], [w * 0.6, bot], [w * 0.88, bot + 0.012], [w * 0.965, bot + 0.05], [w * 0.985, lerp(bot, belt, 0.24)], [w * 0.99, lerp(bot, belt, 0.42)],
      [w, lerp(bot, belt, 0.6)], [w * 0.997, lerp(bot, belt, 0.78)], [w * 0.985, lerp(bot, belt, 0.9)], [w * 0.955, belt],
    ];
    // greenhouse leaning in, then a rounded roof edge
    const h = top - belt;
    for (const [k, a] of [[0.3, 0.27], [0.6, 0.58], [0.82, 0.83], [0.93, 0.98]] as const) sec.push([lerp(w * 0.94, wr, a), belt + h * k]);
    sec.push([wr * 0.86, belt + h * 0.985], [wr * 0.55, top + 0.008], [0, top + 0.018]);
    for (let k = 0; k < half; k++) pos.push(sec[k][0], sec[k][1], t - 0.5);
    for (let k = half - 1; k >= 0; k--) pos.push(-sec[k][0], sec[k][1], t - 0.5);
  }
  const idx: number[] = [];
  for (let i = 0; i < nz; i++) {
    for (let k = 0; k < ring; k++) {
      const a = i * ring + k;
      const b = i * ring + ((k + 1) % ring);
      idx.push(a, b, a + ring, b, b + ring, a + ring);
    }
  }
  for (let k = 1; k < ring - 1; k++) {
    idx.push(0, k + 1, k);
    idx.push(nz * ring, nz * ring + k, nz * ring + k + 1);
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  // normals in real proportions, otherwise the stretch to 4 m would bend them
  g.scale(1.9, 1, 4.2);
  g.computeVertexNormals();
  g = g.toNonIndexed();
  const p = g.attributes.position;
  const uv = new Float32Array(p.count * 2);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1).sub(a);
    c.fromBufferAttribute(p, i + 2).sub(a);
    b.cross(c).normalize();
    const mid = p.getZ(i) / 4.2;
    const ends = Math.abs(b.z) > 0.62 && Math.abs(b.z) > Math.abs(b.x);
    const view = ends && (b.z < 0 ? mid < -0.4 : mid > 0.36) ? (b.z < 0 ? 'front' : 'rear') : Math.abs(b.x) > Math.abs(b.y) * 0.8 ? 'side' : 'top';
    for (let k = i; k < i + 3; k++) {
      const x = p.getX(k) / 1.9 + 0.5;
      const y = 1 - p.getY(k) / 1.52;
      const z = p.getZ(k) / 4.2 + 0.5;
      const [rx, ry, rw, rh] = R[view];
      const [s, t] = view === 'side' ? [z, y] : view === 'top' ? [z, x] : [x, y];
      uv[k * 2] = (rx + 2 + s * (rw - 4)) / ATLAS;
      uv[k * 2 + 1] = 1 - (ry + 2 + t * (rh - 4)) / ATLAS;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.scale(1 / 1.9, 1, 1 / 4.2);
  // the non-uniform scale above changes the normals back: restore the real ones
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) {
    a.fromBufferAttribute(n, i);
    a.set(a.x / 1.9, a.y, a.z / 4.2).normalize();
    n.setXYZ(i, a.x, a.y, a.z);
  }
  return (bodyGeo = g);
}

type Finish = 'paint' | 'glass' | 'black' | 'lamp' | 'chrome';
/** r: 255 body colour, 128 light source, 0 printed colour · g: roughness · b: metalness */
const ORM: Record<Finish, string> = { paint: 'rgb(255,70,70)', glass: 'rgb(0,12,60)', black: 'rgb(0,150,0)', lamp: 'rgb(128,30,0)', chrome: 'rgb(0,40,240)' };

/** Draws the same shape on the colour and on the finish canvas. */
class Painter {
  map = canvas();
  orm = canvas();
  shape(fill: string | CanvasGradient, finish: Finish, path: (g: CanvasRenderingContext2D) => void) {
    for (const [g, style] of [[this.map, fill], [this.orm, ORM[finish]]] as const) {
      g.fillStyle = style;
      g.beginPath();
      path(g);
      g.fill();
    }
  }
  line(style: string, width: number, path: (g: CanvasRenderingContext2D) => void) {
    this.map.strokeStyle = style;
    this.map.lineWidth = width;
    this.map.beginPath();
    path(this.map);
    this.map.stroke();
  }
}
function canvas() {
  const c = document.createElement('canvas');
  c.width = c.height = ATLAS;
  return c.getContext('2d')!;
}
function texture(g: CanvasRenderingContext2D, colour: boolean) {
  const t = new THREE.CanvasTexture(g.canvas);
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function paintCar(taxi: boolean) {
  const p = new Painter();
  p.shape('#ffffff', 'paint', (g) => g.rect(0, 0, ATLAS, ATLAS));
  const X = (t: number) => t * 1024;
  const Y = (m: number) => (1 - m / 1.52) * 366;
  const sky = (g: CanvasRenderingContext2D, y0: number, y1: number) => {
    const s = g.createLinearGradient(0, y0, 0, y1);
    s.addColorStop(0, '#46535c');
    s.addColorStop(0.5, '#1b2227');
    s.addColorStop(1, '#0b0e10');
    return s;
  };
  const poly = (pts: [number, number][]) => (g: CanvasRenderingContext2D) => {
    pts.forEach(([t, m], i) => (i ? g.lineTo(X(t), Y(m)) : g.moveTo(X(t), Y(m))));
    g.closePath();
  };
  // ── side ──
  // soft light falling off towards the sills
  const shade = p.map.createLinearGradient(0, Y(0.9), 0, Y(0.2));
  shade.addColorStop(0, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(0,0,0,0.28)');
  p.map.fillStyle = shade;
  p.map.fillRect(0, Y(0.9), 1024, 366 - Y(0.9));
  p.shape('#111315', 'black', (g) => g.rect(0, Y(0.31), 1024, 366 - Y(0.31)));
  p.shape('#0d0f10', 'black', poly([[0.29, 0.99], [0.425, 1.385], [0.52, 1.43], [0.8, 1.41], [0.895, 1.33], [0.925, 1.06], [0.9, 1.0]]));
  p.shape(sky(p.map, Y(1.42), Y(0.98)), 'glass', poly([[0.365, 1.01], [0.445, 1.35], [0.515, 1.395], [0.585, 1.4], [0.585, 1.015]]));
  p.shape(sky(p.map, Y(1.42), Y(0.98)), 'glass', poly([[0.6, 1.015], [0.6, 1.4], [0.76, 1.38], [0.775, 1.02]]));
  p.shape(sky(p.map, Y(1.42), Y(0.98)), 'glass', poly([[0.79, 1.03], [0.778, 1.37], [0.86, 1.31], [0.89, 1.06]]));
  const gap = 'rgba(0,0,0,0.72)';
  p.line(gap, 2.6, (g) => {
    g.moveTo(X(0.335), Y(1.0));
    g.lineTo(X(0.325), Y(0.5));
    g.quadraticCurveTo(X(0.33), Y(0.33), X(0.35), Y(0.33));
    g.lineTo(X(0.59), Y(0.33));
    g.lineTo(X(0.592), Y(1.0));
    g.moveTo(X(0.592), Y(0.33));
    g.lineTo(X(0.7), Y(0.33));
    g.quadraticCurveTo(X(0.785), Y(0.6), X(0.785), Y(1.0));
    g.moveTo(X(0.04), Y(0.62));
    g.lineTo(X(0.115), Y(0.6));
  });
  // character line: a highlight over a shadow
  p.line('rgba(0,0,0,0.25)', 3, (g) => (g.moveTo(X(0.2), Y(0.74)), g.lineTo(X(0.93), Y(0.83))));
  p.line('rgba(255,255,255,0.5)', 2, (g) => (g.moveTo(X(0.2), Y(0.755)), g.lineTo(X(0.93), Y(0.845))));
  for (const t of [0.53, 0.73]) {
    p.shape('rgba(0,0,0,0.45)', 'paint', (g) => g.roundRect(X(t) - 4, Y(0.885), 44, 15, 6));
    p.shape('#e8e8e8', 'chrome', (g) => g.roundRect(X(t) - 2, Y(0.88), 40, 7, 3));
  }
  // wheel arches
  for (const t of [0.19, 0.81]) p.shape('#050505', 'black', (g) => g.ellipse(X(t), Y(0.31), 0.375 * 244, 0.375 * 241, 0, 0, Math.PI * 2));
  // lamps wrapping around the corners
  p.shape('#2a3035', 'glass', poly([[0, 0.74], [0.02, 0.66], [0.085, 0.72], [0.115, 0.82], [0.05, 0.8]]));
  p.shape('#c40f16', 'lamp', poly([[1, 1.08], [0.955, 1.06], [0.945, 0.85], [1, 0.8]]));
  p.shape('#ff8a1c', 'lamp', (g) => g.roundRect(X(0.245), Y(0.8), 16, 7, 3));
  if (taxi) {
    for (let i = 0; i < 46; i++) for (let j = 0; j < 2; j++) p.shape((i + j) % 2 ? '#101010' : '#fafafa', 'paint', (g) => g.rect(X(0.335) + i * 10, Y(0.66) + j * 10, 10, 10));
  }
  // ── top ── (u: length, v: width)
  const T = (t: number, x: number): [number, number] => [X(t), 366 + (0.5 + x) * 330];
  const top = (pts: [number, number][]) => (g: CanvasRenderingContext2D) => {
    pts.forEach(([t, x], i) => (i ? g.lineTo(...T(t, x)) : g.moveTo(...T(t, x))));
    g.closePath();
  };
  const screen = p.map.createLinearGradient(X(0.27), 0, X(0.43), 0);
  screen.addColorStop(0, '#0d1012');
  screen.addColorStop(0.5, '#26313a');
  screen.addColorStop(1, '#5d7381');
  p.shape('#0b0c0d', 'black', top([[0.265, -0.41], [0.265, 0.41], [0.43, 0.345], [0.43, -0.345]]));
  p.shape(screen, 'glass', top([[0.287, -0.385], [0.287, 0.385], [0.422, 0.325], [0.422, -0.325]]));
  p.line('#070707', 5, (g) => (g.moveTo(...T(0.283, 0.3)), g.lineTo(...T(0.33, -0.02)), g.moveTo(...T(0.283, -0.05)), g.lineTo(...T(0.325, -0.32))));
  p.line(gap, 3, (g) => (g.moveTo(...T(0.262, -0.44)), g.lineTo(...T(0.07, -0.37)), g.lineTo(...T(0.055, 0)), g.lineTo(...T(0.07, 0.37)), g.lineTo(...T(0.262, 0.44))));
  p.line('rgba(0,0,0,0.12)', 5, (g) => (g.moveTo(...T(0.25, -0.25)), g.lineTo(...T(0.09, -0.19)), g.moveTo(...T(0.25, 0.25)), g.lineTo(...T(0.09, 0.19))));
  for (const s of [-1, 1]) {
    p.line('rgba(0,0,0,0.5)', 4, (g) => (g.moveTo(...T(0.44, s * 0.29)), g.lineTo(...T(0.9, s * 0.29))));
    p.shape('#2a3035', 'glass', top([[0.02, s * 0.28], [0.06, s * 0.26], [0.115, s * 0.42], [0.1, s * 0.5], [0.02, s * 0.5]]));
    p.shape('#e9eef0', 'chrome', (g) => g.ellipse(...T(0.052, s * 0.36), 11, 20, 0, 0, Math.PI * 2));
    p.shape('#fff8e2', 'lamp', (g) => g.ellipse(...T(0.052, s * 0.36), 6, 11, 0, 0, Math.PI * 2));
  }
  p.shape(sky(p.map, 366, 700), 'glass', top([[0.915, -0.3], [0.915, 0.3], [0.99, 0.34], [0.99, -0.34]]));
  // ── front and rear ──
  const F = (r: readonly number[], x: number, m: number): [number, number] => [r[0] + (0.5 + x) * r[2], r[1] + (1 - m / 1.52) * r[3]];
  const face = (r: readonly number[], pts: [number, number][]) => (g: CanvasRenderingContext2D) => {
    pts.forEach(([x, m], i) => (i ? g.lineTo(...F(r, x, m)) : g.moveTo(...F(r, x, m))));
    g.closePath();
  };
  p.shape('#0b0c0d', 'black', face(R.front, [[-0.3, 0.52], [0.3, 0.52], [0.26, 0.34], [-0.26, 0.34]]));
  p.shape('#0b0c0d', 'black', face(R.front, [[-0.2, 0.7], [0.2, 0.7], [0.17, 0.62], [-0.17, 0.62]]));
  for (let k = 0; k < 4; k++) p.line('#34383c', 2, (g) => (g.moveTo(...F(R.front, -0.28, 0.37 + k * 0.04)), g.lineTo(...F(R.front, 0.28, 0.37 + k * 0.04))));
  for (const s of [-1, 1]) {
    p.shape('#2a3035', 'glass', face(R.front, [[s * 0.22, 0.76], [s * 0.5, 0.86], [s * 0.5, 0.62], [s * 0.25, 0.64]]));
    p.shape('#fdfaf0', 'lamp', (g) => g.arc(...F(R.front, s * 0.33, 0.7), 14, 0, Math.PI * 2));
    p.shape('#f3f1e6', 'lamp', (g) => g.arc(...F(R.front, s * 0.4, 0.71), 9, 0, Math.PI * 2));
    p.shape('#fff4d0', 'lamp', (g) => g.arc(...F(R.front, s * 0.36, 0.42), 8, 0, Math.PI * 2));
  }
  p.shape(sky(p.map, 700, 840), 'glass', face(R.rear, [[-0.3, 1.36], [0.3, 1.36], [0.36, 1.03], [-0.36, 1.03]]));
  p.line('#060606', 5, (g) => (g.moveTo(...F(R.rear, 0, 1.03)), g.lineTo(...F(R.rear, 0.2, 1.17))));
  p.line(gap, 3, (g) => (g.moveTo(...F(R.rear, -0.38, 1.0)), g.lineTo(...F(R.rear, -0.33, 0.52)), g.lineTo(...F(R.rear, 0.33, 0.52)), g.lineTo(...F(R.rear, 0.38, 1.0))));
  p.shape('#151719', 'black', face(R.rear, [[-0.5, 0.42], [0.5, 0.42], [0.5, 0.2], [-0.5, 0.2]]));
  p.shape('#1c1e20', 'black', face(R.rear, [[-0.15, 0.79], [0.15, 0.79], [0.15, 0.62], [-0.15, 0.62]]));
  for (const s of [-1, 1]) {
    p.shape('#8f0d13', 'lamp', face(R.rear, [[s * 0.33, 1.07], [s * 0.5, 1.09], [s * 0.5, 0.78], [s * 0.35, 0.82]]));
    p.shape('#ff2a22', 'lamp', face(R.rear, [[s * 0.36, 1.04], [s * 0.5, 1.05], [s * 0.5, 0.96], [s * 0.36, 0.96]]));
    p.shape('#f2e3d0', 'lamp', face(R.rear, [[s * 0.36, 0.89], [s * 0.5, 0.89], [s * 0.5, 0.84], [s * 0.365, 0.84]]));
    p.shape('#a31218', 'lamp', (g) => g.rect(F(R.rear, s * 0.4, 0.36)[0] - 14, F(R.rear, 0, 0.37)[1], 28, 8));
  }
  return { map: texture(p.map, true), orm: texture(p.orm, false) };
}

const skins = new Map<boolean, ReturnType<typeof paintCar>>();
const paints = new Map<string, THREE.Material>();
/** Lacquer whose colour only tints the painted panels; glass, trim and lamps keep their own. */
function carSkin(color: string, taxi: boolean): THREE.Material {
  const key = color + taxi;
  let m = paints.get(key) as THREE.MeshPhysicalMaterial | undefined;
  if (m) return m;
  if (typeof document === 'undefined') return new THREE.MeshStandardMaterial({ color });
  if (!skins.has(taxi)) skins.set(taxi, paintCar(taxi));
  const { map, orm } = skins.get(taxi)!;
  m = new THREE.MeshPhysicalMaterial({ map, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.05 });
  m.onBeforeCompile = (s) => {
    s.uniforms.bodyColor = { value: new THREE.Color(color) };
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 bodyColor;\nfloat finish;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nfinish = texture2D(roughnessMap, vRoughnessMapUv).r;\ndiffuseColor.rgb *= mix(vec3(1.0), bodyColor, smoothstep(0.75, 0.95, finish));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.7 * (1.0 - smoothstep(0.1, 0.2, abs(finish - 0.5)));');
  };
  m.customProgramCacheKey = () => 'car-skin';
  paints.set(key, m);
  return m;
}

/** Hatchback body `w` wide and `d` long, on the ground, front towards -z. */
export function carBody(w: number, d: number, color: string, taxi: boolean) {
  const m = new THREE.Mesh(carBodyGeometry(), carSkin(color, taxi));
  m.scale.set(w, 1, d);
  m.castShadow = m.receiveShadow = true;
  return m;
}
