import { CONFIG, difficultyAt, speedAt } from './GameConfig';
import { EventBus } from './EventBus';
import { Random } from './Random';
import { TrackManager } from '../world/TrackManager';
import { makeFrame, type BranchDir, type Frame, type TrackSegment } from '../world/TrackSegment';
import { PlayerMovement, type PlayerAction } from '../player/PlayerMovement';
import { detectHit, gatherNearby, supportHeight, type HitInfo, type NearbyObstacle } from '../player/PlayerCollision';
import { ChaseManager, TAUNTS } from '../enemies/ChaseManager';
import { PowerUpManager, type TimedPower } from '../powerups/PowerUpManager';
import { ScoreSystem, emptyStats, type RunStats } from '../systems/ScoreSystem';
import { collectInSegment, type CollectEvents } from '../collectibles/CollectibleManager';
import type { ZoneId } from '../data/levels';

export type EngineStatus = 'menu' | 'running' | 'paused' | 'caught' | 'over';
export type InputAction = 'left' | 'right' | 'jump' | 'slide' | 'ability';

export interface RunSetup {
  seed: number;
  baseMultiplier: number;
  upgrades: Partial<Record<TimedPower, number>>;
  maxPitos: number;
  doubleJump: boolean;
  startShield?: boolean;
  /** a timed power active from the first metre (character perks) */
  startPower?: 'tarjeta' | 'tintico';
}

export interface Transform {
  x: number;
  y: number;
  z: number;
  heading: number;
}

const CABLE_HEIGHT = 7.6;
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/**
 * The simulation. Pure TypeScript, independent from React: the render layer reads
 * `view*` fields every frame through refs, the UI polls `stats` at a low rate.
 */
export class GameEngine {
  readonly bus = new EventBus();
  track!: TrackManager;
  seg!: TrackSegment;
  s = 0;
  readonly move = new PlayerMovement();
  readonly chase = new ChaseManager();
  readonly powers = new PowerUpManager();
  readonly score = new ScoreSystem();
  stats: RunStats = emptyStats();
  status: EngineStatus = 'menu';
  seed = 1;
  speed = 0;
  zone: ZoneId = 'centro';

  slowTimer = 0;
  stumbleTimer = 0;
  stumbleAnim = 0;
  caughtTimer = 0;
  turnAnim = 0;
  lastTurnDir: BranchDir = 'straight';
  collectAnim = 0;
  wheelie = 0;
  hitShake = 0;

  /** it is raining (the render layer fades it in and out) */
  raining = false;
  /** distance at which the weather changes next */
  private weatherAt = 0;

  decisionActive = false;
  decisionOptions: BranchDir[] = [];
  turnChoice: BranchDir | null = null;

  action: PlayerAction = 'idle';

  /** outputs for rendering */
  readonly viewPlayer: Transform & { slope: number; lean: number } = { x: 0, y: 0, z: 0, heading: 0, slope: 0, lean: 0 };
  readonly viewPursuer: Transform & { speed: number } = { x: 0, y: 0, z: 0, heading: 0, speed: 0 };
  pursuerGap: number = CONFIG.chaseStart;
  pursuerX = 0;
  readonly frame: Frame = makeFrame();

  private nearby: NearbyObstacle[] = [];
  private inputs: InputAction[] = [];
  private rng = new Random(7);
  private collectOut: CollectEvents = { coins: 0, pickups: [] };
  private setup: RunSetup | null = null;
  private neaLineTimer = 0;

  constructor(seed = 20251) {
    this.prepare(seed);
  }

  /** Build a fresh track and reset everything (used for the menu and before each run). */
  prepare(seed: number) {
    this.seed = seed;
    this.track = new TrackManager(seed);
    this.seg = this.track.route[0];
    this.s = 32;
    this.move.reset();
    this.chase.reset(seed);
    this.powers.reset({}, 1);
    this.score.reset(1);
    this.stats = emptyStats();
    this.speed = 0;
    this.zone = this.seg.zone;
    this.slowTimer = 0;
    this.stumbleTimer = 0;
    this.stumbleAnim = 0;
    this.caughtTimer = 0;
    this.turnAnim = 0;
    this.wheelie = 0;
    this.hitShake = 0;
    this.raining = false;
    this.weatherAt = new Random(seed ^ 0x5a1).range(CONFIG.rainEvery[0], CONFIG.rainEvery[1]);
    this.decisionActive = false;
    this.decisionOptions = [];
    this.turnChoice = null;
    this.inputs.length = 0;
    this.rng = new Random(seed ^ 0x1e);
    this.pursuerGap = 3.2;
    this.pursuerX = 0;
    this.track.ensureAhead(this.seg, this.s);
    this.action = 'idle';
    this.computeView(0);
  }

  start(setup: RunSetup) {
    this.setup = setup;
    this.prepare(setup.seed);
    this.powers.reset(setup.upgrades, setup.maxPitos);
    this.move.maxJumps = setup.doubleJump ? 2 : 1;
    if (setup.startShield) this.powers.shield = true;
    if (setup.startPower) this.powers.apply(setup.startPower);
    this.score.reset(setup.baseMultiplier);
    this.status = 'running';
    this.speed = CONFIG.baseSpeed * 0.6;
    this.bus.emit({ type: 'start' });
    this.say('cobradora', TAUNTS.start[this.rng.int(0, TAUNTS.start.length - 1)]);
  }

  restart() {
    if (this.setup) this.start({ ...this.setup, seed: (this.setup.seed * 16807 + 11) % 2147483647 });
  }

  pause() {
    if (this.status === 'running') this.status = 'paused';
  }

  resume() {
    if (this.status === 'paused') this.status = 'running';
  }

  toMenu() {
    this.status = 'menu';
    this.prepare(this.seed);
  }

  input(a: InputAction) {
    if (this.status === 'running' && this.inputs.length < 6) this.inputs.push(a);
  }

  get difficulty() {
    return difficultyAt(this.stats.distance);
  }

  get flying() {
    return this.powers.cableBlend > 0;
  }

  get onMoto() {
    return this.powers.has('moto');
  }

  update(dt: number) {
    dt = Math.min(dt, 1 / 20);
    if (this.status === 'running' || this.status === 'caught') {
      const steps = Math.ceil(dt / (1 / 120));
      const h = dt / steps;
      for (let i = 0; i < steps; i++) this.step(h);
    }
    this.computeView(dt);
  }

  private say(who: 'cobradora' | 'nea', text: string | null) {
    if (text) this.bus.emit({ type: 'taunt', who, text });
  }

  // ───────────────────────────── simulation ─────────────────────────────
  private step(dt: number) {
    if (this.status === 'caught') {
      this.caughtTimer += dt;
      this.speed = Math.max(0, this.speed - 40 * dt);
      this.advance(this.speed * dt);
      if (this.caughtTimer > 2.4) {
        this.status = 'over';
        this.bus.emit({ type: 'gameover' });
      }
      return;
    }

    const st = this.stats;
    st.time += dt;

    // timers
    this.slowTimer = Math.max(0, this.slowTimer - dt);
    this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);
    this.stumbleAnim = Math.max(0, this.stumbleAnim - dt);
    this.turnAnim = Math.max(0, this.turnAnim - dt);
    this.collectAnim = Math.max(0, this.collectAnim - dt);
    this.wheelie = Math.max(0, this.wheelie - dt);
    this.hitShake = Math.max(0, this.hitShake - dt);
    this.neaLineTimer -= dt;

    for (const ended of this.powers.update(dt)) {
      this.bus.emit({ type: 'powerEnd', power: ended });
      if (ended === 'metrocable' || ended === 'moto') this.powers.invulnerable = Math.max(this.powers.invulnerable, 1.6);
    }

    // speed
    let target = speedAt(st.distance);
    if (this.onMoto) target *= 1.12;
    if (this.powers.has('metrocable')) target *= 1.15;
    if (this.slowTimer > 0) target *= 0.55;
    this.speed += (target - this.speed) * Math.min(1, dt * (this.slowTimer > 0 ? 8 : 2.2));

    this.move.jumpBoost = this.powers.has('tenis') && !this.onMoto ? CONFIG.tenisJump : 1;
    this.move.slideBoost = this.raining ? CONFIG.wetSlide : 1;
    this.processInputs();

    // forward motion (compensated so the speed along every lane is the same on curves)
    const meters = this.speed * dt;
    this.advance(meters);
    st.distance += meters;
    this.updateWeather(meters);
    this.updateTraffic(dt);

    // world maintenance
    this.track.ensureAhead(this.seg, this.s);
    this.track.cleanup(this.seg, this.s);
    this.updateDecisionWindow();

    // vertical + lateral motion with support from roofs/ramps
    const prev = this.track.prevOnRoute(this.seg);
    const next = this.track.nextOnRoute(this.seg);
    gatherNearby([prev ?? null, this.seg, next ?? null].filter(Boolean) as TrackSegment[], this.s + (prev ? prev.length : 0), this.nearby);

    let support: number;
    const flying = this.flying;
    if (flying) {
      support = this.powers.has('metrocable') ? CABLE_HEIGHT * easeInOut(this.powers.cableBlend) : 0;
      if (!this.powers.has('metrocable')) support = supportHeight(this.nearby, this.move.x, this.move.y);
    } else {
      support = supportHeight(this.nearby, this.move.x, this.move.y);
    }
    const res = this.move.step(dt, support);
    if (res.landed && !flying) {
      if (support > 2) st.roofs++;
      this.bus.emit({ type: 'land', hard: res.hard });
    }

    // collisions
    if (!this.powers.has('metrocable') && this.powers.invulnerable <= 0) {
      const hit = detectHit(this.nearby, this.move);
      if (hit) this.handleHit(hit);
    }
    this.countDodges();
    this.collect(dt);

    // chase
    const taunt = this.chase.update(dt, this.difficulty, this.slowTimer > 0);
    this.say('cobradora', taunt);
    if (this.chase.mood === 'caught') this.caught();

    // score
    const streakUp = this.score.update(st, dt, meters, this.powers.has('tintico'));
    if (streakUp) this.bus.emit({ type: 'streak', level: streakUp });

    // zone change
    if (this.seg.zone !== this.zone) {
      this.zone = this.seg.zone;
      st.zonesVisited++;
      this.bus.emit({ type: 'zone', zone: this.zone });
    }
  }

  /** Medellín weather: a sudden shower every so often, gone as fast as it came. */
  private updateWeather(meters: number) {
    if (this.raining) this.stats.rainMetres += meters;
    if (this.stats.distance < this.weatherAt) return;
    this.raining = !this.raining;
    const [a, b] = this.raining ? CONFIG.rainLength : CONFIG.rainEvery;
    this.weatherAt = this.stats.distance + this.rng.range(a, b);
    this.bus.emit({ type: 'rain', on: this.raining });
  }

  private advance(meters: number) {
    const k = this.seg.curvature;
    const factor = Math.max(0.4, 1 + k * this.move.x);
    this.s += meters / factor;
    let guard = 0;
    while (this.s > this.seg.length && guard++ < 8) {
      let next = this.track.nextOnRoute(this.seg);
      if (!next) {
        if (!this.seg.isJunction) {
          // should not happen; generate defensively
          this.track.ensureAhead(this.seg, this.s);
          next = this.track.nextOnRoute(this.seg);
          if (!next) {
            this.s = this.seg.length;
            return;
          }
        } else {
          next = this.resolveJunction(this.seg);
        }
      }
      this.s -= this.seg.length;
      this.seg = next;
    }
  }

  private resolveJunction(j: TrackSegment): TrackSegment {
    if (j.children.length === 0) this.track.ensureAhead(j, j.length);
    const options = j.children.map((c) => c.branchDir!) as BranchDir[];
    let dir = this.turnChoice;
    if (!dir || !options.includes(dir)) {
      if (this.powers.has('metrocable') || this.status === 'caught') {
        dir = options.includes('straight') ? 'straight' : options[0];
      } else if (options.includes('straight')) {
        dir = 'straight';
      } else {
        // T-junction and no decision: slam into the wall, then stumble around the corner
        dir = this.rng.pick(options);
        this.bus.emit({ type: 'hit', kind: 'wall', what: 'muro', absorbed: false });
        this.penalize(CONFIG.chaseMissTurn, 'front', 'muro');
      }
    }
    const chosen = this.track.commit(j, dir);
    this.turnChoice = null;
    this.decisionActive = false;
    this.bus.emit({ type: 'decisionEnd' });
    if (dir !== 'straight') {
      this.turnAnim = 0.6;
      this.lastTurnDir = dir;
      this.stats.turns++;
    }
    this.bus.emit({ type: 'turn', dir });
    return chosen;
  }

  private updateDecisionWindow() {
    const j = this.seg.isJunction && this.track.pendingJunction === this.seg ? this.seg : null;
    const inWindow = !!j && this.seg.length - this.s < CONFIG.decisionWindow;
    if (inWindow && !this.decisionActive) {
      this.decisionActive = true;
      this.decisionOptions = j!.children.map((c) => c.branchDir!) as BranchDir[];
      this.turnChoice = null;
      this.bus.emit({ type: 'decision', options: this.decisionOptions });
    } else if (!inWindow && this.decisionActive && !j) {
      this.decisionActive = false;
    }
  }

  private processInputs() {
    while (this.inputs.length) {
      const a = this.inputs.shift()!;
      switch (a) {
        case 'left':
        case 'right': {
          if (this.decisionActive) {
            const opts = this.decisionOptions;
            const want: BranchDir = a;
            const opposite: BranchDir = a === 'left' ? 'right' : 'left';
            let choice: BranchDir | null = null;
            if (this.turnChoice === opposite && opts.includes('straight')) choice = 'straight';
            else if (opts.includes(want)) choice = want;
            if (choice) {
              this.turnChoice = choice;
              this.bus.emit({ type: 'turnChoice', dir: choice });
            }
          } else {
            const dir = a === 'left' ? -1 : 1;
            if (this.move.changeLane(dir, this.seg.lanes)) this.bus.emit({ type: 'lane', dir });
          }
          break;
        }
        case 'jump':
          if (this.powers.has('metrocable')) break;
          if (this.move.jump()) {
            this.stats.jumps++;
            if (this.onMoto) this.wheelie = 0.7;
            this.bus.emit({ type: 'jump' });
          }
          break;
        case 'slide':
          if (this.powers.has('metrocable')) break;
          if (this.move.slide()) {
            this.stats.slides++;
            this.bus.emit({ type: 'slide' });
          }
          break;
        case 'ability':
          this.usePitazo();
          break;
      }
    }
  }

  private usePitazo() {
    if (this.powers.pitos <= 0) return;
    this.powers.pitos--;
    this.stats.pitazos++;
    let offset = -this.s;
    let seg: TrackSegment | null = this.seg;
    while (seg && offset < 90) {
      for (const o of seg.obstacles) {
        const ds = o.s + offset;
        if (ds > -2 && ds < 90 && o.def.id !== 'muro') {
          o.cleared = true;
          o.hit = true;
        }
      }
      offset += seg.length;
      seg = this.track.nextOnRoute(seg);
    }
    this.bus.emit({ type: 'pitazo' });
  }

  private handleHit(hit: HitInfo) {
    const o = hit.obstacle;
    const what = o.def.label;
    if (hit.kind === 'side') {
      this.move.bounceBack();
      this.powers.invulnerable = 0.3;
    } else {
      o.hit = true;
    }
    // absorbers: DT first, then the empanada
    if (this.onMoto) {
      this.powers.end('moto');
      this.powers.invulnerable = 1.4;
      if (hit.kind !== 'side') o.cleared = true;
      this.bus.emit({ type: 'hit', kind: hit.kind, what, absorbed: true });
      this.bus.emit({ type: 'powerEnd', power: 'moto' });
      return;
    }
    if (this.powers.shield) {
      this.powers.shield = false;
      this.powers.invulnerable = 1.2;
      this.stats.empanadasEaten++;
      if (hit.kind !== 'side') o.cleared = true;
      this.bus.emit({ type: 'hit', kind: hit.kind, what, absorbed: true });
      return;
    }
    this.bus.emit({ type: 'hit', kind: hit.kind, what, absorbed: false });
    if (hit.kind !== 'side') o.cleared = true;
    this.penalize(hit.kind === 'side' ? CONFIG.chaseHitSide : CONFIG.chaseHitFront, hit.kind, what);
  }

  private penalize(amount: number, kind: 'front' | 'side' | 'hole', _what: string) {
    const st = this.stats;
    st.hits++;
    this.score.resetStreak(st);
    this.hitShake = kind === 'side' ? 0.25 : 0.45;
    this.stumbleAnim = kind === 'side' ? 0.35 : 0.8;
    if (this.stumbleTimer > 0 && kind !== 'side') {
      // second real hit while still stumbling: she grabs you
      this.chase.hit(999);
    } else {
      this.chase.hit(amount);
    }
    this.stumbleTimer = CONFIG.stumbleWindow;
    if (kind !== 'side') {
      this.slowTimer = 0.9;
      this.powers.invulnerable = Math.max(this.powers.invulnerable, 0.5);
    }
    if (this.chase.mood !== 'caught') {
      this.say('cobradora', this.chase.line('hit'));
      if (this.neaLineTimer <= 0 && this.rng.chance(0.35)) {
        this.neaLineTimer = 12;
        setTimeout(() => this.say('nea', this.rng.pick(TAUNTS.nea)), 1300);
      }
    } else {
      this.caught();
    }
  }

  private caught() {
    if (this.status !== 'running') return;
    this.status = 'caught';
    this.caughtTimer = 0;
    this.chase.mood = 'caught';
    this.powers.active.clear();
    this.bus.emit({ type: 'caught' });
    this.say('cobradora', this.chase.line('caught', true));
  }

  private countDodges() {
    for (const { o, ds } of this.nearby) {
      if (o.passed || ds > -o.halfD - 0.8) continue;
      o.passed = true;
      if (o.hit || o.cleared || o.def.passage === 'ramp' || o.def.id === 'muro') continue;
      this.stats.dodged++;
      if (o.def.isBus) this.stats.busesDodged++;
      if (o.def.passage === 'block' && Math.abs(o.x - this.move.x) < 2.6 && this.move.y < o.top) {
        this.bus.emit({ type: 'near', what: o.def.label });
      }
      this.bus.emit({ type: 'dodge', what: o.def.label, isBus: !!o.def.isBus });
    }
    // activate oncoming traffic
    for (const { o, ds } of this.nearby) {
      if (!o.active && o.def.speed && ds < o.activateAt) o.active = true;
    }
  }

  /** move active traffic (runs on every live segment so obstacles keep moving even far ahead) */
  updateTraffic(dt: number) {
    if (this.status !== 'running') return;
    let seg: TrackSegment | null = this.seg;
    let n = 0;
    while (seg && n++ < 4) {
      for (const o of seg.obstacles) {
        if (o.active && o.def.speed && !o.hit) o.s -= o.def.speed * dt;
      }
      seg = this.track.nextOnRoute(seg);
    }
  }

  private collect(dt: number) {
    const out = this.collectOut;
    out.coins = 0;
    out.pickups.length = 0;
    const magnet = this.powers.has('tarjeta') ? 13 : 0;
    let seg: TrackSegment | null = this.seg;
    let offset = -this.s;
    let n = 0;
    const prev = this.track.prevOnRoute(this.seg);
    if (prev) collectInSegment(prev, -this.s - prev.length, this.move.x, this.move.y, magnet, dt, out);
    while (seg && n++ < 3) {
      collectInSegment(seg, offset, this.move.x, this.move.y, magnet, dt, out);
      offset += seg.length;
      seg = this.track.nextOnRoute(seg);
    }
    if (out.coins) {
      this.stats.coins += out.coins;
      this.score.addCoins(out.coins, this.stats.multiplier);
      this.collectAnim = 0.25;
      this.bus.emit({ type: 'coin', count: out.coins });
    }
    for (const p of out.pickups) {
      if (this.powers.apply(p)) {
        this.stats.pickups++;
        if (p === 'metrocable') {
          this.stats.cableUses++;
          this.spawnSkyCoins();
          this.say('cobradora', this.chase.line('cable', true));
        }
        if (p === 'moto') {
          this.stats.motoUses++;
          this.say('cobradora', this.chase.line('moto'));
        }
        if (p === 'abono') {
          this.stats.payments++;
          this.chase.pay(CONFIG.abonoRelief);
          this.say('cobradora', this.chase.line('abono', true));
        }
        this.bus.emit({ type: 'powerup', power: p });
      } else {
        // duplicate pickup → bonus coins
        this.stats.coins += 10;
        this.bus.emit({ type: 'coin', count: 10 });
      }
    }
  }

  /** Lay a wavy trail of coins at cable height along the route ahead. */
  private spawnSkyCoins() {
    const total = this.powers.duration('metrocable') * speedAt(this.stats.distance) * 1.1;
    let seg: TrackSegment | null = this.seg;
    let startS = this.s + 14;
    let covered = 0;
    let lane = this.move.lane;
    let k = 0;
    while (seg && covered < total) {
      for (let s = startS; s < seg.length && covered < total; s += 2.6) {
        if (k++ % 14 === 0 && this.rng.chance(0.7)) lane = Math.max(0, Math.min(2, lane + this.rng.pick([-1, 1])));
        seg.coins.push({ s, x: [-CONFIG.laneWidth, 0, CONFIG.laneWidth][lane], y: CABLE_HEIGHT + 0.2, collected: false });
        covered += 2.6;
      }
      startS = 0;
      seg.coinsVersion++;
      seg = this.track.nextOnRoute(seg);
    }
  }

  // ───────────────────────────── view ─────────────────────────────
  private computeView(dt: number) {
    const f = this.seg.sample(this.s, this.frame);
    const p = this.viewPlayer;
    p.x = f.x + f.rx * this.move.x;
    p.z = f.z + f.rz * this.move.x;
    p.y = f.y + this.move.y;
    p.heading = f.heading;
    p.slope = f.slope;
    p.lean = Math.max(-1, Math.min(1, -this.move.vx / 14));

    // pursuer follows the exact route behind the player
    let gapTarget = this.chase.visualGap;
    if (this.status === 'menu') gapTarget = 3.4;
    if (this.status === 'caught') gapTarget = 0.9;
    if (this.flying) gapTarget = Math.max(gapTarget, 6);
    this.pursuerGap += (gapTarget - this.pursuerGap) * Math.min(1, dt * (this.status === 'caught' ? 5 : 1.6));
    this.pursuerX += (this.move.x - this.pursuerX) * Math.min(1, dt * 2.5);
    const pf = this.track.sampleAlong(this.seg, this.s, -this.pursuerGap, tmpFrame);
    const q = this.viewPursuer;
    q.x = pf.x + pf.rx * this.pursuerX;
    q.z = pf.z + pf.rz * this.pursuerX;
    q.y = pf.y;
    q.heading = pf.heading;
    q.speed = this.speed;
  }
}

const tmpFrame = makeFrame();
