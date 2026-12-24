// node pack.mjs <raw folder> <out folder> [id ...]: thins out over-detailed parts and compresses the models.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const req = createRequire(process.env.PACK_DEPS ? path.resolve(process.env.PACK_DEPS, 'x.js') : import.meta.url);
const { NodeIO, Logger, Verbosity } = await import(req.resolve('@gltf-transform/core'));
const { ALL_EXTENSIONS } = await import(req.resolve('@gltf-transform/extensions'));
const { simplifyPrimitive, meshopt, prune } = await import(req.resolve('@gltf-transform/functions'));
const { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } = await import(req.resolve('meshoptimizer'));

/** share of the triangles to keep; the sources were made for still images */
const KEEP = { teeth: 0.22, helmet: 0.14, visor: 0.14, cap: 0.6, capBack: 0.6, glasses: 0.7, headphones: 0.7, body: 0.8 };
const MAX = { shoes: 5000, glasses: 1600, hair: 6000, skirt: 6000 };

const [raw, out, ...ids] = process.argv.slice(2);
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
fs.mkdirSync(out, { recursive: true });
for (const f of fs.readdirSync(raw).filter((n) => n.endsWith('.glb') && (!ids.length || ids.includes(n.slice(0, -4))))) {
  const doc = await io.read(path.join(raw, f));
  doc.setLogger(new Logger(Verbosity.ERROR));
  let tris = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const p of mesh.listPrimitives()) {
      const n = p.getIndices().getCount() / 3;
      const ratio = Math.min(KEEP[mesh.getName()] ?? 1, (MAX[mesh.getName()] ?? Infinity) / n);
      if (ratio < 1) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio, error: 0.01, lockBorder: false });
      tris += p.getIndices().getCount() / 3;
    }
  }
  await doc.transform(prune({ keepAttributes: true, keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 14, quantizeNormal: 12, quantizeTexcoord: 12 }));
  await io.write(path.join(out, f), doc);
  console.log(f, tris, 'tris', (fs.statSync(path.join(out, f)).size / 1024).toFixed(0), 'KB');
}
