import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { makeFrame, type TrackSegment } from '../world/TrackSegment';
import type { PowerUpPickup } from './CollectibleManager';
import { buildPickupModel } from './pickupModels';
import { bubbleMaterial } from '../world/propModels';
import { POWERUPS } from '../data/powerups';

const frame = makeFrame();

export function PickupView({ seg, pickup }: { seg: TrackSegment; pickup: PowerUpPickup }) {
  const ref = useRef<THREE.Group>(null!);
  const halo = useRef<THREE.Mesh>(null!);
  const model = useMemo(() => buildPickupModel(pickup.type), [pickup.type]);
  const pos = useMemo(() => {
    seg.sample(pickup.s, frame);
    return [frame.x + frame.rx * pickup.x, frame.y + pickup.y, frame.z + frame.rz * pickup.x] as const;
  }, [seg, pickup]);
  const color = POWERUPS[pickup.type].color;
  const bubble = useMemo(() => bubbleMaterial(color), [color]);

  useFrame(() => {
    const t = performance.now() / 1000;
    if (!ref.current) return;
    ref.current.visible = !pickup.collected;
    ref.current.position.set(pos[0], pos[1] + Math.sin(t * 3) * 0.15, pos[2]);
    model.rotation.y = t * 2;
    bubble.uniforms.time.value = t;
    halo.current.scale.setScalar(1 + Math.sin(t * 5) * 0.08);
  });

  return (
    <group ref={ref}>
      <primitive object={model} />
      <mesh ref={halo} rotation={[Math.PI / 2, 0, 0]} position={[0, -0.9, 0]}>
        <ringGeometry args={[0.6, 0.85, 24]} />
        <meshBasicMaterial color={color} transparent opacity={0.7} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh material={bubble}>
        <sphereGeometry args={[0.82, 32, 22]} />
      </mesh>
    </group>
  );
}
