import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { engine } from '../core/GameState';
import { GEO, mat } from '../world/assets';
import { makeFrame, type TrackSegment } from '../world/TrackSegment';

const frame = makeFrame();
const dummy = new THREE.Object3D();
const coinMat = () => mat('#ffc928', { rough: 0.25, metal: 0.85, emissive: '#ff9d00', emissiveIntensity: 0.35 });

/**
 * One InstancedMesh per segment for all of its coins (a single draw call).
 * Collected coins are scaled to zero; coins pulled by La Tarjetica fly to the player.
 */
export function CoinField({ seg }: { seg: TrackSegment }) {
  const [version, setVersion] = useState(seg.coinsVersion);
  const ref = useRef<THREE.InstancedMesh>(null!);
  const count = seg.coins.length;
  const base = useMemo(() => {
    const arr = new Float32Array(count * 4);
    seg.coins.forEach((c, i) => {
      seg.sample(c.s, frame);
      arr[i * 4] = frame.x + frame.rx * c.x;
      arr[i * 4 + 1] = frame.y + c.y;
      arr[i * 4 + 2] = frame.z + frame.rz * c.x;
      arr[i * 4 + 3] = frame.heading;
    });
    return arr;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seg, count, version]);

  useFrame(() => {
    if (seg.coinsVersion !== version) {
      setVersion(seg.coinsVersion);
      return;
    }
    const m = ref.current;
    if (!m) return;
    const t = performance.now() / 1000;
    const p = engine.viewPlayer;
    for (let i = 0; i < count; i++) {
      const c = seg.coins[i];
      if (c.collected) {
        dummy.scale.setScalar(0);
      } else {
        let x = base[i * 4];
        let y = base[i * 4 + 1];
        let z = base[i * 4 + 2];
        if (c.pull !== undefined) {
          const k = Math.min(1, c.pull * c.pull);
          x += (p.x - x) * k;
          y += (p.y + 1 - y) * k;
          z += (p.z - z) * k;
        }
        dummy.position.set(x, y + Math.sin(t * 3 + i * 0.6) * 0.08, z);
        dummy.rotation.set(Math.PI / 2, 0, t * 3.2 + i * 0.35 + base[i * 4 + 3]);
        dummy.scale.setScalar(1);
      }
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });

  if (count === 0) return null;
  return <instancedMesh key={version} ref={ref} args={[GEO.coin, coinMat(), count]} castShadow={false} frustumCulled={false} />;
}
