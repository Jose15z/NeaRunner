import { describe, expect, it } from 'vitest';
import { TrackSegment, makeFrame } from './TrackSegment';
import { TrackManager } from './TrackManager';
import { CONFIG } from '../core/GameConfig';
import { isPassable } from '../obstacles/ObstaclePatterns';

const f = makeFrame();

describe('TrackSegment geometry', () => {
  it('straight segment moves along -Z at heading 0', () => {
    const seg = new TrackSegment(1, { kind: 'straight', length: 50, curvature: 0, rise: 0, lanes: 3, zone: 'centro' }, { x: 0, y: 0, z: 0, heading: 0 }, 0, 1);
    seg.sample(50, f);
    expect(f.x).toBeCloseTo(0);
    expect(f.z).toBeCloseTo(-50);
  });

  it('left arc of 90° ends at heading +90° facing -X with radius R', () => {
    const R = 20;
    const seg = new TrackSegment(1, { kind: 'curve', length: (Math.PI / 2) * R, curvature: 1 / R, rise: 0, lanes: 3, zone: 'centro' }, { x: 0, y: 0, z: 0, heading: 0 }, 0, 1);
    seg.sample(seg.length, f);
    expect(f.heading).toBeCloseTo(Math.PI / 2);
    expect(f.x).toBeCloseTo(-R);
    expect(f.z).toBeCloseTo(-R);
    expect(f.fx).toBeCloseTo(-1);
  });

  it('frame is orthonormal and right is perpendicular to forward everywhere', () => {
    const seg = new TrackSegment(1, { kind: 'curve', length: 60, curvature: -1 / 37, rise: 5, lanes: 3, zone: 'centro' }, { x: 3, y: 1, z: 2, heading: 0.3 }, 0, 1);
    for (let s = 0; s <= 60; s += 5) {
      seg.sample(s, f);
      expect(f.fx * f.rx + f.fz * f.rz).toBeCloseTo(0);
      expect(Math.hypot(f.fx, f.fz)).toBeCloseTo(1);
      expect(Math.hypot(f.rx, f.rz)).toBeCloseTo(1);
    }
  });

  it('numerical derivative of position matches the analytic tangent', () => {
    const seg = new TrackSegment(1, { kind: 'curve', length: 60, curvature: 1 / 25, rise: 0, lanes: 3, zone: 'centro' }, { x: 0, y: 0, z: 0, heading: -0.4 }, 0, 1);
    const a = makeFrame();
    const b = makeFrame();
    seg.sample(30, a);
    seg.sample(30.001, b);
    expect((b.x - a.x) / 0.001).toBeCloseTo(a.fx, 3);
    expect((b.z - a.z) / 0.001).toBeCloseTo(a.fz, 3);
  });
});

describe('TrackManager graph', () => {
  it('route segments connect end-to-start without gaps (positions and headings)', () => {
    const tm = new TrackManager(42);
    tm.ensureAhead(tm.route[0], 0);
    // drive through several junctions choosing alternately
    let choice = 0;
    for (let i = 0; i < 30; i++) {
      const j = tm.pendingJunction;
      if (j) {
        const dirs = j.children.map((c) => c.branchDir!);
        tm.commit(j, dirs[choice++ % dirs.length]);
      }
      tm.ensureAhead(tm.tail, 0);
    }
    for (let i = 1; i < tm.route.length; i++) {
      const a = tm.route[i - 1].endPose();
      const b = tm.route[i].start;
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(1e-6);
      expect(a.y).toBeCloseTo(b.y);
      expect(a.heading).toBeCloseTo(b.heading);
    }
  });

  it('heading always stays within ±90° so the route never crosses itself', () => {
    const tm = new TrackManager(7);
    for (let i = 0; i < 60; i++) {
      const j = tm.pendingJunction;
      if (j) tm.commit(j, j.children[i % j.children.length].branchDir!);
      tm.ensureAhead(tm.tail, 0);
    }
    for (const seg of tm.route) {
      expect(Math.abs(seg.start.heading)).toBeLessThanOrEqual(Math.PI / 2 + 1e-3);
      expect(Math.abs(seg.endHeading)).toBeLessThanOrEqual(Math.PI / 2 + 1e-3);
    }
    // z is monotonically non-increasing along the route
    for (let i = 1; i < tm.route.length; i++) {
      expect(tm.route[i].start.z).toBeLessThanOrEqual(tm.route[i - 1].start.z + 1e-6);
    }
  });

  it('junctions offer at least two exits and turn arcs are 90°', () => {
    const tm = new TrackManager(99);
    let junctions = 0;
    for (let i = 0; i < 80 && junctions < 6; i++) {
      const j = tm.pendingJunction;
      if (j) {
        junctions++;
        expect(j.children.length).toBeGreaterThanOrEqual(2);
        for (const c of j.children) {
          if (c.branchDir !== 'straight') expect(Math.abs(c.endHeading - c.start.heading)).toBeCloseTo(Math.PI / 2);
          expect(c.start.x).toBeCloseTo(j.endPose().x);
        }
        tm.commit(j, j.children[0].branchDir!);
      }
      tm.ensureAhead(tm.tail, 0);
    }
    expect(junctions).toBeGreaterThan(0);
  });

  it('committing prunes the other exits', () => {
    const tm = new TrackManager(5);
    for (let i = 0; i < 40 && !tm.pendingJunction; i++) tm.ensureAhead(tm.tail, 0);
    const j = tm.pendingJunction!;
    tm.ensureAhead(j, 0);
    const others = j.children.slice(1);
    tm.commit(j, j.children[0].branchDir!);
    for (const o of others) {
      expect(o.removed).toBe(true);
      expect(tm.live.has(o.id)).toBe(false);
    }
  });

  it('is deterministic for the same seed and choices', () => {
    const run = (seed: number) => {
      const tm = new TrackManager(seed);
      const out: string[] = [];
      for (let i = 0; i < 40; i++) {
        const j = tm.pendingJunction;
        if (j) tm.commit(j, j.children[0].branchDir!);
        tm.ensureAhead(tm.tail, 0);
      }
      for (const s of tm.route) out.push(`${s.kind}:${s.length.toFixed(3)}:${s.obstacles.map((o) => o.def.id + o.lane).join(',')}`);
      return out.join('|');
    };
    expect(run(1234)).toEqual(run(1234));
    expect(run(1234)).not.toEqual(run(4321));
  });
});

describe('obstacle fairness', () => {
  it('every obstacle row leaves at least one passable lane and no full block', () => {
    for (const seed of [1, 2, 3, 11, 77, 300]) {
      const tm = new TrackManager(seed);
      for (let i = 0; i < 70; i++) {
        const j = tm.pendingJunction;
        if (j) tm.commit(j, j.children[i % j.children.length].branchDir!);
        tm.ensureAhead(tm.tail, 0);
      }
      for (const seg of tm.route) {
        const blocks = seg.obstacles.filter((o) => o.def.passage === 'block' && o.def.id !== 'muro');
        // check sampled slices along the segment: the three lanes are never all solid blocks
        for (let s = 0; s < seg.length; s += 0.5) {
          const blocked = [0, 1, 2].map((lane) =>
            blocks.some((o) => o.lane === lane && Math.abs(o.s - s) <= o.halfD) ||
            seg.obstacles.some((o) => o.def.id === 'muro' && o.lane === lane && Math.abs(o.s - s) <= o.halfD),
          );
          const ramps = seg.obstacles.filter((o) => o.def.passage === 'ramp');
          const free = blocked.some((b, lane) => !b || ramps.some((r) => r.lane === lane));
          expect(free).toBe(true);
        }
        // obstacles never overflow their segment
        for (const o of seg.obstacles) {
          if (o.def.speed) continue;
          expect(o.s + o.halfD).toBeLessThanOrEqual(seg.length + 1e-6);
        }
      }
    }
  });

  it('junctions and tight turns have no obstacles', () => {
    const tm = new TrackManager(3);
    for (let i = 0; i < 60; i++) {
      const j = tm.pendingJunction;
      if (j) tm.commit(j, j.children[0].branchDir!);
      tm.ensureAhead(tm.tail, 0);
    }
    for (const seg of tm.route) {
      if (seg.kind === 'junction' || seg.kind === 'turn') expect(seg.obstacles.length).toBe(0);
    }
  });

  it('isPassable only rejects blocks', () => {
    expect(isPassable('block')).toBe(false);
    expect(isPassable('jump')).toBe(true);
    expect(isPassable('ramp')).toBe(true);
    expect(CONFIG.lanes).toBe(3);
  });
});
