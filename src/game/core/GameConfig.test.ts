import { describe, expect, it } from 'vitest';
import { CONFIG, difficultyAt, speedAt } from './GameConfig';
import { UPGRADE_MAX, upgradePrice } from './GameState';

describe('GameConfig curves', () => {
  it('speed starts at the base and never passes base + extra', () => {
    expect(speedAt(0)).toBe(CONFIG.baseSpeed);
    expect(speedAt(1e7)).toBeLessThanOrEqual(CONFIG.baseSpeed + CONFIG.extraSpeed);
  });

  it('speed and difficulty only go up', () => {
    let s = 0;
    let d = 0;
    for (let x = 0; x < 10000; x += 250) {
      expect(speedAt(x)).toBeGreaterThanOrEqual(s);
      expect(difficultyAt(x)).toBeGreaterThanOrEqual(d);
      s = speedAt(x);
      d = difficultyAt(x);
    }
    expect(difficultyAt(1e6)).toBe(1);
  });

  it('upgrade prices grow and are round numbers', () => {
    let last = 0;
    for (let l = 0; l < UPGRADE_MAX; l++) {
      const p = upgradePrice(l);
      expect(p).toBeGreaterThan(last);
      expect(p % 50).toBe(0);
      last = p;
    }
  });
});
