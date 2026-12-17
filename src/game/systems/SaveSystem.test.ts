import { describe, expect, it } from 'vitest';
import { defaultSave, loadSave, writeSave } from './SaveSystem';

function memory(initial?: string) {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set('nea-runner-save-v1', initial);
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

describe('SaveSystem', () => {
  it('returns defaults when there is nothing stored', () => {
    expect(loadSave(memory())).toEqual(defaultSave());
  });

  it('falls back to defaults on broken JSON', () => {
    expect(loadSave(memory('{not json'))).toEqual(defaultSave());
    expect(loadSave(memory('null'))).toEqual(defaultSave());
  });

  it('round-trips a save', () => {
    const store = memory();
    const s = defaultSave();
    s.coins = 1234;
    s.unlockedCharacters.push('parcero');
    writeSave(s, store);
    const back = loadSave(store);
    expect(back.coins).toBe(1234);
    expect(back.unlockedCharacters).toContain('parcero');
  });

  it('repairs corrupted numbers', () => {
    const back = loadSave(memory(JSON.stringify({ coins: -50, bestScore: 'mucho', runs: 2.7, multiplierLevel: 0 })));
    expect(back.coins).toBe(0);
    expect(back.bestScore).toBe(0);
    expect(back.runs).toBe(2);
    expect(back.multiplierLevel).toBe(1);
  });

  it('always keeps the starter character and moto unlocked', () => {
    const back = loadSave(memory(JSON.stringify({ unlockedCharacters: [], unlockedMotos: [] })));
    expect(back.unlockedCharacters).toContain('nea');
    expect(back.unlockedMotos).toContain('clasica');
  });

  it('drops a selected character that was never bought', () => {
    const back = loadSave(memory(JSON.stringify({ selectedCharacter: 'reguetonero', selectedMoto: 'dorada' })));
    expect(back.selectedCharacter).toBe('nea');
    expect(back.selectedMoto).toBe('clasica');
  });

  it('keeps default settings for keys missing in old saves', () => {
    const back = loadSave(memory(JSON.stringify({ settings: { musicVolume: 0.1 } })));
    expect(back.settings.musicVolume).toBe(0.1);
    expect(back.settings.sfxVolume).toBe(defaultSave().settings.sfxVolume);
  });
});
