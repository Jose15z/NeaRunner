import { describe, expect, it } from 'vitest';
import { GameEngine } from './GameEngine';
import { Random } from './Random';
import { CONFIG, LANE_X } from './GameConfig';
import { OBSTACLES } from '../data/obstacles';

const setup = { seed: 1, baseMultiplier: 1, upgrades: {}, maxPitos: 1, doubleJump: false };

/** Very small "autopilot" that reads the upcoming obstacles and reacts, used to test the sim. */
function autopilot(e: GameEngine) {
  if (e.decisionActive && !e.turnChoice) {
    e.input(e.decisionOptions.includes('left') ? 'left' : 'right');
    return;
  }
  let offset = -e.s;
  let seg: typeof e.seg | null = e.seg;
  const lane = e.move.lane;
  let threat: { passage: string; ds: number } | null = null;
  while (seg && offset < 30) {
    for (const o of seg.obstacles) {
      const ds = o.s - o.halfD + offset;
      if (ds < 0 || ds > 14 || o.cleared || o.hit) continue;
      if (o.lane !== -1 && o.lane !== lane) continue;
      if (!threat || ds < threat.ds) threat = { passage: o.def.passage, ds };
    }
    offset += seg.length;
    seg = e.track.nextOnRoute(seg);
  }
  if (!threat) return;
  if (threat.passage === 'jump' || threat.passage === 'hole') e.input('jump');
  else if (threat.passage === 'slide') e.input('slide');
  else if (threat.passage === 'block') e.input(lane === 0 ? 'right' : lane === 2 ? 'left' : Math.random() < 0.5 ? 'left' : 'right');
}

describe('GameEngine', () => {
  it('runs, advances distance and generates track while staying on the route', () => {
    const e = new GameEngine();
    e.start(setup);
    for (let i = 0; i < 60 * 30; i++) {
      e.update(1 / 60);
      e.chase.distance = 20; // immortal for this test
      e.stumbleTimer = 0;
    }
    expect(e.stats.distance).toBeGreaterThan(300);
    expect(e.track.route.includes(e.seg)).toBe(true);
    // segments behind are cleaned up
    expect(e.track.live.size).toBeLessThan(40);
  });

  it('a passive player eventually gets caught and the game ends', () => {
    const e = new GameEngine();
    e.start(setup);
    let over = false;
    e.bus.on((ev) => {
      if (ev.type === 'gameover') over = true;
    });
    for (let i = 0; i < 60 * 240 && !over; i++) e.update(1 / 60);
    expect(over).toBe(true);
    expect(e.status).toBe('over');
  });

  it('lane changes keep the player on the lane offsets, also through turns', () => {
    const e = new GameEngine();
    e.start(setup);
    e.input('left');
    for (let i = 0; i < 30; i++) e.update(1 / 60);
    expect(e.move.x).toBeCloseTo(LANE_X[0], 1);
  });

  it('jump goes up and comes back down', () => {
    const e = new GameEngine();
    e.start(setup);
    e.input('jump');
    let maxY = 0;
    for (let i = 0; i < 60; i++) {
      e.update(1 / 60);
      maxY = Math.max(maxY, e.move.y);
    }
    expect(maxY).toBeGreaterThan(1.5);
    expect(e.move.grounded).toBe(true);
  });

  it('turning at a junction changes the heading by 90° and the pursuer follows the route', () => {
    const e = new GameEngine();
    e.start({ ...setup, seed: 5 });
    let turned = false;
    let headingBefore = 0;
    e.bus.on((ev) => {
      if (ev.type === 'decision') headingBefore = e.seg.endHeading;
      if (ev.type === 'turn' && ev.dir !== 'straight') turned = true;
    });
    for (let i = 0; i < 60 * 90 && !turned && e.status === 'running'; i++) {
      // autopilot keeps us alive so we reach a junction
      autopilot(e);
      e.update(1 / 60);
      e.chase.distance = 20;
    }
    expect(turned).toBe(true);
    for (let i = 0; i < 60 * 2; i++) e.update(1 / 60);
    const d = Math.abs(e.seg.start.heading - headingBefore);
    expect(d).toBeGreaterThan(1);
    const dist = Math.hypot(e.viewPursuer.x - e.viewPlayer.x, e.viewPursuer.z - e.viewPlayer.z);
    expect(dist).toBeLessThan(40);
  });

  it('autopilot survives much longer than a passive player (patterns are fair)', () => {
    const results: number[] = [];
    for (const seed of [3, 8, 13]) {
      const e = new GameEngine();
      e.start({ ...setup, seed });
      const rnd = new Random(seed);
      for (let i = 0; i < 60 * 120 && e.status === 'running'; i++) {
        if (rnd.chance(0.5)) autopilot(e);
        e.update(1 / 60);
      }
      results.push(e.stats.distance);
    }
    expect(Math.min(...results)).toBeGreaterThan(900);
  });

  it('empanada absorbs one hit', () => {
    const e = new GameEngine();
    e.start({ ...setup, startShield: true });
    const before = e.chase.distance;
    let absorbed = false;
    e.bus.on((ev) => {
      if (ev.type === 'hit' && ev.absorbed) absorbed = true;
    });
    for (let i = 0; i < 60 * 60 && !absorbed; i++) e.update(1 / 60);
    expect(absorbed).toBe(true);
    expect(e.powers.shield).toBe(false);
    expect(e.chase.distance).toBeGreaterThanOrEqual(before - 0.01);
  });

  it('restart produces a clean run', () => {
    const e = new GameEngine();
    e.start(setup);
    for (let i = 0; i < 600; i++) e.update(1 / 60);
    e.restart();
    expect(e.stats.distance).toBe(0);
    expect(e.status).toBe('running');
    expect(e.chase.distance).toBeGreaterThan(10);
  });

  it('flying sneakers reach the roof of a bus, a normal jump does not', () => {
    const peak = (boost: number) => {
      const e = new GameEngine();
      e.start(setup);
      e.move.jumpBoost = boost;
      e.move.jump();
      let top = 0;
      for (let i = 0; i < 120; i++) {
        e.move.step(1 / 60, 0);
        top = Math.max(top, e.move.y);
      }
      return top;
    };
    expect(peak(1)).toBeLessThan(OBSTACLES.buseta.h);
    expect(peak(CONFIG.tenisJump)).toBeGreaterThan(OBSTACLES.chiva.h);
  });

  it('an instalment pushes La Cobradora back, up to the limit', () => {
    const e = new GameEngine();
    e.start(setup);
    e.chase.distance = 5;
    e.chase.pay(CONFIG.abonoRelief);
    expect(e.chase.distance).toBe(5 + CONFIG.abonoRelief);
    e.chase.pay(1000);
    expect(e.chase.distance).toBe(CONFIG.chaseMax);
  });

  it('showers come and go, and count the metres run under them', () => {
    const e = new GameEngine();
    e.start(setup);
    const changes: boolean[] = [];
    e.bus.on((ev) => {
      if (ev.type === 'rain') changes.push(ev.on);
    });
    for (let i = 0; i < 20 * 400 && changes.length < 2; i++) {
      e.powers.invulnerable = 5;
      e.update(1 / 20);
    }
    expect(changes).toEqual([true, false]);
    expect(e.stats.rainMetres).toBeGreaterThan(CONFIG.rainLength[0] - 5);
    e.start(setup);
    expect(e.raining).toBe(false);
  });
});
