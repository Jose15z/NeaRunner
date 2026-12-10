/** Character definitions: every character is built procedurally from these parameters. */
export type HairStyle = 'fade' | 'long' | 'curly' | 'bun' | 'mohawk' | 'bald' | 'braids';

export interface CharacterLook {
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  shirt: string;
  jacket?: string;
  jacketStripe?: string;
  pants: string;
  shoes: string;
  shoeAccent?: string;
  cap?: string;
  capBackwards?: boolean;
  helmet?: string;
  hat?: 'aguadeno';
  glasses?: string;
  bigGlasses?: boolean;
  chain?: boolean;
  earrings?: boolean;
  nails?: string;
  lips?: string;
  bag?: string;
  apron?: string;
  headphones?: string;
  mustache?: boolean;
  belly?: number;
  /** overall scale tweaks */
  headScale?: number;
  height?: number;
  shorts?: boolean;
  skirt?: string;
}

export interface CharacterDef {
  id: string;
  name: string;
  tagline: string;
  price: number;
  look: CharacterLook;
  /** run style */
  swagger: number;
  perk?: string;
}

export const NEA: CharacterDef = {
  id: 'nea',
  name: 'El Nea',
  tagline: '"Yo le pago, pero el lunes"',
  price: 0,
  swagger: 1,
  look: {
    skin: '#c68a5e',
    hair: '#1b1410',
    hairStyle: 'mohawk',
    shirt: '#ffffff',
    jacket: '#16a34a',
    jacketStripe: '#facc15',
    pants: '#1f2937',
    shoes: '#f8fafc',
    shoeAccent: '#ef4444',
    cap: '#111827',
    capBackwards: true,
    chain: true,
    glasses: '#0ea5e9',
    headScale: 1.15,
  },
};

export const COBRADORA: CharacterDef = {
  id: 'cobradora',
  name: 'La Cobradora',
  tagline: '"La cuota no se paga sola"',
  price: -1,
  swagger: 1.2,
  look: {
    skin: '#d19a72',
    hair: '#5a2d12',
    hairStyle: 'long',
    shirt: '#ff2e88',
    jacket: undefined,
    pants: '#111111',
    shoes: '#ffd23f',
    glasses: '#1a1a1a',
    bigGlasses: true,
    earrings: true,
    chain: true,
    nails: '#ff2e88',
    lips: '#c2185b',
    bag: '#f4c542',
    headScale: 1.15,
    height: 1.02,
  },
};

export const CHARACTERS: CharacterDef[] = [
  NEA,
  {
    id: 'mototaxista',
    name: 'El Mototaxista',
    tagline: '"¿Pa’ dónde lo llevo, patrón?"',
    price: 1500,
    swagger: 0.8,
    perk: 'La Moto DT dura 2 s más',
    look: {
      skin: '#a8704a',
      hair: '#222',
      hairStyle: 'fade',
      shirt: '#f97316',
      jacket: '#1e3a8a',
      jacketStripe: '#f97316',
      pants: '#3f3f46',
      shoes: '#111',
      helmet: '#facc15',
      mustache: true,
      headScale: 1.1,
    },
  },
  {
    id: 'empanadera',
    name: 'La de las Empanadas',
    tagline: '"¡Con ají, mi amor!"',
    price: 2500,
    swagger: 1.1,
    perk: 'Empieza con una empanada',
    look: {
      skin: '#b97a50',
      hair: '#2b1a10',
      hairStyle: 'bun',
      shirt: '#22c55e',
      pants: '#374151',
      shoes: '#e5e7eb',
      apron: '#fde68a',
      earrings: true,
      lips: '#b91c1c',
      headScale: 1.12,
      skirt: '#ef4444',
    },
  },
  {
    id: 'reguetonero',
    name: 'El Reguetonero',
    tagline: '"Dale, mami, que esto es pa’ la cuota"',
    price: 4000,
    swagger: 1.4,
    perk: 'Pitazos x2 en reserva',
    look: {
      skin: '#8d5a3b',
      hair: '#f5d142',
      hairStyle: 'braids',
      shirt: '#111827',
      jacket: '#a855f7',
      jacketStripe: '#f0abfc',
      pants: '#e5e7eb',
      shoes: '#f43f5e',
      shoeAccent: '#fff',
      chain: true,
      headphones: '#f5f5f5',
      glasses: '#f0abfc',
      headScale: 1.12,
    },
  },
  {
    id: 'parcero',
    name: 'El Parcero del Barrio',
    tagline: '"Quieto, que yo lo cuido, parce"',
    price: 3000,
    swagger: 1.2,
    perk: 'Doble salto',
    look: {
      skin: '#c48b62',
      hair: '#111',
      hairStyle: 'curly',
      shirt: '#ef4444',
      pants: '#1e40af',
      shoes: '#fafafa',
      shoeAccent: '#22c55e',
      cap: '#ffffff',
      capBackwards: false,
      shorts: true,
      headScale: 1.12,
    },
  },
  {
    id: 'busetero',
    name: 'El de la Buseta',
    tagline: '"¡Atrás hay puesto, súbase!"',
    price: 5000,
    swagger: 0.7,
    perk: 'La Tarjetica dura 3 s más',
    look: {
      skin: '#d6a37c',
      hair: '#555',
      hairStyle: 'bald',
      shirt: '#60a5fa',
      pants: '#57534e',
      shoes: '#3f2a1c',
      mustache: true,
      belly: 1.35,
      hat: 'aguadeno',
      headScale: 1.1,
    },
  },
  {
    id: 'senora',
    name: 'La Señora del Metro',
    tagline: '"¡Joven, la silla azul es para mí!"',
    price: 6500,
    swagger: 0.9,
    perk: 'Multiplicador +1 al empezar',
    look: {
      skin: '#e0b08a',
      hair: '#d6d3d1',
      hairStyle: 'bun',
      shirt: '#db2777',
      jacket: '#7c3aed',
      pants: '#1f2937',
      shoes: '#111',
      glasses: '#7c2d12',
      bag: '#7c2d12',
      earrings: true,
      lips: '#9d174d',
      skirt: '#4c1d95',
      headScale: 1.1,
      height: 0.94,
    },
  },
];

export function characterById(id: string): CharacterDef {
  return CHARACTERS.find((c) => c.id === id) ?? NEA;
}

export const MOTO_SKINS = [
  { id: 'clasica', name: 'DT Clásica', color: '#e11d48', accent: '#f8fafc', price: 0 },
  { id: 'amarilla', name: 'DT Amarilla Taxi', color: '#facc15', accent: '#111827', price: 1200 },
  { id: 'verde', name: 'DT Verdolaga', color: '#16a34a', accent: '#ffffff', price: 2000 },
  { id: 'roja', name: 'DT Poderosa', color: '#b91c1c', accent: '#1d4ed8', price: 2000 },
  { id: 'dorada', name: 'DT Dorada Bling-Bling', color: '#d4a017', accent: '#111', price: 7000 },
];
