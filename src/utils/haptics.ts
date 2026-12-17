import { useGame } from '../game/core/GameState';

/** Vibrates the phone if the player allows it and the device can (Android; iOS ignores it). */
export function buzz(pattern: number | number[]) {
  if (!useGame.getState().save.settings.haptics) return;
  // browsers refuse (and log an error) until the page has had a real tap or click
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* not supported */
  }
}
