import { EnvironmentReflections } from '../game/world/EnvironmentReflections';
import { useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { createObstacle } from '../game/obstacles/ObstacleFactory';
import { buildObstacleModel } from '../game/obstacles/ObstacleModels';
import { OBSTACLES } from '../game/data/obstacles';
import { buildHumanoid } from '../game/characters/buildHumanoid';
import { createHuman, type Human } from '../game/characters/human';
import { Animator } from '../game/player/PlayerAnimation';
import type { PlayerAction } from '../game/player/PlayerMovement';
import { CHARACTERS, COBRADORA, MOTO_SKINS, lookFor } from '../game/data/characters';
import { buildMoto as buildPlayerMoto } from '../game/characters/buildVehicles';
import { asphaltSet } from '../game/world/textures';

const cast3d: { h: Human; a: Animator; swagger: number; angry: boolean }[] = [];

/** ?action=run&speed=14[&t=0.3]: plays an action, or freezes it t strides in. */
function Animate() {
  const q = new URLSearchParams(location.search);
  const action = (q.get('action') ?? 'idle') as PlayerAction;
  const speed = Number(q.get('speed') ?? 14);
  const at = q.get('t');
  useFrame((_, dt) => {
    cast3d.forEach(({ h, a, swagger, angry }, i) => {
      if (at !== null) a.stride = Number(at) + i * Number(q.get('step') ?? 0);
      a.update(h, { action, speed, lean: Number(q.get('lean') ?? 0), vy: action === 'jump' ? 5 : -4, airTime: 0.2, turn: 0, swagger, talking: q.has('talk'), angry: angry || q.has('angry') }, at !== null ? 0.0001 + (h.joints ? 0.2 : 0) : dt);
    });
  });
  return null;
}

/** Dev-only turntable of every obstacle, vehicle and character (open with ?showroom). */
function Lineup({ only }: { only: string | null }) {
  const group = useMemo(() => {
    const g = new THREE.Group();
    let x = 0;
    if (only === 'human') {
      // ?showroom=human&char=<id>[&outfit=<id>]: the realistic models
      // char: one id, a comma list or "all"; pose: seconds into the run cycle (idle if absent)
      const q = new URLSearchParams(location.search);
      const want = (q.get('char') ?? 'nea').split(',');
      const cast = want.flatMap((id) => [...CHARACTERS, COBRADORA].filter((k) => id === 'all' || k.id === id));
      cast.forEach((c, i) => {
        const outfits = q.has('outfits') ? [undefined, ...(c.outfits ?? []).map((o) => o.id)] : [q.get('outfit') ?? undefined];
        outfits.forEach((o, j) => {
          const h = createHuman(c.id, lookFor(c, o));
          h.root.position.set((i + j) * -0.85, 0, 0);
          h.root.rotation.y = Number(q.get('turn') ?? 0);
          g.add(h.root);
          cast3d.push({ h, a: new Animator(), swagger: c.swagger, angry: c.id === 'cobradora' });
        });
      });
      return g;
    }
    for (const id of Object.keys(OBSTACLES).filter((k) => !only || k === only)) {
      const o = createObstacle(id, 0, 1, 1);
      const m = buildObstacleModel(o);
      m.position.set(x, 0, 0);
      g.add(m);
      x += Math.max(3, o.halfW * 2 + 2);
    }
    let cx = 0;
    for (const c of only && only !== 'chars' ? [] : [...CHARACTERS, COBRADORA]) {
      const rig = buildHumanoid(c.look);
      rig.root.position.set(cx, 0, 14);
      rig.root.rotation.y = Math.PI;
      g.add(rig.root);
      cx += 2;
    }
    if (only === 'outfits') {
      // every outfit of every character, one row per character
      const want = new URLSearchParams(location.search).get('char');
      CHARACTERS.filter((c) => !want || c.id === want).forEach((c, row) => {
        [undefined, ...(c.outfits ?? []).map((o) => o.id)].forEach((oid, col) => {
          const rig = buildHumanoid(lookFor(c, oid));
          rig.root.position.set(col * 1.4, 0, row * 2.2);
          rig.root.rotation.y = Number(new URLSearchParams(location.search).get('turn') ?? 0);
          g.add(rig.root);
        });
      });
    }
    if (only === 'motos') {
      // one moto (?pick=<skin id>) or all of them side by side, facing -Z
      const pick = new URLSearchParams(location.search).get('pick');
      MOTO_SKINS.filter((m) => !pick || m.id === pick).forEach((m, i) => {
        const moto = buildPlayerMoto(m.color, m.accent, m.decal, m.decalColor, m.extras, m.rims).group;
        moto.position.set(i * 1.2, 0, 0);
        g.add(moto);
      });
    }
    if (!only || only === 'chars') {
      const moto = buildPlayerMoto('#d62828', '#ffd23f').group;
      moto.position.set(cx + 1, 0, 14);
      moto.rotation.y = Math.PI;
      g.add(moto);
    }
    return g;
  }, [only]);
  const ground = useMemo(() => {
    const s = asphaltSet();
    const m = new THREE.MeshStandardMaterial({ map: s?.map, normalMap: s?.normalMap, roughnessMap: s?.roughnessMap });
    for (const t of [s?.map, s?.normalMap, s?.roughnessMap]) t?.repeat.set(16, 4);
    return m;
  }, []);
  return (
    <>
      <primitive object={group} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[60, 0, 6]} material={ground} receiveShadow>
        <planeGeometry args={[140, 40]} />
      </mesh>
    </>
  );
}

export function Showroom() {
  const q = new URLSearchParams(location.search);
  const only = q.get('showroom') || null;
  const yaw = Number(q.get('yaw') ?? 0.6);
  const dist = Number(q.get('dist') ?? 9);
  const tx = q.get('tx') ? Number(q.get('tx')) : only === 'chars' ? 7 : only === 'outfits' ? 2.1 : only === 'motos' ? (q.get('pick') ? 0 : 5) : 0;
  const tz = only === 'chars' ? 14 : 0;
  const ty = Number(q.get('ty') ?? 1);
  const cam: [number, number, number] = [tx + Math.sin(yaw) * dist, ty + dist * 0.2, tz - Math.cos(yaw) * dist];
  return (
    <Canvas shadows dpr={1} camera={{ position: cam, fov: only === 'human' ? 32 : 45 }} style={{ position: 'fixed', inset: 0, background: '#9ec5e8' }}>
      <EnvironmentReflections />
      <hemisphereLight args={['#dfefff', '#6b5a45', 0.7]} />
      <directionalLight position={[20, 30, -15]} intensity={2.6} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-80} shadow-camera-right={80} shadow-camera-top={40} shadow-camera-bottom={-40} />
      <Lineup only={only} />
      <Animate />
      <OrbitControls target={[tx, Number(q.get('ty') ?? (only === 'motos' ? 0.7 : 1)), tz]} makeDefault />
    </Canvas>
  );
}
