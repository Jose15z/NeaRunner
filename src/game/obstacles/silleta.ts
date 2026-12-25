import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Random } from '../core/Random';

/** The flower arrangements that silleteros carry on their backs, resting on the road. */

const DESIGNS: string[][] = [
  ['#f5c531', '#e23b3b', '#f4f1ea', '#7b3fb0', '#f08fb8', '#e8792b'],
  ['#f4f1ea', '#f08fb8', '#c2185b', '#f5c531', '#f4f1ea', '#4f6fd8'],
  ['#e8792b', '#f5c531', '#c0392b', '#f4f1ea', '#e8792b', '#7b3fb0'],
];

/** Six petals and a heart, about 1 unit wide, facing +z. */
const flower = (() => {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) parts.push(new THREE.SphereGeometry(0.3, 6, 4).scale(0.62, 1, 0.3).translate(0, 0.3, 0).rotateX(0.35).rotateZ((i / 6) * Math.PI * 2));
  return { petals: mergeGeometries(parts), heart: new THREE.SphereGeometry(0.16, 6, 4).translate(0, 0, 0.1) };
})();
const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });

function tinted(g: THREE.BufferGeometry, color: THREE.Color, m: THREE.Matrix4) {
  const c = g.clone().applyMatrix4(m);
  const a = new Float32Array(c.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) a.set([color.r, color.g, color.b], i);
  c.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return c;
}

export function silleta(v: number) {
  const rng = new Random(v * 17 + 5);
  const design = DESIGNS[v % DESIGNS.length];
  const parts: THREE.BufferGeometry[] = [];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const col = new THREE.Color();
  const add = (g: THREE.BufferGeometry, color: string, k: number, x: number, y: number, z: number, s: number | [number, number, number], r: [number, number, number] = [0, 0, 0]) => {
    const scale = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s);
    parts.push(tinted(g, col.set(color).multiplyScalar(k), m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(...r)), scale)));
  };
  // rings of one colour each around the centre, like the monumental ones of the parade
  for (let ring = 0; ring < 6; ring++) {
    const n = ring === 0 ? 1 : ring * 7;
    const r = ring * 0.125;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ring * 0.3;
      const dome = 0.16 * (1 - (r / 0.7) ** 2);
      // every third flower of a ring takes the next colour: that draws the star
      const color = design[(ring + (i % 7 === 0 ? 1 : 0)) % design.length];
      const at: [number, number, number] = [Math.cos(a) * r, Math.sin(a) * r * 0.86, dome + rng.range(0, 0.02)];
      const tilt: [number, number, number] = [-Math.sin(a) * r * 0.7, Math.cos(a) * r * 0.7, rng.range(0, 6)];
      add(flower.petals, color, rng.range(0.85, 1.05), ...at, 0.155, tilt);
      add(flower.heart, '#e9b52a', 0.8, ...at, 0.155, tilt);
    }
  }
  // leaves peeping out all around
  const leaf = new THREE.SphereGeometry(0.5, 6, 4).scale(0.35, 1, 0.12);
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2;
    add(leaf, '#3c7a32', rng.range(0.6, 1.1), Math.cos(a) * 0.68, Math.sin(a) * 0.58, 0.01, rng.range(0.16, 0.24), [0.3, 0, a - Math.PI / 2 + rng.range(-0.4, 0.4)]);
  }
  const face = mergeGeometries(parts);
  const g = new THREE.Group();
  // tilted back on its wooden frame; both sides are decorated so it reads from every direction
  for (const side of [0, Math.PI]) {
    const f = new THREE.Mesh(face, material);
    f.position.set(0, 0.6, side ? -0.03 : 0.03);
    f.rotation.set(side ? 0.2 : -0.2, side, 0, 'YXZ');
    f.scale.setScalar(0.98);
    f.castShadow = f.receiveShadow = true;
    g.add(f);
  }
  const wood = new THREE.MeshStandardMaterial({ color: '#8a6238', roughness: 0.85 });
  const stick = new THREE.CylinderGeometry(0.02, 0.022, 1, 8);
  for (const x of [-0.42, 0.42]) {
    for (const z of [-0.26, 0.26]) {
      const s = new THREE.Mesh(stick, wood);
      s.position.set(x, 0.38, z * 0.6);
      s.scale.y = 0.8;
      s.rotation.x = z > 0 ? -0.34 : 0.34;
      s.castShadow = true;
      g.add(s);
    }
  }
  return g;
}
