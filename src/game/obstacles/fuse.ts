import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Copy with only what the materials read, always indexed, so parts from anywhere can be joined. */
function bake(geo: THREE.BufferGeometry, matrix: THREE.Matrix4) {
  const g = new THREE.BufferGeometry();
  const n = geo.attributes.position.count;
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]] as const) {
    const src = geo.attributes[name];
    const a = new Float32Array(n * size).fill(name === 'color' ? 1 : 0);
    if (src) for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) a[i * size + k] = src.getComponent(i, k);
    g.setAttribute(name, new THREE.BufferAttribute(a, size));
  }
  const idx = geo.index ? Array.from(geo.index.array) : Array.from({ length: n }, (_, i) => i);
  if (matrix.determinant() < 0) for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
  g.setIndex(idx);
  return g.applyMatrix4(matrix);
}

/**
 * Joins all the static parts of a model that share a material: a cart of forty pieces becomes four
 * draw calls. Named objects (animated) and people still loading are left as they are.
 */
export function fuse(root: THREE.Group): THREE.Group {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const out = new THREE.Group();
  const byMat = new Map<string, { m: THREE.Material; shadow: boolean; parts: THREE.BufferGeometry[] }>();
  const walk = (o: THREE.Object3D) => {
    if (o !== root && (o.name || o.userData.late)) {
      const m = inv.clone().multiply(o.matrixWorld);
      m.decompose(o.position, o.quaternion, o.scale);
      out.add(o);
      return;
    }
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      const matrix = inv.clone().multiply(mesh.matrixWorld);
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const whole = bake(mesh.geometry, matrix);
      const groups = mats.length > 1 ? mesh.geometry.groups : [{ start: 0, count: Infinity, materialIndex: 0 }];
      for (const gr of groups) {
        const m = mats[gr.materialIndex ?? 0];
        const part = groups.length > 1 ? whole.clone() : whole;
        if (groups.length > 1) part.setIndex(Array.from(whole.index!.array.slice(gr.start, gr.start + gr.count)));
        const key = m.uuid + mesh.castShadow;
        let e = byMat.get(key);
        if (!e) byMat.set(key, (e = { m, shadow: mesh.castShadow, parts: [] }));
        e.parts.push(part);
      }
    }
    for (const c of [...o.children]) walk(c);
  };
  walk(root);
  for (const { m, shadow, parts } of byMat.values()) {
    const mesh = new THREE.Mesh(parts.length > 1 ? mergeGeometries(parts) : parts[0], m);
    if (parts.length > 1) for (const p of parts) p.dispose();
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    out.add(mesh);
  }
  return out;
}

const models = new Map<string, THREE.Group>();
/** The fused model for `key`, built once; every caller gets its own light copy sharing geometry and materials. */
export function sharedModel(key: string, build: () => THREE.Group): THREE.Group {
  let m = models.get(key);
  if (!m) models.set(key, (m = fuse(build())));
  const copy = m.clone(true);
  copy.traverse((o) => {
    if (o.name) copy.userData[o.name] = o;
  });
  return copy;
}
