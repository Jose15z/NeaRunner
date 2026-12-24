import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { engine } from '../core/GameState';
import { createHuman } from '../characters/human';
import { COBRADORA } from '../data/characters';
import { Animator } from '../player/PlayerAnimation';
import { isTalking } from '../core/talk';

/** La Cobradora: always on the route behind the player, distance driven by ChaseManager. */
export function Pursuer() {
  const rig = useMemo(() => createHuman(COBRADORA.id, COBRADORA.look), []);
  const animator = useMemo(() => new Animator(), []);
  const root = useRef<THREE.Group>(null!);
  const alarm = useRef<THREE.Mesh>(null!);
  const hop = useRef(0);

  useFrame((_, dt) => {
    const e = engine;
    const q = e.viewPursuer;
    const g = root.current;
    // she hops over things now and then so she does not visibly ghost through obstacles
    hop.current = Math.max(0, hop.current - dt);
    if (e.status === 'running' && hop.current <= 0 && Math.random() < dt * 0.6) hop.current = 0.55;
    const hopY = hop.current > 0 ? Math.sin((1 - hop.current / 0.55) * Math.PI) * 1.4 : 0;
    g.position.set(q.x, q.y + hopY, q.z);
    let heading = q.heading;
    if (e.status === 'caught' || e.status === 'over' || e.status === 'menu') {
      // face the player
      const dx = e.viewPlayer.x - q.x;
      const dz = e.viewPlayer.z - q.z;
      if (Math.hypot(dx, dz) > 0.2) heading = Math.atan2(-dx, -dz);
    }
    g.rotation.y = heading;

    const still = e.status === 'menu' || e.status === 'over' || (e.status === 'caught' && e.speed < 2);
    animator.update(
      rig,
      {
        action: still ? 'idle' : hopY > 0.2 ? 'jump' : e.speed > 23 ? 'sprint' : 'run',
        speed: e.speed,
        lean: 0,
        vy: hop.current > 0.27 ? 1 : -1,
        airTime: 0,
        turn: 0,
        swagger: COBRADORA.swagger,
        talking: isTalking('cobradora'),
        angry: true,
      },
      dt,
    );

    // red alarm halo when she is about to catch you
    const danger = e.chase.danger;
    alarm.current.visible = e.status === 'running' && danger > 0.65;
    alarm.current.scale.setScalar(1 + Math.sin(performance.now() / 90) * 0.15);
  });

  return (
    <group ref={root}>
      <primitive object={rig.root} />
      <mesh ref={alarm} position={[0, 2.6, 0]}>
        <octahedronGeometry args={[0.25]} />
        <meshBasicMaterial color="#ff2e2e" toneMapped={false} />
      </mesh>
    </group>
  );
}
