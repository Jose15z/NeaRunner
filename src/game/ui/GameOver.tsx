import { clock, num } from '../../utils/format';
import { useGame } from '../core/GameState';
import { Button } from '../../components/Button';

const NEA_EXCUSES = [
  'El Nea: "¡Pero es que no me han pagado la quincena!"',
  'El Nea: "Mor, yo se la consigno mañana, se lo juro por mi cucha."',
  'El Nea: "¿Y si le pago en empanadas?"',
  'El Nea: "Es que el Metro venía lleno…"',
];

const COLORS = ['#ffd23f', '#ff2e88', '#25d9e8', '#16c060', '#ffffff'];
const CONFETTI = Array.from({ length: 36 }, (_, i) => ({
  x: (i * 37) % 100,
  color: COLORS[i % COLORS.length],
  delay: ((i * 13) % 10) / 10,
  dur: 2.2 + ((i * 7) % 10) / 8,
}));

async function share(score: number, distance: number, showToast: (t: string) => void) {
  const text = `Le saqué ${num(score)} puntos y ${num(distance)} m a La Cobradora en NEA RUNNER. ¿Usted cuánto aguanta?`;
  const url = 'https://nea-runner.vercel.app/';
  try {
    if (navigator.share) {
      await navigator.share({ title: 'NEA RUNNER', text, url });
      return;
    }
    await navigator.clipboard.writeText(`${text} ${url}`);
    showToast('📋 Copiado: péguelo donde quiera');
  } catch {
    /* the player closed the share sheet */
  }
}

export function GameOver() {
  const result = useGame((s) => s.result);
  const save = useGame((s) => s.save);
  const restart = useGame((s) => s.restart);
  const goMenu = useGame((s) => s.goMenu);
  const showToast = useGame((s) => s.showToast);
  if (!result) return null;
  const s = result.stats;
  const excuse = NEA_EXCUSES[(s.coins + Math.floor(s.distance)) % NEA_EXCUSES.length];
  return (
    <div className="overlay overlay-gameover" data-ui>
      {result.newBest && (
        <div className="confetti" aria-hidden>
          {CONFETTI.map((c, i) => (
            <i key={i} style={{ left: `${c.x}%`, background: c.color, animationDelay: `${c.delay}s`, animationDuration: `${c.dur}s` }} />
          ))}
        </div>
      )}
      <div className="panel panel-gameover">
        <div className="caught-stamp">¡LO COGIERON!</div>
        <p className="caught-quote">La Cobradora: "{result.quote}"</p>
        <p className="caught-excuse">{excuse}</p>
        {result.newBest ? (
          <div className="new-best">🏆 ¡NUEVO RÉCORD!</div>
        ) : (
          save.bestScore > s.score && <div className="near-best">Le faltaron {num(save.bestScore - s.score)} puntos para el récord</div>
        )}
        <div className="stats-grid">
          <div>
            <small>Puntaje</small>
            <strong>{num(s.score)}</strong>
          </div>
          <div>
            <small>Distancia</small>
            <strong>{num(s.distance)} m</strong>
          </div>
          <div>
            <small>Monedas</small>
            <strong>🪙 {s.coins}</strong>
          </div>
          <div>
            <small>Récord</small>
            <strong>{num(save.bestScore)}</strong>
          </div>
          <div>
            <small>Esquivados</small>
            <strong>{s.dodged}</strong>
          </div>
          <div>
            <small>Desvíos</small>
            <strong>{s.turns}</strong>
          </div>
          <div>
            <small>Tiempo</small>
            <strong>{clock(s.time)}</strong>
          </div>
          <div>
            <small>Saltos</small>
            <strong>{num(s.jumps)}</strong>
          </div>
          <div>
            <small>Zonas</small>
            <strong>{s.zonesVisited}/6</strong>
          </div>
        </div>
        {result.missions.completed.length > 0 && (
          <div className="missions-done">
            {result.missions.completed.map((m) => (
              <div key={m.id}>
                ✅ {m.text} <span>+{m.reward} 🪙</span>
              </div>
            ))}
            {result.missions.levelUp && <div className="level-up">⬆ ¡Multiplicador permanente ×{save.multiplierLevel}!</div>}
          </div>
        )}
        <div className="wallet">
          Ahora tiene <strong>🪙 {num(save.coins)}</strong>
          {result.missions.rewards > 0 && <span> (incluye +{num(result.missions.rewards)} de misiones)</span>}
        </div>
        <div className="panel-actions">
          <Button variant="primary" onClick={restart}>
            VOLVER A INTENTAR
          </Button>
          <Button onClick={() => share(s.score, s.distance, showToast)}>📣 COMPARTIR</Button>
          <Button variant="ghost" onClick={goMenu}>
            MENÚ PRINCIPAL
          </Button>
        </div>
        <p className="key-hint">Enter o Espacio para volver a correr</p>
      </div>
    </div>
  );
}
