import { num } from '../../utils/format';
import { engine, useGame } from '../core/GameState';
import { POWERUPS } from '../data/powerups';
import { ZONES } from '../data/levels';
import type { BranchDir } from '../world/TrackSegment';

const ARROW: Record<BranchDir, string> = { left: '⬅', straight: '⬆', right: '➡' };
const LABEL: Record<BranchDir, string> = { left: 'IZQUIERDA', straight: 'DERECHO', right: 'DERECHA' };

// phones play with gestures only: no pause or ability buttons over the game
const touch = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

export function GameHUD() {
  const hud = useGame((s) => s.hud);
  const pause = useGame((s) => s.pause);
  const decision = useGame((s) => s.decision);
  const bubbles = useGame((s) => s.bubbles);
  const zone = useGame((s) => s.zoneBanner);
  const toast = useGame((s) => s.toast);
  const countdown = useGame((s) => s.countdown);
  const gap = 1 - hud.danger;

  return (
    <div className="hud">
      <div className="danger-glow" style={{ opacity: Math.max(0, (hud.danger - 0.5) / 0.5) }} />
      <div className="hud-top">
        <div className="hud-left">
          <div className="hud-score">{num(hud.score)}</div>
          <div className="hud-row">
            <span className="hud-chip">📍 {num(hud.distance)} m</span>
            <span className="hud-chip mult" key={hud.multiplier}>
              ✖{hud.multiplier}
            </span>
          </div>
        </div>
        <div className="hud-right">
          <span className="hud-chip coins" key={hud.coins}>
            🪙 {hud.coins}
          </span>
          {!touch && (
            <button data-ui className="hud-pause" onClick={pause} aria-label="Pausa">
              ❚❚
            </button>
          )}
        </div>
      </div>

      {/* chase meter: how close La Cobradora is */}
      <div className={`chase ${hud.danger > 0.72 ? 'chase-danger' : ''}`}>
        <span className="chase-icon">👠</span>
        <div className="chase-track">
          <div className="chase-fill" style={{ width: `${Math.round(gap * 100)}%` }} />
          <div className="chase-runner" style={{ left: `${Math.round(gap * 100)}%` }}>
            🏃
          </div>
        </div>
        <span className="chase-label">{hud.danger > 0.72 ? '¡LO VA A COGER!' : hud.danger > 0.52 ? 'Lo alcanza…' : 'Ventaja'}</span>
      </div>

      <div className="powers">
        {hud.shield && (
          <div className="power" style={{ borderColor: POWERUPS.empanada.color }}>
            <span>{POWERUPS.empanada.icon}</span>
            <small>ESCUDO</small>
          </div>
        )}
        {hud.powers.map((p) => (
          <div key={p.type} className={`power ${p.ratio < 0.22 ? 'power-ending' : ''}`} style={{ borderColor: POWERUPS[p.type].color }}>
            <span>{POWERUPS[p.type].icon}</span>
            <div className="power-bar">
              <div style={{ width: `${Math.max(0, p.ratio) * 100}%`, background: POWERUPS[p.type].color }} />
            </div>
          </div>
        ))}
      </div>

      {decision && (
        <div className="decision">
          <div className="decision-title">¡ESCOJA RUTA!</div>
          <div className="decision-options">
            {decision.options.map((o) => (
              <div key={o} className={`decision-opt ${decision.choice === o || (!decision.choice && o === 'straight') ? 'active' : ''}`}>
                <span className="decision-arrow">{ARROW[o]}</span>
                <small>{LABEL[o]}</small>
              </div>
            ))}
          </div>
          {!decision.options.includes('straight') && !decision.choice && <div className="decision-warn">¡Voltee o se estrella!</div>}
        </div>
      )}

      {zone && (
        <div className="zone-banner" key={zone}>
          <div className="zone-name">{ZONES[zone].name}</div>
          <div className="zone-sub">{ZONES[zone].subtitle}</div>
        </div>
      )}

      <div className="bubbles">
        {bubbles.map((b) => (
          <div key={b.id} className={`bubble bubble-${b.who}`}>
            <strong>{b.who === 'cobradora' ? 'La Cobradora' : 'El Nea'}:</strong> {b.text}
          </div>
        ))}
      </div>

      {countdown > 0 && (
        <div className="countdown" key={countdown} aria-live="assertive">
          {countdown}
        </div>
      )}

      {toast && (
        <div className="toast" key={toast} role="status" aria-live="polite">
          {toast}
        </div>
      )}

      {hud.pitos > 0 && touch && (
        <div className="ability-chip" aria-label={`Pitazos: ${hud.pitos}. Doble toque para usar`}>
          {POWERUPS.pito.icon}
          <small>2 TOQUES ×{hud.pitos}</small>
        </div>
      )}

      {hud.pitos > 0 && !touch && (
        <button
          data-ui
          className="ability-btn"
          onClick={() => engine.input('ability')}
          aria-label="Usar pitazo"
        >
          {POWERUPS.pito.icon}
          <small>E · PITO ×{hud.pitos}</small>
        </button>
      )}

    </div>
  );
}
