import * as THREE from 'three';
import { JOINTS, type Human, type JointName } from '../characters/human';
import { gaitBob, gaitRotation } from '../characters/gait';
import type { PlayerAction } from './PlayerMovement';

/**
 * Animation state machine.
 * Running comes from motion capture; everything else is posed here. Each action produces a
 * target pose, the current pose turns towards it with a per-transition rate, so abrupt
 * changes (slide → jump) are always smoothed. Afterwards the body is lowered or raised
 * until its lowest point touches what it should: the ground, the saddle or the hand bar.
 * Rotation conventions: +x on hips/shoulders swings the limb forward, −x on knees bends them.
 */
type Vec3 = [number, number, number];
type Posed = 'torso' | 'neck' | 'head' | 'hips' | 'shoulderL' | 'shoulderR' | 'elbowL' | 'elbowR' | 'handL' | 'handR' | 'hipL' | 'hipR' | 'kneeL' | 'kneeR' | 'footL' | 'footR' | 'toeL' | 'toeR';

/** What keeps the body up. */
type Support = 'feet' | 'any' | 'saddle' | 'bar' | 'air';

interface Pose {
  q: Record<JointName, THREE.Quaternion>;
  y: number;
  pitch: number;
  roll: number;
  mouth: number;
  smile: number;
  brow: number; // -1 frown .. 1 raised
  fist: number; // 0 open hand .. 1 closed
}

function emptyPose(): Pose {
  const q = {} as Pose['q'];
  for (const n of JOINTS) q[n] = new THREE.Quaternion();
  return { q, y: 0, pitch: 0, roll: 0, mouth: 0, smile: 0, brow: 0, fist: 0.3 };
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

/** How fast the pose follows its target (1/s). */
const RATE: Partial<Record<PlayerAction, number>> = { jump: 16, fall: 9, slide: 15, stumble: 14, caught: 5, cable: 7, moto: 9, idle: 6, turn: 12 };

const SADDLE = 1.07; // height of the hips on the moto
const BAR = 2.05; // height of the bar under the gondola

const euler = new THREE.Euler();
const tmpQ = new THREE.Quaternion();
const swingQ = new THREE.Quaternion();
const tmpV = new THREE.Vector3();
const tmpP = new THREE.Vector3();

export class Animator {
  /** strides run so far (one stride = two steps) */
  stride = 0;
  time = Math.random() * 20;
  private cur = emptyPose();
  private tgt = emptyPose();
  private lastAction: PlayerAction = 'idle';
  private actionTime = 0;
  private support: Support = 'feet';
  private lift = 0;
  private blinkAt = 2;
  private look = 0;
  private lookTarget = 0;
  private started = false;

  update(h: Human, p: AnimParams, dt: number) {
    this.time += dt;
    if (p.action !== this.lastAction) {
      this.lastAction = p.action;
      this.actionTime = 0;
    }
    this.actionTime += dt;
    const moving = p.action !== 'idle' && p.action !== 'caught';
    if (moving) this.stride += (0.98 + p.speed * 0.05) * dt;
    if (!h.joints) return;

    // glance somewhere else every few seconds
    if (Math.random() < dt * 0.35) this.lookTarget = (Math.random() - 0.5) * 1.1;
    this.look += (this.lookTarget - this.look) * Math.min(1, dt * 3.5);

    const t = this.tgt;
    this.reset(t);
    this.support = 'feet';
    this.buildTarget(t, p);
    const k = this.started ? 1 - Math.exp(-(RATE[p.action] ?? 18) * dt) : 1;
    this.blend(t, k);
    this.apply(h, p, dt);
    this.started = true;
  }

  // ── targets ────────────────────────────────────────────────────────────────

  private reset(p: Pose) {
    for (const n of JOINTS) p.q[n].identity();
    p.y = p.pitch = p.roll = p.brow = 0;
    p.mouth = 0;
    p.smile = 0;
    p.fist = 0.3;
  }

  /** Sets a joint from Euler angles; the torso bend is shared by the whole spine. */
  private set(t: Pose, joint: Posed, [x, y, z]: Vec3) {
    if (joint === 'torso') {
      for (const [n, k] of [['torso', 0.4], ['spine', 0.32], ['chest', 0.28]] as const) t.q[n].setFromEuler(euler.set(x * k, y * k, z * k));
      return;
    }
    t.q[joint].setFromEuler(euler.set(x, y, z));
    // the collar bone helps when the arm goes above the shoulder
    if (joint === 'shoulderL' || joint === 'shoulderR') {
      const up = Math.max(0, Math.max(Math.abs(x), Math.abs(z)) - 1.1) * 0.3;
      const side = joint === 'shoulderL' ? -1 : 1;
      t.q[joint === 'shoulderL' ? 'clavicleL' : 'clavicleR'].setFromEuler(euler.set(0, 0, side * up));
    }
  }

  private pose(t: Pose, joints: Partial<Record<Posed, Vec3>>) {
    for (const k in joints) this.set(t, k as Posed, joints[k as Posed]!);
  }

  /** Adds a rotation on top of what the joint already does. */
  private add(t: Pose, joint: JointName, x: number, y: number, z: number) {
    t.q[joint].multiply(tmpQ.setFromEuler(euler.set(x, y, z)));
  }

  private buildTarget(t: Pose, p: AnimParams) {
    const time = this.time;
    const at = this.actionTime;
    switch (p.action) {
      case 'idle': {
        // weight on one leg, slowly shifting, breathing with the chest and shoulders
        const breath = Math.sin(time * 1.7);
        const shift = Math.sin(time * 0.42);
        const s = shift * 0.05;
        this.pose(t, {
          hips: [0, shift * 0.05, s],
          torso: [0.03 + breath * 0.012, -shift * 0.06 * p.swagger, -s * 1.5],
          neck: [0.02, 0, 0],
          head: [0.03 + Math.sin(time * 0.8) * 0.03, this.look, -s * 0.6],
          shoulderL: [0.06 + breath * 0.012, 0.1, -0.13 - breath * 0.012],
          shoulderR: [0.02 + breath * 0.012, -0.1, 0.13 + breath * 0.012],
          elbowL: [0.26, 0, 0.04],
          elbowR: [0.34, 0, -0.04],
          hipL: [0.05 + Math.max(0, shift) * 0.1, 0.12, -0.06 - s],
          hipR: [0.05 + Math.max(0, -shift) * 0.1, -0.12, 0.06 - s],
          kneeL: [-0.08 - Math.max(0, shift) * 0.2, 0, 0],
          kneeR: [-0.08 - Math.max(0, -shift) * 0.2, 0, 0],
          footL: [0.03 + Math.max(0, shift) * 0.1, 0, s],
          footR: [0.03 + Math.max(0, -shift) * 0.1, 0, s],
        });
        t.fist = 0.35;
        t.smile = 0.25 + 0.2 * Math.sin(time * 0.3);
        if (p.angry) {
          // hand on the hip, the other one wagging a finger: "¿y la cuota qué?"
          const wag = Math.sin(time * 9);
          this.pose(t, {
            shoulderL: [-0.35, 0.5, -0.75],
            elbowL: [1.75, 0, 0.35],
            shoulderR: [0.95, 0.1, 0.18],
            elbowR: [1.15 + wag * 0.14, 0, wag * 0.12],
            handR: [0.1, 0, wag * 0.2],
            head: [-0.04, Math.sin(time * 2.1) * 0.14, Math.sin(time * 1.6) * 0.07],
          });
          t.mouth = p.talking ? 0.7 : 0.05;
          t.smile = 0;
          t.brow = -1;
        }
        break;
      }
      case 'run':
      case 'sprint': {
        const effort = THREE.MathUtils.clamp((p.speed - 11) / 15, 0, 1);
        for (const n of JOINTS) gaitRotation(n, this.stride, effort, t.q[n]);
        t.y = 1; // follow the captured bounce
        // the capture looks slightly down; a runner in traffic looks ahead
        this.add(t, 'head', -0.1, this.look * 0.12, 0);
        this.add(t, 'chest', -effort * 0.06, 0, p.lean * 0.12);
        const s = Math.sin(this.stride * Math.PI * 2);
        this.add(t, 'torso', -0.04 - effort * 0.05, s * 0.05 * p.swagger, 0);
        this.add(t, 'shoulderL', 0, 0, -0.06 - Math.max(0, p.lean) * 0.5);
        this.add(t, 'shoulderR', 0, 0, 0.06 - Math.min(0, p.lean) * 0.5);
        t.fist = 0.75;
        if (p.angry) {
          // La Cobradora: shaking her fist while she runs
          const f = Math.sin(time * 13);
          this.pose(t, { shoulderR: [1.9 + f * 0.14, 0, 0.18], elbowR: [0.9 + f * 0.3, 0, 0] });
          t.fist = 1;
          t.brow = -1;
        }
        if (p.collect && p.collect > 0) {
          this.pose(t, { shoulderL: [1.35, 0, -0.35], elbowL: [0.35, 0, 0] });
          t.fist = 0.2;
          t.smile = 0.8;
        }
        t.roll = -p.lean * 0.24 + p.turn * 0.26;
        t.mouth = p.talking ? 0.6 : 0.12 + effort * 0.14 + Math.sin(this.stride * Math.PI * 2) * 0.05;
        break;
      }
      case 'jump': {
        // hurdler's take-off: front knee drives up, opposite arm punches forward
        const tuck = Math.min(1, at / 0.16);
        const open = THREE.MathUtils.clamp(1 - p.vy / 9, 0, 1);
        this.pose(t, {
          torso: [-0.22 - open * 0.12, 0.12, p.lean * 0.15],
          head: [0.12, 0, 0],
          hipL: [1.35 * tuck, 0, -0.06],
          kneeL: [-1.55 * tuck + open * 0.35, 0, 0],
          footL: [0.15, 0, 0],
          hipR: [-0.55 + open * 0.35, 0, 0.1],
          kneeR: [-0.45 - open * 0.95, 0, 0],
          footR: [-0.75, 0, 0],
          toeR: [-0.2, 0, 0],
          shoulderL: [-0.75, 0, -0.55 - open * 0.3],
          elbowL: [0.95, 0, 0],
          shoulderR: [1.55, 0, 0.35 + open * 0.3],
          elbowR: [1.0, 0, 0],
        });
        t.roll = -p.lean * 0.26;
        this.support = 'air';
        t.mouth = 0.35;
        t.brow = 0.7;
        t.fist = 0.6;
        break;
      }
      case 'fall': {
        // legs reach for the ground, arms out for balance
        const reach = Math.min(1, at / 0.22);
        this.pose(t, {
          torso: [-0.18, 0, p.lean * 0.15],
          head: [-0.12, 0, 0],
          hipL: [0.75 - reach * 0.15, 0, -0.08],
          kneeL: [-0.75 + reach * 0.35, 0, 0],
          footL: [0.1, 0, 0],
          hipR: [0.05 + reach * 0.15, 0, 0.1],
          kneeR: [-1.0 + reach * 0.4, 0, 0],
          footR: [-0.35, 0, 0],
          shoulderL: [0.25, 0, -1.05 + reach * 0.25],
          shoulderR: [0.35, 0, 1.05 - reach * 0.25],
          elbowL: [0.6, 0, 0],
          elbowR: [0.6, 0, 0],
        });
        t.roll = -p.lean * 0.26;
        this.support = 'air';
        t.mouth = 0.25;
        t.brow = 0.5;
        t.fist = 0.15;
        break;
      }
      case 'slide': {
        // feet-first slide on one hip, leaning back on a hand
        const j = Math.sin(time * 31) * 0.012;
        this.pose(t, {
          torso: [-0.5 + j, 0.18, 0.05],
          neck: [-0.2, 0, 0],
          head: [-0.38, -0.12, 0],
          hipL: [0.62, 0, -0.08],
          kneeL: [-0.14 + j, 0, 0],
          footL: [0.05, 0, 0],
          hipR: [1.25, 0, 0.3],
          kneeR: [-1.75, 0, 0],
          footR: [-0.2, 0, 0],
          shoulderL: [0.3, 0, -0.35],
          elbowL: [0.95, 0, 0],
          shoulderR: [-0.95, 0, 0.45],
          elbowR: [0.3, 0, 0],
          handR: [0.8, 0, 0],
        });
        t.pitch = 1.02;
        t.roll = -p.lean * 0.15;
        this.support = 'any';
        t.mouth = 0.3;
        t.brow = 0.3;
        t.fist = 0.1;
        break;
      }
      case 'stumble': {
        const f = Math.sin(time * 15);
        const e = Math.max(0, 1 - at * 1.2);
        for (const n of JOINTS) gaitRotation(n, this.stride * 1.3, 0.4, t.q[n]);
        t.y = 0.6;
        this.pose(t, {
          torso: [-0.55 - e * 0.25, f * 0.16, f * 0.08],
          head: [0.35, f * 0.12, 0],
          shoulderL: [1.15 + f * 0.75, 0, -0.95],
          shoulderR: [1.15 - f * 0.75, 0, 0.95],
          elbowL: [0.35, 0, 0],
          elbowR: [0.35, 0, 0],
        });
        t.mouth = 0.9;
        t.brow = 1;
        t.fist = 0;
        break;
      }
      case 'turn': {
        // running, but leaning hard into the corner with the outside arm out
        this.buildTarget(t, { ...p, action: 'run' });
        t.roll = p.turn * 0.4;
        this.add(t, 'chest', 0, p.turn * 0.25, 0);
        this.add(t, 'head', 0, p.turn * 0.35, 0);
        if (p.turn > 0) this.pose(t, { shoulderR: [0.35, 0, 1.05], elbowR: [0.5, 0, 0] });
        else this.pose(t, { shoulderL: [0.35, 0, -1.05], elbowL: [0.5, 0, 0] });
        return;
      }
      case 'moto':
      case 'wheelie': {
        const up = p.action === 'wheelie' ? 1 : 0;
        const bump = Math.sin(time * 27) * 0.01;
        this.pose(t, {
          torso: [-0.42 + up * 0.12 + bump, 0, p.lean * 0.25],
          neck: [0.12, 0, 0],
          head: [0.2, -p.lean * 0.2, 0],
          hipL: [1.12, 0.3, -0.36],
          hipR: [1.12, -0.3, 0.36],
          kneeL: [-1.3, 0, 0],
          kneeR: [-1.3, 0, 0],
          footL: [0.12, 0, 0.2],
          footR: [0.12, 0, -0.2],
          shoulderL: [1.05 + bump * 3, 0, -0.42],
          shoulderR: [1.05 - bump * 3, 0, 0.42],
          elbowL: [0.5 - up * 0.3, 0, 0.35],
          elbowR: [0.5 - up * 0.3, 0, -0.35],
          handL: [-0.35, 0, 0],
          handR: [-0.35, 0, 0],
        });
        t.roll = -p.lean * 0.4;
        this.support = 'saddle';
        t.mouth = up ? 0.8 : 0.05;
        t.smile = 0.9;
        t.brow = up;
        t.fist = 0.95;
        break;
      }
      case 'cable': {
        const swing = Math.sin(time * 2.4);
        const lag = Math.sin(time * 2.4 - 0.7);
        this.pose(t, {
          torso: [0.06 + swing * 0.08, 0, p.lean * 0.25],
          head: [-0.28, this.look * 0.6, 0],
          shoulderL: [2.95, 0, -0.3],
          shoulderR: [2.95, 0, 0.3],
          elbowL: [0.22, 0, 0],
          elbowR: [0.22, 0, 0],
          hipL: [0.35 + lag * 0.3, 0, -0.06],
          hipR: [0.12 - lag * 0.22, 0, 0.06],
          kneeL: [-0.75 + lag * 0.15, 0, 0],
          kneeR: [-0.4 - lag * 0.15, 0, 0],
          footL: [-0.5, 0, 0],
          footR: [-0.5, 0, 0],
        });
        t.pitch = swing * 0.1;
        t.roll = -p.lean * 0.35;
        this.support = 'bar';
        t.mouth = 0.5;
        t.smile = 0.8;
        t.brow = 0.8;
        t.fist = 0.95;
        break;
      }
      case 'caught': {
        // down on one knee, hands together, pleading
        const beg = Math.sin(time * 6);
        this.pose(t, {
          torso: [-0.22 + beg * 0.03, 0, 0],
          neck: [0.1, 0, 0],
          head: [0.22, Math.sin(time * 2.4) * 0.12, Math.sin(time * 1.7) * 0.06],
          hipL: [1.45, 0, -0.08],
          kneeL: [-1.5, 0, 0],
          hipR: [-0.05, 0, 0.06],
          kneeR: [-1.5, 0, 0],
          footR: [-0.85, 0, 0],
          shoulderL: [0.95, 0, 0.32],
          shoulderR: [0.95, 0, -0.32],
          elbowL: [1.35 + beg * 0.1, 0, 0.3],
          elbowR: [1.35 + beg * 0.1, 0, -0.3],
        });
        t.pitch = 0.05;
        this.support = 'any';
        t.mouth = 0.35 + Math.sin(time * 11) * 0.25;
        t.brow = 1;
        t.fist = 0.25;
        break;
      }
      case 'celebrate': {
        const pump = Math.sin(time * 8);
        const hop = Math.abs(pump);
        this.pose(t, {
          torso: [0.08, pump * 0.15, 0],
          head: [0.15, pump * 0.1, 0],
          shoulderL: [2.5 + pump * 0.2, 0, -0.7],
          shoulderR: [2.5 - pump * 0.2, 0, 0.7],
          elbowL: [0.7, 0, 0],
          elbowR: [0.7, 0, 0],
          hipL: [0.35 * (1 - hop), 0, -0.1],
          hipR: [0.35 * (1 - hop), 0, 0.1],
          kneeL: [-0.7 * (1 - hop), 0, 0],
          kneeR: [-0.7 * (1 - hop), 0, 0],
          footL: [0.35 * (1 - hop), 0, 0],
          footR: [0.35 * (1 - hop), 0, 0],
        });
        t.mouth = 0.6;
        t.smile = 1;
        t.brow = 0.6;
        t.fist = 1;
        break;
      }
    }
  }

  private blend(t: Pose, k: number) {
    const c = this.cur;
    for (const n of JOINTS) c.q[n].slerp(t.q[n], k);
    for (const f of ['y', 'pitch', 'roll', 'mouth', 'smile', 'brow', 'fist'] as const) c[f] += (t[f] - c[f]) * k;
  }

  // ── applying ───────────────────────────────────────────────────────────────

  private apply(h: Human, p: AnimParams, dt: number) {
    const c = this.cur;
    const j = h.joints!;
    for (const n of JOINTS) j[n].quaternion.copy(c.q[n]);
    for (const f of h.fingers) {
      const { side, thumb } = f.userData as { side: number; thumb: boolean };
      f.rotation.set(thumb ? c.fist * 0.35 : 0, 0, side * c.fist * (thumb ? 0.3 : 1.15));
    }
    if (h.skirt && (p.action === 'run' || p.action === 'sprint' || p.action === 'turn' || p.action === 'stumble')) {
      for (const n of ['hipL', 'hipR', 'kneeL', 'kneeR'] as const) j[n].quaternion.slerp(tmpQ.identity(), 0.28);
    }
    if (h.carry) {
      // the arm with the basket stays bent and swings less
      const run = p.action === 'run' || p.action === 'sprint' || p.action === 'turn';
      if (run || p.action === 'idle') {
        j.shoulderL.quaternion.slerp(tmpQ.setFromEuler(euler.set(0.1, 0, -0.32)), 0.75);
        j.elbowL.quaternion.slerp(tmpQ.setFromEuler(euler.set(run ? 0.75 : 0.45, 0, 0)), 0.8);
      }
      c.fist = Math.max(c.fist, 0.8);
      const q = tmpQ.identity();
      for (let o = h.carry.parent; o && o !== h.root; o = o.parent) q.premultiply(o.quaternion);
      h.carry.quaternion.copy(q).invert().multiply(swingQ.setFromEuler(euler.set(run ? Math.sin(this.stride * Math.PI * 4) * 0.13 : 0, 0, run ? -0.05 : 0)));
    }
    h.body.rotation.set(c.pitch, 0, c.roll);
    h.body.position.y = 0;
    h.body.updateMatrix();

    // what the pose rests on decides the height
    let y = 0;
    const foot = Math.min(this.height(h, j.footL, 0, -h.ankle, 0), this.height(h, j.footR, 0, -h.ankle, 0), this.height(h, j.toeL, 0, -h.ankle * 0.3, -0.05), this.height(h, j.toeR, 0, -h.ankle * 0.3, -0.05));
    let rate = 25;
    if (this.support === 'saddle') y = SADDLE - this.height(h, j.hips, 0, 0, 0);
    else if (this.support === 'bar') y = BAR - (this.height(h, j.handL, 0, -0.09, 0) + this.height(h, j.handR, 0, -0.09, 0)) / 2;
    else if (this.support === 'any') y = -Math.min(foot, this.height(h, j.hips, 0, -0.08, 0.1), this.height(h, j.kneeL, 0, 0, -0.05), this.height(h, j.kneeR, 0, 0, -0.05), this.height(h, j.handL, 0, -0.1, 0), this.height(h, j.handR, 0, -0.1, 0));
    else if (this.support === 'air') {
      y = 0;
      rate = 12;
    } else {
      // running: keep the captured flight phase, never sink into the road
      const flight = c.y * Math.max(0, gaitBob(this.stride, 0.5) + 0.035) * h.legLength * 0.7;
      y = -foot + flight;
    }
    this.lift = this.started ? this.lift + (y - this.lift) * Math.min(1, dt * rate) : y;
    if (this.support === 'feet') this.lift = Math.max(this.lift, -foot);
    h.body.position.y = this.lift;

    // face: blinks, speech, mood
    if (this.time > this.blinkAt + 0.16) this.blinkAt = this.time + 1.5 + Math.random() * 3.5;
    const blink = this.time > this.blinkAt ? Math.sin(((this.time - this.blinkAt) / 0.16) * Math.PI) : 0;
    const speech = p.talking ? 0.35 + 0.35 * Math.sin(this.time * 23) + 0.3 * Math.sin(this.time * 14.3) : 1;
    h.express('mouthOpen', Math.max(0, c.mouth * speech));
    h.express('smile', c.smile * 0.7);
    h.express('blink', blink);
    h.express('browUp', Math.max(0, c.brow));
    h.express('browDown', Math.max(0, -c.brow));
  }

  /** Height above the character's origin of a point fixed to a joint. */
  private height(h: Human, joint: THREE.Object3D, x: number, y: number, z: number) {
    tmpP.set(x, y, z);
    for (let o: THREE.Object3D | null = joint; o && o !== h.root; o = o.parent) tmpP.applyQuaternion(o.quaternion).add(tmpV.copy(o.position));
    return tmpP.y;
  }
}
