const NUM = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 });

/** Whole number with Colombian thousands separators: 12345.6 → "12.345". */
export function num(n: number): string {
  return NUM.format(Math.floor(Number.isFinite(n) ? n : 0));
}

/** Distance in metres: "1.234 m". */
export function meters(n: number): string {
  return `${num(n)} m`;
}

/** Duration as m:ss (or h:mm:ss past an hour). */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
