import { useEffect } from 'react';
import { engine, useGame } from '../game/core/GameState';

/**
 * Keyboard + touch swipe controls. Swipes are detected on pointer events over the whole
 * game area; default browser gestures are disabled via CSS (touch-action: none).
 */
export function useInput() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const st = useGame.getState();
      if (e.repeat) return;
      // leave browser shortcuts (Ctrl/Cmd+R, Cmd+W…) alone
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyM') {
        st.updateSettings({ muted: !st.save.settings.muted });
        st.showToast(st.save.settings.muted ? '🔊 Sonido activado' : '🔇 Sonido silenciado');
        return;
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (st.screen === 'playing') st.pause();
        else if (st.screen === 'paused' && !st.modal) st.resume();
        return;
      }
      if (st.screen === 'paused' && !st.modal && e.code === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        st.resume();
        return;
      }
      if (st.screen !== 'playing') {
        if ((e.code === 'Enter' || e.code === 'Space') && (st.screen === 'menu' || st.screen === 'gameover') && !st.modal) {
          e.preventDefault();
          st.startGame();
        }
        return;
      }
      switch (e.code) {
        case 'KeyA':
        case 'ArrowLeft':
          engine.input('left');
          break;
        case 'KeyD':
        case 'ArrowRight':
          engine.input('right');
          break;
        case 'KeyW':
        case 'ArrowUp':
        case 'Space':
          engine.input('jump');
          break;
        case 'KeyS':
        case 'ArrowDown':
          engine.input('slide');
          break;
        case 'KeyE':
          engine.input('ability');
          break;
        default:
          return;
      }
      e.preventDefault();
    };

    let sx = 0;
    let sy = 0;
    let tracking = false;
    let lastDir: 'left' | 'right' | 'jump' | 'slide' | null = null;
    let downAt = 0;
    let lastTap = 0;
    const isUi = (t: EventTarget | null) => t instanceof Element && !!t.closest('[data-ui]');
    const fingers = new Set<number>();
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'touch') fingers.add(e.pointerId);
      if (isUi(e.target) || useGame.getState().screen !== 'playing') return;
      // touching with two fingers at once pauses: phones get no pause button
      if (fingers.size >= 2) {
        tracking = false;
        useGame.getState().pause();
        return;
      }
      tracking = true;
      lastDir = null;
      downAt = performance.now();
      sx = e.clientX;
      sy = e.clientY;
    };
    const move = (e: PointerEvent) => {
      if (!tracking) return;
      const dx = e.clientX - sx;
      const dy = e.clientY - sy;
      const min = Math.max(24, Math.min(window.innerWidth, window.innerHeight) * 0.045);
      if (Math.abs(dx) < min && Math.abs(dy) < min) return;
      const dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'jump' : 'slide';
      // re-anchor so a second swipe works without lifting the finger (e.g. left then up),
      // but one long swipe in the same direction still counts only once
      sx = e.clientX;
      sy = e.clientY;
      if (dir === lastDir) return;
      lastDir = dir;
      engine.input(dir);
    };
    const up = (e: PointerEvent) => {
      fingers.delete(e.pointerId);
      const wasTap = tracking && lastDir === null && e.type === 'pointerup' && performance.now() - downAt < 280;
      tracking = false;
      // a single tap does nothing (avoids accidental jumps); a quick double tap on a
      // touch screen fires the pitazo, so phones need no on-screen button for it
      if (!wasTap || e.pointerType !== 'touch' || useGame.getState().screen !== 'playing') return;
      const now = performance.now();
      if (now - lastTap < 320) {
        lastTap = 0;
        engine.input('ability');
      } else lastTap = now;
    };
    const onVisibility = () => {
      if (document.hidden) useGame.getState().pause();
    };
    // switching windows (Alt+Tab, a notification) pauses too, so nobody dies unattended
    const onBlur = () => useGame.getState().pause();
    // long-press on phones would open the copy/share menu in the middle of a run
    const onContext = (e: Event) => {
      if (useGame.getState().screen === 'playing') e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', down, { passive: true });
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerup', up, { passive: true });
    window.addEventListener('pointercancel', up, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    window.addEventListener('contextmenu', onContext);
    return () => {
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('contextmenu', onContext);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);
}
