import type { PowerUpType } from '../collectibles/CollectibleManager';

export interface PowerUpDef {
  id: PowerUpType;
  name: string;
  short: string;
  description: string;
  color: string;
  icon: string;
  /** timed power-ups have a duration; others are instant or stored */
  timed: boolean;
  upgradable: boolean;
}

export const POWERUPS: Record<PowerUpType, PowerUpDef> = {
  metrocable: {
    id: 'metrocable',
    name: 'Metrocable',
    short: 'CABLE',
    description: 'Se cuelga de una cabina y vuela por encima de la ciudad recogiendo monedas.',
    color: '#ffcf33',
    icon: '🚡',
    timed: true,
    upgradable: true,
  },
  moto: {
    id: 'moto',
    name: 'Moto DT',
    short: 'DT',
    description: 'Una DT bien tanqueada: más rápido, caballitos y aguanta un choque.',
    color: '#ff4d4d',
    icon: '🏍️',
    timed: true,
    upgradable: true,
  },
  tarjeta: {
    id: 'tarjeta',
    name: 'La Tarjetica',
    short: 'IMÁN',
    description: 'Tarjeta de transporte recargada: atrae todas las monedas cercanas.',
    color: '#3fd0ff',
    icon: '💳',
    timed: true,
    upgradable: true,
  },
  empanada: {
    id: 'empanada',
    name: 'Empanada con ají',
    short: 'ESCUDO',
    description: 'Lo protege de un choque. Se la come de un bocado cuando lo necesita.',
    color: '#ffa630',
    icon: '🥟',
    timed: false,
    upgradable: false,
  },
  tintico: {
    id: 'tintico',
    name: 'Tintico',
    short: 'x2',
    description: 'Un tinto bien cargado: puntos dobles mientras dura el corrientazo.',
    color: '#a8743a',
    icon: '☕',
    timed: true,
    upgradable: true,
  },
  pito: {
    id: 'pito',
    name: 'Pitazo de buseta',
    short: 'PITO',
    description: 'Se guarda. Actívelo con E (o el botón) y despeja la vía de un pitazo.',
    color: '#9dff5c',
    icon: '📯',
    timed: false,
    upgradable: false,
  },
};
