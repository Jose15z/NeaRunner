import type { TimedPower } from '../powerups/PowerUpManager';

export type Quality = 'low' | 'medium' | 'high';

export interface Settings {
  musicVolume: number;
  sfxVolume: number;
  voices: boolean;
  quality: Quality;
  showTouchButtons: boolean;
  shake: boolean;
}

export interface SaveData {
  version: 1;
  bestScore: number;
  bestDistance: number;
  coins: number;
  totalCoins: number;
  runs: number;
  unlockedCharacters: string[];
  selectedCharacter: string;
  unlockedMotos: string[];
  selectedMoto: string;
  /** bought outfits as "characterId:outfitId" */
  unlockedOutfits: string[];
  /** outfit worn by each character ('base' when missing) */
  selectedOutfits: Record<string, string>;
  upgrades: Partial<Record<TimedPower, number>>;
  /** index of the first mission in the current set of three */
  missionCursor: number;
  missionProgress: Record<string, number>;
  missionsDone: string[];
  multiplierLevel: number;
  settings: Settings;
}

const KEY = 'nea-runner-save-v1';

export function defaultSave(): SaveData {
  return {
    version: 1,
    bestScore: 0,
    bestDistance: 0,
    coins: 0,
    totalCoins: 0,
    runs: 0,
    unlockedCharacters: ['nea'],
    selectedCharacter: 'nea',
    unlockedMotos: ['clasica'],
    selectedMoto: 'clasica',
    unlockedOutfits: [],
    selectedOutfits: {},
    upgrades: {},
    missionCursor: 0,
    missionProgress: {},
    missionsDone: [],
    multiplierLevel: 1,
    settings: {
      musicVolume: 0.55,
      sfxVolume: 0.8,
      voices: true,
      quality: 'high',
      showTouchButtons: true,
      shake: true,
    },
  };
}

interface StorageLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

function storage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** Loads and migrates the save; corrupted data falls back to defaults instead of crashing. */
export function loadSave(store: StorageLike | null = storage()): SaveData {
  const base = defaultSave();
  if (!store) return base;
  try {
    const raw = store.getItem(KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      ...base,
      ...parsed,
      settings: { ...base.settings, ...(parsed.settings ?? {}) },
      upgrades: { ...(parsed.upgrades ?? {}) },
      missionProgress: { ...(parsed.missionProgress ?? {}) },
      unlockedCharacters: Array.from(new Set(['nea', ...(parsed.unlockedCharacters ?? [])])),
      unlockedMotos: Array.from(new Set(['clasica', ...(parsed.unlockedMotos ?? [])])),
      unlockedOutfits: Array.from(new Set(parsed.unlockedOutfits ?? [])),
      selectedOutfits: { ...(parsed.selectedOutfits ?? {}) },
      version: 1,
    };
  } catch {
    return base;
  }
}

export function writeSave(data: SaveData, store: StorageLike | null = storage()) {
  if (!store) return;
  try {
    store.setItem(KEY, JSON.stringify(data));
  } catch {
    /* storage full / private mode: ignore */
  }
}

export function detectDefaultQuality(): Quality {
  if (typeof navigator === 'undefined') return 'high';
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const cores = navigator.hardwareConcurrency ?? 4;
  if (mobile) return cores >= 8 ? 'medium' : 'low';
  return cores >= 4 ? 'high' : 'medium';
}
