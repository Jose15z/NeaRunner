import { CONFIG, LANE_X } from '../core/GameConfig';

export type PlayerAction =
  | 'idle'
  | 'run'
  | 'sprint'
  | 'jump'
  | 'fall'
  | 'slide'
  | 'stumble'
  | 'turn'
  | 'moto'
  | 'wheelie'
  | 'cable'
  | 'caught'
  | 'celebrate';

/** Pure movement state in local track space (lateral x, height y over the surface). */
export class PlayerMovement {
  lane = 1;
  prevLane = 1;
  x = 0;
  /** lateral velocity, for body lean */
  vx = 0;
  y = 0;
  vy = 0;
  grounded = true;
  /** height of the surface under the player (road = 0, bus roof = 2.9 …) */
  groundY = 0;
  slideTimer = 0;
  /** queued slide while airborne (fast-fall) */
  slideQueued = false;
  airTime = 0;
  laneTimer = 0;
  jumpCount = 0;
  maxJumps = 1;
  /** multiplies the take-off speed (flying sneakers) */
  jumpBoost = 1;
  /** multiplies how long a slide lasts (wet road) */
  slideBoost = 1;

  reset() {
    this.lane = 1;
    this.prevLane = 1;
    this.x = 0;
    this.vx = 0;
    this.y = 0;
    this.vy = 0;
    this.grounded = true;
    this.groundY = 0;
    this.slideTimer = 0;
    this.slideQueued = false;
    this.airTime = 0;
    this.laneTimer = 0;
    this.jumpCount = 0;
    this.jumpBoost = 1;
    this.slideBoost = 1;
  }

  get sliding() {
    return this.slideTimer > 0;
  }

  get height() {
    return this.sliding ? CONFIG.playerSlideHeight : CONFIG.playerHeight;
  }

  changeLane(dir: -1 | 1, lanes: 1 | 3 = 3): boolean {
    const target = this.lane + dir;
    if (target < 0 || target > 2) return false;
    if (lanes === 1 && target !== 1) return false;
    this.prevLane = this.lane;
    this.lane = target;
    this.laneTimer = CONFIG.laneChangeTime;
    return true;
  }

  /** Bounce back to the previous lane after a side hit. */
  bounceBack() {
    const l = this.lane;
    this.lane = this.prevLane;
    this.prevLane = l;
  }

  jump(): boolean {
    if (this.grounded || this.jumpCount < this.maxJumps) {
      this.vy = CONFIG.jumpVelocity * this.jumpBoost * (this.grounded ? 1 : 0.85);
      this.grounded = false;
      this.jumpCount++;
      this.slideTimer = 0;
      this.slideQueued = false;
      return true;
    }
    return false;
  }

  slide(): boolean {
    if (!this.grounded) {
      // fast fall, then slide when landing
      this.vy = Math.min(this.vy, -CONFIG.jumpVelocity * 1.2);
      this.slideQueued = true;
      return true;
    }
    this.slideTimer = CONFIG.slideDuration * this.slideBoost;
    return true;
  }

  /**
   * Integrate lateral and vertical motion. `support` is the height of the surface under the
   * player at the new position (from walkable obstacles); returns true if the player landed.
   */
  step(dt: number, support: number): { landed: boolean; hard: boolean } {
    // Lateral: critically-damped spring towards the lane centre (smooth accel + decel)
    const target = LANE_X[this.lane];
    const k = 260;
    const c = 2 * Math.sqrt(k) * 1.05;
    const ax = (target - this.x) * k - this.vx * c;
    this.vx += ax * dt;
    this.x += this.vx * dt;
    if (Math.abs(target - this.x) < 0.005 && Math.abs(this.vx) < 0.05) {
      this.x = target;
      this.vx = 0;
    }
    this.laneTimer = Math.max(0, this.laneTimer - dt);

    let landed = false;
    let hard = false;
    if (this.grounded) {
      if (support < this.y - 0.05) {
        // walked off a roof
        this.grounded = false;
        this.vy = 0;
      } else {
        this.y = support;
      }
    }
    if (!this.grounded) {
      this.airTime += dt;
      this.vy -= CONFIG.gravity * dt;
      this.y += this.vy * dt;
      if (this.y <= support && this.vy <= 0) {
        hard = this.vy < -18;
        this.y = support;
        this.vy = 0;
        this.grounded = true;
        this.jumpCount = 0;
        this.airTime = 0;
        landed = true;
        if (this.slideQueued) {
          this.slideQueued = false;
          this.slideTimer = CONFIG.slideDuration * this.slideBoost;
        }
      }
    }
    this.groundY = support;
    if (this.slideTimer > 0) this.slideTimer = Math.max(0, this.slideTimer - dt);
    return { landed, hard };
  }
}
