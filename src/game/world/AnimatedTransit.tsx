import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { gondola, metroCar } from './propModels';
import { makeFrame, type TrackSegment } from './TrackSegment';

const frame = makeFrame();

/** Metro trains running along the elevated viaduct next to the road (Metro zone). */
export function MetroTrains({ seg, x, y }: { seg: TrackSegment; x: number; y: number }) {
  const cars = useMemo(() => [metroCar(), metroCar(), metroCar()], []);
  const ref = useRef<THREE.Group>(null!);
  const phase = useMemo(() => (seg.seed % 1000) / 1000, [seg]);
  useFrame(() => {
    const t = performance.now() / 1000;
    const L = seg.length;
    const total = L + 80;
    const head = ((t * 16 + phase * total) % total) - 40; // runs towards the player
    cars.forEach((c, i) => {
      const s = L - head + i * 17.5;
      const visible = s > 0 && s < L;
      c.visible = visible;
      if (!visible) return;
      seg.sample(s, frame);
      c.position.set(frame.x + frame.rx * x, y + 0.6, frame.z + frame.rz * x);
      c.rotation.y = frame.heading;
    });
    void ref;
  });
  return (
    <group ref={ref}>
      {cars.map((c, i) => (
        <primitive key={i} object={c} />
      ))}
    </group>
  );
}

function cabin(color: string): THREE.Group {
  const g = new THREE.Group();
  const body = gondola(color);
  body.position.y = -2.2;
  g.add(body);
  return g;
}

/** Metrocable cabins gliding along the cable line on the hills. */
export function CableCabins({ seg, x, y }: { seg: TrackSegment; x: number; y: number }) {
  const cabins = useMemo(
    () => Array.from({ length: 6 }, (_, i) => ({ obj: cabin(i % 3 === 0 ? '#f2b705' : i % 3 === 1 ? '#e5e7eb' : '#16a34a'), dir: i % 2 ? 1 : -1, off: i * 0.17 })),
    [],
  );
  useFrame(() => {
    const t = performance.now() / 1000;
    const L = seg.length;
    for (const c of cabins) {
      const u = (((t * 5) / L) * c.dir + c.off + 10) % 1;
      const s = u * L;
      seg.sample(s, frame);
      const lx = x + c.dir * 1.6;
      c.obj.position.set(frame.x + frame.rx * lx, y + 1.2 + Math.sin(u * Math.PI) * -0.6, frame.z + frame.rz * lx);
      c.obj.rotation.y = frame.heading;
      c.obj.rotation.z = Math.sin(t * 1.3 + c.off * 10) * 0.04;
    }
  });
  return (
    <group>
      {cabins.map((c, i) => (
        <primitive key={i} object={c.obj} />
      ))}
    </group>
  );
}
