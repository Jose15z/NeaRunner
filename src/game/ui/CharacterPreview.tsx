import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { createHuman } from '../characters/human';
import { Animator } from '../player/PlayerAnimation';
import type { CharacterLook } from '../data/characters';
import { EnvironmentReflections } from '../world/EnvironmentReflections';
import { useGame } from '../core/GameState';

/** The character on a turntable, breathing and glancing around while it waits. */
function Figure({ id, look, swagger }: { id: string; look: CharacterLook; swagger: number }) {
  const human = useMemo(() => createHuman(id, look), [id, look]);
  const animator = useMemo(() => new Animator(), []);
  useEffect(() => {
    human.root.rotation.y = Math.PI; // models face -Z; turn it towards the camera
  }, [human]);
  useFrame((_, dt) => {
    animator.update(human, { action: 'idle', speed: 0, lean: 0, vy: 0, airTime: 0, turn: 0, swagger, talking: false }, dt);
  });
  return <primitive object={human.root} />;
}

/**
 * Small 3D viewer for the characters screen: drag to turn the character, pinch or scroll
 * to zoom; it slowly spins on its own until touched.
 */
export function CharacterPreview({ id, swagger = 1, look, title, subtitle, perk, locked }: { id: string; swagger?: number; look: CharacterLook; title: string; subtitle?: string; perk?: string; locked?: boolean }) {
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
        camera={{ position: [0, 1.05, 4.1], fov: 30 }}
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
        <Figure id={id} look={look} swagger={swagger} />
        <ContactShadows position={[0, 0.001, 0]} opacity={0.55} scale={3} blur={2.2} far={1.5} />
        <OrbitControls
          ref={controls}
          enablePan={false}
          target={[0, 0.88, 0]}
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
