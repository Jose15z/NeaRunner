import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GEO, mat } from '../world/assets';
import { makeFrame, type TrackSegment } from '../world/TrackSegment';
import type { PowerUpPickup, PowerUpType } from './CollectibleManager';
import { POWERUPS } from '../data/powerups';

const frame = makeFrame();

function add(g: THREE.Group, geo: THREE.BufferGeometry, color: string, s: [number, number, number], p: [number, number, number], o: Parameters<typeof mat>[1] = {}) {
  const m = new THREE.Mesh(geo, mat(color, o));
  m.scale.set(...s);
  m.position.set(...p);
  g.add(m);
  return m;
}

/** Small stylised icon models for each power-up. */
export function buildPickupModel(type: PowerUpType): THREE.Group {
  const g = new THREE.Group();
  switch (type) {
    case 'metrocable':
      add(g, GEO.rbox, '#ffcf33', [0.7, 0.55, 0.6], [0, 0, 0], { rough: 0.3 });
      add(g, GEO.rbox, '#1e293b', [0.72, 0.25, 0.5], [0, 0.08, 0], { rough: 0.1 });
      add(g, GEO.rbox, '#666', [0.05, 0.5, 0.05], [0, 0.5, 0]);
      add(g, GEO.rbox, '#222', [1.4, 0.04, 0.04], [0, 0.75, 0]);
      break;
    case 'moto':
      add(g, GEO.rbox, '#ff3b3b', [0.25, 0.25, 0.8], [0, 0, 0], { rough: 0.3, metal: 0.4 });
      for (const z of [-0.4, 0.4]) add(g, GEO.wheel, '#111', [0.8, 0.8, 0.8], [0, -0.15, z]).rotation.y = Math.PI / 2;
      add(g, GEO.rbox, '#ccc', [0.6, 0.04, 0.04], [0, 0.25, -0.35]);
      break;
    case 'tarjeta':
      add(g, GEO.rbox, '#3fd0ff', [0.85, 0.55, 0.06], [0, 0, 0], { rough: 0.2, metal: 0.3, emissive: '#3fd0ff', emissiveIntensity: 0.3 });
      add(g, GEO.rbox, '#ffd23f', [0.18, 0.14, 0.07], [-0.22, 0.05, 0], { metal: 0.9, rough: 0.2 });
      add(g, GEO.rbox, '#ffffff', [0.5, 0.06, 0.07], [0.1, -0.15, 0]);
      break;
    case 'empanada': {
      const e = add(g, GEO.sphere, '#f2a33a', [0.55, 0.18, 0.35], [0, 0, 0], { rough: 0.7 });
      e.rotation.z = 0.2;
      add(g, GEO.torus, '#d9822b', [0.5, 0.32, 0.5], [0, 0, 0]).rotation.x = Math.PI / 2;
      add(g, GEO.sphereLow, '#2e9e44', [0.12, 0.08, 0.12], [0.3, 0.2, 0]);
      break;
    }
    case 'tintico':
      add(g, GEO.cyl, '#ffffff', [0.28, 0.4, 0.28], [0, 0, 0], { rough: 0.3 });
      add(g, GEO.cyl, '#3b2314', [0.25, 0.02, 0.25], [0, 0.2, 0]);
      add(g, GEO.torus, '#ffffff', [0.12, 0.12, 0.12], [0.3, 0, 0]);
      add(g, GEO.cyl, '#ffffff', [0.42, 0.03, 0.42], [0, -0.2, 0]);
      break;
    case 'pito':
      add(g, GEO.cone, '#9dff5c', [0.3, 0.8, 0.3], [0, 0, 0], { metal: 0.6, rough: 0.3 }).rotation.z = Math.PI / 2;
      add(g, GEO.sphereLow, '#111', [0.16, 0.16, 0.16], [0.42, 0, 0]);
      break;
  }
  return g;
}

export function PickupView({ seg, pickup }: { seg: TrackSegment; pickup: PowerUpPickup }) {
  const ref = useRef<THREE.Group>(null!);
  const halo = useRef<THREE.Mesh>(null!);
  const model = useMemo(() => buildPickupModel(pickup.type), [pickup.type]);
  const pos = useMemo(() => {
    seg.sample(pickup.s, frame);
    return [frame.x + frame.rx * pickup.x, frame.y + pickup.y, frame.z + frame.rz * pickup.x] as const;
  }, [seg, pickup]);
  const color = POWERUPS[pickup.type].color;

  useFrame(() => {
    const t = performance.now() / 1000;
    if (!ref.current) return;
    ref.current.visible = !pickup.collected;
    ref.current.position.set(pos[0], pos[1] + Math.sin(t * 3) * 0.15, pos[2]);
    model.rotation.y = t * 2;
    halo.current.scale.setScalar(1 + Math.sin(t * 5) * 0.08);
  });

  return (
    <group ref={ref}>
      <primitive object={model} />
      <mesh ref={halo} rotation={[Math.PI / 2, 0, 0]} position={[0, -0.9, 0]}>
        <ringGeometry args={[0.6, 0.85, 24]} />
        <meshBasicMaterial color={color} transparent opacity={0.7} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.75, 16, 12]} />
        <meshBasicMaterial color={color} transparent opacity={0.18} toneMapped={false} depthWrite={false} />
      </mesh>
    </group>
  );
}
