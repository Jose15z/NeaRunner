import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** People of the street: real bodies frozen in an everyday pose, coloured per vertex (tools/characters/crowd.py). */
export const PEOPLE = 10;
export interface Bystander {
  who: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
}

let people: Promise<THREE.BufferGeometry[]> | null = null;

/** Plain float copy without quantization, so several people can be merged and moved. */
function unpack(mesh: THREE.Mesh) {
  mesh.updateWorldMatrix(true, false);
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const src = mesh.geometry.attributes[name];
    const a = new Float32Array(src.count * 3);
    for (let i = 0; i < src.count; i++) a.set([src.getX(i), src.getY(i), src.getZ(i)], i * 3);
    g.setAttribute(name, new THREE.BufferAttribute(a, 3));
  }
  g.setIndex(Array.from(mesh.geometry.index!.array));
  return g.applyMatrix4(mesh.matrixWorld);
}

export function loadCrowd() {
  people ??= new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(`${import.meta.env.BASE_URL}characters/crowd.glb`)
    .then((g) => Array.from({ length: PEOPLE }, (_, i) => unpack(g.scene.getObjectByName(`person${i}`) as THREE.Mesh)));
  people.catch(() => (people = null)); // try again with the next segment
  return people;
}

let material: THREE.MeshPhysicalMaterial | null = null;
export function crowdMaterial() {
  material ??= new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.78, sheen: 0.25, sheenRoughness: 0.6, sheenColor: new THREE.Color('#fff1e6') });
  return material;
}

const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const up = new THREE.Vector3(0, 1, 0);

/** One geometry with everybody of the list in place. */
export function mergeCrowd(all: THREE.BufferGeometry[], list: Bystander[]) {
  const parts = list.map((b) => all[b.who % all.length].clone().applyMatrix4(m.compose(new THREE.Vector3(b.x, b.y, b.z), q.setFromAxisAngle(up, b.yaw), new THREE.Vector3().setScalar(b.scale))));
  const g = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  g.computeBoundingSphere();
  return g;
}

/** A single person for obstacles and stalls; appears as soon as the file is ready. */
export function bystander(who: number) {
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), crowdMaterial());
  mesh.castShadow = true;
  loadCrowd().then(
    (all) => (mesh.geometry = all[who % all.length]),
    () => {},
  );
  return mesh;
}
