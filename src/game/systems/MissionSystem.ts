import { MISSIONS, type MissionDef } from '../data/missions';
import type { RunStats } from './ScoreSystem';
import type { SaveData } from './SaveSystem';

export interface MissionView {
  def: MissionDef;
  progress: number;
  done: boolean;
}

/** The three missions currently on offer. */
export function activeMissions(save: SaveData): MissionView[] {
  const out: MissionView[] = [];
  for (let i = 0; i < 3; i++) {
    const def = MISSIONS[(save.missionCursor + i) % MISSIONS.length];
    out.push({ def, progress: save.missionProgress[def.id] ?? 0, done: save.missionsDone.includes(def.id) });
  }
  return out;
}

/** Live progress during a run (for the HUD toast) without mutating the save. */
export function liveProgress(save: SaveData, def: MissionDef, stats: RunStats): number {
  const v = def.metric(stats);
  return def.scope === 'total' ? (save.missionProgress[def.id] ?? 0) + v : Math.max(save.missionProgress[def.id] ?? 0, v);
}

export interface MissionResult {
  completed: MissionDef[];
  rewards: number;
  levelUp: boolean;
}

/**
 * Applies a finished run to the save: accumulates progress, pays rewards, and once the
 * whole set of three is done advances to the next set and raises the multiplier.
 */
export function applyRun(save: SaveData, stats: RunStats): MissionResult {
  const completed: MissionDef[] = [];
  let rewards = 0;
  for (const m of activeMissions(save)) {
    if (m.done) continue;
    const p = liveProgress(save, m.def, stats);
    save.missionProgress[m.def.id] = Math.min(p, m.def.target);
    if (p >= m.def.target) {
      save.missionsDone.push(m.def.id);
      completed.push(m.def);
      rewards += m.def.reward;
    }
  }
  let levelUp = false;
  if (activeMissions(save).every((m) => m.done)) {
    save.missionCursor = (save.missionCursor + 3) % MISSIONS.length;
    save.multiplierLevel = Math.min(30, save.multiplierLevel + 1);
    // missions that come around again start fresh
    for (const m of activeMissions(save)) {
      save.missionsDone = save.missionsDone.filter((id) => id !== m.def.id);
      delete save.missionProgress[m.def.id];
    }
    levelUp = true;
  }
  save.coins += rewards;
  return { completed, rewards, levelUp };
}
