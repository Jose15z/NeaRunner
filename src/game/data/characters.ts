/** Character definitions: every character is built procedurally from these parameters. */
export type HairStyle = 'fade' | 'long' | 'curly' | 'bun' | 'mohawk' | 'bald' | 'braids' | 'ponytail';

/** Printed / woven patterns painted on the shirt or jacket texture. */
export type Pattern = 'stripes' | 'plaid' | 'floral' | 'camo' | 'tropical' | 'jersey';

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
  /** pattern printed on the shirt (and jacket if any), with its second colour */
  shirtPattern?: Pattern;
  patternColor?: string;
  /** paisa poncho ("ruana") over the shoulders */
  ruana?: string;
  /** small leather shoulder bag of the arrieros */
  carriel?: boolean;
  /** wooden frame loaded with flowers carried on the back (Feria de las Flores) */
  silleta?: boolean;
  backpack?: string;
  headband?: string;
  scarf?: string;
  leggings?: boolean;
  /** iris colour */
  eyes?: string;
  /** printed graphic on the shirt: front text and/or a number on the back */
  print?: { front?: string; back?: string; ink: string };
  /** cross-body bum bag ("canguro") */
  fannyPack?: string;
  /** reflective vest with the plate number printed on the back (moto rule) */
  vest?: string;
  /** wicker basket of empanadas carried in the left hand */
  tray?: boolean;
  /** driver's towel over the right shoulder */
  towel?: string;
  /** closed umbrella hanging from the left forearm */
  umbrella?: string;
  /** rope-soled espadrilles instead of sneakers */
  alpargatas?: boolean;
  /** stadium face paint stripes on the cheeks */
  facePaint?: string;
  /** sports watch on the left wrist */
  watch?: string;
  /** rings and a big medallion */
  bling?: boolean;
}

/** Alternative look for a character, bought separately in the character list. */
export interface OutfitDef {
  id: string;
  name: string;
  price: number;
  look: Partial<CharacterLook>;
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
  outfits?: OutfitDef[];
}

export const NEA: CharacterDef = {
  id: 'nea',
  name: 'El Nea',
  tagline: '"Yo le pago, pero el lunes"',
  price: 0,
  swagger: 1,
  outfits: [
    { id: 'verdolaga', name: 'Pinta verdolaga', price: 800, look: { jacket: '#0f7a3a', jacketStripe: '#ffffff', cap: '#0f7a3a', shoeAccent: '#16a34a', shirtPattern: 'jersey', patternColor: '#0f7a3a' } },
    { id: 'domingo', name: 'Pinta de domingo', price: 1200, look: { jacket: undefined, shirt: '#f8fafc', shirtPattern: 'tropical', patternColor: '#0ea5e9', pants: '#d6c7a1', shoes: '#7c4a21', shoeAccent: '#5a3416', cap: undefined, hairStyle: 'fade' } },
    { id: 'noche', name: 'Pinta de rumba', price: 2000, look: { jacket: '#111111', jacketStripe: '#ff2e88', shirt: '#ff2e88', pants: '#111111', shoes: '#111111', shoeAccent: '#ff2e88', cap: '#ff2e88', glasses: '#ff2e88', print: { front: 'RUMBA', ink: '#111111' } } },
    { id: 'friolento', name: 'Friolento de la loma', price: 1500, look: { jacket: '#334155', jacketStripe: '#94a3b8', scarf: '#dc2626', cap: '#dc2626', capBackwards: false, pants: '#1e3a8a' } },
  ],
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
    print: { front: 'PARCE', ink: '#16a34a' },
    fannyPack: '#111827',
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
    outfits: [
      { id: 'lluvia', name: 'Impermeable de aguacero', price: 900, look: { jacket: '#facc15', jacketStripe: '#111827', helmet: '#111827', pants: '#facc15' } },
      { id: 'domiciliario', name: 'Domiciliario', price: 1400, look: { jacket: '#ef4444', jacketStripe: '#ffffff', backpack: '#ef4444', helmet: '#ffffff', vest: undefined } },
    ],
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
      vest: '#d9f20f',
    },
  },
  {
    id: 'empanadera',
    name: 'La de las Empanadas',
    tagline: '"¡Con ají, mi amor!"',
    price: 2500,
    swagger: 1.1,
    perk: 'Empieza con una empanada',
    outfits: [
      { id: 'feria', name: 'Delantal de feria', price: 1000, look: { apron: '#ffffff', shirt: '#f472b6', skirt: '#7c3aed', shirtPattern: 'floral', patternColor: '#facc15' } },
      { id: 'fritanga', name: 'Fritanguera', price: 1300, look: { apron: '#fca5a5', shirt: '#0ea5e9', skirt: '#1e3a8a', headband: '#ffffff' } },
    ],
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
      tray: true,
    },
  },
  {
    id: 'reguetonero',
    name: 'El Reguetonero',
    tagline: '"Dale, mami, que esto es pa’ la cuota"',
    price: 4000,
    swagger: 1.4,
    perk: 'Pitazos x2 en reserva',
    outfits: [
      { id: 'dorado', name: 'Videoclip dorado', price: 2500, look: { jacket: '#d4a017', jacketStripe: '#111111', pants: '#111111', shoes: '#d4a017', glasses: '#111111' } },
      { id: 'tropical', name: 'Camisa tropical', price: 1600, look: { jacket: undefined, shirt: '#22c55e', shirtPattern: 'tropical', patternColor: '#facc15', pants: '#f5f5f4' } },
    ],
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
      bling: true,
      print: { front: 'DALE', back: '13', ink: '#f0abfc' },
    },
  },
  {
    id: 'parcero',
    name: 'El Parcero del Barrio',
    tagline: '"Quieto, que yo lo cuido, parce"',
    price: 3000,
    swagger: 1.2,
    perk: 'Doble salto',
    outfits: [
      { id: 'cuadros', name: 'Camisa de cuadros', price: 900, look: { shirt: '#b91c1c', shirtPattern: 'plaid', patternColor: '#111827', shorts: false, pants: '#1e3a8a', cap: '#111827' } },
      { id: 'camuflado', name: 'Camuflado', price: 1400, look: { shirt: '#4d5d2f', shirtPattern: 'camo', patternColor: '#2f3a1d', pants: '#3f3f2a', cap: '#4d5d2f' } },
    ],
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
      fannyPack: '#1f2937',
      print: { front: 'MDE', ink: '#ffffff' },
    },
  },
  {
    id: 'busetero',
    name: 'El de la Buseta',
    tagline: '"¡Atrás hay puesto, súbase!"',
    price: 5000,
    swagger: 0.7,
    perk: 'La Tarjetica dura 3 s más',
    outfits: [
      { id: 'guayabera', name: 'Guayabera blanca', price: 1200, look: { shirt: '#fafaf9', shirtPattern: 'stripes', patternColor: '#e7e5e4', pants: '#78716c' } },
      { id: 'ruana', name: 'Con ruana', price: 1800, look: { ruana: '#7c2d12', shirt: '#e5e7eb' } },
    ],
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
      towel: '#f8fafc',
    },
  },
  {
    id: 'senora',
    name: 'La Señora del Metro',
    tagline: '"¡Joven, la silla azul es para mí!"',
    price: 6500,
    swagger: 0.9,
    perk: 'Multiplicador +1 al empezar',
    outfits: [
      { id: 'floral', name: 'Blusa de flores', price: 1100, look: { jacket: undefined, shirt: '#fde68a', shirtPattern: 'floral', patternColor: '#db2777', skirt: '#1e3a8a' } },
      { id: 'misa', name: 'Pinta de misa', price: 1500, look: { jacket: '#111827', shirt: '#f8fafc', skirt: '#111827', scarf: '#7c3aed', bag: '#111827' } },
    ],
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
      umbrella: '#1e3a8a',
    },
  },
  {
    id: 'arriero',
    name: 'El Arriero',
    tagline: '"¡Arre, mula, que nos cobran!"',
    price: 5500,
    swagger: 0.9,
    perk: 'El Metrocable dura 2 s más',
    look: {
      skin: '#c98d5e',
      hair: '#3b2a1a',
      hairStyle: 'fade',
      shirt: '#f8fafc',
      pants: '#d6cfc0',
      shoes: '#e9dfc8',
      shoeAccent: '#7c4a21',
      hat: 'aguadeno',
      mustache: true,
      ruana: '#5b4636',
      carriel: true,
      headScale: 1.1,
      alpargatas: true,
    },
    outfits: [
      { id: 'ruana-gris', name: 'Ruana gris de lana', price: 900, look: { ruana: '#8b8b8b' } },
      { id: 'ruana-roja', name: 'Ruana roja de fiesta', price: 1300, look: { ruana: '#9f1239', scarf: '#facc15' } },
    ],
  },
  {
    id: 'silletera',
    name: 'La Silletera',
    tagline: '"¡Abran paso que llevo la silleta!"',
    price: 7000,
    swagger: 1.1,
    perk: 'El Tintico dura 3 s más',
    look: {
      skin: '#b5774b',
      hair: '#1c120c',
      hairStyle: 'braids',
      shirt: '#ffffff',
      shirtPattern: 'floral',
      patternColor: '#e11d48',
      pants: '#1f2937',
      shoes: '#e9dfc8',
      shoeAccent: '#7c4a21',
      skirt: '#16a34a',
      hat: 'aguadeno',
      silleta: true,
      alpargatas: true,
      earrings: true,
      lips: '#be123c',
      headScale: 1.1,
    },
    outfits: [
      { id: 'amarilla', name: 'Silleta de girasoles', price: 1500, look: { patternColor: '#facc15', skirt: '#f59e0b' } },
      { id: 'azul', name: 'Flores azules', price: 1500, look: { patternColor: '#2563eb', skirt: '#1e3a8a' } },
    ],
  },
  {
    id: 'hincha',
    name: 'El Hincha',
    tagline: '"¡Dale verde, que hoy pagamos!"',
    price: 4500,
    swagger: 1.3,
    perk: 'Arranca con Tintico (puntos x2)',
    look: {
      skin: '#9a6440',
      hair: '#111',
      hairStyle: 'fade',
      shirt: '#ffffff',
      shirtPattern: 'jersey',
      patternColor: '#0f7a3a',
      pants: '#f8fafc',
      shorts: true,
      shoes: '#111827',
      shoeAccent: '#0f7a3a',
      headband: '#0f7a3a',
      scarf: '#0f7a3a',
      headScale: 1.12,
      facePaint: '#0f7a3a',
      print: { back: '10', ink: '#0f7a3a' },
    },
    outfits: [
      { id: 'rojo', name: 'Camiseta roja', price: 1200, look: { patternColor: '#b91c1c', headband: '#b91c1c', scarf: '#b91c1c', shoeAccent: '#b91c1c', facePaint: '#b91c1c', print: { back: '10', ink: '#b91c1c' } } },
      { id: 'seleccion', name: 'Camiseta amarilla', price: 1800, look: { shirt: '#facc15', shirtPattern: undefined, pants: '#1e3a8a', shorts: true, headband: '#dc2626', scarf: '#1e3a8a', facePaint: '#facc15', print: { back: '10', ink: '#1e3a8a' } } },
    ],
  },
  {
    id: 'runner',
    name: 'La Runner del Poblado',
    tagline: '"Voy por la vuelta a la Milla de Oro"',
    price: 6000,
    swagger: 1.0,
    perk: 'Arranca con La Tarjetica',
    look: {
      skin: '#e3b48f',
      hair: '#6b3e1f',
      hairStyle: 'ponytail',
      shirt: '#22d3ee',
      pants: '#111827',
      leggings: true,
      shoes: '#f8fafc',
      shoeAccent: '#f97316',
      headband: '#f97316',
      headphones: '#111827',
      headScale: 1.1,
      watch: '#f97316',
    },
    outfits: [
      { id: 'neon', name: 'Neón de madrugada', price: 1400, look: { shirt: '#a3e635', pants: '#4c1d95', shoeAccent: '#a3e635', headband: '#a3e635' } },
      { id: 'rosa', name: 'Rosa ciclovía', price: 1400, look: { shirt: '#f472b6', pants: '#1f2937', shoeAccent: '#f472b6', headband: '#ffffff', backpack: '#111827' } },
    ],
  },
];

export function characterById(id: string): CharacterDef {
  return CHARACTERS.find((c) => c.id === id) ?? NEA;
}

/** The look of a character wearing one of its outfits ('base' or unknown = original look). */
export function lookFor(def: CharacterDef, outfitId: string | undefined): CharacterLook {
  const o = def.outfits?.find((x) => x.id === outfitId);
  return o ? { ...def.look, ...o.look } : def.look;
}

export type MotoDecal = 'none' | 'flames' | 'stripes' | 'checker' | 'camo' | 'tricolor' | 'flowers';

export type MotoExtra = 'trunk' | 'flag' | 'tassels' | 'flowerRack' | 'sackRack' | 'gold' | 'raceNumber' | 'flameTips' | 'crashBars';

export interface MotoSkin {
  id: string;
  name: string;
  color: string;
  accent: string;
  price: number;
  /** graphic painted on the tank and side panels */
  decal?: MotoDecal;
  decalColor?: string;
  /** add-ons that make each skin its own bike */
  extras?: MotoExtra[];
  /** rim colour (default polished aluminium) */
  rims?: string;
}

export const MOTO_SKINS: MotoSkin[] = [
  { id: 'clasica', name: 'DT Clásica', color: '#e11d48', accent: '#f8fafc', price: 0 },
  { id: 'amarilla', name: 'DT Amarilla Taxi', color: '#facc15', accent: '#111827', price: 1200, decal: 'checker', decalColor: '#111827', extras: ['trunk', 'tassels'] },
  { id: 'verde', name: 'DT Verdolaga', color: '#16a34a', accent: '#ffffff', price: 2000, decal: 'stripes', decalColor: '#ffffff', extras: ['flag', 'raceNumber'], rims: '#16a34a' },
  { id: 'roja', name: 'DT Poderosa', color: '#b91c1c', accent: '#1d4ed8', price: 2000, decal: 'stripes', decalColor: '#1d4ed8', extras: ['raceNumber', 'crashBars'], rims: '#1d4ed8' },
  { id: 'llamas', name: 'DT Llamas', color: '#111827', accent: '#f97316', price: 3000, decal: 'flames', decalColor: '#f97316', extras: ['flameTips'], rims: '#f97316' },
  { id: 'monte', name: 'DT Trochera', color: '#4d5d2f', accent: '#d6cfc0', price: 3000, decal: 'camo', decalColor: '#2f3a1d', extras: ['sackRack', 'crashBars'], rims: '#27272a' },
  { id: 'tricolor', name: 'DT Tricolor', color: '#facc15', accent: '#1d4ed8', price: 4000, decal: 'tricolor', decalColor: '#dc2626', extras: ['tassels', 'flag'] },
  { id: 'feria', name: 'DT de la Feria', color: '#f8fafc', accent: '#16a34a', price: 4500, decal: 'flowers', decalColor: '#e11d48', extras: ['flowerRack', 'tassels'], rims: '#16a34a' },
  { id: 'dorada', name: 'DT Dorada Bling-Bling', color: '#d4a017', accent: '#111', price: 7000, decal: 'stripes', decalColor: '#111', extras: ['gold', 'tassels'], rims: '#d4a017' },
];
