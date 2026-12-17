import { describe, expect, it } from 'vitest';
import { useGame } from './GameState';

describe('GameState progress', () => {
  it('resetProgress wipes coins and unlocks but keeps the settings', () => {
    const st = useGame.getState();
    st.updateSettings({ musicVolume: 0.2, muted: true });
    useGame.setState((s) => ({ save: { ...s.save, coins: 999, unlockedCharacters: ['nea', 'parcero'] } }));
    useGame.getState().resetProgress();
    const save = useGame.getState().save;
    expect(save.coins).toBe(0);
    expect(save.unlockedCharacters).toEqual(['nea']);
    expect(save.settings.musicVolume).toBe(0.2);
    expect(save.settings.muted).toBe(true);
  });

  it('cannot buy without enough coins', () => {
    useGame.getState().resetProgress();
    expect(useGame.getState().buyCharacter('parcero')).toBe(false);
    expect(useGame.getState().save.unlockedCharacters).not.toContain('parcero');
  });

  it('resuming from pause starts a 3‑2‑1 countdown', () => {
    useGame.getState().startGame();
    useGame.getState().pause();
    expect(useGame.getState().screen).toBe('paused');
    useGame.getState().resume();
    expect(useGame.getState().screen).toBe('playing');
    expect(useGame.getState().countdown).toBe(3);
    useGame.getState().pause();
    expect(useGame.getState().countdown).toBe(0);
  });
});
