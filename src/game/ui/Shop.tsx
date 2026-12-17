import { clock, meters, num } from '../../utils/format';
import { UPGRADE_MAX, upgradePrice, useGame } from '../core/GameState';
import { MOTO_SKINS } from '../data/characters';
import { POWERUPS } from '../data/powerups';
import { Button } from '../../components/Button';
import type { TimedPower } from '../powerups/PowerUpManager';
import { activeMissions } from '../systems/MissionSystem';
import type { SaveData } from '../systems/SaveSystem';

const UPGRADABLE: TimedPower[] = ['metrocable', 'moto', 'tarjeta', 'tintico'];

export function Shop() {
  const save = useGame((s) => s.save);
  const buyUpgrade = useGame((s) => s.buyUpgrade);
  const buyMoto = useGame((s) => s.buyMoto);
  const selectMoto = useGame((s) => s.selectMoto);
  return (
    <div className="shop">
      <div className="shop-coins">🪙 {num(save.coins)}</div>
      <h3>Mejoras de poderes</h3>
      <div className="card-list">
        {UPGRADABLE.map((p) => {
          const def = POWERUPS[p];
          const lvl = save.upgrades[p] ?? 0;
          const price = upgradePrice(lvl);
          return (
            <div key={p} className="card">
              <div className="card-icon" style={{ background: def.color }}>
                {def.icon}
              </div>
              <div className="card-main">
                <strong>{def.name}</strong>
                <em>{def.description}</em>
                <div className="levels">
                  {Array.from({ length: UPGRADE_MAX }, (_, i) => (
                    <span key={i} className={i < lvl ? 'on' : ''} />
                  ))}
                </div>
              </div>
              <div className="card-act">
                {lvl >= UPGRADE_MAX ? (
                  <span className="maxed">MÁX</span>
                ) : (
                  <Button variant="primary" disabled={save.coins < price} onClick={() => buyUpgrade(p)}>
                    🪙 {num(price)}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <h3>Motos DT</h3>
      <div className="card-list">
        {MOTO_SKINS.map((m) => {
          const owned = save.unlockedMotos.includes(m.id);
          const selected = save.selectedMoto === m.id;
          return (
            <div key={m.id} className={`card ${selected ? 'card-selected' : ''}`}>
              <div className="card-icon" style={{ background: `linear-gradient(135deg, ${m.color} 50%, ${m.decalColor ?? m.accent} 50%, ${m.decalColor ?? m.accent} 66%, ${m.accent} 66%)` }}>
                🏍️
              </div>
              <div className="card-main">
                <strong>{m.name}</strong>
              </div>
              <div className="card-act">
                {owned ? (
                  <Button variant={selected ? 'primary' : 'secondary'} disabled={selected} onClick={() => selectMoto(m.id)}>
                    {selected ? 'Equipada' : 'Equipar'}
                  </Button>
                ) : (
                  <Button variant="primary" disabled={save.coins < m.price} onClick={() => buyMoto(m.id)}>
                    🪙 {num(m.price)}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <h3>Poderes del juego</h3>
      <div className="power-legend">
        {Object.values(POWERUPS).map((p) => (
          <div key={p.id}>
            <span style={{ background: p.color }}>{p.icon}</span>
            <div>
              <strong>{p.name}</strong>
              <small>{p.description}</small>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Missions() {
  const save = useGame((s) => s.save);
  return <MissionList save={save} />;
}


function MissionList({ save }: { save: SaveData }) {
  const ms = activeMissions(save);
  return (
    <div className="missions">
      <p>
        Complete las tres para subir el multiplicador permanente (ahora <strong>×{save.multiplierLevel}</strong>).
      </p>
      {ms.map((m) => (
        <div key={m.def.id} className={`mission ${m.done ? 'done' : ''}`}>
          <div className="mission-text">
            {m.done ? '✅' : '🎯'} {m.def.text}
            <small>{m.def.scope === 'run' ? 'en una sola partida' : 'acumulado'} · +{m.def.reward} 🪙</small>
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
