import { CONFIG } from '../core/GameConfig';
import { Random } from '../core/Random';

export type PursuerMood = 'start' | 'chasing' | 'closing' | 'furious' | 'losing' | 'caught';

export const TAUNTS = {
  start: ['¡Pague pues, nea!', '¡Venga pa’cá que hablamos!', '¡Hoy sí me paga la cuota!'],
  hit: [
    '¡No se me vuele!',
    '¡La cuota no se paga sola!',
    '¡Deje de hacerse el loco!',
    '¡Ya casi, mijito!',
    '¡Ese man debe hasta los pasajes!',
    '¡Eso, siga chocando, nea!',
  ],
  losing: ['¡Otra vez escondiéndose!', '¡Corra, corra, que yo sé dónde vive su mamá!', '¡Ni en Metrocable se me escapa!'],
  moto: ['¡Y con qué plata compró esa DT!', '¡Ah, pa’ moto sí hay!'],
  cable: ['¡Bájese de ahí, nea!', '¡Hasta en el cable lo encuentro!'],
  abono: ['¡Eso, así me gusta! Pero falta, ¿oyó?', '¡Con eso no paga ni los pañales!', '¡Listo, le anoto el abono… y sigo contando!'],
  caught: [
    '¡Lo cogí! Ahora sí: la cuota, los pañales y la lonchera.',
    '¡Pagando, mijo, pagando!',
    '¡Usted debe hasta el aire que respira!',
  ],
  nea: ['¡Le pago el lunes, mor!', '¡Hágale pues, que no me alcanza!', '¡Eso es pura calumnia!', '¡Quieta, que estoy en una vuelta!'],
};

/**
 * Dynamic pursuit. `distance` is how far La Cobradora is behind (abstract metres).
 * Mistakes shrink it, clean running regrows it; when it reaches zero the run ends.
 */
export class ChaseManager {
  distance: number = CONFIG.chaseStart;
  mood: PursuerMood = 'start';
  /** 0..1 */
  danger = 0;
  /** time since last mistake */
  cleanTime = 0;
  recentHits = 0;
  private tauntCooldown = 0;
  private rng = new Random(1234);

  reset(seed: number) {
    this.distance = CONFIG.chaseStart;
    this.mood = 'start';
    this.danger = 0;
    this.cleanTime = 0;
    this.recentHits = 0;
    this.tauntCooldown = 3;
    this.rng = new Random(seed ^ 0xc0b);
  }

  /** Visual distance in metres between protagonist and pursuer. */
  get visualGap(): number {
    return 2.0 + this.distance * 0.6;
  }

  hit(amount: number) {
    this.distance = Math.max(0, this.distance - amount);
    this.cleanTime = 0;
    this.recentHits++;
    this.mood = this.distance < 5 ? 'furious' : 'closing';
  }

  /** an instalment calms her down for a while */
  pay(amount: number) {
    this.distance = Math.min(CONFIG.chaseMax, this.distance + amount);
    this.recentHits = 0;
    this.mood = 'losing';
  }

  /** returns a taunt line when she has something to say */
  update(dt: number, difficulty: number, slowed: boolean): string | null {
    this.cleanTime += dt;
    this.tauntCooldown -= dt;
    if (this.cleanTime > 10) this.recentHits = 0;
    if (this.mood !== 'caught') {
      // she catches up while the player is slowed, otherwise falls back over time
      const recover = CONFIG.chaseRecover * (1 - difficulty * 0.35);
      if (slowed) this.distance -= 2.2 * dt;
      else if (this.cleanTime > 1.5) this.distance += recover * dt;
      this.distance = Math.min(CONFIG.chaseMax, this.distance);
      if (this.distance <= 0) {
        this.distance = 0;
        this.mood = 'caught';
      }
    }
    this.danger = 1 - this.distance / CONFIG.chaseMax;
    if (this.mood !== 'caught') {
      if (this.cleanTime > 2.5 && this.distance > 18) this.mood = 'losing';
      else if (this.cleanTime > 2.5) this.mood = 'chasing';
    }
    if (this.mood === 'losing' && this.tauntCooldown <= 0 && this.rng.chance(0.004)) {
      this.tauntCooldown = 14;
      return this.rng.pick(TAUNTS.losing);
    }
    return null;
  }

  line(kind: keyof typeof TAUNTS, force = false): string | null {
    if (!force && this.tauntCooldown > 0) return null;
    this.tauntCooldown = 4.5;
    return this.rng.pick(TAUNTS[kind]);
  }
}
