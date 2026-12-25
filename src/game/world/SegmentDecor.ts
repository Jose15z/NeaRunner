import * as THREE from 'three';
import { CONFIG } from '../core/GameConfig';
import { Random } from '../core/Random';
import { ZONES, type ZoneDef } from '../data/levels';
import { GEO } from './assets';
import { facadeAtlasOffset, type FacadeStyle } from './textures';
import { MeshBuilder, buildStrip, buildWall } from './MeshBuilder';
import { makeFrame, type TrackSegment } from './TrackSegment';
import { PEOPLE, type Bystander } from '../characters/crowd';
import { mergeFoliage, treeModel, TREE_VARIANTS, type TreeKind, type TreePlacement } from './foliage';

export interface Stand {
  kind: 'stall' | 'cafe';
  variant: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface DecorGeometry {
  road: THREE.BufferGeometry;
  roadKind: 'asphalt' | 'rails' | 'stairs';
  sidewalk: THREE.BufferGeometry | null; // vertex coloured, sidewalk tiles
  concrete: THREE.BufferGeometry | null; // vertex coloured, cast concrete (curbs, walls, viaduct)
  walls: THREE.BufferGeometry | null; // vertex coloured, brick texture
  facades: THREE.BufferGeometry | null; // vertex coloured, windows texture
  graffiti: THREE.BufferGeometry | null;
  props: THREE.BufferGeometry | null; // vertex coloured plain
  glow: THREE.BufferGeometry | null; // emissive (lamps, neon)
  /** leaf cards: broad-leaved crowns and palm fronds */
  leaves: THREE.BufferGeometry | null;
  fronds: THREE.BufferGeometry | null;
  /** passers-by, vendors and neighbours on the sidewalks */
  people: Bystander[];
  stands: Stand[];
  /** anchors for animated things (metro trains on viaduct, cable cabins) */
  viaduct: { x: number; y: number } | null;
  cableLine: { x: number; y: number } | null;
  water: boolean;
  /** grass beside the road in the countryside */
  meadow: THREE.BufferGeometry | null;
}

const RH = CONFIG.roadHalfWidth;
const SW = CONFIG.sidewalkWidth;
const EDGE = RH + SW; // outer edge of the sidewalk
const CURB = 0.18;
const TILE_SLOPE = 0.34;
/** Unit sheet of clay tiles: half-round ridges running down the slope (local x), repeated along z. */
const TILES = (() => {
  const n = 28 * 4;
  const g = new THREE.PlaneGeometry(1, 1, 1, n).rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, Math.abs(Math.sin((p.getZ(i) + 0.5) * Math.PI * 28)) * 0.085);
  g.computeVertexNormals();
  return g;
})();
/** Unit triangular prism that closes the attic under a gabled roof. */
const GABLE = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]), { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
const FRUIT = new THREE.SphereGeometry(1, 7, 4);
const frame = makeFrame();

const GUAYACAN = ['#ffcf1a', '#ff9fd0', '#ffe04a', '#f884bd'];
const LEAF = ['#5f8f3a', '#4f7f35', '#6f9a3f', '#3f7031'];
const PALM = ['#5d8a3c', '#4f7d38', '#739a46'];

/** Plants a tree at (s, x) of the segment. */
/** A stall or café table on the sidewalk. */
type Stander = (kind: Stand['kind'], s: number, x: number) => void;
/** Puts somebody at (s, x); by default facing the road. */
type Greeter = (s: number, x: number, yaw?: number) => void;
type Planter = (kind: TreeKind, s: number, x: number, scale: number, color: string) => void;
const NEON = ['#ff2e88', '#25f4ee', '#ffe600', '#9b5cff', '#3dff7a'];

function shade(hex: string, k: number) {
  return new THREE.Color(hex).multiplyScalar(k);
}

/**
 * Generates all the static geometry of a segment from its zone style: road surface,
 * curbs, sidewalks, retaining walls, buildings and props. Deterministic from the seed.
 */
export function buildDecor(seg: TrackSegment, quality: 'low' | 'medium' | 'high'): DecorGeometry {
  const zone = ZONES[seg.zone];
  const rng = new Random(seg.seed ^ 0xdec0);
  const density = quality === 'low' ? 0.5 : quality === 'medium' ? 0.8 : 1;

  const railsZone = seg.kind === 'metro';
  const roadKind: DecorGeometry['roadKind'] = seg.kind === 'stairs' ? 'stairs' : railsZone ? 'rails' : 'asphalt';
  const road = buildStrip(seg, -RH, RH, 0, roadKind === 'stairs' ? 4 : roadKind === 'rails' ? 12 : 24);

  const side = new MeshBuilder();
  const concrete = new MeshBuilder();
  const walls = new MeshBuilder();
  const facades = new MeshBuilder();
  const graffiti = new MeshBuilder();
  const props = new MeshBuilder();
  const glow = new MeshBuilder();
  const meadow = new MeshBuilder();
  const trees: TreePlacement[] = [];
  const people: Bystander[] = [];
  const stands: Stand[] = [];
  const stand: Stander = (kind, s, x) => {
    if (stands.length >= 3) return; // detailed models: a few per block are enough
    seg.sample(s, frame);
    stands.push({ kind, variant: rng.int(0, 5), x: frame.x + frame.rx * x, y: frame.y + CURB, z: frame.z + frame.rz * x, yaw: frame.heading + (x < 0 ? -Math.PI / 2 : Math.PI / 2) });
  };
  // x < 0 is the left sidewalk: people look at the street, walk along it or chat
  const person: Greeter = (s, x, yaw) => {
    seg.sample(s, frame);
    const toRoad = x < 0 ? -Math.PI / 2 : Math.PI / 2;
    people.push({ who: rng.int(0, PEOPLE - 1), x: frame.x + frame.rx * x, y: frame.y + CURB, z: frame.z + frame.rz * x, yaw: frame.heading + (yaw ?? toRoad + rng.range(-0.7, 0.7)), scale: rng.range(0.95, 1.03) });
  };
  const plant: Planter = (kind, s, x, scale, color) => {
    const variant = rng.int(0, TREE_VARIANTS - 1);
    const yaw = rng.range(0, Math.PI * 2);
    seg.sample(s, frame);
    trees.push({ kind, variant, x: frame.x + frame.rx * x, y: frame.y + CURB, z: frame.z + frame.rz * x, yaw, scale, color });
    const wood = treeModel(kind, variant, quality).wood;
    // MeshBuilder works in world space with the same yaw, so trunk and crown stay together
    if (wood) props.add(wood, [frame.x + frame.rx * x, frame.y + CURB, frame.z + frame.rz * x], yaw, [scale, scale, scale], kind === 'palm' ? '#9a8a74' : '#7a6248');
  };

  const elevated = seg.start.y > 0.4 || seg.start.y + seg.rise > 0.4;
  const isTurn = seg.kind === 'turn';
  const isJunction = seg.kind === 'junction';
  const bridge = seg.kind === 'bridge';
  const tunnel = seg.kind === 'tunnel';

  // ── sidewalks + curbs ───────────────────────────────────────────────
  for (const sgn of [-1, 1] as const) {
    const strip = buildStrip(seg, sgn < 0 ? -EDGE : RH, sgn < 0 ? -RH : EDGE, CURB, 3);
    pushGeo(side, strip, zone.sidewalk);
    pushGeo(concrete, buildWall(seg, sgn * RH, CURB, -0.05, sgn < 0 ? 1 : -1, 2), '#b3afa8');
    // painted curb edge, yellow like the no-parking curbs of the city centre
    if (seg.zone === 'centro' || seg.zone === 'tranvia') {
      pushGeo(concrete, buildStrip(seg, sgn < 0 ? -RH - 0.12 : RH, sgn < 0 ? -RH : RH + 0.12, CURB + 0.004, 2), '#e8c21d');
    }
    // the outer face of the sidewalk / retaining wall down to the ground
    if (bridge) {
      pushGeo(concrete, buildWall(seg, sgn * EDGE, CURB, -1.2, sgn), '#a4a6aa');
    } else if (elevated || seg.kind === 'stairs' || seg.kind === 'hill') {
      pushGeo(walls, buildWall(seg, sgn * EDGE, CURB, 0, sgn, 8, -1.5), '#ffffff');
    } else {
      pushGeo(concrete, buildWall(seg, sgn * EDGE, CURB, -0.6, sgn), shade(zone.sidewalk, 0.9));
    }
  }
  // road underside for bridges, so it does not look like paper from below
  if (bridge || elevated) {
    const under = buildStrip(seg, -EDGE, EDGE, -1.2, 4);
    under.index!.array.reverse(); // facing down
    under.computeVertexNormals();
    pushGeo(concrete, under, '#8a8c90');
  }

  // ── special pieces ──────────────────────────────────────────────────
  let viaduct: DecorGeometry['viaduct'] = null;
  let cableLine: DecorGeometry['cableLine'] = null;
  let water = false;

  if (bridge) {
    water = !elevated || seg.start.y < 10;
    for (let s = 2; s < seg.length; s += 2.5) {
      for (const sgn of [-1, 1]) {
        props.addLocal(seg, GEO.box, s, sgn * (EDGE - 0.15), CURB + 0.55, [0.08, 1.1, 0.08], '#e8e8e8');
      }
    }
    for (const sgn of [-1, 1]) {
      for (let s = 0; s < seg.length; s += 6) props.addLocal(seg, GEO.box, s + 3, sgn * (EDGE - 0.15), CURB + 1.1, [0.12, 0.1, 6], '#ffcf33');
    }
    for (let s = 10; s < seg.length; s += 22) {
      seg.sample(s, frame);
      const h = frame.y + 8;
      concrete.addLocal(seg, GEO.cyl, s, 0, -h / 2 - 1.2, [2.2, h, 2.2], '#c9c9c6', { uvScale: [3, h / 4] });
    }
  }

  if (tunnel) {
    for (const sgn of [-1, 1] as const) {
      pushGeo(concrete, buildWall(seg, sgn * EDGE, 6.5, CURB, sgn < 0 ? 1 : -1, 4), '#d8d3ca');
    }
    const ceiling = buildStrip(seg, -EDGE - 0.5, EDGE + 0.5, 6.5, 4);
    ceiling.index!.array.reverse(); // facing down
    ceiling.computeVertexNormals();
    pushGeo(concrete, ceiling, '#7a7672');
    for (let s = 4; s < seg.length; s += 8) {
      glow.addLocal(seg, GEO.box, s, 0, 6.35, [1.6, 0.12, 0.6], '#fff6c8');
      glow.addLocal(seg, GEO.box, s, -EDGE + 0.1, 3.2, [0.1, 0.25, 2.5], '#ff9d2e');
      glow.addLocal(seg, GEO.box, s, EDGE - 0.1, 3.2, [0.1, 0.25, 2.5], '#ff9d2e');
    }
    // portal arch at the entrance
    for (const sgn of [-1, 1]) concrete.addLocal(seg, GEO.box, 0.6, sgn * (EDGE + 0.8), 3.6, [1.6, 7.2, 1.2], '#e6e1d8', { uvScale: [0.4, 1.8] });
    concrete.addLocal(seg, GEO.box, 0.6, 0, 7.4, [EDGE * 2 + 3.2, 1.6, 1.2], '#e6e1d8', { uvScale: [3.6, 0.4] });
    props.addLocal(seg, GEO.box, 0.2, 0, 7.4, [6, 0.9, 0.2], '#ffd21f');
  }

  if (railsZone) {
    // station canopy + platform signs
    if (rng.chance(0.6)) {
      const s0 = rng.range(10, Math.max(12, seg.length - 40));
      for (let s = s0; s < s0 + 30; s += 6) {
        for (const sgn of [-1, 1]) props.addLocal(seg, GEO.cyl, s, sgn * (EDGE - 0.6), 2.4, [0.15, 4.4, 0.15], '#c2c7cc');
      }
      props.addLocal(seg, GEO.box, s0 + 15, 0, 4.7, [EDGE * 2 + 1, 0.25, 32], '#e9ecef');
      props.addLocal(seg, GEO.box, s0 + 15, 0, 4.95, [EDGE * 2 + 1.4, 0.25, 32.5], '#f2b705');
      glow.addLocal(seg, GEO.box, s0 + 2, -EDGE + 0.7, 3.4, [0.1, 0.7, 2.6], '#0a7d3e');
    }
  }

  // ── the junction plaza: corners, statue, wall for T junctions ───────
  if (isJunction) {
    const L = seg.length;
    for (const sgn of [-1, 1]) {
      // corner blocks behind the crossing street
      addBuilding(facades, props, glow, seg, L - 14, sgn, rng, zone, 10, 8, rng.range(zone.buildingHeight[0], zone.buildingHeight[1]));
    }
    // plaza pavement patch covering the crossing
    const plaza = buildStrip(seg, -EDGE, EDGE, 0.01, 4);
    pushGeo(side, plaza, shade(zone.road, 1.15), true);
    // chunky bronze sculpture (an original tribute to the Plaza Botero vibe)
    if (seg.zone === 'centro' || rng.chance(0.3)) statue(props, seg, L - 6, -EDGE + 1.2, rng);
    // big arrows painted on the road
    for (let k = 0; k < 3; k++) glow.addLocal(seg, GEO.box, L - 16 + k * 4, 0, 0.03, [0.8, 0.02, 2.2], '#ffe600', { rotX: 0 });
    if (seg.blockedStraight) {
      // T-junction: mural wall straight ahead
      const wallS = L + 2 * CONFIG.turnRadius;
      for (let x = -26; x <= 26; x += 6.5) {
        const h = rng.range(8, 13);
        seg.sample(L, frame);
        const px = frame.x + frame.fx * (wallS - L) + frame.rx * x;
        const pz = frame.z + frame.fz * (wallS - L) + frame.rz * x;
        facades.add(GEO.box, [px, frame.y + h / 2, pz], frame.heading, [6.5, h, 6], rng.pick(zone.facades), { uvScale: [0.5, h / 12], atlas: facadeAtlasOffset('stucco') });
      }
      seg.sample(L, frame);
      const gx = frame.x + frame.fx * (2 * CONFIG.turnRadius - 3.1);
      const gz = frame.z + frame.fz * (2 * CONFIG.turnRadius - 3.1);
      graffiti.add(GEO.plane, [gx, frame.y + 3.2, gz], frame.heading, [34, 6, 1], '#ffffff');
      // crash barrels to sell the "turn now!" moment
      for (let x = -3; x <= 3; x += 1.5) {
        const d = 2 * CONFIG.turnRadius - 4.5;
        props.add(GEO.cyl, [frame.x + frame.fx * d + frame.rx * x, frame.y + 0.55, frame.z + frame.fz * d + frame.rz * x], 0, [0.45, 1.1, 0.45], x % 3 === 0 ? '#ff6a00' : '#ffffff');
      }
    }
  }

  // ── buildings and props along the sides ─────────────────────────────
  if (seg.zone === 'santaelena' && !isTurn && !tunnel && !bridge && !isJunction) {
    for (const sgn of [-1, 1]) pushGeo(meadow, buildStrip(seg, sgn < 0 ? -EDGE - 13 : EDGE, sgn < 0 ? -EDGE : EDGE + 13, -0.1, 6), '#8c9a72');
  }
  if (!isTurn && !tunnel) {
    const sEnd = isJunction ? seg.length - 22 : seg.length - 2;
    for (const sgn of [-1, 1] as const) {
      if (bridge) continue;
      let s = 4 + rng.range(0, 3);
      while (s < sEnd) {
        const width = rng.range(6, 11);
        if (s + width > sEnd) break;
        const style = seg.zone;
        if (style === 'santaelena' && !isJunction && rng.chance(0.72)) {
          flowerField(props, seg, s, width, sgn, rng, plant);
          s += width + 0.6;
          continue;
        }
        if (style === 'metrocable' || style === 'comuna13') {
          hillsideHouses(facades, walls, props, seg, s, width, sgn, rng, zone, density);
        } else {
          const h = rng.range(zone.buildingHeight[0], zone.buildingHeight[1]);
          addBuilding(facades, props, glow, seg, s + width / 2, sgn, rng, zone, width, rng.range(7, 11), h);
        }
        s += width + rng.range(0.3, 1.5);
      }
    }
    sidewalkProps(props, glow, graffiti, seg, rng, zone, density, plant, person, stand);
  }

  // metro viaduct in the Metro zone (elevated line beside the road, like Medellín's Line A)
  if (seg.zone === 'metro' && !isTurn && !tunnel && !isJunction) {
    const vx = -(EDGE + 10);
    viaduct = { x: vx, y: 9 };
    for (let s = 0; s < seg.length; s += 3) {
      seg.sample(s, frame);
      const groundY = -1.5;
      concrete.addLocal(seg, GEO.box, s + 1.5, vx, 0, [7, 1.1, 3.2], '#e2e2df', { absoluteY: 9, uvScale: [0.8, 0.3] });
      if (Math.floor(s / 3) % 6 === 0) {
        concrete.addLocal(seg, GEO.box, s, vx, 0, [1.6, 9 - groundY, 1.6], '#d6d5d1', { absoluteY: (9 + groundY) / 2, uvScale: [0.4, (9 - groundY) / 4] });
        concrete.addLocal(seg, GEO.box, s, vx, 0, [6, 0.8, 1.6], '#d6d5d1', { absoluteY: 8.2, uvScale: [1.5, 0.2] });
      }
      if (Math.floor(s / 3) % 2 === 0) props.addLocal(seg, GEO.box, s, vx + 3.4, 0, [0.12, 1.2, 0.12], '#7d8287', { absoluteY: 10.2 });
    }
  }

  // metrocable line (towers + cables) running parallel on the hills
  if ((seg.zone === 'metrocable' || seg.zone === 'comuna13') && !isTurn && !isJunction) {
    const cx = EDGE + 18;
    const cy = 28;
    cableLine = { x: cx, y: cy };
    for (let s = rng.range(5, 25); s < seg.length; s += 45) {
      tower(props, seg, s, cx, cy);
    }
    for (const dx of [-1.6, 1.6]) {
      for (let s = 0; s < seg.length; s += 5) {
        props.addLocal(seg, GEO.box, s + 2.5, cx + dx, 0, [0.06, 0.06, 5.2], '#333', { absoluteY: cy + 1.2 });
      }
    }
  }

  const crowns = mergeFoliage(trees, quality);
  return {
    leaves: crowns.spray,
    fronds: crowns.frond,
    people,
    stands,
    road,
    roadKind,
    sidewalk: side.build(),
    concrete: concrete.build(),
    walls: walls.build(),
    facades: facades.build(),
    graffiti: graffiti.build(),
    props: props.build(),
    glow: glow.build(),
    viaduct,
    cableLine,
    water,
    meadow: meadow.build(),
  };
}

const STYLE_WEIGHTS: Partial<Record<string, [FacadeStyle, number][]>> = {
  centro: [['stucco', 0.45], ['colonial', 0.35], ['faceBrick', 0.2]],
  metro: [['stucco', 0.55], ['faceBrick', 0.45]],
  estadio: [['stucco', 0.45], ['faceBrick', 0.45], ['colonial', 0.1]],
  santaelena: [['colonial', 1]],
  tranvia: [['colonial', 0.6], ['stucco', 0.4]],
  poblado: [['curtain', 0.5], ['faceBrick', 0.35], ['stucco', 0.15]],
};

/** Facade style for a building in this zone, from real street mixes of each area. */
function pickStyle(zone: ZoneDef, rng: Random): FacadeStyle {
  const w = STYLE_WEIGHTS[zone.id];
  return w ? rng.weighted(w) : 'stucco';
}

function pushGeo(b: MeshBuilder, g: THREE.BufferGeometry, color: string | THREE.Color, _flip = false) {
  b.add(g, [0, 0, 0], 0, [1, 1, 1], color);
  g.dispose();
}

function addBuilding(
  facades: MeshBuilder,
  props: MeshBuilder,
  glow: MeshBuilder,
  seg: TrackSegment,
  s: number,
  sgn: number,
  rng: Random,
  zone: ZoneDef,
  width: number,
  depth: number,
  height: number,
) {
  const x = sgn * (EDGE + 0.6 + depth / 2);
  const color = rng.pick(zone.facades);
  const style = pickStyle(zone, rng);
  // republican house fronts are low (two tall floors); towers get the glass wall
  if (style === 'colonial') height = Math.min(height, 10.5);
  if (style === 'curtain') height = Math.max(height, 14);
  facades.addLocal(seg, GEO.box, s, x, height / 2 - 1.5, [depth, height + 3, width], color, {
    uvScale: [width / 12, (height + 3) / 12],
    atlas: facadeAtlasOffset(style),
  });
  // roof slab
  if (style !== 'colonial') props.addLocal(seg, GEO.box, s, x, height + 0.12, [depth + 0.4, 0.3, width + 0.4], rng.pick(zone.roofs));
  if (style === 'colonial') {
    // gabled clay-tile roof with the wide eave ("alero") over the sidewalk and wooden brackets
    const mid = sgn * (EDGE + 0.6 + depth / 2);
    const ridge = height + (depth / 2) * TILE_SLOPE;
    const slope = (dir: number, over: number, tone: string) => {
      const run = depth / 2 + over;
      const at: [number, number] = [mid + dir * (run / 2), ridge - (run / 2) * TILE_SLOPE];
      const opts = { rotZ: -dir * Math.atan(TILE_SLOPE) };
      const len = run * Math.hypot(1, TILE_SLOPE);
      props.addLocal(seg, GEO.box, s, at[0], at[1] + 0.03, [len, 0.07, width + 0.35], '#4d3324', opts);
      props.addLocal(seg, TILES, s, at[0], at[1] + 0.09, [len, 1, width + 0.4], tone, opts);
    };
    slope(-sgn, 1.3, rng.pick(['#a4502c', '#9c4a2b', '#b05c36']));
    slope(sgn, 0.3, '#93462a');
    props.addLocal(seg, GABLE, s, mid, height - 0.02, [depth, (depth / 2) * TILE_SLOPE, width - 0.05], shade(color, 0.92));
    props.addLocal(seg, GEO.cylLow, s, mid, ridge + 0.12, [0.16, width + 0.4, 0.16], '#8a4327', { rotX: Math.PI / 2 });
    for (let k = 0; k < 7; k++) props.addLocal(seg, GEO.box, s - width / 2 + 0.6 + k * ((width - 1.2) / 6), sgn * (EDGE + 0.05), height - 0.22, [1.1, 0.12, 0.1], '#5a3a22', { rotZ: sgn * Math.atan(TILE_SLOPE) });
  } else {
    // parapet around the roof terrace
    props.addLocal(seg, GEO.box, s, sgn * (EDGE + 0.65), height + 0.5, [0.15, 0.6, width + 0.3], shade(color, 0.92));
    roofClutter(props, seg, s, x, height + 0.27, width, depth, rng);
  }
  // ground floor: shop front with a rolling steel shutter or a lit display window
  const shop = rng.pick(['#ff5d5d', '#ffd23f', '#3ec1d3', '#7ed957', '#ff8a3d', '#ffffff']);
  props.addLocal(seg, GEO.box, s, sgn * (EDGE + 0.62), 1.4, [0.1, 2.8, width * 0.96], shade(color, 0.8));
  storefront(props, glow, seg, s, sgn, width, rng, zone.night === true);
  if (zone.id !== 'poblado' || rng.chance(0.3)) {
    props.addLocal(seg, GEO.box, s, sgn * (EDGE - 0.4), 2.9, [1.8, 0.12, width * 0.85], shop, { rotZ: sgn * 0.25 });
    // sign over the door
    props.addLocal(seg, GEO.box, s, sgn * (EDGE + 0.5), 3.6, [0.15, 0.8, width * 0.6], rng.pick(['#ffffff', '#ffe66d', '#ff6b6b', '#4ecdc4']));
  }
  if (zone.id === 'tranvia' && rng.chance(0.7)) {
    // traditional wooden balconies
    for (let f = 1; f <= Math.min(3, Math.floor(height / 3.5)); f++) {
      props.addLocal(seg, GEO.box, s, sgn * (EDGE + 0.1), f * 3.3 + 1.2, [1.1, 0.9, width * 0.6], '#7a4a24');
    }
  }
  if (zone.night) {
    // neon sign
    if (rng.chance(0.6)) glow.addLocal(seg, GEO.box, s + rng.range(-2, 2), sgn * (EDGE + 0.45), rng.range(4, 8), [0.1, 0.6, 2.8], rng.pick(NEON));
  }
}

const PETALS = ['#e23b5a', '#f5c531', '#f4f1ea', '#e8792b', '#a44fc4', '#f08fb8', '#4f6fd8'];
/** One bloom: a soft round head, seen from metres away. */
const BLOOM = new THREE.SphereGeometry(1, 7, 4).scale(1, 0.7, 1);
/** A flower farm: rows of one colour each behind a wooden fence, with trees at the back. */
function flowerField(props: MeshBuilder, seg: TrackSegment, s0: number, width: number, sgn: number, rng: Random, plant: Planter) {
  for (let r = 0; r < 4; r++) {
    const x = sgn * (EDGE + 1.6 + r * 1.35);
    const color = rng.pick(PETALS);
    props.addLocal(seg, GEO.sphereLow, s0 + width / 2, x, 0.02, [0.42, 0.34, width / 2], '#4c6b3a');
    const n = Math.round(width * 3.4);
    for (let i = 0; i < n; i++) {
      const s = s0 + ((i + rng.range(0.1, 0.9)) / n) * width;
      const edge = Math.abs((s - s0) / width - 0.5) * 2;
      const size = rng.range(0.07, 0.13);
      props.addLocal(seg, BLOOM, s, x + rng.range(-0.3, 0.3), 0.12 + 0.3 * Math.sqrt(1 - edge * edge * 0.9) + rng.range(-0.04, 0.05), [size, size, size], shade(color, rng.range(0.82, 1.08)), { rotX: rng.range(-0.35, 0.35), rotZ: rng.range(-0.35, 0.35) });
    }
  }
  for (let s = s0; s <= s0 + width; s += 2) {
    props.addLocal(seg, GEO.cylLow, Math.min(s, s0 + width), sgn * (EDGE + 0.35), 0.45, [0.05, 1.1, 0.05], '#7b6146');
  }
  for (const y of [0.45, 0.82]) props.addLocal(seg, GEO.box, s0 + width / 2, sgn * (EDGE + 0.35), y, [0.04, 0.08, width], '#8d7253');
  if (rng.chance(0.8)) plant(rng.chance(0.25) ? 'blossom' : 'leafy', s0 + rng.range(1, width - 1), sgn * (EDGE + rng.range(8, 11)), rng.range(1, 1.45), rng.pick(LEAF));
}

/** Stacked exposed-brick houses climbing the hill (metrocable / comuna 13). */
function hillsideHouses(
  facades: MeshBuilder,
  walls: MeshBuilder,
  props: MeshBuilder,
  seg: TrackSegment,
  s: number,
  width: number,
  sgn: number,
  rng: Random,
  zone: ZoneDef,
  density: number,
) {
  const rows = density < 0.7 ? 2 : 3;
  for (let r = 0; r < rows; r++) {
    const depth = rng.range(5, 7);
    const h = rng.range(zone.buildingHeight[0], zone.buildingHeight[1]);
    const x = sgn * (EDGE + 0.6 + depth / 2 + r * 7.5);
    const lift = r * 4.5 - 1.5;
    const painted = zone.id === 'comuna13' || rng.chance(0.25);
    const ss = s + rng.range(-1, 1) + r * 1.3;
    if (painted) {
      facades.addLocal(seg, GEO.box, ss, x, lift + h / 2, [depth, h, width * 0.95], rng.pick(zone.facades), { uvScale: [width / 12, h / 12], atlas: facadeAtlasOffset('stucco') });
    } else {
      walls.addLocal(seg, GEO.box, ss, x, lift + h / 2, [depth, h, width * 0.95], rng.pick(['#ffffff', '#f3e1d2', '#ffe8d6']), { uvScale: [width / 8, h / 8] });
    }
    // corrugated roof / terrace
    props.addLocal(seg, GEO.box, ss, x, lift + h + 0.1, [depth + 0.5, 0.2, width], rng.pick(zone.roofs), { rotX: rng.range(-0.012, 0.012) });
    if (rng.chance(0.35)) props.addLocal(seg, GEO.box, ss, x - sgn * 1, lift + h + 0.6, [0.2, 1, 3], '#e5e5e5');
    if (!painted) {
      // unfinished next floor: rebar sticking out of the concrete columns, the classic
      // "we'll keep building when the money comes" look of the barrios
      for (const dz of [-width * 0.45, width * 0.45]) {
        for (const dx of [-depth * 0.45, depth * 0.45]) {
          for (let k = 0; k < 3; k++) {
            props.addLocal(seg, GEO.cylLow, ss + dz + (k - 1) * 0.08, x + dx, lift + h + 0.6, [0.02, 1.0, 0.02], '#5a3b2a', { rotZ: (k - 1) * 0.08 });
          }
        }
      }
    }
    roofClutter(props, seg, ss, x, lift + h + 0.2, width, depth, rng, 0.5);
    // laundry line with colourful clothes
    if (r === 0 && rng.chance(0.4)) {
      for (let k = 0; k < 4; k++) props.addLocal(seg, GEO.box, ss - 2 + k * 1.1, sgn * (EDGE + 0.4), 2.3, [0.05, 0.6, 0.7], rng.pick(['#ff5d8f', '#3ec1d3', '#ffd23f', '#ffffff']));
    }
  }
}

function sidewalkProps(props: MeshBuilder, glow: MeshBuilder, graffiti: MeshBuilder, seg: TrackSegment, rng: Random, zone: ZoneDef, density: number, plant: Planter, person: Greeter, stand: Stander) {
  const L = seg.length;
  const z = zone.id;
  const step = 11 / density;
  let lastPost: number | null = null;
  for (let s = rng.range(3, 8); s < L - 3; s += step * rng.range(0.8, 1.3)) {
    for (const sgn of [-1, 1] as const) {
      const x = sgn * (RH + 0.7);
      const r = rng.next();
      if (r < 0.35) {
        // lamp / utility post
        props.addLocal(seg, GEO.cyl, s, x, CURB + 3.2, [0.1, 6.4, 0.1], '#5b5f66');
        props.addLocal(seg, GEO.box, s, x - sgn * 0.6, CURB + 6.3, [1.4, 0.08, 0.08], '#5b5f66');
        props.addLocal(seg, GEO.rbox, s, x - sgn * 1.35, CURB + 6.31, [0.62, 0.12, 0.26], '#43474d');
        glow.addLocal(seg, GEO.box, s, x - sgn * 1.4, CURB + 6.245, [0.44, 0.03, 0.19], z === 'poblado' ? '#ffd28a' : '#fff1c1');
        if ((z === 'centro' || z === 'metrocable' || z === 'comuna13') && lastPost !== null && sgn === 1) {
          // the famous tangle of overhead cables
          const mid = (lastPost + s) / 2;
          const span = s - lastPost;
          for (let k = 0; k < 3; k++) props.addLocal(seg, GEO.box, mid, x - 0.1 * k, CURB + 5.6 - k * 0.25, [0.04, 0.04, span], '#1d1d1d');
          if (rng.chance(0.5)) props.addLocal(seg, GEO.box, s, 0, CURB + 5.9, [RH * 2 + 1.4, 0.04, 0.04], '#1d1d1d');
        }
        if (sgn === 1) lastPost = s;
      } else if (r < 0.6) {
        // street trees in their planting square: guayacanes in bloom, leafy ones, palms in El Poblado
        const tx = sgn * (EDGE - 0.9);
        props.addLocal(seg, GEO.box, s, tx, CURB + 0.01, [1.1, 0.03, 1.1], '#5a4632');
        if (z === 'poblado' && rng.chance(0.6)) plant('palm', s, tx, rng.range(0.9, 1.15), rng.pick(PALM));
        else {
          const bloom = rng.chance(0.4);
          plant(bloom ? 'blossom' : 'leafy', s, tx, rng.range(0.9, 1.2), rng.pick(bloom ? GUAYACAN : LEAF));
        }
        if (rng.chance(0.5)) plant('shrub', s + 0.5, tx, rng.range(0.6, 0.9), rng.pick(LEAF));
      } else if (r < 0.75 && (z === 'centro' || z === 'tranvia' || z === 'estadio')) {
        // street vendor: umbrella + cart
        const vx = sgn * (EDGE - 1.2);
        stand('stall', s, vx);
        person(s + 1.3, vx);
      } else if (r < 0.85 && (z === 'poblado' || z === 'tranvia' || z === 'estadio')) {
        // café tables with parasols
        const cx = sgn * (EDGE - 1.2);
        stand('cafe', s, cx);
        if (rng.chance(0.6)) person(s + 1.2, cx);
      } else if (r < (z === 'comuna13' ? 0.78 : 0.92)) {
        const px = sgn * (EDGE - rng.range(0.6, 1.9));
        const mood = rng.next();
        if (mood < 0.45) person(s, px, rng.chance(0.5) ? 0 : Math.PI); // on their way
        else if (mood < 0.7) {
          // two neighbours chatting
          person(s, px, Math.PI + rng.range(-0.3, 0.3));
          person(s + 1.0, px + rng.range(-0.15, 0.15), rng.range(-0.3, 0.3));
        } else person(s, px);
      } else if (z === 'comuna13') {
        // painted wall segment with graffiti
        graffiti.addLocal(seg, GEO.box, s, sgn * (EDGE - 0.15), CURB + 1.2, [0.2, 2.4, 6], '#ffffff', { uvScale: [1, 1] });
      }
    }
    // tram catenary: poles both sides + overhead wire across
    if (z === 'tranvia' && rng.chance(0.6)) {
      for (const sgn of [-1, 1]) props.addLocal(seg, GEO.cylLow, s, sgn * (RH + 0.4), CURB + 3, [0.09, 6, 0.09], '#2f3640');
      props.addLocal(seg, GEO.box, s, 0, CURB + 5.7, [RH * 2 + 1, 0.05, 0.05], '#2f3640');
    }
    // comuna 13 bunting
    if (z === 'comuna13' && rng.chance(0.5)) {
      for (let k = -5; k <= 5; k++) props.addLocal(seg, GEO.cone, s, k * 0.75, CURB + 5.2 - Math.cos((k / 5) * 1.2) * 0.4, [0.2, 0.35, 0.05], NEON[(k + 10) % NEON.length], { rotX: Math.PI });
    }
  }
  // comuna 13 outdoor escalator: orange canopy climbing next to the street
  if (z === 'comuna13' && seg.length > 40 && rng.chance(0.6)) {
    const sgn = rng.chance(0.5) ? 1 : -1;
    const ex = sgn * (EDGE + 3.5);
    for (let k = 0; k < 6; k++) {
      const s = 8 + k * 4;
      props.addLocal(seg, GEO.box, s, ex, 0.6 + k * 1.2, [2, 0.25, 4.2], '#8d8f94', { rotX: -0.28 });
      props.addLocal(seg, GEO.box, s, ex, 3.2 + k * 1.2, [2.6, 0.12, 4.4], '#ff7a1a', { rotX: -0.28 });
      for (const d of [-1.2, 1.2]) props.addLocal(seg, GEO.cylLow, s, ex + d, 1.9 + k * 1.2, [0.06, 2.6, 0.06], '#555');
    }
  }
}

function statue(props: MeshBuilder, seg: TrackSegment, s: number, x: number, rng: Random) {
  const bronze = '#7a5a2a';
  props.addLocal(seg, GEO.box, s, x, CURB + 0.6, [2.0, 1.2, 2.0], '#d8d2c8');
  const kind = rng.int(0, 1);
  if (kind === 0) {
    // round seated figure
    props.addLocal(seg, GEO.sphere, s, x, CURB + 2.2, [0.95, 0.9, 0.85], bronze);
    props.addLocal(seg, GEO.sphere, s, x, CURB + 3.35, [0.42, 0.45, 0.42], bronze);
    props.addLocal(seg, GEO.sphere, s - 0.5, x, CURB + 1.5, [0.45, 0.35, 0.6], bronze);
    props.addLocal(seg, GEO.sphere, s + 0.5, x, CURB + 1.5, [0.45, 0.35, 0.6], bronze);
  } else {
    // chunky bird
    props.addLocal(seg, GEO.sphere, s, x, CURB + 2.1, [1.0, 0.75, 0.7], bronze);
    props.addLocal(seg, GEO.sphere, s - 0.9, x, CURB + 2.7, [0.38, 0.38, 0.38], bronze);
    props.addLocal(seg, GEO.cone, s - 1.35, x, CURB + 2.7, [0.12, 0.4, 0.12], bronze, { rotZ: Math.PI / 2 });
  }
}

function tower(props: MeshBuilder, seg: TrackSegment, s: number, x: number, cy: number) {
  seg.sample(s, frame);
  const base = frame.y - 1.5;
  const h = cy + 2 - base;
  props.addLocal(seg, GEO.box, s, x, 0, [1.0, h, 1.0], '#e6e6e6', { absoluteY: base + h / 2 });
  props.addLocal(seg, GEO.box, s, x, 0, [4.4, 0.5, 0.8], '#f2b705', { absoluteY: cy + 1.6 });
  props.addLocal(seg, GEO.cyl, s, x - 1.6, 0, [0.5, 0.25, 0.5], '#333', { absoluteY: cy + 1.4, rotZ: Math.PI / 2 });
  props.addLocal(seg, GEO.cyl, s, x + 1.6, 0, [0.5, 0.25, 0.5], '#333', { absoluteY: cy + 1.4, rotZ: Math.PI / 2 });
}

/** Black plastic water tanks, satellite dishes, antennas and a clothesline on the roof terrace. */
function roofClutter(props: MeshBuilder, seg: TrackSegment, s: number, x: number, y: number, width: number, depth: number, rng: Random, p = 1) {
  if (rng.chance(0.65 * p)) {
    const ts = s + rng.range(-width * 0.3, width * 0.3);
    const tx = x + rng.range(-depth * 0.25, depth * 0.25);
    props.addLocal(seg, GEO.cyl, ts, tx, y + 0.65, [0.6, 1.2, 0.6], '#1b1c1e');
    props.addLocal(seg, GEO.cyl, ts, tx, y + 1.3, [0.42, 0.1, 0.42], '#2a2b2e');
    // ribs of the tank
    for (const dy of [0.35, 0.8]) props.addLocal(seg, GEO.cyl, ts, tx, y + dy, [0.62, 0.05, 0.62], '#101113');
  }
  if (rng.chance(0.4 * p)) {
    const ds = s + rng.range(-width * 0.35, width * 0.35);
    const dx = x + rng.range(-depth * 0.3, depth * 0.3);
    props.addLocal(seg, GEO.cylLow, ds, dx, y + 0.45, [0.03, 0.9, 0.03], '#8a8f96');
    props.addLocal(seg, GEO.sphereLow, ds, dx, y + 1.0, [0.38, 0.38, 0.1], '#e8e8e8', { yaw: rng.range(0, 6.28), rotX: -0.6 });
  }
  if (rng.chance(0.35 * p)) {
    const as = s + rng.range(-width * 0.4, width * 0.4);
    props.addLocal(seg, GEO.cylLow, as, x, y + 1.2, [0.025, 2.4, 0.025], '#6b6f75');
    for (let k = 0; k < 3; k++) props.addLocal(seg, GEO.box, as, x, y + 1.6 + k * 0.3, [0.9 - k * 0.2, 0.025, 0.025], '#6b6f75');
  }
}

/** Ground-floor shop: steel rolling shutter ("cortina metálica") or an open front with goods. */
function storefront(props: MeshBuilder, glow: MeshBuilder, seg: TrackSegment, s: number, sgn: number, width: number, rng: Random, night: boolean) {
  const fx = sgn * (EDGE + 0.55);
  const ww = width * 0.8;
  if (rng.chance(night ? 0.5 : 0.3)) {
    // closed: corrugated shutter with ribs and a lock at the bottom
    props.addLocal(seg, GEO.box, s, fx, 1.25, [0.06, 2.5, ww], '#9aa0a6');
    for (let k = 0; k < 10; k++) props.addLocal(seg, GEO.box, s, fx - sgn * 0.04, 0.2 + k * 0.24, [0.03, 0.05, ww], '#7d838a');
    props.addLocal(seg, GEO.box, s, fx - sgn * 0.05, 2.6, [0.25, 0.3, ww + 0.1], '#6b7177');
    props.addLocal(seg, GEO.box, s, fx - sgn * 0.06, 0.15, [0.05, 0.12, 0.2], '#d4af37');
    // a tag on the shutter
    if (rng.chance(0.5)) props.addLocal(seg, GEO.box, s + rng.range(-ww * 0.3, ww * 0.3), fx - sgn * 0.045, rng.range(0.8, 1.8), [0.01, 0.4, rng.range(0.8, 1.6)], rng.pick(['#111', '#e11d48', '#2563eb']));
  } else {
    // open: dark interior, door frame and goods stacked at the entrance
    props.addLocal(seg, GEO.box, s, fx, 1.25, [0.04, 2.5, ww], '#1d1f24');
    props.addLocal(seg, GEO.box, s, fx - sgn * 0.05, 2.55, [0.08, 0.1, ww + 0.1], '#c0c4c8');
    for (const dz of [-ww / 2, ww / 2]) props.addLocal(seg, GEO.box, s + dz, fx - sgn * 0.05, 1.25, [0.08, 2.5, 0.1], '#c0c4c8');
    // wooden crates of fruit tilted towards the street
    const fruit = ['#d8402c', '#eab024', '#6f9f35', '#e8812a', '#8c3a5a', '#b9c94a'];
    for (let k = 0; k < 4; k++) {
      const cs = s - ww * 0.36 + k * 0.56;
      const cx = fx - sgn * 0.5;
      const color = rng.pick(fruit);
      props.addLocal(seg, GEO.box, cs, cx, CURB + 0.22, [0.5, 0.44, 0.5], '#8f6d47');
      for (const [dx, ds] of [[0.27, 0], [-0.27, 0], [0, 0.27], [0, -0.27]]) props.addLocal(seg, GEO.box, cs + ds, cx + dx, CURB + 0.52, [dx ? 0.03 : 0.56, 0.16, ds ? 0.03 : 0.56], '#a98357');
      for (let f = 0; f < 9; f++) props.addLocal(seg, FRUIT, cs - 0.16 + (f % 3) * 0.16, cx - 0.16 + Math.floor(f / 3) * 0.16, CURB + 0.54 + rng.range(0, 0.05), [0.095, 0.09, 0.095], shade(color, rng.range(0.85, 1.1)));
    }
    if (night) glow.addLocal(seg, GEO.box, s, fx - sgn * 0.02, 1.4, [0.02, 1.9, ww * 0.9], '#ffe2b0');
  }
}
