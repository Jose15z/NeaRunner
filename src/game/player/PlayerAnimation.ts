import type { Rig } from '../characters/buildHumanoid';
import type { PlayerAction } from './PlayerMovement';

/**
 * Procedural animation state machine.
 * Each action produces a target pose; the animator blends the current pose towards it with
 * a per-transition rate, so incompatible snaps (e.g. slide → jump) are always smoothed.
 * Rotation conventions: +x on hips/shoulders swings the limb forward, −x on knees bends them.
 */
const JOINTS = ['hips', 'torso', 'neck', 'head', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'hipL', 'hipR', 'kneeL', 'kneeR'] as const;
type JointName = (typeof JOINTS)[number];
type Vec3 = [number, number, number];

interface Pose {
  j: Record<JointName, Vec3>;
  bodyY: number;
  bodyX: number; // pitch
  bodyZ: number; // roll
  mouth: number; // 0 closed .. 1 open
  brow: number; // -1 angry .. 1 surprised
}

function emptyPose(): Pose {
  const j = {} as Record<JointName, Vec3>;
  for (const n of JOINTS) j[n] = [0, 0, 0];
  return { j, bodyY: 0, bodyX: 0, bodyZ: 0, mouth: 0, brow: 0 };
}

export interface AnimParams {
  action: PlayerAction;
  speed: number;
  lean: number; // −1..1 lateral lean from lane changes
  vy: number;
  airTime: number;
  turn: number; // −1 right .. 1 left
  swagger: number;
  talking: boolean;
  angry?: boolean;
  collect?: number;
}

const ALLOWED_FAST: Partial<Record<PlayerAction, number>> = {
  jump: 22,
  slide: 22,
  stumble: 18,
  caught: 6,
  cable: 7,
  moto: 10,
};

export class Animator {
  phase = 0;
  time = 0;
  private cur = emptyPose();
  private tgt = emptyPose();
  private lastAction: PlayerAction = 'idle';
  private actionTime = 0;

  update(rig: Rig, p: AnimParams, dt: number) {
    this.time += dt;
    if (p.action !== this.lastAction) {
      this.lastAction = p.action;
      this.actionTime = 0;
    }
    this.actionTime += dt;
    const cadence = p.action === 'idle' || p.action === 'caught' ? 0 : 6 + p.speed * 0.34;
    this.phase += cadence * dt;

    const t = this.tgt;
    resetPose(t);
    this.buildTarget(t, p);

    const rate = ALLOWED_FAST[p.action] ?? 14;
    const k = 1 - Math.exp(-rate * dt);
    blend(this.cur, t, k);
    apply(rig, this.cur, this.time, p);
  }

  private buildTarget(t: Pose, p: AnimParams) {
    const ph = this.phase;
    const s = Math.sin(ph);
    const c = Math.cos(ph);
    const sw = p.swagger;
    const at = this.actionTime;
    switch (p.action) {
      case 'idle': {
        const b = Math.sin(this.time * 6.2) * 0.5 + 0.5; // bobbing to the beat
        t.bodyY = -0.02 - b * 0.03;
        t.j.torso = [0.03 * Math.sin(this.time * 2), Math.sin(this.time * 1.3) * 0.15 * sw, 0];
        t.j.head = [0.05 + b * 0.06, Math.sin(this.time * 0.9) * 0.35, 0];
        t.j.shoulderL = [0.1, 0, -0.18];
        t.j.shoulderR = [-0.1, 0, 0.55];
        t.j.elbowR = [1.7, 0, 0];
        t.j.elbowL = [0.3, 0, 0];
        t.j.hipL = [0.05, 0, -0.08];
        t.j.hipR = [-0.05, 0, 0.12];
        t.j.kneeL = [-0.15 - b * 0.1, 0, 0];
        t.j.kneeR = [-0.05, 0, 0];
        if (p.angry) {
          // hand on hip, the other wagging a finger: "¿y la cuota qué?"
          t.j.shoulderL = [0.1, 0, -0.6];
          t.j.elbowL = [1.9, 0, 0];
          t.j.shoulderR = [1.6, 0, 0.15];
          t.j.elbowR = [0.6 + Math.sin(this.time * 10) * 0.35, 0, 0];
          t.mouth = p.talking ? 0.9 : 0.25;
        }
        break;
      }
      case 'run':
      case 'sprint': {
        const amp = p.action === 'sprint' ? 1.15 : 0.95;
        t.bodyY = Math.abs(c) * 0.08 - 0.02;
        t.j.torso = [-0.18 - (p.action === 'sprint' ? 0.12 : 0), s * 0.22 * sw, p.lean * 0.15];
        t.j.head = [0.12, -s * 0.12 * sw, 0];
        t.j.hipL = [s * amp, 0, -0.04];
        t.j.hipR = [-s * amp, 0, 0.04];
        t.j.kneeL = [-(0.35 + Math.max(0, -Math.sin(ph + 0.9)) * 1.45), 0, 0];
        t.j.kneeR = [-(0.35 + Math.max(0, Math.sin(ph + 0.9)) * 1.45), 0, 0];
        t.j.shoulderL = [-s * 0.95 * amp, 0, -0.18 - Math.max(0, p.lean) * 0.6];
        t.j.shoulderR = [s * 0.95 * amp, 0, 0.18 - Math.min(0, p.lean) * 0.6];
        t.j.elbowL = [1.35, 0, 0];
        t.j.elbowR = [1.35, 0, 0];
        if (p.angry) {
          // La Cobradora: pointing and shaking her fist while running
          t.j.shoulderR = [1.75 + Math.sin(this.time * 14) * 0.18, 0, 0.1];
          t.j.elbowR = [0.25 + Math.sin(this.time * 14) * 0.2, 0, 0];
        }
        if (p.collect && p.collect > 0) t.j.shoulderL = [1.2, 0, -0.5];
        t.bodyZ = -p.lean * 0.28 + p.turn * 0.3;
        t.mouth = p.talking ? 0.8 : 0.15;
        break;
      }
      case 'jump':
      case 'fall': {
        const up = p.vy > 0;
        // anticipation squash in the first frames, then tuck, then reach for the ground
        const squash = at < 0.08 ? 1 - at / 0.08 : 0;
        t.bodyY = -squash * 0.12;
        t.j.torso = [up ? -0.15 : 0.05, 0, p.lean * 0.15];
        t.j.head = [up ? -0.1 : 0.2, 0, 0];
        t.j.hipL = up ? [1.25, 0, -0.1] : [0.55, 0, -0.15];
        t.j.kneeL = up ? [-1.7, 0, 0] : [-0.5, 0, 0];
        t.j.hipR = up ? [0.2, 0, 0.1] : [-0.2, 0, 0.15];
        t.j.kneeR = up ? [-0.9, 0, 0] : [-0.3, 0, 0];
        t.j.shoulderL = up ? [2.6, 0, -0.3] : [0.6, 0, -1.25];
        t.j.shoulderR = up ? [2.2, 0, 0.3] : [0.6, 0, 1.25];
        t.j.elbowL = [0.4, 0, 0];
        t.j.elbowR = [0.4, 0, 0];
        t.bodyZ = -p.lean * 0.3;
        t.mouth = up ? 0.6 : 0.3;
        t.brow = 0.6;
        break;
      }
      case 'slide': {
        t.bodyY = -0.5;
        t.bodyX = 1.05;
        t.j.torso = [-0.35, 0, 0];
        t.j.head = [-0.75, 0, 0];
        t.j.hipL = [1.55, 0, -0.1];
        t.j.kneeL = [-0.15, 0, 0];
        t.j.hipR = [0.9, 0, 0.15];
        t.j.kneeR = [-1.45, 0, 0];
        t.j.shoulderL = [-0.5, 0, -0.9];
        t.j.shoulderR = [-0.5, 0, 0.9];
        t.j.elbowL = [0.6, 0, 0];
        t.j.elbowR = [0.6, 0, 0];
        t.bodyZ = -p.lean * 0.2;
        t.mouth = 0.5;
        break;
      }
      case 'stumble': {
        const f = Math.sin(this.time * 24);
        t.bodyY = -0.06;
        t.j.torso = [-0.65, f * 0.2, 0];
        t.j.head = [0.4, f * 0.3, 0];
        t.j.hipL = [s * 0.7, 0, 0];
        t.j.hipR = [-s * 0.7, 0, 0];
        t.j.kneeL = [-0.8, 0, 0];
        t.j.kneeR = [-0.8, 0, 0];
        t.j.shoulderL = [1.6 + f * 0.9, 0, -1.0];
        t.j.shoulderR = [1.6 - f * 0.9, 0, 1.0];
        t.j.elbowL = [0.3, 0, 0];
        t.j.elbowR = [0.3, 0, 0];
        t.mouth = 1;
        t.brow = 1;
        break;
      }
      case 'turn': {
        // like running but leaning hard into the turn with an arm out for balance
        this.buildTarget(t, { ...p, action: 'run' });
        t.bodyZ = p.turn * 0.45;
        if (p.turn > 0) t.j.shoulderR = [0.4, 0, 1.3];
        else t.j.shoulderL = [0.4, 0, -1.3];
        return;
      }
      case 'moto':
      case 'wheelie': {
        const bump = Math.sin(this.time * 30) * 0.012;
        t.bodyY = -0.14 + bump;
        t.bodyX = p.action === 'wheelie' ? 0.15 : 0;
        t.j.torso = [-0.35, 0, p.lean * 0.3];
        t.j.head = [0.25, 0, 0];
        t.j.hipL = [1.35, 0, -0.28];
        t.j.hipR = [1.35, 0, 0.28];
        t.j.kneeL = [-1.55, 0, 0];
        t.j.kneeR = [-1.55, 0, 0];
        t.j.shoulderL = [1.15, 0, -0.25];
        t.j.shoulderR = [1.15, 0, 0.25];
        t.j.elbowL = [0.45, 0, 0];
        t.j.elbowR = [0.45, 0, 0];
        t.bodyZ = -p.lean * 0.45;
        t.mouth = p.action === 'wheelie' ? 1 : 0.3;
        t.brow = p.action === 'wheelie' ? 1 : 0;
        break;
      }
      case 'cable': {
        const swing = Math.sin(this.time * 2.6);
        t.bodyY = 0;
        t.bodyX = swing * 0.12;
        t.j.torso = [0.05, 0, p.lean * 0.3];
        t.j.head = [-0.15, swing * 0.2, 0];
        t.j.shoulderL = [Math.PI * 0.97, 0, -0.18];
        t.j.shoulderR = [Math.PI * 0.97, 0, 0.18];
        t.j.elbowL = [0.15, 0, 0];
        t.j.elbowR = [0.15, 0, 0];
        t.j.hipL = [0.35 + swing * 0.35, 0, -0.1];
        t.j.hipR = [0.1 - swing * 0.35, 0, 0.1];
        t.j.kneeL = [-0.6, 0, 0];
        t.j.kneeR = [-0.3, 0, 0];
        t.bodyZ = -p.lean * 0.4;
        t.mouth = 0.7;
        t.brow = 0.8;
        break;
      }
      case 'caught': {
        // on his knees begging
        t.bodyY = -0.42;
        t.j.torso = [-0.15, 0, 0];
        t.j.head = [-0.35, Math.sin(this.time * 3) * 0.2, 0];
        t.j.hipL = [1.2, 0, -0.1];
        t.j.hipR = [-0.1, 0, 0.1];
        t.j.kneeL = [-1.3, 0, 0];
        t.j.kneeR = [-1.9, 0, 0];
        t.j.shoulderL = [1.3, 0, 0.35];
        t.j.shoulderR = [1.3, 0, -0.35];
        t.j.elbowL = [1.3 + Math.sin(this.time * 9) * 0.15, 0, 0];
        t.j.elbowR = [1.3 + Math.sin(this.time * 9) * 0.15, 0, 0];
        t.mouth = 0.6 + Math.sin(this.time * 12) * 0.3;
        t.brow = 1;
        break;
      }
      case 'celebrate': {
        const pump = Math.sin(this.time * 9);
        t.bodyY = Math.abs(pump) * 0.1;
        t.j.shoulderL = [2.8 + pump * 0.2, 0, -0.4];
        t.j.shoulderR = [2.8 - pump * 0.2, 0, 0.4];
        t.j.elbowL = [0.5, 0, 0];
        t.j.elbowR = [0.5, 0, 0];
        t.j.head = [-0.2, 0, 0];
        t.mouth = 1;
        break;
      }
    }
  }
}

function resetPose(p: Pose) {
  for (const n of JOINTS) {
    p.j[n][0] = 0;
    p.j[n][1] = 0;
    p.j[n][2] = 0;
  }
  p.bodyY = 0;
  p.bodyX = 0;
  p.bodyZ = 0;
  p.mouth = 0.1;
  p.brow = 0;
}

function blend(cur: Pose, tgt: Pose, k: number) {
  for (const n of JOINTS) {
    const a = cur.j[n];
    const b = tgt.j[n];
    a[0] += (b[0] - a[0]) * k;
    a[1] += (b[1] - a[1]) * k;
    a[2] += (b[2] - a[2]) * k;
  }
  cur.bodyY += (tgt.bodyY - cur.bodyY) * k;
  cur.bodyX += (tgt.bodyX - cur.bodyX) * k;
  cur.bodyZ += (tgt.bodyZ - cur.bodyZ) * k;
  cur.mouth += (tgt.mouth - cur.mouth) * k;
  cur.brow += (tgt.brow - cur.brow) * k;
}

function apply(rig: Rig, p: Pose, time: number, params: AnimParams) {
  for (const n of JOINTS) {
    const r = p.j[n];
    rig[n].rotation.set(r[0], r[1], r[2]);
  }
  rig.body.position.y = p.bodyY;
  rig.body.rotation.x = p.bodyX;
  rig.body.rotation.z = p.bodyZ;
  const open = 0.25 + p.mouth * 2.4 * (params.talking ? 0.7 + 0.3 * Math.sin(time * 30) : 1);
  rig.mouth.scale.y = (rig.mouth.userData.baseY as number) * open;
  if (rig.lowerLip) rig.lowerLip.position.y = (rig.lowerLip.userData.baseY as number) - (rig.lowerLip.userData.drop as number) * Math.max(0, open - 0.25) * 0.45;
  const brow = params.angry ? -1 : p.brow;
  rig.browL.rotation.z = -brow * 0.35;
  rig.browR.rotation.z = brow * 0.35;
  if (rig.bag) rig.bag.rotation.x = Math.sin(time * 9) * 0.4;
  if (rig.hair && params.action !== 'idle') rig.hair.rotation.x = Math.sin(time * 9) * 0.04 - 0.05;
}
