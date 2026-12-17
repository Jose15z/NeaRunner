import { useEffect, useRef } from 'react';

/** Small frames-per-second counter, measured with requestAnimationFrame and updated twice a second. */
export function FpsMeter() {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frames = 0;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      frames++;
      if (now - last >= 500) {
        if (el.current) el.current.textContent = `${Math.round((frames * 1000) / (now - last))} FPS`;
        frames = 0;
        last = now;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <div ref={el} className="fps-meter" aria-hidden />;
}
