import { num } from '../../utils/format';
import { UPGRADE_MAX, upgradePrice, useGame } from '../core/GameState';
import { CONFIG } from '../core/GameConfig';
import { MOTO_SKINS } from '../data/characters';
import { POWERUPS } from '../data/powerups';
import { Button } from '../../components/Button';
import type { TimedPower } from '../powerups/PowerUpManager';

const secs = (p: TimedPower, lvl: number) => (CONFIG.powerDuration[p] + lvl * CONFIG.powerUpgradeStep).toFixed(1).replace('.', ',');

const missing = (coins: number, price: number) => (coins < price ? `Le faltan ${num(price - coins)} monedas` : undefined);

const UPGRADABLE: TimedPower[] = ['metrocable', 'moto', 'tarjeta', 'tintico', 'tenis'];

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
                <small className="duration">
                  ⏱ {secs(p, lvl)} s{lvl < UPGRADE_MAX && <> → {secs(p, lvl + 1)} s</>}
                </small>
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
                  <Button variant="primary" disabled={save.coins < price} title={missing(save.coins, price)} onClick={() => buyUpgrade(p)}>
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
              <div
                className="card-icon"
                style={{
                  background: `linear-gradient(135deg, ${m.color} 50%, ${m.decalColor ?? m.accent} 50%, ${m.decalColor ?? m.accent} 66%, ${m.accent} 66%)`,
                }}
              >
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
                  <Button variant="primary" disabled={save.coins < m.price} title={missing(save.coins, m.price)} onClick={() => buyMoto(m.id)}>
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
