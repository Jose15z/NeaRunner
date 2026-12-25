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

/** Seated people (origin at the hips) and street dogs that live in the same file. */
const EXTRAS = { moto1: 'person10', moto2: 'person11', bici1: 'person12', bici2: 'person13', dog0: 'dog0', dog1: 'dog1', dog2: 'dog2', dog3: 'dog3' };
type Extra = keyof typeof EXTRAS;

let file: Promise<THREE.Group> | null = null;
const people = new Map<string, Promise<THREE.BufferGeometry[]>>();
const extras = new Map<Extra, Promise<THREE.BufferGeometry>>();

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

function load() {
  file ??= new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(`${import.meta.env.BASE_URL}characters/crowd.glb`)
    .then((g) => g.scene);
  file.catch(() => (file = null)); // try again with the next segment
  return file;
}

/** The pedestrians; `far` gives the rough versions, with a fifth of the triangles. */
export function loadCrowd(far = false) {
  const suffix = far ? '-far' : '';
  let list = people.get(suffix);
  if (!list) {
    list = load().then((g) => Array.from({ length: PEOPLE }, (_, i) => unpack(g.getObjectByName(`person${i}${suffix}`) as THREE.Mesh)));
    list.catch(() => people.delete(suffix));
    people.set(suffix, list);
  }
  return list;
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

/** Mesh whose shape arrives later; copies made before that wait for it too. */
class LateMesh extends THREE.Mesh {
  waiting: Promise<THREE.BufferGeometry> | null = null;
  copy(source: this, recursive?: boolean) {
    super.copy(source, recursive);
    if (source.waiting) this.wait(source.waiting);
    return this;
  }
  wait(geometry: Promise<THREE.BufferGeometry>) {
    this.waiting = geometry;
    this.visible = false; // drawing it without normals would leave the shared material flat-shaded
    geometry.then(
      (g) => {
        this.geometry = g;
        this.visible = true;
      },
      () => {}, // the obstacle still works without its person
    );
    return this;
  }
}

function appear(geometry: Promise<THREE.BufferGeometry>) {
  const mesh = new LateMesh(new THREE.BufferGeometry(), crowdMaterial());
  mesh.castShadow = true;
  mesh.userData.late = true;
  return mesh.wait(geometry);
}

/** A single person for obstacles and stalls; appears as soon as the file is ready. */
export const bystander = (who: number) => appear(loadCrowd().then((all) => all[who % all.length]));

/** Somebody seated on a moto or a bicycle, or a dog. */
export function rider(who: Extra) {
  let g = extras.get(who);
  if (!g) {
    g = load().then((scene) => unpack(scene.getObjectByName(EXTRAS[who]) as THREE.Mesh));
    g.catch(() => extras.delete(who));
    extras.set(who, g);
  }
  return appear(g);
}
