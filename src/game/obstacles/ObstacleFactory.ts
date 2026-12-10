import { OBSTACLES, type ObstacleDef } from '../data/obstacles';
import { LANE_X } from '../core/GameConfig';

export interface Obstacle {
  def: ObstacleDef;
  /** centre along the owning segment (m) */
  s: number;
  /** spawn centre, used to reset moving obstacles */
  s0: number;
  /** lane index 0..2 (1 = centre). -1 for full-row obstacles */
  lane: number;
  x: number;
  halfW: number;
  halfD: number;
  top: number;
  bottom: number;
  /** activation distance for moving obstacles */
  activateAt: number;
  active: boolean;
  /** already collided (no double hits) */
  hit: boolean;
  /** already passed by the player (for dodge counters) */
  passed: boolean;
  variant: number;
  /** event obstacles pop in late with a warning (bus that cuts in) */
  popIn?: boolean;
  /** removed by the Pitazo ability */
  cleared?: boolean;
}

let variantCounter = 0;

export function createObstacle(id: string, s: number, lane: number, variant?: number): Obstacle {
  const def = OBSTACLES[id];
  if (!def) throw new Error(`Unknown obstacle ${id}`);
  const full = !!def.fullRow;
  return {
    def,
    s,
    s0: s,
    lane: full ? -1 : lane,
    x: full ? 0 : LANE_X[lane],
    halfW: def.w / 2,
    halfD: def.d / 2,
    top: def.h,
    bottom: def.bottom ?? 0,
    activateAt: 55,
    active: !def.speed,
    hit: false,
    passed: false,
    variant: variant ?? variantCounter++ % 7,
  };
}

/** Height of a walkable obstacle's top at arc length s (ramps rise linearly). */
export function walkableTopAt(o: Obstacle, s: number): number {
  if (!o.def.walkable) return -Infinity;
  if (o.def.passage === 'ramp') {
    const t = (s - (o.s - o.halfD)) / (2 * o.halfD);
    return o.top * Math.max(0, Math.min(1, t));
  }
  return o.top;
}
