import type { GameEngine } from '../core/GameEngine';
import type { PlayerAction } from './PlayerMovement';

/**
 * Picks the animation state from the simulation, with explicit priorities so that
 * incompatible states never overlap (e.g. no "slide" while hanging from the cable).
 */
export function deriveAction(e: GameEngine): PlayerAction {
  if (e.status === 'menu') return 'idle';
  if (e.status === 'caught' || e.status === 'over') return 'caught';
  if (e.powers.has('metrocable') || (e.flying && !e.move.grounded && e.move.y > 2)) return 'cable';
  if (e.stumbleAnim > 0) return 'stumble';
  if (e.onMoto) return e.wheelie > 0 || !e.move.grounded ? 'wheelie' : 'moto';
  if (e.move.sliding) return 'slide';
  if (!e.move.grounded) return e.move.vy > 0 ? 'jump' : 'fall';
  if (e.turnAnim > 0) return 'turn';
  return e.speed > 23 ? 'sprint' : 'run';
}
