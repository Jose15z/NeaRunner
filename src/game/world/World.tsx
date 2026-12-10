import { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { engine, useGame } from '../core/GameState';
import { SegmentView } from './SegmentView';
import type { TrackSegment } from './TrackSegment';
import type { TrackManager } from './TrackManager';

/**
 * Mirrors the live track graph into React. Only re-renders when segments are added or
 * removed (a few times per second at most), never per frame.
 */
export function World() {
  const quality = useGame((s) => s.save.settings.quality);
  const [segments, setSegments] = useState<TrackSegment[]>(() => engine.track.allLive());
  const seen = useRef<{ track: TrackManager; version: number }>({ track: engine.track, version: engine.track.version });

  useFrame(() => {
    const t = engine.track;
    if (t !== seen.current.track || t.version !== seen.current.version) {
      seen.current = { track: t, version: t.version };
      setSegments(t.allLive());
    }
  });

  return (
    <group>
      {segments.map((s) => (
        <SegmentView key={`${s.id}-${engine.seed}`} seg={s} quality={quality} />
      ))}
    </group>
  );
}
