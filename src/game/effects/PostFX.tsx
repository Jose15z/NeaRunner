import { EffectComposer, N8AO, SMAA, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';

type Quality = 'low' | 'medium' | 'high';

/**
 * Post-processing per quality level. The composer renders into its own buffers, so the
 * ACES tone mapping the renderer normally does has to run here as the last effect.
 *  - high: MSAA 4x + soft ambient occlusion (contact shadows in creases, under the moto,
 *    between arms and torso) so the models read as solid rounded volumes.
 *  - medium: SMAA, a cheap edge smoother.
 *  - low: nothing (the canvas renders straight to screen).
 */
export function PostFX({ quality }: { quality: Quality }) {
  if (quality === 'low') return null;
  if (quality === 'high') {
    return (
      <EffectComposer multisampling={4} enableNormalPass={false}>
        <N8AO halfRes quality="performance" aoRadius={1.1} distanceFalloff={0.6} intensity={2} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    );
  }
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <SMAA />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}
