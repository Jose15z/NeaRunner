import { useGame } from '../core/GameState';
import { Button } from '../../components/Button';
import { meters, num } from '../../utils/format';

export function PauseMenu() {
  const resume = useGame((s) => s.resume);
  const restart = useGame((s) => s.restart);
  const goMenu = useGame((s) => s.goMenu);
  const openModal = useGame((s) => s.openModal);
  const hud = useGame((s) => s.hud);
  const muted = useGame((s) => s.save.settings.muted);
  const updateSettings = useGame((s) => s.updateSettings);
  return (
    <div className="overlay" data-ui>
      <div className="panel">
        <h1 className="panel-title">PAUSA</h1>
        <p className="panel-sub">La Cobradora también se tomó un tintico…</p>
        <div className="pause-stats">
          <span>⭐ {num(hud.score)}</span>
          <span>📍 {meters(hud.distance)}</span>
          <span>🪙 {num(hud.coins)}</span>
        </div>
        <div className="panel-actions">
          <Button variant="primary" onClick={resume}>
            Continuar
          </Button>
          <Button onClick={restart}>Reiniciar</Button>
          <Button onClick={() => openModal('controls')}>Controles</Button>
          <Button onClick={() => openModal('settings')}>Ajustes</Button>
          <Button onClick={() => updateSettings({ muted: !muted })}>{muted ? '🔊 Activar sonido' : '🔇 Silenciar'}</Button>
          <Button variant="ghost" onClick={goMenu}>
            Menú principal
          </Button>
        </div>
      </div>
    </div>
  );
}

export function ControlsHelp() {
  return (
    <div className="controls-help">
      <table>
        <thead>
          <tr>
            <th>Acción</th>
            <th>Teclado</th>
            <th>Celular</th>
            <th>Control</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Cambiar carril</td>
            <td>
              <kbd>A</kbd>/<kbd>←</kbd> · <kbd>D</kbd>/<kbd>→</kbd>
            </td>
            <td>Deslizar ← →</td>
            <td>Cruceta / palanca ← →</td>
          </tr>
          <tr>
            <td>Escoger ruta (cruces)</td>
            <td>
              <kbd>←</kbd> <kbd>→</kbd> durante «¡ESCOJA RUTA!»
            </td>
            <td>Deslizar ← →</td>
            <td>Cruceta / palanca ← →</td>
          </tr>
          <tr>
            <td>Saltar</td>
            <td>
              <kbd>W</kbd>/<kbd>↑</kbd>/<kbd>Espacio</kbd>
            </td>
            <td>Deslizar ↑</td>
            <td>Ⓐ / cruceta ↑</td>
          </tr>
          <tr>
            <td>Deslizarse (en el aire: caída rápida)</td>
            <td>
              <kbd>S</kbd>/<kbd>↓</kbd>
            </td>
            <td>Deslizar ↓</td>
            <td>Ⓑ / cruceta ↓</td>
          </tr>
          <tr>
            <td>Pitazo de buseta</td>
            <td>
              <kbd>E</kbd>
            </td>
            <td>Doble toque</td>
            <td>Ⓧ</td>
          </tr>
          <tr>
            <td>Pausa</td>
            <td>
              <kbd>ESC</kbd>
            </td>
            <td>Tocar con dos dedos</td>
            <td>Start</td>
          </tr>
          <tr>
            <td>Silenciar</td>
            <td>
              <kbd>M</kbd>
            </td>
            <td>Pausa → 🔇</td>
            <td>—</td>
          </tr>
        </tbody>
      </table>
      <ul className="tips">
        <li>Cada choque acerca a La Cobradora. Dos choques seguidos… y lo coge.</li>
        <li>Si corre limpio, ella se va quedando atrás y el multiplicador sube.</li>
        <li>En los cruces en T hay que voltear: el muro no perdona.</li>
        <li>Súbase a las busetas y trenes por las rampas amarillas.</li>
      </ul>
    </div>
  );
}
