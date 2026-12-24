import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Random } from '../core/Random';

/** Detailed models and painted textures for things seen up close: coins, cones, potholes, cabins and trains. */

function paint(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, colour = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function once<T>(make: () => T) {
  let v: T | undefined;
  return () => (v ??= make());
}

// ── coin ─────────────────────────────────────────────────────────────────────

/** Two-metal coin with a raised rim; both faces share one top-down texture. */
export const coinGeometry = once(() => {
  const r = 0.4;
  const p = [
    [0, 0.026], [0.6, 0.026], [0.62, 0.034], [0.66, 0.034], [0.68, 0.026], [0.86, 0.026], [0.9, 0.045], [0.97, 0.045], [1, 0.034],
    [1, -0.034], [0.97, -0.045], [0.9, -0.045], [0.86, -0.026], [0.68, -0.026], [0.66, -0.034], [0.62, -0.034], [0.6, -0.026], [0, -0.026],
  ].map(([x, y]) => new THREE.Vector2(x * r, y));
  const g = new THREE.LatheGeometry(p.reverse(), 36);
  const pos = g.attributes.position;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, 0.5 + (pos.getX(i) / r) * 0.5 * (pos.getY(i) < 0 ? -1 : 1), 0.5 - (pos.getZ(i) / r) * 0.5);
  return g;
});

export const coinMaterial = once(() => {
  const S = 256;
  const design = (g: CanvasRenderingContext2D, ink: string, light: string) => {
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = ink;
    g.font = '900 62px "Arial Black", Impact, sans-serif';
    g.fillText('500', S / 2, S / 2 - 6);
    g.font = '700 17px Arial, sans-serif';
    g.fillText('PESOS', S / 2, S / 2 + 36);
    const ring = 'LA CUOTA PENDIENTE • MEDELLÍN • ';
    for (let i = 0; i < ring.length; i++) {
      g.save();
      g.translate(S / 2, S / 2);
      g.rotate((i / ring.length) * Math.PI * 2);
      g.font = '800 17px Arial, sans-serif';
      g.fillText(ring[i], 0, -S * 0.385);
      g.restore();
    }
    g.strokeStyle = light;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(S / 2, S / 2, S * 0.29, 0, Math.PI * 2);
    g.stroke();
  };
  const map = paint(S, S, (g) => {
    g.fillStyle = '#e8b23a';
    g.fillRect(0, 0, S, S);
    g.fillStyle = '#d9d5c8';
    g.beginPath();
    g.arc(S / 2, S / 2, S * 0.33, 0, Math.PI * 2);
    g.fill();
    design(g, 'rgba(70,45,10,0.75)', 'rgba(255,255,255,0.6)');
  });
  const bump = paint(S, S, (g) => {
    g.fillStyle = '#555';
    g.fillRect(0, 0, S, S);
    design(g, '#fff', '#999');
  }, false);
  return new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 2.2, metalness: 0.92, roughness: 0.26, emissive: '#b87412', emissiveIntensity: 0.28, emissiveMap: map, envMapIntensity: 1.4 });
});

// ── street works ─────────────────────────────────────────────────────────────

/** Rubber cone with reflective sleeves on its square base. */
export const coneGeometry = once(() => {
  const g = new THREE.LatheGeometry([[0.2, 0.035], [0.19, 0.05], [0.165, 0.07], [0.045, 0.7], [0.035, 0.72], [0.02, 0.72], [0.015, 0.66]].map(([x, y]) => new THREE.Vector2(x, y)), 24);
  const pos = g.attributes.position;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setY(i, pos.getY(i) / 0.72);
  return g;
});
export const coneMaterial = once(
  () =>
    new THREE.MeshStandardMaterial({
      roughness: 0.55,
      map: paint(128, 256, (g) => {
        const rng = new Random(4);
        g.fillStyle = '#f2560d';
        g.fillRect(0, 0, 128, 256);
        g.fillStyle = '#f3f1ea';
        g.fillRect(0, 62, 128, 40);
        g.fillRect(0, 126, 128, 34);
        for (let i = 0; i < 260; i++) {
          g.fillStyle = `rgba(30,20,15,${rng.range(0.03, 0.16)})`;
          g.fillRect(rng.range(0, 128), 256 - rng.next() ** 2 * 256, rng.range(1, 14), rng.range(1, 3));
        }
      }),
    }),
);

/** A real pothole: ragged asphalt edge, exposed gravel, earth and a puddle at the bottom. */
export const potholeMaterial = once(() => {
  const S = 512;
  const rng = new Random(31);
  const wob = Array.from({ length: 6 }, (_, i) => ({ f: i + 2, a: rng.range(0.02, 0.09) / Math.sqrt(i + 1), p: rng.range(0, 6.28) }));
  const edge = (a: number) => 1 + wob.reduce((s, w) => s + Math.sin(a * w.f + w.p) * w.a, 0);
  const shape = (g: CanvasRenderingContext2D, r: number, jag: number) => {
    g.beginPath();
    for (let i = 0; i <= 150; i++) {
      const a = (i / 150) * Math.PI * 2;
      const k = r * edge(a) * (1 + (Math.sin(a * 37) * 0.5 + Math.sin(a * 61 + 1)) * jag);
      g.lineTo(S / 2 + Math.cos(a) * k, S / 2 + Math.sin(a) * k);
    }
    g.closePath();
  };
  const map = paint(S, S, (g) => {
    // cracks running away from the hole
    for (let i = 0; i < 15; i++) {
      let a = (i / 15) * Math.PI * 2 + rng.range(-0.2, 0.2);
      let r = 190;
      g.strokeStyle = 'rgba(18,18,20,0.75)';
      g.lineWidth = rng.range(1.2, 2.6);
      g.beginPath();
      g.moveTo(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r);
      for (let k = 0; k < 6; k++) {
        a += rng.range(-0.08, 0.08);
        r += rng.range(5, 13);
        g.lineTo(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r);
      }
      g.stroke();
    }
    g.fillStyle = '#6f6f72';
    shape(g, 202, 0.012);
    g.fill();
    g.fillStyle = '#232325';
    shape(g, 192, 0.02);
    g.fill();
    g.save();
    shape(g, 184, 0.02);
    g.clip();
    const earth = g.createRadialGradient(S / 2, S / 2, 30, S / 2, S / 2, 200);
    earth.addColorStop(0, '#5b4632');
    earth.addColorStop(0.72, '#47382b');
    earth.addColorStop(1, '#171412');
    g.fillStyle = earth;
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 1500; i++) {
      const a = rng.range(0, 6.28);
      const r = Math.sqrt(rng.next()) * 190;
      const t = rng.range(60, 165) * (r > 150 ? 0.6 : 1);
      g.fillStyle = `rgb(${t},${t * 0.93},${t * 0.84})`;
      g.beginPath();
      g.ellipse(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r, rng.range(1.5, 7), rng.range(1.5, 5), a, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    // the wall on the side of the sun stays in shadow: that is what reads as depth
    g.save();
    shape(g, 190, 0.02);
    g.clip();
    g.strokeStyle = 'rgba(0,0,0,0.55)';
    g.lineWidth = 46;
    g.filter = 'blur(12px)';
    g.translate(12, 16);
    shape(g, 206, 0.02);
    g.stroke();
    g.restore();
    g.fillStyle = 'rgba(38,42,46,0.88)';
    g.save();
    g.translate(S * 0.02, S * 0.03);
    shape(g, 92, 0.02);
    g.fill();
    g.restore();
  });
  const rough = paint(S, S, (g) => {
    g.fillStyle = 'rgb(0,240,0)';
    g.fillRect(0, 0, S, S);
    g.fillStyle = 'rgb(0,10,0)';
    g.translate(S * 0.02, S * 0.03);
    shape(g, 90, 0.02);
    g.fill();
  }, false);
  return new THREE.MeshStandardMaterial({ map, roughnessMap: rough, roughness: 1, transparent: true, alphaTest: 0.05, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
});

/** Yellow roadworks sign. */
export const worksSignMaterial = once(
  () =>
    new THREE.MeshStandardMaterial({
      roughness: 0.45,
      transparent: true,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      map: paint(256, 256, (g) => {
        g.translate(128, 128);
        g.rotate(Math.PI / 4);
        g.fillStyle = '#111';
        g.beginPath();
        g.roundRect(-88, -88, 176, 176, 14);
        g.fill();
        g.fillStyle = '#f6a313';
        g.beginPath();
        g.roundRect(-81, -81, 162, 162, 10);
        g.fill();
        g.strokeStyle = '#111';
        g.lineWidth = 5;
        g.strokeRect(-71, -71, 142, 142);
        g.rotate(-Math.PI / 4);
        g.fillStyle = '#111';
        g.textAlign = 'center';
        g.font = '900 34px Arial, sans-serif';
        g.fillText('HUECO', 0, 4);
        g.font = '900 24px Arial, sans-serif';
        g.fillText('EN LA VÍA', 0, 32);
        g.beginPath();
        g.ellipse(0, -36, 30, 10, 0, 0, Math.PI * 2);
        g.fill();
      }),
    }),
);

// ── gondola and train ────────────────────────────────────────────────────────

function glazing(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.fillStyle = '#0d0f12';
  g.beginPath();
  g.roundRect(x - 5, y - 5, w + 10, h + 10, r + 4);
  g.fill();
  const sky = g.createLinearGradient(x, y, x + w * 0.4, y + h);
  sky.addColorStop(0, '#8fb0c4');
  sky.addColorStop(0.45, '#33424d');
  sky.addColorStop(1, '#182027');
  g.fillStyle = sky;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = 'rgba(255,255,255,0.10)';
  g.beginPath();
  g.moveTo(x + w * 0.15, y);
  g.lineTo(x + w * 0.45, y);
  g.lineTo(x + w * 0.2, y + h);
  g.lineTo(x - w * 0.1, y + h);
  g.fill();
  g.restore();
}

function panelMaterials(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, windows: (g: CanvasRenderingContext2D) => void) {
  const map = paint(w, h, (g) => {
    draw(g);
    windows(g);
  });
  const shine = paint(w, h, (g) => {
    g.fillStyle = 'rgb(0,95,30)';
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';
    // the glass is much smoother than the paint
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const k = c.getContext('2d')!;
    windows(k);
    k.globalCompositeOperation = 'source-in';
    k.fillStyle = 'rgb(0,14,40)';
    k.fillRect(0, 0, w, h);
    g.drawImage(c, 0, 0);
  }, false);
  return new THREE.MeshPhysicalMaterial({ map, roughnessMap: shine, metalnessMap: shine, roughness: 1, metalness: 1, clearcoat: 0.6, clearcoatRoughness: 0.1, envMapIntensity: 1.1 });
}

const cabinGeo = once(() => new RoundedBoxGeometry(1.95, 1.95, 1.95, 5, 0.3));
const cabinMats = new Map<string, THREE.Material[]>();

/** Cable car cabin (origin at its centre) with its hanger arm up to the cable. */
export function gondola(color: string): THREE.Group {
  let mats = cabinMats.get(color);
  if (!mats) {
    const side = panelMaterials(
      512,
      512,
      (g) => {
        g.fillStyle = color;
        g.fillRect(0, 0, 512, 512);
        const dirt = g.createLinearGradient(0, 360, 0, 512);
        dirt.addColorStop(0, 'rgba(40,30,20,0)');
        dirt.addColorStop(1, 'rgba(40,30,20,0.35)');
        g.fillStyle = dirt;
        g.fillRect(0, 0, 512, 512);
        g.strokeStyle = 'rgba(0,0,0,0.45)';
        g.lineWidth = 4;
        g.strokeRect(118, 60, 276, 420); // door leaves
        g.beginPath();
        g.moveTo(256, 60);
        g.lineTo(256, 480);
        g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.92)';
        g.font = '900 38px Arial, sans-serif';
        g.textAlign = 'center';
        g.fillText('CABLE', 186, 420);
        g.fillText('NEA', 326, 420);
      },
      (g) => {
        glazing(g, 134, 84, 110, 250, 16);
        glazing(g, 268, 84, 110, 250, 16);
        glazing(g, 44, 84, 58, 230, 14);
        glazing(g, 410, 84, 58, 230, 14);
      },
    );
    const roof = new THREE.MeshStandardMaterial({ color: '#d5d8dc', roughness: 0.45, metalness: 0.3 });
    const floor = new THREE.MeshStandardMaterial({ color: '#33363b', roughness: 0.8 });
    cabinMats.set(color, (mats = [side, side, roof, floor, side, side]));
  }
  const g = new THREE.Group();
  const body = new THREE.Mesh(cabinGeo(), mats);
  body.castShadow = true;
  const steel = mats[2];
  const arm = new THREE.Mesh(armGeo(), steel);
  arm.position.y = 0.95;
  arm.castShadow = true;
  const grip = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.2, 0.75, 2, 0.05), mats[3]);
  grip.position.y = 2.1;
  g.add(body, arm, grip);
  return g;
}
const armGeo = once(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0, 0], [0, 0.25, 0], [0.32, 0.55, 0], [0.32, 0.9, 0], [0, 1.15, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z))), 24, 0.055, 10));

const carGeo = once(() => new RoundedBoxGeometry(2.7, 3.1, 17, 4, 0.34));
const carMats = once(() => {
  const side = panelMaterials(
    2048,
    384,
    (g) => {
      const steel = g.createLinearGradient(0, 0, 0, 384);
      steel.addColorStop(0, '#dfe2e4');
      steel.addColorStop(0.6, '#c6cacd');
      steel.addColorStop(1, '#8d9194');
      g.fillStyle = steel;
      g.fillRect(0, 0, 2048, 384);
      for (let y = 262; y < 340; y += 9) {
        g.fillStyle = 'rgba(0,0,0,0.12)';
        g.fillRect(0, y, 2048, 2);
      }
      g.fillStyle = '#0c7a3d';
      g.fillRect(0, 222, 2048, 26);
      g.fillStyle = '#7bbf3a';
      g.fillRect(0, 250, 2048, 7);
      g.strokeStyle = 'rgba(0,0,0,0.5)';
      g.lineWidth = 4;
      for (let d = 0; d < 4; d++) {
        g.strokeRect(180 + d * 512, 64, 150, 300);
        g.beginPath();
        g.moveTo(255 + d * 512, 64);
        g.lineTo(255 + d * 512, 364);
        g.stroke();
      }
    },
    (g) => {
      for (let d = 0; d < 4; d++) {
        glazing(g, 192 + d * 512, 84, 54, 128, 8);
        glazing(g, 264 + d * 512, 84, 54, 128, 8);
        glazing(g, 364 + d * 512, 88, 150, 112, 12);
        glazing(g, 14 + d * 512, 88, 140, 112, 12);
      }
    },
  );
  const front = panelMaterials(
    384,
    384,
    (g) => {
      g.fillStyle = '#d5d8da';
      g.fillRect(0, 0, 384, 384);
      g.fillStyle = '#0c7a3d';
      g.fillRect(0, 232, 384, 60);
      g.fillStyle = '#fff6d0';
      for (const x of [62, 322]) {
        g.beginPath();
        g.arc(x, 262, 18, 0, Math.PI * 2);
        g.fill();
      }
    },
    (g) => glazing(g, 44, 70, 296, 142, 22),
  );
  const roof = new THREE.MeshStandardMaterial({ color: '#9da2a6', roughness: 0.6, metalness: 0.3 });
  return [side, side, roof, roof, front, front];
});

/** One car of the elevated metro, 17 m long, origin on the rail. */
export function metroCar(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(carGeo(), carMats());
  body.position.y = 1.85;
  body.castShadow = true;
  const under = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.45, 14.5), new THREE.MeshStandardMaterial({ color: '#1d1f22', roughness: 0.9 }));
  under.position.y = 0.2;
  const ac = new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.3, 4, 2, 0.1), carMats()[2]);
  ac.position.y = 3.5;
  g.add(body, under, ac);
  return g;
}

// ── shield ───────────────────────────────────────────────────────────────────

/** Warm bubble that only shows at its silhouette, with a slow shimmer. */
export function bubbleMaterial(color: string) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { color: { value: new THREE.Color(color) }, time: { value: 0 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -p.xyz; vP = position; gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform vec3 color; uniform float time; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        float swirl = 0.75 + 0.25 * sin(vP.y * 6.0 + time * 2.0 + sin(vP.x * 5.0 + time) * 1.5);
        float a = pow(f, 3.2) * 0.95 * swirl + pow(f, 1.2) * 0.05;
        gl_FragColor = vec4(mix(color, vec3(1.0), pow(f, 8.0) * 0.5) * a, a); }`,
  });
}
