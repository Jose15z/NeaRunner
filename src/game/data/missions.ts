import type { RunStats } from '../systems/ScoreSystem';

export interface MissionDef {
  id: string;
  text: string;
  /** 'run' missions must be done in a single run; 'total' accumulate across runs */
  scope: 'run' | 'total';
  target: number;
  metric: (s: RunStats) => number;
  reward: number;
}

/** Missions are served in this order, three at a time. Completing all three raises the multiplier. */
export const MISSIONS: MissionDef[] = [
  { id: 'coins100', text: 'Recoja 100 monedas en total', scope: 'total', target: 100, metric: (s) => s.coins, reward: 150 },
  { id: 'run500', text: 'Corra 500 metros en una partida', scope: 'run', target: 500, metric: (s) => s.distance, reward: 150 },
  { id: 'jump15', text: 'Salte 15 veces en una partida', scope: 'run', target: 15, metric: (s) => s.jumps, reward: 120 },
  { id: 'run1000', text: 'Recorra 1.000 metros en una partida', scope: 'run', target: 1000, metric: (s) => s.distance, reward: 250 },
  { id: 'turns5', text: 'Tome 5 desvíos en una partida', scope: 'run', target: 5, metric: (s) => s.turns, reward: 200 },
  { id: 'cable3', text: 'Use el Metrocable 3 veces', scope: 'total', target: 3, metric: (s) => s.cableUses, reward: 300 },
  { id: 'bus20', text: 'Esquive 20 buses', scope: 'total', target: 20, metric: (s) => s.busesDodged, reward: 300 },
  { id: 'nomoto1500', text: 'Haga 1.500 m sin usar la DT', scope: 'run', target: 1500, metric: (s) => (s.motoUses === 0 ? s.distance : 0), reward: 400 },
  { id: 'pick50', text: 'Recoja 50 objetos en una partida (monedas + poderes)', scope: 'run', target: 50, metric: (s) => s.coins + s.pickups, reward: 200 },
  { id: 'slide30', text: 'Deslícese 30 veces en total', scope: 'total', target: 30, metric: (s) => s.slides, reward: 200 },
  { id: 'empanada3', text: 'Cómase 3 empanadas salvadoras', scope: 'total', target: 3, metric: (s) => s.empanadasEaten, reward: 300 },
  { id: 'zones3', text: 'Visite 3 zonas de Medellín en una partida', scope: 'run', target: 3, metric: (s) => s.zonesVisited, reward: 500 },
  { id: 'pitazo3', text: 'Pite 3 veces con la buseta', scope: 'total', target: 3, metric: (s) => s.pitazos, reward: 250 },
  { id: 'score50k', text: 'Haga 50.000 puntos en una partida', scope: 'run', target: 50000, metric: (s) => s.score, reward: 600 },
  { id: 'dodge200', text: 'Esquive 200 obstáculos en total', scope: 'total', target: 200, metric: (s) => s.dodged, reward: 500 },
  { id: 'run3000', text: 'Recorra 3.000 metros en una partida', scope: 'run', target: 3000, metric: (s) => s.distance, reward: 900 },
  { id: 'coins500', text: 'Recoja 500 monedas en una partida', scope: 'run', target: 500, metric: (s) => s.coins, reward: 900 },
  { id: 'zones6', text: 'Recorra 6 zonas en una partida', scope: 'run', target: 6, metric: (s) => s.zonesVisited, reward: 1500 },
  { id: 'abono3', text: 'Haga 3 abonos a la cuota', scope: 'total', target: 3, metric: (s) => s.payments, reward: 400 },
  { id: 'roofs10', text: 'Caiga 10 veces en el techo de una buseta, chiva o tren', scope: 'total', target: 10, metric: (s) => s.roofs, reward: 500 },
  { id: 'rain500', text: 'Corra 500 m bajo el aguacero', scope: 'run', target: 500, metric: (s) => s.rainMetres, reward: 600 },
  { id: 'clean1000', text: 'Haga 1.000 m sin un solo choque', scope: 'run', target: 1000, metric: (s) => (s.hits === 0 ? s.distance : 0), reward: 700 },
  { id: 'turns15', text: 'Tome 15 desvíos en una partida', scope: 'run', target: 15, metric: (s) => s.turns, reward: 900 },
  { id: 'zones8', text: 'Dele la vuelta completa a Medellín: 8 zonas en una partida', scope: 'run', target: 8, metric: (s) => s.zonesVisited, reward: 2500 },
];
