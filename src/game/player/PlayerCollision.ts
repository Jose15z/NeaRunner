import { CONFIG } from '../core/GameConfig';
import { walkableTopAt, type Obstacle } from '../obstacles/ObstacleFactory';
import type { TrackSegment } from '../world/TrackSegment';
import type { PlayerMovement } from './PlayerMovement';

export interface HitInfo {
  obstacle: Obstacle;
  kind: 'front' | 'side' | 'hole';
}

export interface NearbyObstacle {
  o: Obstacle;
  /** distance from the player to the obstacle centre along the route */
  ds: number;
  /** arc length of the player inside the obstacle's segment */
  sLocal: number;
}

/** Collect obstacles of the current and following segment within a window around the player. */
export function gatherNearby(
  segs: (TrackSegment | null)[],
  playerS: number,
  out: NearbyObstacle[],
  back = 22,
  ahead = 26,
) {
  out.length = 0;
  let offset = -playerS; // ds = o.s + offset
  for (const seg of segs) {
    if (!seg) break;
    for (const o of seg.obstacles) {
      if (o.cleared) continue;
      const ds = o.s + offset;
      if (ds + o.halfD < -back || ds - o.halfD > ahead) continue;
      out.push({ o, ds, sLocal: -offset });
    }
    offset += seg.length;
  }
}

/** Highest walkable surface under the player footprint (0 = road). */
export function supportHeight(nearby: NearbyObstacle[], px: number, feet: number): number {
  let best = 0;
  for (const { o, ds, sLocal } of nearby) {
    if (!o.def.walkable) continue;
    if (Math.abs(ds) > o.halfD + CONFIG.playerHalfDepth * 0.5) continue;
    if (Math.abs(o.x - px) > o.halfW + CONFIG.playerHalfWidth * 0.2) continue;
    const top = walkableTopAt(o, sLocal);
    const step = o.def.passage === 'ramp' ? 0.9 : 0.45;
    if (feet >= top - step) best = Math.max(best, top);
  }
  return best;
}

/**
 * Test the player box against nearby obstacles. The box shrinks while sliding.
 * Side hits are detected when the overlap is mostly lateral (player changing lanes into
 * the flank of something), front hits otherwise.
 */
export function detectHit(nearby: NearbyObstacle[], p: PlayerMovement): HitInfo | null {
  const pw = CONFIG.playerHalfWidth;
  const pd = CONFIG.playerHalfDepth;
  const feet = p.y;
  const head = p.y + p.height;
  for (const { o, ds, sLocal } of nearby) {
    if (o.hit) continue;
    const overlapS = o.halfD + pd - Math.abs(ds);
    const overlapX = o.halfW + pw - Math.abs(o.x - p.x);
    if (overlapS <= 0 || overlapX <= 0) continue;

    if (o.def.passage === 'hole') {
      if (feet < 0.12 && Math.abs(ds) < o.halfD - 0.2 && Math.abs(o.x - p.x) < o.halfW - 0.3) {
        return { obstacle: o, kind: 'hole' };
      }
      continue;
    }
    if (o.def.walkable) {
      const top = walkableTopAt(o, sLocal);
      const step = o.def.passage === 'ramp' ? 0.9 : 0.45;
      if (feet >= top - step) continue; // standing on it / running up
      if (o.def.passage === 'ramp') {
        // only the flank of a ramp is dangerous, and only when well above the feet
        if (top - feet < 1.0) continue;
      }
    } else {
      if (feet >= o.top) continue; // jumped over
      if (head <= o.bottom) continue; // slid under
    }
    // Lateral entry: player is inside the obstacle's depth but crossing lanes
    const sideways = Math.abs(p.vx) > 2 && overlapS > Math.min(o.halfD, 0.9) && overlapX < 0.9;
    return { obstacle: o, kind: sideways ? 'side' : 'front' };
  }
  return null;
}
