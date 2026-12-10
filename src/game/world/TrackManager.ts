import { CONFIG } from '../core/GameConfig';
import { ProceduralGenerator } from './ProceduralGenerator';
import { TrackSegment, makeFrame, type BranchDir, type Frame } from './TrackSegment';

/**
 * Owns the track graph. The committed route is a linear list of segments the player has
 * travelled or will travel; at its tail there may be a junction whose exits form a small
 * uncommitted sub-graph (each exit has a short look-ahead chain). When the player leaves
 * the junction the chosen exit is committed and the others are pruned.
 */
export class TrackManager {
  readonly gen: ProceduralGenerator;
  /** committed route, oldest first */
  route: TrackSegment[] = [];
  /** every live segment (committed + uncommitted branches) */
  live = new Map<number, TrackSegment>();
  version = 0;
  private listeners = new Set<() => void>();

  constructor(seed: number) {
    this.gen = new ProceduralGenerator(seed);
    const first = this.gen.first();
    this.add(first);
    this.route.push(first);
  }

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private bump() {
    this.version++;
    this.listeners.forEach((l) => l());
  }

  private add(seg: TrackSegment) {
    this.live.set(seg.id, seg);
  }

  private remove(seg: TrackSegment) {
    seg.removed = true;
    this.live.delete(seg.id);
    for (const c of seg.children) if (!c.removed && !this.route.includes(c)) this.remove(c);
  }

  get tail(): TrackSegment {
    return this.route[this.route.length - 1];
  }

  /** The junction waiting at the end of the route, if any. */
  get pendingJunction(): TrackSegment | null {
    const t = this.tail;
    return t.isJunction ? t : null;
  }

  /** Make sure there is enough track ahead of the player. */
  ensureAhead(current: TrackSegment, s: number) {
    let changed = false;
    let ahead = current.length - s;
    const idx = this.route.indexOf(current);
    for (let i = idx + 1; i < this.route.length; i++) ahead += this.route[i].length;

    while (ahead < CONFIG.lookAhead && !this.tail.isJunction) {
      const seg = this.gen.next(this.tail, true);
      this.add(seg);
      this.route.push(seg);
      ahead += seg.length;
      changed = true;
    }
    const j = this.pendingJunction;
    if (j && j.children.length === 0) {
      for (const b of this.gen.branches(j)) {
        this.add(b);
        // short look-ahead chain on every exit so the player can see where it leads
        let leaf = b;
        for (let k = 0; k < 2; k++) {
          const n = this.gen.next(leaf, false);
          this.add(n);
          leaf = n;
        }
      }
      changed = true;
    }
    if (changed) this.bump();
  }

  /** Commit a junction exit: it and its chain join the route, siblings are pruned. */
  commit(junction: TrackSegment, dir: BranchDir): TrackSegment {
    const chosen = junction.children.find((c) => c.branchDir === dir) ?? junction.children[0];
    for (const c of junction.children) if (c !== chosen) this.remove(c);
    junction.children = [chosen];
    let cur: TrackSegment | undefined = chosen;
    while (cur) {
      cur.forkDepth = 0;
      this.route.push(cur);
      cur = cur.children[0];
    }
    this.bump();
    return chosen;
  }

  /** Remove committed segments far behind the player. */
  cleanup(current: TrackSegment, s: number) {
    const idx = this.route.indexOf(current);
    let behind = s;
    let cut = -1;
    for (let i = idx - 1; i >= 0; i--) {
      if (behind > CONFIG.keepBehind) {
        cut = i;
        break;
      }
      behind += this.route[i].length;
    }
    if (cut >= 0) {
      const dropped = this.route.splice(0, cut + 1);
      for (const d of dropped) {
        d.removed = true;
        this.live.delete(d.id);
      }
      if (this.route[0]) this.route[0].parent = null;
      this.bump();
    }
  }

  /** Next segment on the route after `seg` (null if at a pending junction). */
  nextOnRoute(seg: TrackSegment): TrackSegment | null {
    const i = this.route.indexOf(seg);
    return i >= 0 && i + 1 < this.route.length ? this.route[i + 1] : null;
  }

  prevOnRoute(seg: TrackSegment): TrackSegment | null {
    const i = this.route.indexOf(seg);
    return i > 0 ? this.route[i - 1] : null;
  }

  /**
   * Sample a point a given distance behind (negative) or ahead (positive) along the route
   * from (seg, s). Used by the camera and the pursuer, so they follow curves exactly.
   */
  sampleAlong(seg: TrackSegment, s: number, delta: number, out: Frame = makeFrame()): Frame {
    let cur: TrackSegment = seg;
    let pos = s + delta;
    let guard = 0;
    while (pos < 0 && guard++ < 20) {
      const p = this.prevOnRoute(cur);
      if (!p) {
        // extrapolate straight backwards
        cur.sample(0, out);
        out.x += out.fx * pos;
        out.z += out.fz * pos;
        return out;
      }
      cur = p;
      pos += cur.length;
    }
    while (pos > cur.length && guard++ < 40) {
      const n = this.nextOnRoute(cur);
      if (!n) break;
      pos -= cur.length;
      cur = n;
    }
    if (pos > cur.length) {
      // extrapolate straight ahead (e.g. junction end before commitment)
      cur.sample(cur.length, out);
      const extra = pos - cur.length;
      out.x += out.fx * extra;
      out.z += out.fz * extra;
      return out;
    }
    return cur.sample(pos, out);
  }

  allLive(): TrackSegment[] {
    return [...this.live.values()];
  }
}
