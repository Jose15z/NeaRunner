import { create } from 'zustand';
import { CONFIG } from './GameConfig';
import { GameEngine, type RunSetup } from './GameEngine';
import { loadSave, writeSave, defaultSave, detectDefaultQuality, type SaveData, type Settings } from '../systems/SaveSystem';
import { applyRun, type MissionResult } from '../systems/MissionSystem';
import { CHARACTERS, MOTO_SKINS, characterById } from '../data/characters';
import type { TimedPower } from '../powerups/PowerUpManager';
import type { BranchDir } from '../world/TrackSegment';
import type { ZoneId } from '../data/levels';
import type { RunStats } from '../systems/ScoreSystem';

/** Single simulation instance shared by the render layer and the UI. */
export const engine = new GameEngine(Math.floor(Math.random() * 1e9));

export type Screen = 'menu' | 'playing' | 'paused' | 'gameover';
export type Modal = 'characters' | 'shop' | 'missions' | 'settings' | 'controls' | null;

export interface Hud {
  score: number;
  distance: number;
  coins: number;
  multiplier: number;
  danger: number;
  powers: { type: TimedPower; ratio: number }[];
  shield: boolean;
  pitos: number;
  speed: number;
}

export interface Bubble {
  id: number;
  who: 'cobradora' | 'nea';
  text: string;
}

export interface RunResult {
  stats: RunStats;
  newBest: boolean;
  missions: MissionResult;
  quote: string;
}

interface GameStore {
  screen: Screen;
  modal: Modal;
  save: SaveData;
  hud: Hud;
  decision: { options: BranchDir[]; choice: BranchDir | null } | null;
  bubbles: Bubble[];
  zoneBanner: ZoneId | null;
  toast: string | null;
  result: RunResult | null;
  webglError: string | null;
  /** 3‑2‑1 shown after unpausing; the engine stays frozen until it reaches 0 */
  countdown: number;

  startGame: () => void;
  pause: () => void;
  resume: () => void;
  restart: () => void;
  goMenu: () => void;
  openModal: (m: Modal) => void;
  setHud: (h: Hud) => void;
  setDecision: (d: GameStore['decision']) => void;
  pushBubble: (who: Bubble['who'], text: string) => void;
  showZone: (z: ZoneId) => void;
  showToast: (t: string) => void;
  finishRun: (quote: string) => void;
  buyCharacter: (id: string) => boolean;
  selectCharacter: (id: string) => void;
  buyOutfit: (charId: string, outfitId: string) => boolean;
  selectOutfit: (charId: string, outfitId: string) => void;
  buyMoto: (id: string) => boolean;
  selectMoto: (id: string) => void;
  buyUpgrade: (p: TimedPower) => boolean;
  updateSettings: (s: Partial<Settings>) => void;
  setWebglError: (e: string | null) => void;
  /** wipes coins, unlocks, records and missions; keeps the player's settings */
  resetProgress: () => void;
}

export const UPGRADE_MAX = 5;
export function upgradePrice(level: number) {
  return Math.round(400 * Math.pow(level + 1, 1.6) / 50) * 50;
}

function initialSave(): SaveData {
  const s = loadSave();
  if (s.runs === 0 && !localStorageHasSave()) s.settings.quality = detectDefaultQuality();
  return s;
}

function localStorageHasSave() {
  try {
    return !!localStorage.getItem('nea-runner-save-v1');
  } catch {
    return false;
  }
}

function buildSetup(save: SaveData): RunSetup {
  const upgrades: Partial<Record<TimedPower, number>> = { ...save.upgrades };
  const char = save.selectedCharacter;
  if (char === 'mototaxista') upgrades.moto = (upgrades.moto ?? 0) + 1.25;
  if (char === 'busetero') upgrades.tarjeta = (upgrades.tarjeta ?? 0) + 1.9;
  if (char === 'arriero') upgrades.metrocable = (upgrades.metrocable ?? 0) + 1.25;
  if (char === 'silletera') upgrades.tintico = (upgrades.tintico ?? 0) + 1.9;
  return {
    seed: Math.floor(Math.random() * 1e9),
    baseMultiplier: save.multiplierLevel + (char === 'senora' ? 1 : 0),
    upgrades,
    maxPitos: char === 'reguetonero' ? 2 : 1,
    doubleJump: char === 'parcero',
    startShield: char === 'empanadera',
    startPower: char === 'hincha' ? 'tintico' : char === 'runner' ? 'tarjeta' : undefined,
  };
}

let bubbleId = 1;
const emptyHud: Hud = { score: 0, distance: 0, coins: 0, multiplier: 1, danger: 0, powers: [], shield: false, pitos: 0, speed: 0 };

export const useGame = create<GameStore>((set, get) => ({
  screen: 'menu',
  modal: null,
  save: initialSave(),
  hud: emptyHud,
  decision: null,
  bubbles: [],
  zoneBanner: null,
  toast: null,
  result: null,
  webglError: null,
  countdown: 0,

  startGame: () => {
    engine.start(buildSetup(get().save));
    set({ screen: 'playing', modal: null, countdown: 0, hud: emptyHud, decision: null, bubbles: [], result: null, zoneBanner: 'centro' });
  },
  pause: () => {
    if (get().screen !== 'playing') return;
    engine.pause();
    set({ screen: 'paused', countdown: 0 });
  },
  resume: () => {
    if (get().screen !== 'paused') {
      engine.resume();
      set({ screen: 'playing', modal: null, countdown: 0 });
      return;
    }
    // give the player a moment to get their fingers back on the keys
    set({ screen: 'playing', modal: null, countdown: 3 });
    const tick = (n: number) =>
      setTimeout(() => {
        const st = get();
        if (st.screen !== 'playing' || st.countdown !== n) return;
        if (n <= 1) {
          engine.resume();
          set({ countdown: 0 });
        } else {
          set({ countdown: n - 1 });
          tick(n - 1);
        }
      }, 550);
    tick(3);
  },
  restart: () => get().startGame(),
  goMenu: () => {
    engine.toMenu();
    set({ screen: 'menu', modal: null, decision: null, bubbles: [], result: null });
  },
  openModal: (modal) => set({ modal }),
  setHud: (hud) => set({ hud }),
  setDecision: (decision) => set({ decision }),
  pushBubble: (who, text) => {
    const id = bubbleId++;
    set((s) => ({ bubbles: [...s.bubbles.filter((b) => b.who !== who), { id, who, text }] }));
    setTimeout(() => set((s) => ({ bubbles: s.bubbles.filter((b) => b.id !== id) })), 2600);
  },
  showZone: (z) => {
    set({ zoneBanner: z });
    setTimeout(() => {
      if (get().zoneBanner === z) set({ zoneBanner: null });
    }, 3200);
  },
  showToast: (t) => {
    set({ toast: t });
    setTimeout(() => {
      if (get().toast === t) set({ toast: null });
    }, 2200);
  },
  finishRun: (quote) => {
    const save = structuredClone(get().save);
    const stats = { ...engine.stats };
    const newBest = stats.score > save.bestScore;
    save.bestScore = Math.max(save.bestScore, stats.score);
    save.bestDistance = Math.max(save.bestDistance, Math.floor(stats.distance));
    save.coins += stats.coins;
    save.totalCoins += stats.coins;
    save.runs++;
    save.totalDistance = Math.floor(save.totalDistance + stats.distance);
    save.playTime = Math.floor(save.playTime + stats.time);
    const missions = applyRun(save, stats);
    writeSave(save);
    set({ save, screen: 'gameover', result: { stats, newBest, missions, quote }, decision: null });
  },
  buyCharacter: (id) => {
    const save = structuredClone(get().save);
    const c = CHARACTERS.find((x) => x.id === id);
    if (!c || save.unlockedCharacters.includes(id) || save.coins < c.price) return false;
    save.coins -= c.price;
    save.unlockedCharacters.push(id);
    save.selectedCharacter = id;
    writeSave(save);
    set({ save });
    return true;
  },
  selectCharacter: (id) => {
    const save = { ...get().save };
    if (!save.unlockedCharacters.includes(id)) return;
    save.selectedCharacter = characterById(id).id;
    writeSave(save);
    set({ save });
  },
  buyOutfit: (charId, outfitId) => {
    const save = structuredClone(get().save);
    const o = characterById(charId).outfits?.find((x) => x.id === outfitId);
    const key = `${charId}:${outfitId}`;
    if (!o || !save.unlockedCharacters.includes(charId) || save.unlockedOutfits.includes(key) || save.coins < o.price) return false;
    save.coins -= o.price;
    save.unlockedOutfits.push(key);
    save.selectedOutfits[charId] = outfitId;
    save.selectedCharacter = charId;
    writeSave(save);
    set({ save });
    return true;
  },
  selectOutfit: (charId, outfitId) => {
    const save = structuredClone(get().save);
    if (!save.unlockedCharacters.includes(charId)) return;
    if (outfitId !== 'base' && !save.unlockedOutfits.includes(`${charId}:${outfitId}`)) return;
    save.selectedOutfits[charId] = outfitId;
    save.selectedCharacter = charId;
    writeSave(save);
    set({ save });
  },
  buyMoto: (id) => {
    const save = structuredClone(get().save);
    const m = MOTO_SKINS.find((x) => x.id === id);
    if (!m || save.unlockedMotos.includes(id) || save.coins < m.price) return false;
    save.coins -= m.price;
    save.unlockedMotos.push(id);
    save.selectedMoto = id;
    writeSave(save);
    set({ save });
    return true;
  },
  selectMoto: (id) => {
    const save = { ...get().save };
    if (!save.unlockedMotos.includes(id)) return;
    save.selectedMoto = id;
    writeSave(save);
    set({ save });
  },
  buyUpgrade: (p) => {
    const save = structuredClone(get().save);
    const lvl = save.upgrades[p] ?? 0;
    const price = upgradePrice(lvl);
    if (lvl >= UPGRADE_MAX || save.coins < price) return false;
    save.coins -= price;
    save.upgrades[p] = lvl + 1;
    writeSave(save);
    set({ save });
    return true;
  },
  updateSettings: (s) => {
    const save = { ...get().save, settings: { ...get().save.settings, ...s } };
    writeSave(save);
    set({ save });
  },
  setWebglError: (webglError) => set({ webglError }),
  resetProgress: () => {
    const save = { ...defaultSave(), settings: get().save.settings };
    writeSave(save);
    set({ save, result: null });
  },
}));

// Debug handle for development tools (not used by the game itself)
if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __nea: unknown }).__nea = { engine, useGame, CONFIG };
