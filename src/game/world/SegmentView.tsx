import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { engine } from '../core/GameState';
import { buildDecor, type Stand } from './SegmentDecor';
import { roadMaterial, worldMaterials } from './materials';
import { crowdMaterial, loadCrowd, mergeCrowd, type Bystander } from '../characters/crowd';
import { sharedModel } from '../obstacles/fuse';
import { cafe, stall } from '../obstacles/streetModels';
import { foliageMaterials } from './foliage';
import { makeFrame, type TrackSegment } from './TrackSegment';
import { ZONES } from '../data/levels';
import { buildObstacleModel } from '../obstacles/ObstacleModels';
import { CoinField } from '../collectibles/Coin';
import { PickupView } from '../collectibles/PickupView';
import { MetroTrains, CableCabins } from './AnimatedTransit';
import type { Quality } from '../systems/SaveSystem';

const frame = makeFrame();

/** All visuals of one track segment. Mounted when the segment is generated, disposed when removed. */
export const SegmentView = memo(function SegmentView({ seg, quality }: { seg: TrackSegment; quality: Quality }) {
  const decor = useMemo(() => buildDecor(seg, quality), [seg, quality]);
  const mats = worldMaterials(quality);
  const zone = ZONES[seg.zone];

  useEffect(
    () => () => {
      decor.road.dispose();
      decor.sidewalk?.dispose();
      decor.concrete?.dispose();
      decor.walls?.dispose();
      decor.facades?.dispose();
      decor.graffiti?.dispose();
      decor.props?.dispose();
      decor.glow?.dispose();
      decor.leaves?.dispose();
      decor.fronds?.dispose();
      decor.meadow?.dispose();
    },
    [decor],
  );

  const shadows = quality !== 'low';
  return (
    <group>
      <mesh geometry={decor.road} material={roadMaterial(decor.roadKind, zone.road)} receiveShadow />
      {decor.sidewalk && <mesh geometry={decor.sidewalk} material={mats.sidewalk} receiveShadow />}
      {decor.concrete && <mesh geometry={decor.concrete} material={mats.concrete} receiveShadow />}
      {decor.walls && <mesh geometry={decor.walls} material={mats.brick} receiveShadow castShadow={false} />}
      {decor.facades && <mesh geometry={decor.facades} material={zone.night ? mats.facadeNight : mats.facadeDay} />}
      {decor.graffiti && <mesh geometry={decor.graffiti} material={mats.graffiti} />}
      {decor.props && <mesh geometry={decor.props} material={mats.props} castShadow={shadows} receiveShadow />}
      {decor.glow && <mesh geometry={decor.glow} material={mats.glow} />}
      {decor.leaves && <mesh geometry={decor.leaves} material={foliageMaterials().spray} castShadow={shadows} receiveShadow />}
      {decor.fronds && <mesh geometry={decor.fronds} material={foliageMaterials().frond} castShadow={shadows} receiveShadow />}
      {decor.stands.map((d, i) => (
        <StandView key={i} stand={d} />
      ))}
      {decor.people.length > 0 && <Crowd people={decor.people} shadows={shadows} />}
      {decor.meadow && <mesh geometry={decor.meadow} material={mats.meadow} receiveShadow />}
      {decor.water && <Water seg={seg} />}
      <SegmentObstacles seg={seg} shadows={shadows} />
      <CoinField seg={seg} />
      {seg.pickups.map((p, i) => (
        <PickupView key={i} seg={seg} pickup={p} />
      ))}
      {decor.viaduct && <MetroTrains seg={seg} x={decor.viaduct.x} y={decor.viaduct.y} />}
      {decor.cableLine && <CableCabins seg={seg} x={decor.cableLine.x} y={decor.cableLine.y} />}
    </group>
  );
});

function StandView({ stand: d }: { stand: Stand }) {
  const model = useMemo(() => sharedModel(`${d.kind}|${d.variant % 3}`, () => (d.kind === 'cafe' ? cafe(d.variant) : stall(d.variant))), [d]);
  return <primitive object={model} position={[d.x, d.y, d.z]} rotation={[0, d.yaw, 0]} />;
}

/** Everybody on the sidewalks of the segment in one draw call: rough far away, detailed when the player gets there. */
function Crowd({ people, shadows }: { people: Bystander[]; shadows: boolean }) {
  const [geo, setGeo] = useState<[near: THREE.BufferGeometry, far: THREE.BufferGeometry] | null>(null);
  const near = useRef<THREE.Mesh>(null);
  const far = useRef<THREE.Mesh>(null);
  useFrame(() => {
    if (!geo || !near.current || !far.current) return;
    const { center, radius } = geo[0].boundingSphere!;
    const p = engine.viewPlayer;
    const close = Math.hypot(center.x - p.x, center.z - p.z) - radius < (shadows ? 32 : 10);
    near.current.visible = close;
    far.current.visible = !close;
  });
  useEffect(() => {
    let live = true;
    let g: [THREE.BufferGeometry, THREE.BufferGeometry] | null = null;
    Promise.all([loadCrowd(), loadCrowd(true)]).then(
      ([all, rough]) => {
        if (live) setGeo((g = [mergeCrowd(all, people), mergeCrowd(rough, people)]));
      },
      () => {}, // empty sidewalks are fine if the file does not arrive
    );
    return () => {
      live = false;
      g?.forEach((x) => x.dispose());
    };
  }, [people]);
  return (
    geo && (
      <>
        <mesh ref={near} visible={false} geometry={geo[0]} material={crowdMaterial()} castShadow={shadows} receiveShadow />
        <mesh ref={far} geometry={geo[1]} material={crowdMaterial()} />
      </>
    )
  );
}

function Water({ seg }: { seg: TrackSegment }) {
  const pos = useMemo(() => {
    seg.sample(seg.length / 2, frame);
    return { x: frame.x, z: frame.z, h: frame.heading };
  }, [seg]);
  return (
    <mesh position={[pos.x, -1.2, pos.z]} rotation={[-Math.PI / 2, 0, pos.h]} material={worldMaterials().water} receiveShadow>
      <planeGeometry args={[60, seg.length + 10]} />
    </mesh>
  );
}

/**
 * Obstacles are plain THREE objects created once per segment. Moving traffic and obstacles
 * knocked away by a hit / the Pitazo are animated here without any React re-render.
 */
function SegmentObstacles({ seg, shadows }: { seg: TrackSegment; shadows: boolean }) {
  const group = useRef<THREE.Group>(null!);
  const items = useMemo(() => {
    return seg.obstacles.map((o) => {
      const model = buildObstacleModel(o);
      if (!shadows) model.traverse((c) => ((c as THREE.Mesh).castShadow = false));
      return { o, model, knock: 0, lastS: Number.NaN, baseY: 0 };
    });
  }, [seg, shadows]);

  useEffect(() => {
    const g = group.current;
    for (const it of items) g.add(it.model);
    return () => {
      for (const it of items) g.remove(it.model);
    };
  }, [items]);

  useFrame((_, dt) => {
    const t = performance.now() / 1000;
    for (const it of items) {
      const { o, model } = it;
      if (!o.cleared) model.visible = Math.hypot(model.position.x - engine.viewPlayer.x, model.position.z - engine.viewPlayer.z) < 170;
      if (o.s !== it.lastS) {
        it.lastS = o.s;
        // keep long vehicles straight: orient by the heading at their centre
        seg.sample(Math.max(0, Math.min(seg.length, o.s)), frame);
        let x = frame.x + frame.rx * o.x;
        let z = frame.z + frame.rz * o.x;
        if (o.s < 0 || o.s > seg.length) {
          const extra = o.s < 0 ? o.s : o.s - seg.length;
          x += frame.fx * extra;
          z += frame.fz * extra;
        }
        model.position.set(x, frame.y, z);
        it.baseY = frame.y;
        model.rotation.set(0, frame.heading, 0);
        if (o.def.passage === 'ramp' || o.def.passage === 'hole') model.position.y += 0.005;
      }
      if (o.cleared) {
        // knocked away: tumble aside, shrink and sink
        it.knock = Math.min(1, it.knock + dt * 2.2);
        const k = it.knock;
        model.scale.setScalar(Math.max(0.001, 1 - k));
        model.position.y = it.baseY - k * 1.5 + Math.sin(k * Math.PI) * 2;
        model.rotation.z = k * 2.5 * (o.lane === 0 ? 1 : -1);
        if (k >= 1) model.visible = false;
      }
      if (model.userData.wag) model.userData.wag.rotation.z = Math.sin(t * 9) * 0.025; // happy to see you
      if (model.userData.dance) {
        // sways and hops to the beat
        const d = model.userData.dance as THREE.Object3D;
        d.rotation.z = Math.sin(t * 5) * 0.07;
        d.rotation.y = Math.PI + Math.sin(t * 2.5) * 0.5;
        d.position.y = Math.abs(Math.sin(t * 5)) * 0.06;
      }
      if (model.userData.sparks) {
        const s = model.userData.sparks as THREE.Mesh;
        s.visible = Math.sin(t * 23 + o.s) > 0.3;
      }
    }
  });

  return <group ref={group} />;
}

