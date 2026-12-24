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
const BUDGET = { face: 1100, body: 700, eyes: 60, brows: 40, hair: 700, hairTop: 500, shirt: 700, pants: 800, skirt: 700, shoes: 420, hat: 260, glasses: 200, mustache: 90, 'apron~gear': 240 };
const [src, out] = process.argv.slice(2);
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(src);
const people = new Map();
for (const mesh of doc.getRoot().listMeshes()) {
  const [id, ...slot] = mesh.getName().split('~');
  const p = mesh.listPrimitives()[0];
  const get = (n) => p.getAttribute(n).getArray();
  const pos = get('POSITION'), nor = get('NORMAL'), col = get('COLOR_0');
  // weld by position: UV seams mean nothing here and would stop the simplifier
  const key = new Map(), remap = new Uint32Array(pos.length / 3);
  for (let i = 0; i < remap.length; i++) {
    const k = [0, 1, 2].map((j) => Math.round(pos[i * 3 + j] * 5000)).join();
    if (!key.has(k)) key.set(k, i);
    remap[i] = key.get(k);
  }
  const idx = Uint32Array.from(p.getIndices().getArray(), (i) => remap[i]);
  const target = Math.min(idx.length, (BUDGET[slot.join('~')] ?? 300) * 3);
  const [lite] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, col, 3, [0.6, 0.6, 0.6], null, target, 0.08, []);
  let g = people.get(id);
  if (!g) people.set(id, (g = { pos: [], nor: [], col: [], idx: [] }));
  const used = new Map();
  for (const i of lite) {
    if (!used.has(i)) {
      used.set(i, g.pos.length / 3);
      for (const [from, to] of [[pos, g.pos], [nor, g.nor], [col, g.col]]) to.push(from[i * 3], from[i * 3 + 1], from[i * 3 + 2]);
    }
    g.idx.push(used.get(i));
  }
}
const lite = new Document();
const buffer = lite.createBuffer();
const scene = lite.createScene();
let tris = 0;
for (const [id, g] of people) {
  const acc = (type, a) => lite.createAccessor().setType(type).setArray(a).setBuffer(buffer);
  const prim = lite.createPrimitive().setAttribute('POSITION', acc('VEC3', new Float32Array(g.pos))).setAttribute('NORMAL', acc('VEC3', new Float32Array(g.nor))).setAttribute('COLOR_0', acc('VEC3', new Float32Array(g.col))).setIndices(acc('SCALAR', new Uint16Array(g.idx)));
  scene.addChild(lite.createNode(`person${id}`).setMesh(lite.createMesh(`person${id}`).addPrimitive(prim)));
  tris += g.idx.length / 3;
}
await lite.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(out, lite);
console.log(people.size, 'people', tris, 'tris', (fs.statSync(out).size / 1024).toFixed(0), 'KB');
