import * as THREE from 'three';
import data from './gait.json';
import type { JointName } from './human';

interface Clip {
  frames: number;
  bob: number[];
  joints: Record<string, number[]>;
}

const clips = data as unknown as Record<'jog' | 'sprint', Clip>;
const a = new THREE.Quaternion();
const b = new THREE.Quaternion();
const c = new THREE.Quaternion();

function sample(clip: Clip, joint: JointName, cycle: number, out: THREE.Quaternion) {
  const v = clip.joints[joint];
  const f = (cycle - Math.floor(cycle)) * clip.frames;
  const i = Math.floor(f) % clip.frames;
  const j = (i + 1) % clip.frames;
  out.fromArray(v, i * 4).normalize();
  b.fromArray(v, j * 4).normalize();
  return out.slerp(b, f - Math.floor(f));
}

/**
 * Rotation of a joint in the captured run. `cycle` counts whole strides (two steps),
 * `effort` goes from an easy jog (0) to a full run (1).
 */
export function gaitRotation(joint: JointName, cycle: number, effort: number, out: THREE.Quaternion) {
  sample(clips.jog, joint, cycle, a);
  sample(clips.sprint, joint, cycle, c);
  return out.copy(a).slerp(c, effort);
}

/** Vertical movement of the hips, in leg lengths. */
export function gaitBob(cycle: number, effort: number) {
  const at = (k: Clip) => {
    const f = (cycle - Math.floor(cycle)) * k.frames;
    const i = Math.floor(f) % k.frames;
    return k.bob[i] + (k.bob[(i + 1) % k.frames] - k.bob[i]) * (f - Math.floor(f));
  };
  return at(clips.jog) * (1 - effort) + at(clips.sprint) * effort;
}
