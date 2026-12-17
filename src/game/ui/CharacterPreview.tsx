import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { buildHumanoid } from '../characters/buildHumanoid';
import type { CharacterLook } from '../data/characters';
import { EnvironmentReflections } from '../world/EnvironmentReflections';
import { useGame } from '../core/GameState';

/** The character on a turntable, breathing and glancing around while it waits. */
function Figure({ look }: { look: CharacterLook }) {
  const rig = useMemo(() => buildHumanoid(look), [look]);
  const t0 = useRef(Math.random() * 10);
  useEffect(() => {
    rig.root.rotation.y = Math.PI; // the rig faces -Z; turn it towards the camera
  }, [rig]);
  useFrame((_, dt) => {
    const t = (t0.current += dt);
    const breath = Math.sin(t * 1.8);
    rig.body.position.y = breath * 0.006;
    rig.torso.rotation.x = -0.02 + breath * 0.012;
    rig.head.rotation.y = Math.sin(t * 0.55) * 0.35;
    rig.head.rotation.x = Math.sin(t * 0.8) * 0.04;
    rig.shoulderL.rotation.z = -0.07 - breath * 0.015;
    rig.shoulderR.rotation.z = 0.07 + breath * 0.015;
    rig.elbowL.rotation.x = -0.12;
    rig.elbowR.rotation.x = -0.12;
    rig.hips.rotation.y = Math.sin(t * 0.45) * 0.04;
    // an occasional eyebrow raise
    const raise = Math.max(0, Math.sin(t * 0.9) - 0.92) * 0.25;
    for (const brow of [rig.browL, rig.browR]) {
      brow.userData.baseY ??= brow.position.y;
      brow.position.y = (brow.userData.baseY as number) + raise;
    }
  });
  return <primitive object={rig.root} />;
}

/**
 * Small 3D viewer for the characters screen: drag to turn the character, pinch or scroll
 * to zoom; it slowly spins on its own until touched.
 */
export function CharacterPreview({ look, title, subtitle, perk, locked }: { look: CharacterLook; title: string; subtitle?: string; perk?: string; locked?: boolean }) {
  // stop spinning while the player turns it by hand; pick it up again after a while
  const [spin, setSpin] = useState(true);
  const quality = useGame((s) => s.save.settings.quality);
  const idle = useRef<number | undefined>(undefined);
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  useEffect(() => () => window.clearTimeout(idle.current), []);
  return (
    <div className="preview3d" onDoubleClick={() => controls.current?.reset()} title="Doble clic para centrar">
      <Canvas
        dpr={quality === 'low' ? 1 : quality === 'medium' ? [1, 1.5] : [1, 1.75]}
        shadows={quality !== 'low'}
        camera={{ position: [0, 1.15, 4.6], fov: 30 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.05;
        }}
      >
        <EnvironmentReflections intensity={0.9} />
        <hemisphereLight args={['#fff4e0', '#6b5a45', 0.6]} />
        <directionalLight position={[2.5, 4, 3]} intensity={2.4} castShadow shadow-mapSize={[1024, 1024]} />
        <directionalLight position={[-3, 2, -2]} intensity={0.8} color="#bcd2ff" />
        <Figure look={look} />
        <ContactShadows position={[0, 0.001, 0]} opacity={0.55} scale={3} blur={2.2} far={1.5} />
        <OrbitControls
          ref={controls}
          enablePan={false}
          target={[0, 0.92, 0]}
          minDistance={1.4}
          maxDistance={5.5}
          minPolarAngle={0.6}
          maxPolarAngle={1.75}
          autoRotate={spin}
          autoRotateSpeed={1.4}
          onStart={() => {
            window.clearTimeout(idle.current);
            setSpin(false);
          }}
          onEnd={() => {
            idle.current = window.setTimeout(() => setSpin(true), 4000);
          }}
        />
      </Canvas>
      <div className="preview3d-label">
        <strong>{title}</strong>
        {subtitle && <span>{subtitle}</span>}
        {perk && <em>⭐ {perk}</em>}
      </div>
      <div className="preview3d-hint">Arrastre para girar</div>
      {locked && <div className="preview3d-lock">🔒 Sin comprar</div>}
    </div>
  );
}
