import { engine, useGame } from '../game/core/GameState';
import type { ZoneId } from '../game/data/levels';

/**
 * Dev only: `__tour('comuna13', 40)` runs through the city without crashing until it has been
 * 40 m inside the zone and freezes there, to look at the scenery. `action` replaces the pose.
 */
export function tour(zone: ZoneId, metres = 40, seed = 7, prepare?: (e: typeof engine) => void) {
  engine.start({ seed, baseMultiplier: 1, upgrades: {}, maxPitos: 1, doubleJump: false });
  useGame.setState({ screen: 'playing', modal: null, countdown: 0, zoneBanner: null, bubbles: [], decision: null });
  let inside = 0;
  for (let i = 0; i < 40000 && inside < metres; i++) {
    engine.powers.invulnerable = 5;
    const before = engine.stats.distance;
    engine.update(1 / 20);
    if (engine.zone === zone && !engine.seg.isJunction && engine.seg.kind !== 'turn') inside += engine.stats.distance - before;
  }
  engine.powers.invulnerable = 0;
  prepare?.(engine);
  engine.status = 'paused';
  return `${engine.zone} ${Math.round(engine.stats.distance)} m ${engine.seg.kind}`;
}
