import { EnvironmentReflections } from '../game/world/EnvironmentReflections';
import { useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { createObstacle } from '../game/obstacles/ObstacleFactory';
import { buildObstacleModel } from '../game/obstacles/ObstacleModels';
import { OBSTACLES } from '../game/data/obstacles';
import { buildHumanoid } from '../game/characters/buildHumanoid';
import { CHARACTERS, COBRADORA, MOTO_SKINS, lookFor } from '../game/data/characters';
import { buildMoto as buildPlayerMoto } from '../game/characters/buildVehicles';
import { asphaltSet } from '../game/world/textures';

/** Dev-only turntable of every obstacle, vehicle and character (open with ?showroom). */
function Lineup({ only }: { only: string | null }) {
  const group = useMemo(() => {
    const g = new THREE.Group();
    let x = 0;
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
    <Canvas shadows camera={{ position: cam, fov: 45 }} style={{ position: 'fixed', inset: 0, background: '#9ec5e8' }}>
      <EnvironmentReflections />
      <hemisphereLight args={['#dfefff', '#6b5a45', 0.7]} />
      <directionalLight position={[20, 30, -15]} intensity={2.6} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-80} shadow-camera-right={80} shadow-camera-top={40} shadow-camera-bottom={-40} />
      <Lineup only={only} />
      <OrbitControls target={[tx, Number(q.get('ty') ?? (only === 'motos' ? 0.7 : 1)), tz]} makeDefault />
    </Canvas>
  );
}
