import { useGame } from '../game/core/GameState';

/** Vibrates the phone if the player allows it and the device can (Android; iOS ignores it). */
export function buzz(pattern: number | number[]) {
  if (!useGame.getState().save.settings.haptics) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* not supported */
  }
}
