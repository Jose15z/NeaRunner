/** Medellín zones. Each one changes palette, light, props, obstacles, segment mix and music. */
export type ZoneId = 'centro' | 'metro' | 'estadio' | 'metrocable' | 'comuna13' | 'santaelena' | 'tranvia' | 'poblado';

export type SegmentKind =
  | 'straight'
  | 'curve'
  | 'junction'
  | 'turn'
  | 'hill'
  | 'bridge'
  | 'tunnel'
  | 'stairs'
  | 'metro'
  | 'narrow';

export interface ZoneDef {
  id: ZoneId;
  name: string;
  subtitle: string;
  sky: [string, string]; // top, horizon
  fog: string;
  fogNear: number;
  fogFar: number;
  sun: string;
  sunIntensity: number;
  ambient: string;
  ambientIntensity: number;
  sunAngle: number; // elevation (rad)
  road: string;
  sidewalk: string;
  facades: string[];
  roofs: string[];
  buildingHeight: [number, number];
  mountain: string;
  /** relative weights for segment kinds (junction handled separately) */
  segments: Partial<Record<SegmentKind, number>>;
  obstacles: string[];
  props: string[];
  music: { bpm: number; root: number; scale: number[]; lead: OscillatorType };
  night?: boolean;
}

export const ZONES: Record<ZoneId, ZoneDef> = {
  centro: {
    id: 'centro',
    name: 'EL CENTRO',
    subtitle: 'Junín, Carabobo y el voleo de la tarde',
    sky: ['#4f8fd6', '#ffd9a8'],
    fog: '#f3cfa2',
    fogNear: 70,
    fogFar: 230,
    sun: '#ffe2b8',
    sunIntensity: 2.6,
    ambient: '#bcd2ff',
    ambientIntensity: 0.9,
    sunAngle: 0.75,
    road: '#45464d',
    sidewalk: '#c9b9a0',
    facades: ['#e8c07a', '#d9776a', '#f2e6cf', '#8fb7c9', '#c9a3d9', '#f0a35e', '#b8d68c'],
    roofs: ['#7a3d2b', '#555', '#8a6d52'],
    buildingHeight: [7, 22],
    mountain: '#5f8f4e',
    segments: { straight: 5, curve: 3, hill: 1, narrow: 1, bridge: 0.6 },
    obstacles: ['caneca', 'barrera', 'cono', 'puesto', 'taxi', 'buseta', 'chiva', 'hueco', 'valla', 'cable', 'carreta'],
    props: ['poste', 'arbol', 'vendedor', 'toldo', 'gordo'],
    music: { bpm: 96, root: 45, scale: [0, 3, 5, 7, 10], lead: 'square' },
  },
  metro: {
    id: 'metro',
    name: 'EL METRO',
    subtitle: 'Línea A: corra que lo deja el tren',
    sky: ['#3e7fd0', '#cfe6ff'],
    fog: '#bcd6ee',
    fogNear: 70,
    fogFar: 240,
    sun: '#fff2d6',
    sunIntensity: 2.8,
    ambient: '#c8dcff',
    ambientIntensity: 0.9,
    sunAngle: 0.95,
    road: '#55575e',
    sidewalk: '#b9c1c9',
    facades: ['#d0d6dd', '#9ab0c4', '#e6e0d0', '#7f9fb8'],
    roofs: ['#4a5560', '#6b7680'],
    buildingHeight: [6, 16],
    mountain: '#58884a',
    segments: { metro: 5, straight: 2, tunnel: 2, bridge: 1.2, curve: 2 },
    obstacles: ['tren', 'barrera', 'torniquete', 'cono', 'caja', 'valla', 'cable'],
    props: ['viaducto', 'poste', 'arbol'],
    music: { bpm: 100, root: 43, scale: [0, 2, 3, 7, 8], lead: 'sawtooth' },
  },
  estadio: {
    id: 'estadio',
    name: 'LAURELES · EL ESTADIO',
    subtitle: 'Hoy hay partido y la 70 está prendida',
    sky: ['#3f8fe0', '#d8ecff'],
    fog: '#cfe2f2',
    fogNear: 75,
    fogFar: 240,
    sun: '#fff0cf',
    sunIntensity: 3,
    ambient: '#cfe4ff',
    ambientIntensity: 0.95,
    sunAngle: 0.85,
    road: '#4b4d53',
    sidewalk: '#c4bba9',
    facades: ['#f0ead9', '#d9b38c', '#a9c4b4', '#e6d3b0', '#c98f6b', '#b9cbd8'],
    roofs: ['#7a4a33', '#6b6f73', '#8a6d52'],
    buildingHeight: [7, 17],
    mountain: '#558f48',
    segments: { straight: 5, curve: 3, hill: 1, narrow: 0.6 },
    obstacles: ['ciclista', 'caneca', 'cono', 'puesto', 'mesa', 'taxi', 'carro', 'buseta', 'valla', 'perro', 'hueco'],
    props: ['arbol', 'poste', 'vendedor', 'cafe'],
    music: { bpm: 104, root: 48, scale: [0, 2, 4, 7, 9], lead: 'square' },
  },
  metrocable: {
    id: 'metrocable',
    name: 'METROCABLE',
    subtitle: 'Subiendo a la loma al atardecer',
    sky: ['#3a3f8f', '#ff9a5c'],
    fog: '#e39a74',
    fogNear: 60,
    fogFar: 220,
    sun: '#ffb27a',
    sunIntensity: 2.4,
    ambient: '#9aa0e0',
    ambientIntensity: 1.0,
    sunAngle: 0.28,
    road: '#5a4c48',
    sidewalk: '#b08a72',
    facades: ['#b5562f', '#c46a3d', '#a24b2a', '#d9a07a', '#e0c9a6', '#8c3f25'],
    roofs: ['#6b6b6b', '#8a4a2a', '#9aa1a8'],
    buildingHeight: [4, 9],
    mountain: '#4c7a3a',
    segments: { hill: 4, curve: 3, stairs: 2, straight: 2, narrow: 1 },
    obstacles: ['caneca', 'carreta', 'caja', 'perro', 'cono', 'hueco', 'cable', 'moto'],
    props: ['torreCable', 'ladrillo', 'arbol', 'tanque'],
    music: { bpm: 92, root: 47, scale: [0, 3, 5, 7, 10], lead: 'triangle' },
  },
  comuna13: {
    id: 'comuna13',
    name: 'COMUNA 13',
    subtitle: 'Grafiti, escaleras eléctricas y flow',
    sky: ['#5aa0ff', '#ffe3a1'],
    fog: '#ffd8a0',
    fogNear: 60,
    fogFar: 210,
    sun: '#ffd28a',
    sunIntensity: 2.9,
    ambient: '#ffd0e0',
    ambientIntensity: 1.0,
    sunAngle: 0.55,
    road: '#6a5a55',
    sidewalk: '#e0b48a',
    facades: ['#ff5d8f', '#ffc93c', '#3ec1d3', '#7ed957', '#ff8a3d', '#a66cff', '#ffffff', '#00b894'],
    roofs: ['#7a3d2b', '#9aa1a8', '#c0392b'],
    buildingHeight: [4, 10],
    mountain: '#4f8a3c',
    segments: { stairs: 4, hill: 3, curve: 2, straight: 2, narrow: 2 },
    obstacles: ['caneca', 'caja', 'perro', 'artista', 'cono', 'hueco', 'cable', 'carreta'],
    props: ['mural', 'escaleraElectrica', 'ladrillo', 'arbol', 'banderines'],
    music: { bpm: 98, root: 50, scale: [0, 2, 4, 7, 9], lead: 'square' },
  },
  santaelena: {
    id: 'santaelena',
    name: 'SANTA ELENA',
    subtitle: 'Entre silletas, neblina y chocolate caliente',
    sky: ['#7fa6c4', '#e8eee9'],
    fog: '#d5dfd9',
    fogNear: 38,
    fogFar: 170,
    sun: '#fff1d8',
    sunIntensity: 2,
    ambient: '#dbe8e4',
    ambientIntensity: 1.25,
    sunAngle: 0.7,
    road: '#54554f',
    sidewalk: '#b7a88c',
    facades: ['#f7f3e8', '#f1e2c0', '#e9f0ea', '#f6d9c8'],
    roofs: ['#8f4a2c', '#7a3d2b'],
    buildingHeight: [3.6, 5],
    mountain: '#4f8a4a',
    segments: { hill: 4, curve: 4, straight: 3, bridge: 0.5 },
    obstacles: ['silleta', 'chiva', 'perro', 'carreta', 'caja', 'cono', 'hueco', 'ciclista', 'valla', 'cable'],
    props: ['arbol', 'flores', 'cerca'],
    music: { bpm: 90, root: 45, scale: [0, 2, 4, 7, 9], lead: 'triangle' },
  },
  tranvia: {
    id: 'tranvia',
    name: 'TRANVÍA DE AYACUCHO',
    subtitle: 'Pa’ Buenos Aires en tranvía',
    sky: ['#2d3a7a', '#ff7f6a'],
    fog: '#a66a78',
    fogNear: 55,
    fogFar: 200,
    sun: '#ffaf8a',
    sunIntensity: 1.9,
    ambient: '#8f8fe0',
    ambientIntensity: 1.1,
    sunAngle: 0.18,
    road: '#4a4650',
    sidewalk: '#c2a38f',
    facades: ['#f4d6a0', '#e88a6a', '#b7e0c8', '#f6eed8', '#d4a5a5', '#9fc5e8'],
    roofs: ['#8a4a2a', '#6b3a22'],
    buildingHeight: [5, 11],
    mountain: '#3f6b38',
    segments: { metro: 2, hill: 3, curve: 3, straight: 2 },
    obstacles: ['tranvia', 'caneca', 'cono', 'barrera', 'taxi', 'valla', 'hueco', 'cable'],
    props: ['arbol', 'poste', 'balcon', 'parque'],
    music: { bpm: 94, root: 41, scale: [0, 3, 5, 7, 10], lead: 'sawtooth' },
  },
  poblado: {
    id: 'poblado',
    name: 'EL POBLADO',
    subtitle: 'Parque Lleras de noche, todo el mundo en moto',
    sky: ['#0b1030', '#5a2b78'],
    fog: '#2b1d4a',
    fogNear: 50,
    fogFar: 200,
    sun: '#9fb4ff',
    sunIntensity: 1.9,
    ambient: '#9a90ea',
    ambientIntensity: 2.6,
    sunAngle: 0.6,
    road: '#303036',
    sidewalk: '#6a6670',
    facades: ['#2a3a55', '#3b2f4f', '#1f4a52', '#4b4b5b', '#20303f'],
    roofs: ['#222', '#333'],
    buildingHeight: [12, 32],
    mountain: '#1d2f2a',
    segments: { straight: 3, curve: 3, bridge: 1, tunnel: 1, hill: 1 },
    obstacles: ['moto', 'taxi', 'carro', 'barrera', 'cono', 'valla', 'mesa', 'cable'],
    props: ['arbol', 'neon', 'poste', 'cafe'],
    music: { bpm: 102, root: 44, scale: [0, 3, 5, 7, 10], lead: 'sawtooth' },
    night: true,
  },
};

export const ZONE_ORDER: ZoneId[] = ['centro', 'metro', 'estadio', 'metrocable', 'comuna13', 'santaelena', 'tranvia', 'poblado'];

export function zoneForDistance(d: number, zoneLength: number): ZoneId {
  return ZONE_ORDER[Math.floor(d / zoneLength) % ZONE_ORDER.length];
}
