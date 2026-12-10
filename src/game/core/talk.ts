/** Timestamps (ms) of the last spoken line per character, used for mouth animation. */
export const talk = { nea: 0, cobradora: 0 };

export function isTalking(who: keyof typeof talk) {
  return performance.now() - talk[who] < 1400;
}
