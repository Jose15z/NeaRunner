/**
 * Obstacle library. Dimensions are in metres in local track space:
 * w = width (lateral), d = depth (along the track), h = top height, bottom = clearance
 * underneath (slide-under obstacles have bottom > 0).
 */
export type Passage = 'jump' | 'slide' | 'block' | 'ramp' | 'hole';

export interface ObstacleDef {
  id: string;
  label: string;
  passage: Passage;
  w: number;
  d: number;
  h: number;
  bottom?: number;
  /** spans the full road (all three lanes) */
  fullRow?: boolean;
  /** player can run on top (bus/train roofs) */
  walkable?: boolean;
  /** moves toward the player once activated (m/s) */
  speed?: number;
  /** counts as a "bus" for missions */
  isBus?: boolean;
  /** dodge message chance */
  sfx?: 'horn' | 'train' | 'bark' | 'moto';
}

export const OBSTACLES: Record<string, ObstacleDef> = {
  caneca: { id: 'caneca', label: 'Caneca', passage: 'jump', w: 1.5, d: 0.9, h: 1.0 },
  barrera: { id: 'barrera', label: 'Barrera de obra', passage: 'jump', w: 2.2, d: 0.5, h: 1.0 },
  cono: { id: 'cono', label: 'Conos', passage: 'jump', w: 2.0, d: 0.6, h: 0.8 },
  caja: { id: 'caja', label: 'Cajas de mercancía', passage: 'jump', w: 1.6, d: 1.0, h: 0.95 },
  carreta: { id: 'carreta', label: 'Carretilla de frutas', passage: 'jump', w: 1.8, d: 1.4, h: 1.05 },
  perro: { id: 'perro', label: 'Perro callejero', passage: 'jump', w: 1.4, d: 1.0, h: 0.7, sfx: 'bark' },
  silleta: { id: 'silleta', label: 'Silleta de flores', passage: 'jump', w: 1.6, d: 0.9, h: 1.0 },
  torniquete: { id: 'torniquete', label: 'Torniquete', passage: 'jump', w: 2.2, d: 0.6, h: 1.0 },
  hueco: { id: 'hueco', label: 'Hueco', passage: 'hole', w: 2.2, d: 2.6, h: 0 },

  valla: { id: 'valla', label: 'Valla publicitaria', passage: 'slide', w: 2.3, d: 0.4, h: 2.8, bottom: 1.1 },
  cable: { id: 'cable', label: 'Cableado caído', passage: 'slide', w: 7.6, d: 0.4, h: 2.2, bottom: 1.1, fullRow: true },
  barreraRow: { id: 'barreraRow', label: 'Cerramiento de obra', passage: 'jump', w: 7.4, d: 0.5, h: 1.0, fullRow: true },

  taxi: { id: 'taxi', label: 'Taxi', passage: 'block', w: 1.9, d: 4.2, h: 1.5, sfx: 'horn', speed: 0 },
  carro: { id: 'carro', label: 'Carro', passage: 'block', w: 1.9, d: 4.4, h: 1.5, sfx: 'horn' },
  moto: { id: 'moto', label: 'Moto', passage: 'block', w: 0.9, d: 2.0, h: 1.4, sfx: 'moto', speed: 5 },
  ciclista: { id: 'ciclista', label: 'Ciclista de EnCicla', passage: 'block', w: 0.8, d: 1.8, h: 1.7, speed: 3.5 },
  buseta: { id: 'buseta', label: 'Buseta', passage: 'block', w: 2.2, d: 9, h: 2.9, walkable: true, isBus: true, sfx: 'horn' },
  chiva: { id: 'chiva', label: 'Chiva', passage: 'block', w: 2.3, d: 8.4, h: 3.0, walkable: true, isBus: true, sfx: 'horn' },
  tren: { id: 'tren', label: 'Tren del Metro', passage: 'block', w: 2.3, d: 20, h: 3.3, walkable: true, sfx: 'train' },
  tranvia: { id: 'tranvia', label: 'Tranvía', passage: 'block', w: 2.3, d: 14, h: 3.2, walkable: true, sfx: 'train' },
  puesto: { id: 'puesto', label: 'Puesto ambulante', passage: 'block', w: 2.0, d: 1.8, h: 2.3 },
  artista: { id: 'artista', label: 'Artista callejero', passage: 'block', w: 1.4, d: 1.2, h: 1.9 },
  mesa: { id: 'mesa', label: 'Mesas de café', passage: 'block', w: 2.0, d: 1.6, h: 1.3 },
  muro: { id: 'muro', label: 'Muro', passage: 'block', w: 2.3, d: 1.0, h: 3.0 },

  rampa: { id: 'rampa', label: 'Rampa', passage: 'ramp', w: 2.2, d: 6, h: 2.9, walkable: true },
};

export const SLIDE_IDS = ['valla'];
export const BLOCK_IDS_BY_SIZE = { small: ['puesto', 'artista', 'mesa', 'moto', 'ciclista'], car: ['taxi', 'carro'] };
