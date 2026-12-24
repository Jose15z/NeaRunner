import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { engine, useGame } from '../core/GameState';
import { createHuman } from '../characters/human';
import { buildCableRig, buildMoto } from '../characters/buildVehicles';
import { characterById, lookFor, MOTO_SKINS } from '../data/characters';
import { bubbleMaterial } from '../world/propModels';
import { Animator } from './PlayerAnimation';
import { deriveAction } from './PlayerController';
import { isTalking } from '../core/talk';

/** El Nea (or the selected character) with moto, cable gondola, shield and magnet visuals. */
export function Player() {
  const charId = useGame((s) => s.save.selectedCharacter);
  const motoId = useGame((s) => s.save.selectedMoto);
  const outfitId = useGame((s) => s.save.selectedOutfits[charId]);
  const def = characterById(charId);
  const rig = useMemo(() => createHuman(def.id, lookFor(def, outfitId)), [def, outfitId]);
  const moto = useMemo(() => {
    const skin = MOTO_SKINS.find((m) => m.id === motoId) ?? MOTO_SKINS[0];
    return buildMoto(skin.color, skin.accent, skin.decal, skin.decalColor, skin.extras, skin.rims);
  }, [motoId]);
  const cable = useMemo(() => buildCableRig(), []);
  const animator = useMemo(() => new Animator(), []);

  const bubble = useMemo(() => bubbleMaterial('#ff9d2e'), []);

  const root = useRef<THREE.Group>(null!);
  const lean = useRef<THREE.Group>(null!);
  const pivot = useRef<THREE.Group>(null!);
  const shield = useRef<THREE.Mesh>(null!);
  const magnet = useRef<THREE.Mesh>(null!);
  const blink = useRef(0);

  useFrame((_, dt) => {
    const e = engine;
    const p = e.viewPlayer;
    const g = root.current;
    g.position.set(p.x, p.y, p.z);
    g.rotation.y = p.heading - e.move.vx * 0.02;

    const action = deriveAction(e);
    const onMoto = e.onMoto && action !== 'caught';
    moto.group.visible = onMoto;
    if (onMoto) {
      const wr = e.speed * dt / 0.36;
      moto.wheelF.rotation.x -= wr;
      moto.wheelR.rotation.x -= wr;
    }
    // wheelie pitch around the rear wheel, lane lean while riding
    const wheelieTarget = action === 'wheelie' ? 0.45 : 0;
    pivot.current.rotation.x += (wheelieTarget - pivot.current.rotation.x) * Math.min(1, dt * 8);
    lean.current.rotation.z = onMoto ? -p.lean * 0.35 : 0;

    const flying = action === 'cable';
    cable.visible = flying;
    if (flying) cable.position.y = 2.05;

    animator.update(
      rig,
      {
        action,
        speed: e.status === 'menu' ? 0 : e.speed,
        lean: p.lean,
        vy: e.move.vy,
        airTime: e.move.airTime,
        turn: e.turnAnim > 0 ? (e.lastTurnDir === 'left' ? 1 : -1) : 0,
        swagger: def.swagger,
        talking: isTalking('nea'),
        collect: e.collectAnim,
      },
      dt,
    );
    // slight pitch on slopes
    rig.root.rotation.x = action === 'cable' ? 0 : -p.slope * 0.4;

    // invulnerability blink
    if (e.powers.invulnerable > 0 && e.status === 'running' && !flying) {
      blink.current += dt;
      rig.root.visible = Math.sin(blink.current * 40) > -0.3;
    } else {
      rig.root.visible = true;
    }

    const t = performance.now() / 1000;
    shield.current.visible = e.powers.shield && e.status !== 'menu';
    shield.current.scale.setScalar(1 + Math.sin(t * 6) * 0.04);
    bubble.uniforms.time.value = t;
    const mag = e.powers.has('tarjeta');
    magnet.current.visible = mag;
    if (mag) {
      magnet.current.rotation.z = t * 4;
      magnet.current.scale.setScalar(1 + Math.sin(t * 10) * 0.1);
    }
  });

  return (
    <group ref={root}>
      <group ref={lean}>
        <group ref={pivot} position={[0, 0, 0.62]}>
          <group position={[0, 0, -0.62]}>
            <primitive object={moto.group} />
            <primitive object={rig.root} />
          </group>
        </group>
      </group>
      <primitive object={cable} />
      <mesh ref={shield} position={[0, 0.95, 0]} material={bubble} renderOrder={5}>
        <sphereGeometry args={[1.12, 40, 28]} />
      </mesh>
      <mesh ref={magnet} position={[0, 1.0, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.4, 0.05, 6, 40]} />
        <meshBasicMaterial color="#3fd0ff" toneMapped={false} transparent opacity={0.8} />
      </mesh>
    </group>
  );
}
