import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { engine } from '../core/GameState';
import { GEO } from '../world/assets';

const MAX = 260;
const dummy = new THREE.Object3D();
const color = new THREE.Color();

/**
 * Pooled particle system (one InstancedMesh): coin sparkles, dust on landing, impact debris,
 * empanada crumbs, pitazo confetti and magnet sparks. No allocation after startup.
 */
export function Particles() {
  const ref = useRef<THREE.InstancedMesh>(null!);
  const pool = useMemo(
    () => ({
      pos: new Float32Array(MAX * 3),
      vel: new Float32Array(MAX * 3),
      life: new Float32Array(MAX),
      maxLife: new Float32Array(MAX),
      size: new Float32Array(MAX),
      gravity: new Float32Array(MAX),
      next: 0,
    }),
    [],
  );

  useEffect(() => {
    const m = ref.current;
    for (let i = 0; i < MAX; i++) {
      dummy.scale.setScalar(0);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      m.setColorAt(i, color.set('#ffffff'));
    }
    const emit = (n: number, c: string, opts: { up?: number; spread?: number; size?: number; life?: number; g?: number; y?: number }) => {
      const p = engine.viewPlayer;
      for (let k = 0; k < n; k++) {
        const i = pool.next;
        pool.next = (pool.next + 1) % MAX;
        const sp = opts.spread ?? 3;
        pool.pos[i * 3] = p.x + (Math.random() - 0.5) * 0.6;
        pool.pos[i * 3 + 1] = p.y + (opts.y ?? 1);
        pool.pos[i * 3 + 2] = p.z + (Math.random() - 0.5) * 0.6;
        pool.vel[i * 3] = (Math.random() - 0.5) * sp;
        pool.vel[i * 3 + 1] = (opts.up ?? 3) * (0.5 + Math.random());
        pool.vel[i * 3 + 2] = (Math.random() - 0.5) * sp;
        pool.life[i] = pool.maxLife[i] = (opts.life ?? 0.6) * (0.7 + Math.random() * 0.6);
        pool.size[i] = (opts.size ?? 0.1) * (0.6 + Math.random() * 0.8);
        pool.gravity[i] = opts.g ?? 9;
        m.setColorAt(i, color.set(c));
      }
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    };
    return engine.bus.on((ev) => {
      switch (ev.type) {
        case 'coin':
          emit(Math.min(8, 3 + ev.count), '#ffd23f', { up: 3, spread: 2.5, size: 0.09, life: 0.45, y: 1.2 });
          break;
        case 'land':
          if (ev.hard) emit(10, '#d8c8b0', { up: 1.5, spread: 5, size: 0.16, life: 0.5, g: 4, y: 0.1 });
          break;
        case 'hit':
          if (ev.absorbed) emit(22, '#f2a33a', { up: 5, spread: 6, size: 0.14, life: 0.8 });
          else emit(18, '#ffffff', { up: 5, spread: 7, size: 0.18, life: 0.6, y: 1 });
          break;
        case 'powerup':
          emit(24, '#3fd0ff', { up: 4, spread: 6, size: 0.12, life: 0.7 });
          emit(14, '#ffd23f', { up: 6, spread: 4, size: 0.1, life: 0.8 });
          break;
        case 'pitazo':
          for (const c of ['#ff2e88', '#ffd23f', '#3ec1d3', '#7ed957']) emit(12, c, { up: 7, spread: 9, size: 0.14, life: 1.2, g: 6, y: 2 });
          break;
        case 'slide':
          emit(8, '#c9b9a0', { up: 1, spread: 3, size: 0.13, life: 0.4, g: 3, y: 0.1 });
          break;
        case 'turn':
          if (ev.dir !== 'straight') emit(10, '#ffffff', { up: 1, spread: 4, size: 0.1, life: 0.4, y: 0.2 });
          break;
      }
    });
  }, [pool]);

  useFrame((_, dt) => {
    const m = ref.current;
    let dirty = false;
    for (let i = 0; i < MAX; i++) {
      if (pool.life[i] <= 0) continue;
      dirty = true;
      pool.life[i] -= dt;
      pool.vel[i * 3 + 1] -= pool.gravity[i] * dt;
      pool.pos[i * 3] += pool.vel[i * 3] * dt;
      pool.pos[i * 3 + 1] += pool.vel[i * 3 + 1] * dt;
      pool.pos[i * 3 + 2] += pool.vel[i * 3 + 2] * dt;
      const k = Math.max(0, pool.life[i] / pool.maxLife[i]);
      dummy.position.set(pool.pos[i * 3], pool.pos[i * 3 + 1], pool.pos[i * 3 + 2]);
      dummy.rotation.set(k * 6, k * 4, 0);
      dummy.scale.setScalar(pool.life[i] > 0 ? pool.size[i] * (0.3 + k) : 0);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    if (dirty) m.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={ref} args={[GEO.box, undefined, MAX]} frustumCulled={false}>
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}
