import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { CharacterLook } from '../data/characters';
import { dress, visible } from './wardrobe';

/** Bones the animator drives. In the rest pose all of them have an identity rotation. */
export const JOINTS = [
  'hips', 'torso', 'spine', 'chest', 'neck', 'head',
  'clavicleL', 'clavicleR', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'handL', 'handR',
  'hipL', 'hipR', 'kneeL', 'kneeR', 'footL', 'footR', 'toeL', 'toeR',
] as const;
export type JointName = (typeof JOINTS)[number];

export type Expression = 'mouthOpen' | 'smile' | 'blink' | 'browUp' | 'browDown';

/** A person: skinned meshes on one skeleton. `joints` is empty until the model arrives. */
export interface Human {
  root: THREE.Group; // at the feet, faces -Z
  body: THREE.Group; // whole-body offset (bob, lean, roll)
  joints: Record<JointName, THREE.Object3D> | null;
  fingers: THREE.Object3D[];
  /** bone in the left palm that keeps what it carries upright; null when nothing hangs there */
  carry: THREE.Object3D | null;
  /** wears a long skirt: shorter steps */
  skirt: boolean;
  /** length of hip to ankle, scales the vertical bob of the motion capture */
  legLength: number;
  /** height of the ankle above the sole */
  ankle: number;
  express(e: Expression, amount: number): void;
  ready: Promise<void>;
}

const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const models = new Map<string, Promise<THREE.Group>>();

export function loadModel(id: string) {
  let p = models.get(id);
  if (!p) {
    p = gltf.loadAsync(`${import.meta.env.BASE_URL}characters/${id}.glb`).then((g) => g.scene);
    // a failed download must not poison the cache: the next attempt starts over
    p.catch(() => models.delete(id));
    models.set(id, p);
  }
  return p;
}

export function createHuman(id: string, look: CharacterLook): Human {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const faces: THREE.SkinnedMesh[] = [];
  const human: Human = {
    root,
    body,
    joints: null,
    fingers: [],
    carry: null,
    skirt: false,
    legLength: 0.8,
    ankle: 0.08,
    express(e, amount) {
      for (const f of faces) {
        const i = f.morphTargetDictionary?.[e];
        if (i !== undefined) f.morphTargetInfluences![i] = amount;
      }
    },
    ready: loadModel(id).then((source) => {
      const model = clone(source);
      const joints = {} as Record<JointName, THREE.Object3D>;
      const drop: THREE.Object3D[] = [];
      model.traverse((o) => {
        if ((JOINTS as readonly string[]).includes(o.name) && !(o as THREE.SkinnedMesh).isSkinnedMesh) joints[o.name as JointName] = o;
        if (/^(thumb|index|middle|ring|pinky)/.test(o.name)) {
          o.userData = { side: o.name.endsWith('L') ? 1 : -1, thumb: o.name.startsWith('thumb') };
          human.fingers.push(o);
        }
        if (o.name === 'carryL' && look.tray) human.carry = o;
        const m = o as THREE.SkinnedMesh;
        if (!m.isSkinnedMesh) return;
        if (!visible(m.name, look)) {
          drop.push(m);
          return;
        }
        if (m.name === 'skirt') human.skirt = true;
        m.material = dress(id, m.name, look);
        m.castShadow = !/^(lashes|brows|teeth|eyes)$/.test(m.name);
        m.receiveShadow = true;
        // skinned bounds are those of the rest pose; the figure is always near the camera
        m.frustumCulled = false;
        if (m.morphTargetInfluences?.length) faces.push(m);
      });
      for (const m of drop) m.removeFromParent();
      body.add(model);
      human.legLength = -(joints.kneeL.position.y + joints.footL.position.y);
      let y = 0;
      for (let o: THREE.Object3D | null = joints.footL; o && o !== body; o = o.parent) y += o.position.y;
      human.ankle = y;
      human.joints = joints;
    }),
  };
  human.ready.catch((e) => console.error(`No se pudo cargar el personaje ${id}`, e));
  return human;
}
