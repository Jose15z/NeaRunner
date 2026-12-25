/** Tunable constants for NEA RUNNER. Everything gameplay-related lives here. */
export const CONFIG = {
  lanes: 3,
  laneWidth: 2.4,
  roadHalfWidth: 3.9,
  sidewalkWidth: 3.2,

  // Speed (m/s) grows with distance: base + extra * (1 - e^(-d/scale))
  baseSpeed: 14,
  extraSpeed: 17,
  speedScale: 3200,

  gravity: 42,
  jumpVelocity: 13.2,
  slideDuration: 0.62,
  laneChangeTime: 0.13,

  // Player collision box (half sizes in local track space)
  playerHalfWidth: 0.38,
  playerHalfDepth: 0.35,
  playerHeight: 1.75,
  playerSlideHeight: 0.75,

  // Track generation
  lookAhead: 240,
  keepBehind: 70,
  turnRadius: 10,
  junctionLength: 30,
  decisionWindow: 24,

  // Chase (pursuer)
  chaseStart: 14,
  chaseMax: 26,
  chaseRecover: 0.55,
  chaseHitFront: 7,
  chaseHitSide: 3.5,
  chaseMissTurn: 8,
  stumbleWindow: 2.6,

  // Power-ups (seconds; upgraded by shop levels)
  powerDuration: {
    metrocable: 9,
    moto: 12,
    tarjeta: 10,
    tintico: 12,
    tenis: 11,
  },
  powerUpgradeStep: 1.6,
  /** jump speed with the flying sneakers: enough to land on a bus from the street */
  tenisJump: 1.36,
  /** metres La Cobradora falls back when she gets an instalment */
  abonoRelief: 9,

  // Showers
  rainEvery: [900, 1900],
  rainLength: [420, 760],
  /** wet road: slides last longer */
  wetSlide: 1.25,

  zoneLength: 900,
} as const;

export const LANE_X = [-CONFIG.laneWidth, 0, CONFIG.laneWidth] as const;

export function speedAt(distance: number): number {
  return CONFIG.baseSpeed + CONFIG.extraSpeed * (1 - Math.exp(-distance / CONFIG.speedScale));
}

/** 0 (easy) → 1 (hard). Used to choose patterns and route complexity, not only speed. */
export function difficultyAt(distance: number): number {
  return Math.min(1, distance / 4500);
}
