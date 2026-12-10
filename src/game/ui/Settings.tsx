import { useGame } from '../core/GameState';
import type { Quality } from '../systems/SaveSystem';

export function Settings() {
  const settings = useGame((s) => s.save.settings);
  const update = useGame((s) => s.updateSettings);
  return (
    <div className="settings">
      <label>
        <span>Música</span>
        <input type="range" min={0} max={1} step={0.05} value={settings.musicVolume} onChange={(e) => update({ musicVolume: +e.target.value })} />
      </label>
      <label>
        <span>Efectos</span>
        <input type="range" min={0} max={1} step={0.05} value={settings.sfxVolume} onChange={(e) => update({ sfxVolume: +e.target.value })} />
      </label>
      <label className="row">
        <span>Voces habladas (síntesis de voz)</span>
        <input type="checkbox" checked={settings.voices} onChange={(e) => update({ voices: e.target.checked })} />
      </label>
      <label className="row">
        <span>Vibración de cámara</span>
        <input type="checkbox" checked={settings.shake} onChange={(e) => update({ shake: e.target.checked })} />
      </label>
      <label className="row">
        <span>Botones táctiles en pantalla</span>
        <input type="checkbox" checked={settings.showTouchButtons} onChange={(e) => update({ showTouchButtons: e.target.checked })} />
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
      <button
        data-ui
        className="btn btn-ghost fullscreen"
        onClick={() => {
          if (document.fullscreenElement) document.exitFullscreen();
          else document.documentElement.requestFullscreen?.().catch(() => undefined);
        }}
      >
        ⛶ Pantalla completa
      </button>
    </div>
  );
}
