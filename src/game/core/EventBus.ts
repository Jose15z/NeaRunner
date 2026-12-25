import type { PowerUpType } from '../collectibles/CollectibleManager';
import type { ZoneId } from '../data/levels';
import type { BranchDir } from '../world/TrackSegment';

export type GameEvent =
  | { type: 'start' }
  | { type: 'coin'; count: number }
  | { type: 'jump' }
  | { type: 'land'; hard: boolean }
  | { type: 'slide' }
  | { type: 'lane'; dir: -1 | 1 }
  | { type: 'hit'; kind: 'front' | 'side' | 'wall' | 'hole'; what: string; absorbed: boolean }
  | { type: 'powerup'; power: PowerUpType }
  | { type: 'powerEnd'; power: PowerUpType }
  | { type: 'turnChoice'; dir: BranchDir }
  | { type: 'turn'; dir: BranchDir }
  | { type: 'decision'; options: BranchDir[] }
  | { type: 'decisionEnd' }
  | { type: 'taunt'; who: 'cobradora' | 'nea'; text: string }
  | { type: 'zone'; zone: ZoneId }
  | { type: 'dodge'; what: string; isBus: boolean }
  | { type: 'near'; what: string }
  | { type: 'pitazo' }
  | { type: 'rain'; on: boolean }
  | { type: 'streak'; level: number }
  | { type: 'caught' }
  | { type: 'gameover' };

type Listener = (e: GameEvent) => void;

export class EventBus {
  private listeners = new Set<Listener>();
  on(fn: Listener) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
  emit(e: GameEvent) {
    this.listeners.forEach((l) => l(e));
  }
}
