import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { useGame } from '../game/core/GameState';
import { GameLoop } from '../game/core/GameLoop';
import { World } from '../game/world/World';
import { EnvironmentManager } from '../game/world/EnvironmentManager';
import { Player } from '../game/player/Player';
import { Pursuer } from '../game/enemies/Pursuer';
import { FollowCamera } from '../game/camera/FollowCamera';
import { Particles } from '../game/effects/Particles';
import { Rain } from '../game/effects/Rain';
import { PostFX } from '../game/effects/PostFX';

/** The 3D scene. Quality setting controls pixel ratio, shadows and the post-processing (antialiasing, AO). */
export function GameCanvas() {
  const quality = useGame((s) => s.save.settings.quality);
  const setWebglError = useGame((s) => s.setWebglError);
  // nothing moves while paused, and the characters screen has its own 3D viewer: stop drawing
  // the city behind them to save battery (the last frame stays on screen)
  const frozen = useGame((s) => s.screen === 'paused' || s.modal === 'characters');
  const dpr: [number, number] = quality === 'low' ? [0.6, 0.9] : quality === 'medium' ? [0.9, 1.4] : [1, 1.5];

  return (
    <Canvas
      key={quality}
      className="game-canvas"
      frameloop={frozen ? 'demand' : 'always'}
      dpr={dpr}
      shadows={quality !== 'low' ? { type: THREE.PCFSoftShadowMap } : false}
      gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
      camera={{ fov: 62, near: 0.1, far: 1100, position: [0, 4, 8] }}
      onCreated={({ gl, scene }) => {
        if (import.meta.env.DEV) Object.assign(window, { __scene: scene });
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
        const canvas = gl.domElement;
        canvas.addEventListener('webglcontextlost', (e) => {
          e.preventDefault();
          // changing the quality throws the old canvas away on purpose
          if (!canvas.isConnected) return;
          setWebglError('Se perdió el contexto gráfico (WebGL). Recargue la página o baje la calidad gráfica.');
          useGame.getState().pause();
        });
        canvas.addEventListener('webglcontextrestored', () => setWebglError(null));
      }}
    >
      <GameLoop />
      <EnvironmentManager />
      <World />
      <Player />
      <Pursuer />
      <Particles />
      {quality !== 'low' ? <Rain drops={quality === 'high' ? 2600 : 1400} /> : <Rain drops={600} />}
      <FollowCamera />
      <PostFX quality={quality} />
    </Canvas>
  );
}
