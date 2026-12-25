import type { TrackSegment } from '../world/TrackSegment';

export interface Coin {
  s: number;
  x: number;
  y: number;
  collected: boolean;
  /** world-space offset when pulled by the magnet card */
  pull?: number;
}

export type PowerUpType = 'metrocable' | 'moto' | 'tarjeta' | 'empanada' | 'tintico' | 'pito' | 'tenis' | 'abono';

export interface PowerUpPickup {
  s: number;
  x: number;
  y: number;
  type: PowerUpType;
  collected: boolean;
}

export interface CollectEvents {
  coins: number;
  pickups: PowerUpType[];
}

/**
 * Checks coins and pickups near the player in local track space.
 * `offset` converts the segment's arc length into "distance ahead of the player".
 */
export function collectInSegment(
  seg: TrackSegment,
  offset: number,
  px: number,
  py: number,
  magnetRadius: number,
  dt: number,
  out: CollectEvents,
) {
  const coins = seg.coins;
  for (let i = 0; i < coins.length; i++) {
    const c = coins[i];
    if (c.collected) continue;
    if (c.pull !== undefined) {
      // magnet: the coin flies towards the player, collected on arrival
      c.pull += dt * 3.2;
      if (c.pull >= 1) {
        c.collected = true;
        out.coins++;
      }
      continue;
    }
    const ds = c.s + offset;
    if (ds < -2 || ds > 16) continue;
    const dx = c.x - px;
    const dy = c.y - (py + 0.9);
    if (magnetRadius > 0 && ds > -1 && ds < magnetRadius && Math.abs(dx) < 6.5 && Math.abs(dy) < 6) {
      c.pull = 0;
      continue;
    }
    if (Math.abs(ds) < 0.9 && Math.abs(dx) < 0.95 && Math.abs(dy) < 1.3) {
      c.collected = true;
      out.coins++;
    }
  }
  for (const p of seg.pickups) {
    if (p.collected) continue;
    const ds = p.s + offset;
    if (Math.abs(ds) < 1.1 && Math.abs(p.x - px) < 1.1 && Math.abs(p.y - (py + 0.9)) < 1.6) {
      p.collected = true;
      out.pickups.push(p.type);
    }
  }
}
