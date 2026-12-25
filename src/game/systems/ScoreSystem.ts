export interface RunStats {
  distance: number;
  time: number;
  coins: number;
  score: number;
  multiplier: number;
  streak: number;
  dodged: number;
  busesDodged: number;
  hits: number;
  jumps: number;
  slides: number;
  turns: number;
  pickups: number;
  cableUses: number;
  motoUses: number;
  pitazos: number;
  empanadasEaten: number;
  zonesVisited: number;
  /** instalments paid to La Cobradora */
  payments: number;
  /** landings on the roof of a bus, train or chiva */
  roofs: number;
  /** metres run under the rain */
  rainMetres: number;
}

export function emptyStats(): RunStats {
  return {
    distance: 0,
    time: 0,
    coins: 0,
    score: 0,
    multiplier: 1,
    streak: 0,
    dodged: 0,
    busesDodged: 0,
    hits: 0,
    jumps: 0,
    slides: 0,
    turns: 0,
    pickups: 0,
    cableUses: 0,
    motoUses: 0,
    pitazos: 0,
    empanadasEaten: 0,
    zonesVisited: 1,
    payments: 0,
    roofs: 0,
    rainMetres: 0,
  };
}

/**
 * Score = distance × multiplier + coin bonus. The multiplier combines the permanent
 * mission level, a clean-running streak bonus (+1 every 20 s without hits, max +4) and
 * the Tintico (×2).
 */
export class ScoreSystem {
  baseMultiplier = 1;
  private scoreAcc = 0;
  private coinScore = 0;
  private streakTimer = 0;

  reset(baseMultiplier: number) {
    this.baseMultiplier = baseMultiplier;
    this.scoreAcc = 0;
    this.coinScore = 0;
    this.streakTimer = 0;
  }

  /** returns new streak level if it increased */
  update(stats: RunStats, dt: number, meters: number, doubled: boolean): number | null {
    let up: number | null = null;
    this.streakTimer += dt;
    if (this.streakTimer >= 20 && stats.streak < 4) {
      this.streakTimer = 0;
      stats.streak++;
      up = stats.streak;
    }
    stats.multiplier = (this.baseMultiplier + stats.streak) * (doubled ? 2 : 1);
    this.scoreAcc += meters * stats.multiplier;
    stats.score = Math.floor(this.scoreAcc + this.coinScore);
    return up;
  }

  addCoins(n: number, multiplier: number) {
    this.coinScore += n * 5 * multiplier;
  }

  resetStreak(stats: RunStats) {
    stats.streak = 0;
    this.streakTimer = 0;
  }
}
