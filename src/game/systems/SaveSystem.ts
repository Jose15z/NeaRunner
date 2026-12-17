import type { TimedPower } from '../powerups/PowerUpManager';

export type Quality = 'low' | 'medium' | 'high';

export interface Settings {
  musicVolume: number;
  sfxVolume: number;
  voices: boolean;
  quality: Quality;
  shake: boolean;
  /** short phone vibrations on hits and power-ups */
  haptics: boolean;
  /** silences everything without losing the chosen volumes */
  muted: boolean;
  /** frames-per-second counter in the corner */
  showFps: boolean;
}

export interface SaveData {
  version: 1;
  bestScore: number;
  bestDistance: number;
  coins: number;
  totalCoins: number;
  runs: number;
  /** lifetime metres run, over every game */
  totalDistance: number;
  /** lifetime seconds spent running */
  playTime: number;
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

function prefersReducedMotion() {
  try {
    return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function defaultSave(): SaveData {
  return {
    version: 1,
    bestScore: 0,
    bestDistance: 0,
    coins: 0,
    totalCoins: 0,
    runs: 0,
    totalDistance: 0,
    playTime: 0,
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
      shake: !prefersReducedMotion(),
      haptics: true,
      muted: false,
      showFps: false,
    },
  };
}

interface StorageLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem?(k: string): void;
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
    if (!parsed || typeof parsed !== 'object') return base;
    return sanitize({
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
    });
  } catch {
    return base;
  }
}

const count = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback);

/** Repairs values a hand-edited or half-written save could carry (NaN, negatives, wrong types). */
export function sanitize(s: SaveData): SaveData {
  s.bestScore = count(s.bestScore);
  s.bestDistance = count(s.bestDistance);
  s.coins = count(s.coins);
  s.totalCoins = Math.max(count(s.totalCoins), s.coins);
  s.runs = count(s.runs);
  s.totalDistance = count(s.totalDistance);
  s.playTime = count(s.playTime);
  s.missionCursor = count(s.missionCursor);
  s.multiplierLevel = Math.max(1, count(s.multiplierLevel, 1));
  // never leave the player wearing something they do not own
  if (!s.unlockedCharacters.includes(s.selectedCharacter)) s.selectedCharacter = 'nea';
  if (!s.unlockedMotos.includes(s.selectedMoto)) s.selectedMoto = 'clasica';
  return s;
}

export function writeSave(data: SaveData, store: StorageLike | null = storage()) {
  if (!store) return;
  try {
    store.setItem(KEY, JSON.stringify(data));
  } catch {
    /* storage full / private mode: ignore */
  }
}

/** Wipes all progress (settings are kept by the caller if wanted). */
export function clearSave(store: StorageLike | null = storage()) {
  try {
    store?.removeItem?.(KEY);
  } catch {
    /* ignore */
  }
}

export const SAVE_KEY = KEY;

export function detectDefaultQuality(): Quality {
  if (typeof navigator === 'undefined') return 'high';
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const cores = navigator.hardwareConcurrency ?? 4;
  if (mobile) return cores >= 8 ? 'medium' : 'low';
  return cores >= 4 ? 'high' : 'medium';
}
