import { useEffect } from 'react';
import { engine, useGame } from '../game/core/GameState';

/** Standard-mapping button indices (Xbox / PlayStation layout). */
const BTN = { a: 0, b: 1, x: 2, y: 3, select: 8, start: 9, up: 12, down: 13, left: 14, right: 15 } as const;
const STICK = 0.55;

/**
 * Gamepad controls: d‑pad or left stick to move, A/Cross to jump, B/Circle to slide,
 * X/Square for the pitazo, Start to pause. Edges are detected per frame so holding a
 * button counts once.
 */
export function useGamepad() {
  useEffect(() => {
    let raf = 0;
    let prev = new Set<string>();
    const poll = () => {
      raf = requestAnimationFrame(poll);
      const pads = navigator.getGamepads?.() ?? [];
      const pad = Array.from(pads).find((p) => p && p.connected);
      if (!pad) return;
      const now = new Set<string>();
      const pressed = (i: number) => !!pad.buttons[i]?.pressed;
      const ax = pad.axes[0] ?? 0;
      const ay = pad.axes[1] ?? 0;
      if (pressed(BTN.left) || ax < -STICK) now.add('left');
      if (pressed(BTN.right) || ax > STICK) now.add('right');
      if (pressed(BTN.up) || pressed(BTN.a) || ay < -STICK) now.add('jump');
      if (pressed(BTN.down) || pressed(BTN.b) || ay > STICK) now.add('slide');
      if (pressed(BTN.x) || pressed(BTN.y)) now.add('ability');
      if (pressed(BTN.start)) now.add('start');
      const fresh = [...now].filter((k) => !prev.has(k));
      prev = now;
      if (!fresh.length) return;

      const st = useGame.getState();
      for (const k of fresh) {
        if (k === 'start') {
          if (st.screen === 'playing') st.pause();
          else if (st.screen === 'paused' && !st.modal) st.resume();
          else if ((st.screen === 'menu' || st.screen === 'gameover') && !st.modal) st.startGame();
        } else if (st.screen === 'playing') {
          engine.input(k as 'left' | 'right' | 'jump' | 'slide' | 'ability');
        } else if (k === 'jump' && (st.screen === 'menu' || st.screen === 'gameover') && !st.modal) {
          st.startGame();
        }
      }
    };
    raf = requestAnimationFrame(poll);
    // pulling the cable mid-run should not leave the player running blind
    const onDisconnect = () => useGame.getState().pause();
    const onConnect = () => useGame.getState().showToast('🎮 Control conectado');
    window.addEventListener('gamepaddisconnected', onDisconnect);
    window.addEventListener('gamepadconnected', onConnect);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('gamepaddisconnected', onDisconnect);
      window.removeEventListener('gamepadconnected', onConnect);
    };
  }, []);
}
