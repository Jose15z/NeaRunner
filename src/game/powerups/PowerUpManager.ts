import { CONFIG } from '../core/GameConfig';
import type { PowerUpType } from '../collectibles/CollectibleManager';

export type TimedPower = 'metrocable' | 'moto' | 'tarjeta' | 'tintico' | 'tenis';

export interface ActivePower {
  type: TimedPower;
  remaining: number;
  total: number;
}

/**
 * Tracks timed power-ups, the empanada shield and stored Pitazos.
 * Durations scale with shop upgrade levels.
 */
export class PowerUpManager {
  active = new Map<TimedPower, ActivePower>();
  shield = false;
  pitos = 0;
  maxPitos = 1;
  /** seconds of invulnerability (after landing from the cable, after a moto crash …) */
  invulnerable = 0;
  /** metrocable ascent/descent animation progress 0..1 */
  cableBlend = 0;
  levels: Partial<Record<TimedPower, number>> = {};

  reset(levels: Partial<Record<TimedPower, number>>, maxPitos: number) {
    this.active.clear();
    this.shield = false;
    this.pitos = 0;
    this.maxPitos = maxPitos;
    this.invulnerable = 0;
    this.cableBlend = 0;
    this.levels = levels;
  }

  duration(type: TimedPower) {
    return CONFIG.powerDuration[type] + (this.levels[type] ?? 0) * CONFIG.powerUpgradeStep;
  }

  has(type: TimedPower) {
    return this.active.has(type);
  }

  /** returns true if the pickup did something */
  apply(type: PowerUpType): boolean {
    switch (type) {
      case 'empanada':
        if (this.shield) return false;
        this.shield = true;
        return true;
      case 'pito':
        if (this.pitos >= this.maxPitos) return false;
        this.pitos++;
        return true;
      case 'abono':
        return true; // the engine talks to La Cobradora
      default: {
        // cable and moto are exclusive; cable wins while flying
        if (type === 'moto' && this.has('metrocable')) return false;
        if (type === 'metrocable') this.active.delete('moto');
        const d = this.duration(type);
        this.active.set(type, { type, remaining: d, total: d });
        return true;
      }
    }
  }

  /** advance timers; returns the powers that just ended */
  update(dt: number): TimedPower[] {
    const ended: TimedPower[] = [];
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    for (const p of this.active.values()) {
      p.remaining -= dt;
      if (p.remaining <= 0) {
        this.active.delete(p.type);
        ended.push(p.type);
      }
    }
    const flying = this.has('metrocable');
    this.cableBlend = Math.max(0, Math.min(1, this.cableBlend + (flying ? dt / 0.9 : -dt / 0.8)));
    return ended;
  }

  end(type: TimedPower) {
    this.active.delete(type);
  }
}
