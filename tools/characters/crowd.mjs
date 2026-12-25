// node crowd.mjs <raw crowd.glb> <out.glb>: thins out every part of the street people and joins them, one mesh per person.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const req = createRequire(process.env.PACK_DEPS ? path.resolve(process.env.PACK_DEPS, 'x.js') : import.meta.url);
const { NodeIO, Document } = await import(req.resolve('@gltf-transform/core'));
const { ALL_EXTENSIONS } = await import(req.resolve('@gltf-transform/extensions'));
const { meshopt } = await import(req.resolve('@gltf-transform/functions'));
const { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } = await import(req.resolve('meshoptimizer'));

/** triangles kept per part */
const BUDGET = { face: 1100, body: 700, eyes: 60, brows: 40, hair: 700, hairTop: 500, shirt: 1000, pants: 900, skirt: 700, shoes: 420, hat: 260, glasses: 200, mustache: 90, 'apron~gear': 240, helmet: 700, visor: 160, vest: 500, dog: 2600 };
const [src, out] = process.argv.slice(2);
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(src);
const people = new Map();
for (const mesh of doc.getRoot().listMeshes()) {
  const [id, ...slot] = mesh.getName().split('~');
  const p = mesh.listPrimitives()[0];
  const get = (n) => p.getAttribute(n).getArray();
  const pos = get('POSITION'), col = get('COLOR_0');
  // weld by position: UV seams mean nothing here and would stop the simplifier
  const key = new Map(), remap = new Uint32Array(pos.length / 3);
  for (let i = 0; i < remap.length; i++) {
    const k = [0, 1, 2].map((j) => Math.round(pos[i * 3 + j] * 5000)).join();
    if (!key.has(k)) key.set(k, i);
    remap[i] = key.get(k);
  }
  const idx = Uint32Array.from(p.getIndices().getArray(), (i) => remap[i]);
  // everybody also gets a rough version for the distance
  for (const far of /^\d$/.test(id) ? [false, true] : [false]) {
  const who = far ? `${id}-far` : id;
  const nor = Float32Array.from(get('NORMAL'));
  const target = Math.min(idx.length, Math.round((BUDGET[slot.join('~')] ?? 300) * (far ? 0.2 : 1)) * 3);
  let [lite] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, col, 3, [0.6, 0.6, 0.6], null, target, far ? 0.4 : 0.08, far ? ['Prune'] : []);
  if (far && lite.length > target * 1.4) [lite] = MeshoptSimplifier.simplifySloppy(idx, pos, 3, null, target, 1);
  // the fine wrinkles are gone: keep mostly the normals of the surface that is left, or it looks chipped
  const smooth = new Float32Array(pos.length);
  for (let t = 0; t < lite.length; t += 3) {
    const [a, b, c] = [lite[t] * 3, lite[t + 1] * 3, lite[t + 2] * 3];
    const u = [0, 1, 2].map((j) => pos[b + j] - pos[a + j]), w = [0, 1, 2].map((j) => pos[c + j] - pos[a + j]);
    const f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    for (const i of [a, b, c]) for (let j = 0; j < 3; j++) smooth[i + j] += f[j];
  }
  for (let i = 0; i < pos.length; i += 3) {
    const l = Math.hypot(smooth[i], smooth[i + 1], smooth[i + 2]) || 1;
    const n = [0, 1, 2].map((j) => (smooth[i + j] / l) * 0.85 + nor[i + j] * 0.15);
    const k = Math.hypot(...n) || 1;
    for (let j = 0; j < 3; j++) nor[i + j] = n[j] / k;
  }
  let g = people.get(who);
  if (!g) people.set(who, (g = { pos: [], nor: [], col: [], idx: [] }));
  const used = new Map();
  for (const i of lite) {
    if (!used.has(i)) {
      used.set(i, g.pos.length / 3);
      for (const [from, to] of [[pos, g.pos], [nor, g.nor], [col, g.col]]) to.push(from[i * 3], from[i * 3 + 1], from[i * 3 + 2]);
    }
    g.idx.push(used.get(i));
  }
  }
}
const lite = new Document();
const buffer = lite.createBuffer();
const scene = lite.createScene();
let tris = 0;
for (const [id, g] of people) {
  const name = /^\d/.test(id) ? `person${id}` : id;
  const acc = (type, a) => lite.createAccessor().setType(type).setArray(a).setBuffer(buffer);
  const prim = lite.createPrimitive().setAttribute('POSITION', acc('VEC3', new Float32Array(g.pos))).setAttribute('NORMAL', acc('VEC3', new Float32Array(g.nor))).setAttribute('COLOR_0', acc('VEC3', new Float32Array(g.col))).setIndices(acc('SCALAR', new Uint16Array(g.idx)));
  scene.addChild(lite.createNode(name).setMesh(lite.createMesh(name).addPrimitive(prim)));
  tris += g.idx.length / 3;
}
await lite.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(out, lite);
console.log(people.size, 'people', tris, 'tris', (fs.statSync(out).size / 1024).toFixed(0), 'KB');
