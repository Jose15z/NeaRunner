import { Suspense, lazy, useEffect, useState } from 'react';
import { useGame } from '../game/core/GameState';
import { useInput } from '../hooks/useInput';
import { useGamepad } from '../hooks/useGamepad';
import { AudioManager } from '../game/audio/AudioManager';
import { MainMenu } from '../game/ui/MainMenu';
import { GameHUD } from '../game/ui/GameHUD';
import { PauseMenu, ControlsHelp } from '../game/ui/PauseMenu';
import { GameOver } from '../game/ui/GameOver';
import { Settings } from '../game/ui/Settings';
import { CharacterSelection } from '../game/ui/CharacterSelection';
import { Shop } from '../game/ui/Shop';
import { Missions } from '../game/ui/Missions';
import { Modal } from '../components/Modal';
import { FpsMeter } from '../components/FpsMeter';
import { LoadingScreen, WebGLError } from '../components/LoadingScreen';

const GameCanvas = lazy(() => import('./GameCanvas').then((m) => ({ default: m.GameCanvas })));

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

export function App() {
  useInput();
  useGamepad();
  const screen = useGame((s) => s.screen);
  const modal = useGame((s) => s.modal);
  const openModal = useGame((s) => s.openModal);
  const settings = useGame((s) => s.save.settings);
  const webglError = useGame((s) => s.webglError);
  const toast = useGame((s) => s.toast);
  const [webgl] = useState(hasWebGL);
  const [hideRotate, setHideRotate] = useState(false);

  useEffect(() => {
    const m = settings.muted ? 0 : 1;
    AudioManager.setVolumes(settings.musicVolume * m, settings.sfxVolume * m, settings.voices && !settings.muted);
  }, [settings.musicVolume, settings.sfxVolume, settings.voices, settings.muted]);

  useEffect(() => {
    const onVis = () => (document.hidden ? AudioManager.suspend() : AudioManager.resume());
    document.addEventListener('visibilitychange', onVis);
    // any first interaction unlocks audio (autoplay policies)
    const unlock = () => AudioManager.init();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    const base = 'NEA RUNNER — La cuota pendiente';
    document.title = screen === 'paused' ? `⏸ Pausa · ${base}` : screen === 'gameover' ? `¡Lo cogieron! · ${base}` : base;
  }, [screen]);

  if (!webgl) return <WebGLError message="Su navegador no soporta WebGL. Pruebe con Chrome, Edge, Firefox o Safari actualizados." />;

  const close = () => openModal(null);
  return (
    <div className={`app screen-${screen}`}>
      <Suspense fallback={<LoadingScreen />}>
        <GameCanvas />
      </Suspense>
      <div className="vignette" />
      {screen === 'menu' && <MainMenu />}
      {(screen === 'playing' || screen === 'paused') && <GameHUD />}
      {screen === 'paused' && <PauseMenu />}
      {screen === 'gameover' && <GameOver />}
      {modal === 'settings' && (
        <Modal title="Ajustes" onClose={close}>
          <Settings />
        </Modal>
      )}
      {modal === 'characters' && (
        <Modal title="Personajes" onClose={close} wide>
          <CharacterSelection />
        </Modal>
      )}
      {modal === 'shop' && (
        <Modal title="Tienda" onClose={close} wide>
          <Shop />
        </Modal>
      )}
      {modal === 'missions' && (
        <Modal title="Misiones" onClose={close}>
          <Missions />
        </Modal>
      )}
      {modal === 'controls' && (
        <Modal title="Controles" onClose={close}>
          <ControlsHelp />
        </Modal>
      )}
      {toast && screen !== 'playing' && screen !== 'paused' && (
        <div className="toast toast-menu" key={toast} role="status">
          {toast}
        </div>
      )}
      {!hideRotate && (
        <div className="rotate-hint" data-ui>
          📱↻ Gire el celular para jugar más cómodo
          <button type="button" className="rotate-close" aria-label="Ocultar aviso" onClick={() => setHideRotate(true)}>
            ✕
          </button>
        </div>
      )}
      {settings.showFps && <FpsMeter />}
      {webglError && <WebGLError message={webglError} />}
    </div>
  );
}
