import { useGame } from '../core/GameState';
import { activeMissions } from '../systems/MissionSystem';
import type { SaveData } from '../systems/SaveSystem';
import { clock, meters, num } from '../../utils/format';

export function Missions() {
  const save = useGame((s) => s.save);
  return <MissionList save={save} />;
}

function MissionList({ save }: { save: SaveData }) {
  const ms = activeMissions(save);
  const done = ms.filter((m) => m.done).length;
  return (
    <div className="missions">
      <div className="mission-set" aria-label={`${done} de 3 misiones completas`}>
        {ms.map((m) => (
          <span key={m.def.id} className={m.done ? 'on' : ''} />
        ))}
        <strong>
          {done}/3 → ×{Math.min(30, save.multiplierLevel + 1)}
        </strong>
      </div>
      <p>
        Complete las tres para subir el multiplicador permanente (ahora <strong>×{save.multiplierLevel}</strong>).
      </p>
      {ms.map((m) => (
        <div key={m.def.id} className={`mission ${m.done ? 'done' : ''}`}>
          <div className="mission-text">
            {m.done ? '✅' : '🎯'} {m.def.text}
            <small>
              <span className={`scope scope-${m.def.scope}`}>{m.def.scope === 'run' ? 'una partida' : 'acumulado'}</span> +{m.def.reward} 🪙
            </small>
          </div>
          <div className="mission-bar">
            <div style={{ width: `${Math.min(100, (m.progress / m.def.target) * 100)}%` }} />
          </div>
          <small className="mission-prog">
            {num(Math.min(m.progress, m.def.target))} / {num(m.def.target)}
          </small>
        </div>
      ))}
      <div className="stats-mini">
        <div>
          <small>Partidas</small>
          <strong>{num(save.runs)}</strong>
        </div>
        <div>
          <small>Mejor distancia</small>
          <strong>{meters(save.bestDistance)}</strong>
        </div>
        <div>
          <small>Distancia total</small>
          <strong>{meters(save.totalDistance)}</strong>
        </div>
        <div>
          <small>Tiempo corriendo</small>
          <strong>{clock(save.playTime)}</strong>
        </div>
        <div>
          <small>Monedas totales</small>
          <strong>🪙 {num(save.totalCoins)}</strong>
        </div>
        <div>
          <small>Récord</small>
          <strong>{num(save.bestScore)}</strong>
        </div>
      </div>
    </div>
  );
}
