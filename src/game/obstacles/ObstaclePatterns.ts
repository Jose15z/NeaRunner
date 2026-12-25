import { OBSTACLES, type Passage } from '../data/obstacles';
import { ZONES } from '../data/levels';
import { Random } from '../core/Random';
import { CONFIG, LANE_X, difficultyAt, speedAt } from '../core/GameConfig';
import { createObstacle, type Obstacle } from './ObstacleFactory';
import type { TrackSegment } from '../world/TrackSegment';
import type { Coin, PowerUpPickup, PowerUpType } from '../collectibles/CollectibleManager';

type Cell = Passage | 'free';

export interface RowResult {
  obstacles: Obstacle[];
  cells: Cell[];
  depth: number;
}

/** Passages a lane can have while still being survivable. */
export function isPassable(c: Cell): boolean {
  return c !== 'block';
}

function idsFor(zoneObstacles: string[], passage: Passage): string[] {
  const ids = zoneObstacles.filter((id) => OBSTACLES[id] && OBSTACLES[id].passage === passage && !OBSTACLES[id].fullRow);
  if (ids.length) return ids;
  return Object.values(OBSTACLES)
    .filter((d) => d.passage === passage && !d.fullRow && !d.walkable)
    .map((d) => d.id);
}

const LONG_IDS = ['buseta', 'chiva', 'tren', 'tranvia'];

/**
 * Fills a segment with obstacle rows, coins and power-ups.
 * Fairness rules:
 *  - a "safe lane" walker moves at most one lane per row and is never blocked;
 *  - rows are spaced by speed * reaction time (shrinks with difficulty, never below a floor);
 *  - moving obstacles are pre-shifted so they meet the player at the planned row;
 *  - full-row obstacles (cable / barrier) are always jumpable or slidable.
 */
export function populateSegment(seg: TrackSegment, safeLaneIn: number, tailGapIn: number) {
  const rng = new Random(seg.seed ^ 0x51f15e);
  const zone = ZONES[seg.zone];
  const diff = difficultyAt(seg.startDistance);
  const speed = speedAt(seg.startDistance);
  const L = seg.length;
  let safe = safeLaneIn;

  const noObstacles =
    seg.kind === 'junction' || seg.kind === 'turn' || Math.abs(seg.curvature) > 1 / 30 || seg.startDistance < 60;
  const straightish = Math.abs(seg.curvature) < 1 / 70;

  const reaction = 0.95 - 0.35 * diff; // seconds between rows
  const minGap = Math.max(12, speed * reaction);
  let s = Math.max(10, minGap - tailGapIn);
  const endMargin = seg.kind === 'junction' ? L : 6;

  if (seg.kind === 'narrow') {
    // Walls on both outer lanes after an entry stretch: the path narrows to one lane.
    const wallStart = 16;
    const wallLen = L - wallStart - 6;
    for (const lane of [0, 2]) {
      const w = createObstacle('muro', wallStart + wallLen / 2, lane);
      w.halfD = wallLen / 2;
      w.top = 2.6;
      seg.obstacles.push(w);
    }
    safe = 1;
    s = Math.max(s, wallStart + 10);
  }

  if (noObstacles) {
    addCoinLine(seg, safe, seg.startDistance === 0 ? 48 : 8, L - 6, rng);
    seg.safeLaneEnd = safe;
    seg.tailGap = tailGapIn + L;
    maybePickup(seg, rng, safe, L * 0.5, diff);
    return;
  }

  let lastRowEnd = -tailGapIn;
  while (s < L - endMargin) {
    // Move the safe lane at most one step, and only if there is time to react.
    const gapSinceLast = s - lastRowEnd;
    if (seg.kind !== 'narrow' && gapSinceLast > 9 && rng.chance(0.55)) {
      safe = Math.max(0, Math.min(2, safe + (rng.chance(0.5) ? -1 : 1)));
    }
    const row = buildRow(seg, rng, zone.obstacles, safe, diff, speed, straightish, L - endMargin - s);
    if (!row) break;
    // Place row obstacles: obstacle.s currently relative to the row start
    let rowDepth = 0;
    for (const o of row.obstacles) {
      o.s += s;
      o.s0 = o.s;
      rowDepth = Math.max(rowDepth, o.s + o.halfD - s);
      seg.obstacles.push(o);
    }
    // Coins: arc over a jumpable safe lane, line otherwise, roof runs on walkable vehicles.
    const safeCell = row.cells[safe];
    if (safeCell === 'jump' || safeCell === 'hole') addCoinArc(seg, safe, s - 4, s + rowDepth + 4);
    else if (safeCell === 'free') addCoinLine(seg, safe, s - minGap * 0.6, s + rowDepth, rng);
    else if (safeCell === 'ramp') {
      const roof = row.obstacles.find((o) => o.lane === safe && o.def.walkable && o.def.passage !== 'ramp');
      if (roof) addCoinLine(seg, safe, roof.s - roof.halfD + 1, roof.s + roof.halfD - 1, rng, roof.top + 0.7);
    }

    lastRowEnd = s + rowDepth;
    const moving = row.obstacles.some((o) => o.def.speed);
    s = lastRowEnd + minGap * rng.range(1.0, 1.45) + (moving ? 6 : 0);
    maybePickup(seg, rng, safe, lastRowEnd + minGap * 0.5, diff);
  }

  seg.safeLaneEnd = safe;
  seg.tailGap = Math.max(0, L - Math.max(0, lastRowEnd));
}

function buildRow(
  seg: TrackSegment,
  rng: Random,
  zoneObs: string[],
  safe: number,
  diff: number,
  speed: number,
  straightish: boolean,
  room: number,
): RowResult | null {
  if (room < 4) return null;
  const cells: Cell[] = ['free', 'free', 'free'];
  const obstacles: Obstacle[] = [];

  const hasLong = straightish && room > 24 && zoneObs.some((id) => LONG_IDS.includes(id));
  const narrow = seg.kind === 'narrow';
  const stairs = seg.kind === 'stairs';

  type Pattern = 'single' | 'double' | 'triple' | 'fullJump' | 'fullSlide' | 'vehicles' | 'hole' | 'breather';
  const pattern: Pattern = narrow
    ? rng.pick(['single', 'single', 'breather'] as const)
    : rng.weighted<Pattern>([
        ['single', 3 - diff * 1.5],
        ['double', 2 + diff * 1.5],
        ['triple', diff * 2.2],
        ['fullJump', zoneObs.includes('barrera') ? 0.6 : 0.2],
        ['fullSlide', zoneObs.includes('cable') ? 0.7 + diff * 0.4 : 0],
        ['vehicles', hasLong && !stairs ? 1.6 + diff : 0],
        ['hole', zoneObs.includes('hueco') && !stairs ? 0.7 : 0],
        ['breather', 0.7 - diff * 0.4],
      ]);

  const jumpIds = idsFor(zoneObs, 'jump');
  const slideIds = idsFor(zoneObs, 'slide');
  const blockIds = idsFor(zoneObs, 'block').filter((id) => !LONG_IDS.includes(id) && id !== 'muro');
  const blockable = stairs ? [] : blockIds;

  const put = (lane: number, passage: Passage) => {
    let id: string;
    if (passage === 'jump') id = rng.pick(jumpIds);
    else if (passage === 'slide') id = rng.pick(slideIds);
    else if (passage === 'hole') id = 'hueco';
    else id = blockable.length ? rng.pick(blockable) : rng.pick(jumpIds);
    const o = createObstacle(id, 0, lane, rng.int(0, 6));
    o.s = o.halfD;
    // Oncoming traffic later in the run: pre-shift so it meets the player on the planned row.
    if (o.def.speed && diff > 0.15) {
      const shift = (o.def.speed * o.activateAt) / (speed + o.def.speed);
      o.s += shift;
    } else if (o.def.speed) {
      o.active = true;
      (o as { def: typeof o.def }).def = { ...o.def, speed: 0 };
    }
    cells[lane] = o.def.passage;
    obstacles.push(o);
  };

  const passFor = (): Passage => rng.weighted<Passage>([
    ['jump', 3],
    ['slide', slideIds.length ? 2 + diff : 0],
  ]);

  switch (pattern) {
    case 'breather':
      return { obstacles, cells, depth: 2 };
    case 'single': {
      const lane = narrow ? 1 : rng.int(0, 2);
      const passage = lane === safe ? passFor() : rng.weighted<Passage>([['block', 2], ['jump', 2], ['slide', 1]]);
      put(lane, passage === 'block' && !blockable.length ? 'jump' : passage);
      break;
    }
    case 'double': {
      for (let lane = 0; lane < 3; lane++) {
        if (lane === safe) continue;
        put(lane, rng.weighted<Passage>([['block', 3], ['jump', 1.5], ['slide', 1]]));
      }
      if (rng.chance(0.25 + diff * 0.3)) put(safe, passFor());
      break;
    }
    case 'triple': {
      for (let lane = 0; lane < 3; lane++) {
        put(lane, lane === safe ? passFor() : rng.weighted<Passage>([['block', 2], ['jump', 1], ['slide', 1]]));
      }
      break;
    }
    case 'fullJump': {
      const o = createObstacle('barreraRow', 0.25, 0, rng.int(0, 6));
      obstacles.push(o);
      cells.fill('jump');
      break;
    }
    case 'fullSlide': {
      const o = createObstacle('cable', 0.2, 0, rng.int(0, 6));
      obstacles.push(o);
      cells.fill('slide');
      break;
    }
    case 'hole': {
      put(safe, 'hole');
      const other = (safe + rng.int(1, 2)) % 3;
      put(other, rng.chance(0.5) ? 'hole' : 'block');
      break;
    }
    case 'vehicles': {
      const longId = rng.pick(zoneObs.filter((id) => LONG_IDS.includes(id)));
      const lanes = [0, 1, 2].filter((l) => l !== safe || rng.chance(0.6));
      const count = Math.min(lanes.length, rng.chance(0.4 + diff * 0.4) ? 2 : 1);
      const chosen = shuffle(rng, lanes).slice(0, count);
      const rampLane = chosen.includes(safe) ? safe : -1;
      let maxD = 0;
      for (const lane of chosen) {
        const v = createObstacle(longId, 0, lane, rng.int(0, 6));
        const rampLen = lane === rampLane ? 6 : 0;
        v.s = rampLen + v.halfD;
        const movable = longId !== 'buseta' && longId !== 'chiva' && lane !== rampLane && diff > 0.3 && rng.chance(0.5);
        if (movable) {
          (v as { def: typeof v.def }).def = { ...v.def, speed: 7 + diff * 5 };
          v.active = false;
          v.s += (v.def.speed! * v.activateAt) / (speed + v.def.speed!);
        }
        obstacles.push(v);
        cells[lane] = 'block';
        if (lane === rampLane) {
          const r = createObstacle('rampa', 3, lane);
          r.top = v.top;
          obstacles.push(r);
          cells[lane] = 'ramp';
        }
        maxD = Math.max(maxD, v.s + v.halfD);
      }
      if (maxD > room) return null;
      // Leave the safe lane free or add a small hop obstacle mid-way for spice
      if (cells[safe] === 'free' && diff > 0.4 && rng.chance(0.4)) {
        const o = createObstacle(rng.pick(jumpIds), 0, safe);
        o.s = maxD * 0.5;
        obstacles.push(o);
        cells[safe] = 'jump';
      }
      break;
    }
  }

  // Never allow a completely blocked row.
  if (!cells.some(isPassable)) return null;
  if (!isPassable(cells[safe])) return null;
  const depth = obstacles.reduce((m, o) => Math.max(m, o.s + o.halfD), 0);
  if (depth > room) return null;
  return { obstacles, cells, depth };
}

function shuffle<T>(rng: Random, arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function addCoinLine(seg: TrackSegment, lane: number, from: number, to: number, rng: Random, y = 0.75) {
  const start = Math.max(2, from);
  const end = Math.min(seg.length - 1, to);
  if (end - start < 4) return;
  if (y < 1 && rng.chance(0.35)) return;
  for (let s = start; s <= end; s += 2.4) {
    seg.coins.push({ s, x: LANE_X[lane], y, collected: false });
  }
}

function addCoinArc(seg: TrackSegment, lane: number, from: number, to: number) {
  const start = Math.max(1, from);
  const end = Math.min(seg.length - 1, to);
  const n = Math.max(4, Math.round((end - start) / 2));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    seg.coins.push({ s: start + (end - start) * t, x: LANE_X[lane], y: 0.75 + 2.0 * 4 * t * (1 - t), collected: false });
  }
}

const PICKUP_WEIGHTS: [PowerUpType, number][] = [
  ['tarjeta', 3],
  ['empanada', 2.5],
  ['moto', 2],
  ['metrocable', 1.4],
  ['tintico', 1.6],
  ['pito', 1.2],
  ['tenis', 1.6],
  ['abono', 1.3],
];

function maybePickup(seg: TrackSegment, rng: Random, lane: number, s: number, diff: number) {
  if (s < 4 || s > seg.length - 3) return;
  if (!rng.chance(0.11 + diff * 0.04)) return;
  // keep pickups away from obstacles in that lane
  if (seg.obstacles.some((o) => (o.lane === lane || o.lane === -1) && Math.abs(o.s - s) < o.halfD + 3)) return;
  const type = rng.weighted(PICKUP_WEIGHTS);
  const pickup: PowerUpPickup = { s, x: LANE_X[lane], y: 1.0, type, collected: false };
  seg.pickups.push(pickup);
  // remove coins overlapping the pickup
  seg.coins = seg.coins.filter((c: Coin) => !(Math.abs(c.s - s) < 1.6 && Math.abs(c.x - pickup.x) < 0.5));
}

export const _test = { buildRow, CONFIG };
