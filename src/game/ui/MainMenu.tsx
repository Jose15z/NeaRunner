import { num } from '../../utils/format';
import { useGame } from '../core/GameState';
import { Button } from '../../components/Button';
import { AudioManager } from '../audio/AudioManager';
import { characterById } from '../data/characters';
import { activeMissions } from '../systems/MissionSystem';

const touch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

export function MainMenu() {
  const save = useGame((s) => s.save);
  const startGame = useGame((s) => s.startGame);
  const openModal = useGame((s) => s.openModal);
  const char = characterById(save.selectedCharacter);
  const missions = activeMissions(save);

  return (
    <div className="menu" data-ui>
      <div className="menu-top">
        <div className="pill" title="Monedas para gastar" aria-label={`${num(save.coins)} monedas`}>
          🪙 {num(save.coins)}
        </div>
        <div className="pill" title="Récord de puntaje" aria-label={`Récord: ${num(save.bestScore)} puntos`}>
          🏆 {num(save.bestScore)}
        </div>
        <div className="pill" title="Multiplicador permanente (suba completando misiones)" aria-label={`Multiplicador por ${save.multiplierLevel}`}>
          ✖{save.multiplierLevel}
        </div>
      </div>

      <div className="menu-title">
        <div className="logo">
          <span className="logo-nea">NEA</span>
          <span className="logo-runner">RUNNER</span>
        </div>
        <div className="logo-sub">La cuota pendiente</div>
        <div className="slogan">"Corra, nea, que llegó la cuota"</div>
      </div>

      <div className="menu-char">
        <div className="char-name">{char.name}</div>
        <div className="char-tag">{char.tagline}</div>
      </div>

      <div className="menu-actions">
        <Button
          variant="primary"
          className="btn-play"
          onClick={() => {
            AudioManager.init();
            startGame();
          }}
        >
          ¡JUGAR!
        </Button>
        <div className="menu-grid">
          <Button icon="🧍" onClick={() => openModal('characters')}>
            Personajes
          </Button>
          <Button icon="🛒" onClick={() => openModal('shop')}>
            Tienda
          </Button>
          <Button icon="🎯" onClick={() => openModal('missions')}>
            Misiones
          </Button>
          <Button icon="⚙️" onClick={() => openModal('settings')}>
            Ajustes
          </Button>
        </div>
      </div>

      <div className="menu-missions">
        {missions.map((m) => (
          <div key={m.def.id} className={`mini-mission ${m.done ? 'done' : ''}`}>
            {m.done ? '✅' : '🎯'} {m.def.text}
            {!m.done && (
              <span className="mini-bar">
                <span style={{ width: `${Math.min(100, (m.progress / m.def.target) * 100)}%` }} />
              </span>
            )}
          </div>
        ))}
      </div>
      <div className="menu-hint">
        {touch
          ? 'Deslice: ← → carril · ↑ saltar · ↓ deslizarse · doble toque: pitazo · dos dedos: pausa'
          : 'Teclado: ← → cambiar carril/ruta · ↑ saltar · ↓ deslizarse · E pitazo · ESC pausa · M silencio'}
      </div>
    </div>
  );
}
