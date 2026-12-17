import { describe, expect, it } from 'vitest';
import { ScoreSystem, emptyStats } from './ScoreSystem';

describe('ScoreSystem', () => {
  it('scores distance times the multiplier', () => {
    const sc = new ScoreSystem();
    const st = emptyStats();
    sc.reset(2);
    sc.update(st, 0.1, 10, false);
    expect(st.multiplier).toBe(2);
    expect(st.score).toBe(20);
  });

  it('the tintico doubles the multiplier', () => {
    const sc = new ScoreSystem();
    const st = emptyStats();
    sc.reset(1);
    sc.update(st, 0.1, 10, true);
    expect(st.multiplier).toBe(2);
  });

  it('clean running raises the streak every 20 s, up to +4', () => {
    const sc = new ScoreSystem();
    const st = emptyStats();
    sc.reset(1);
    const ups: number[] = [];
    for (let i = 0; i < 120; i++) {
      const up = sc.update(st, 1, 1, false);
      if (up) ups.push(up);
    }
    expect(ups).toEqual([1, 2, 3, 4]);
    expect(st.multiplier).toBe(5);
  });

  it('a hit resets the streak', () => {
    const sc = new ScoreSystem();
    const st = emptyStats();
    sc.reset(1);
    for (let i = 0; i < 25; i++) sc.update(st, 1, 1, false);
    sc.resetStreak(st);
    sc.update(st, 0.1, 0, false);
    expect(st.multiplier).toBe(1);
  });

  it('coins add five points each, multiplied', () => {
    const sc = new ScoreSystem();
    const st = emptyStats();
    sc.reset(1);
    sc.addCoins(3, 2);
    sc.update(st, 0, 0, false);
    expect(st.score).toBe(30);
  });
});
