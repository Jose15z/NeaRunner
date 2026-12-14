import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GEO, mat } from './assets';
import { makeFrame, type TrackSegment } from './TrackSegment';

const frame = makeFrame();

function trainCar(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(GEO.rbox, mat('#eef0f2', { rough: 0.35, metal: 0.2 }));
  body.scale.set(2.6, 3, 17);
  body.position.y = 1.6;
  const win = new THREE.Mesh(GEO.rbox, mat('#0f172a', { rough: 0.1, metal: 0.5 }));
  win.scale.set(2.62, 0.9, 15.5);
  win.position.y = 2.1;
  const stripe = new THREE.Mesh(GEO.rbox, mat('#15803d'));
  stripe.scale.set(2.63, 0.25, 17);
  stripe.position.y = 1.1;
  g.add(body, win, stripe);
  return g;
}

/** Metro trains running along the elevated viaduct next to the road (Metro zone). */
export function MetroTrains({ seg, x, y }: { seg: TrackSegment; x: number; y: number }) {
  const cars = useMemo(() => [trainCar(), trainCar(), trainCar()], []);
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
  const hanger = new THREE.Mesh(GEO.rbox, mat('#555'));
  hanger.scale.set(0.08, 1.6, 0.08);
  hanger.position.y = -0.8;
  const body = new THREE.Mesh(GEO.rbox, mat(color, { rough: 0.35 }));
  body.scale.set(1.9, 1.7, 1.9);
  body.position.y = -2.4;
  const glass = new THREE.Mesh(GEO.rbox, mat('#1e293b', { rough: 0.05, metal: 0.4 }));
  glass.scale.set(1.95, 0.7, 1.95);
  glass.position.y = -2.2;
  const roof = new THREE.Mesh(GEO.rbox, mat('#e5e7eb'));
  roof.scale.set(2.0, 0.15, 2.0);
  roof.position.y = -1.5;
  g.add(hanger, body, glass, roof);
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
