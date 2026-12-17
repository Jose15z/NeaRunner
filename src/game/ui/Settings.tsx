import { useEffect, useState } from 'react';
import { useGame } from '../core/GameState';
import type { Quality } from '../systems/SaveSystem';

export function Settings() {
  const settings = useGame((s) => s.save.settings);
  const update = useGame((s) => s.updateSettings);
  const resetProgress = useGame((s) => s.resetProgress);
  const showToast = useGame((s) => s.showToast);
  const [confirmReset, setConfirmReset] = useState(false);
  const [full, setFull] = useState(() => typeof document !== 'undefined' && !!document.fullscreenElement);
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  return (
    <div className="settings">
      <label>
        <span>
          Música <output>{Math.round(settings.musicVolume * 100)}%</output>
        </span>
        <input type="range" min={0} max={1} step={0.05} value={settings.musicVolume} onChange={(e) => update({ musicVolume: +e.target.value })} />
      </label>
      <label>
        <span>
          Efectos <output>{Math.round(settings.sfxVolume * 100)}%</output>
        </span>
        <input type="range" min={0} max={1} step={0.05} value={settings.sfxVolume} onChange={(e) => update({ sfxVolume: +e.target.value })} />
      </label>
      <label className="row">
        <span>Silenciar todo (tecla M)</span>
        <input type="checkbox" checked={settings.muted} onChange={(e) => update({ muted: e.target.checked })} />
      </label>
      <label className="row">
        <span>Voces habladas (síntesis de voz)</span>
        <input type="checkbox" checked={settings.voices} onChange={(e) => update({ voices: e.target.checked })} />
      </label>
      <label className="row">
        <span>Vibración de cámara</span>
        <input type="checkbox" checked={settings.shake} onChange={(e) => update({ shake: e.target.checked })} />
      </label>
      {typeof navigator !== 'undefined' && 'vibrate' in navigator && (
        <label className="row">
          <span>Vibración del celular</span>
          <input type="checkbox" checked={settings.haptics} onChange={(e) => update({ haptics: e.target.checked })} />
        </label>
      )}
      <label className="row">
        <span>Mostrar FPS</span>
        <input type="checkbox" checked={settings.showFps} onChange={(e) => update({ showFps: e.target.checked })} />
      </label>
      <div className="quality">
        <span>Calidad gráfica</span>
        <div className="seg-control">
          {(['low', 'medium', 'high'] as Quality[]).map((q) => (
            <button data-ui key={q} className={settings.quality === q ? 'active' : ''} onClick={() => update({ quality: q })}>
              {q === 'low' ? 'Baja' : q === 'medium' ? 'Media' : 'Alta'}
            </button>
          ))}
        </div>
      </div>
      {document.fullscreenEnabled && (
        <button
          type="button"
          data-ui
          className="btn btn-ghost fullscreen"
          onClick={() => {
            if (document.fullscreenElement) document.exitFullscreen();
            else document.documentElement.requestFullscreen?.().catch(() => undefined);
          }}
        >
          ⛶ {full ? 'Salir de pantalla completa' : 'Pantalla completa'}
        </button>
      )}
      <div className="danger-zone">
        {confirmReset ? (
          <>
            <p>¿Seguro? Se pierden monedas, personajes, récords y misiones. No se puede deshacer.</p>
            <div className="danger-actions">
              <button
                type="button"
                data-ui
                className="btn btn-danger"
                onClick={() => {
                  resetProgress();
                  setConfirmReset(false);
                  showToast('Progreso borrado. ¡A empezar de cero!');
                }}
              >
                Sí, borrar todo
              </button>
              <button type="button" data-ui className="btn btn-secondary" onClick={() => setConfirmReset(false)}>
                Cancelar
              </button>
            </div>
          </>
        ) : (
          <button type="button" data-ui className="btn btn-ghost reset-btn" onClick={() => setConfirmReset(true)}>
            🗑 Borrar progreso
          </button>
        )}
      </div>
    </div>
  );
}
