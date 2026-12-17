import { describe, expect, it } from 'vitest';
import { activeMissions, applyRun } from './MissionSystem';
import { defaultSave } from './SaveSystem';
import { emptyStats } from './ScoreSystem';

describe('MissionSystem', () => {
  it('offers three missions at a time', () => {
    expect(activeMissions(defaultSave())).toHaveLength(3);
  });

  it('accumulates total missions across runs', () => {
    const save = defaultSave();
    const run = { ...emptyStats(), coins: 60 };
    applyRun(save, run);
    expect(save.missionProgress.coins100).toBe(60);
    const r = applyRun(save, run);
    expect(r.completed.map((m) => m.id)).toContain('coins100');
    expect(save.coins).toBe(150);
  });

  it('run missions keep the best single run, not the sum', () => {
    const save = defaultSave();
    applyRun(save, { ...emptyStats(), distance: 300 });
    applyRun(save, { ...emptyStats(), distance: 200 });
    expect(save.missionProgress.run500).toBe(300);
  });

  it('finishing the whole set raises the multiplier and moves on', () => {
    const save = defaultSave();
    const r = applyRun(save, { ...emptyStats(), coins: 100, distance: 600, jumps: 20 });
    expect(r.levelUp).toBe(true);
    expect(save.multiplierLevel).toBe(2);
    expect(save.missionCursor).toBe(3);
    expect(activeMissions(save).every((m) => !m.done)).toBe(true);
  });

  it('does not pay a mission twice', () => {
    const save = defaultSave();
    applyRun(save, { ...emptyStats(), coins: 100 });
    const coins = save.coins;
    const r = applyRun(save, { ...emptyStats(), coins: 100 });
    expect(r.completed.map((m) => m.id)).not.toContain('coins100');
    expect(save.coins).toBe(coins);
  });
});
