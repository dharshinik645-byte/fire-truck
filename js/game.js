export const MAX_WATER_CAPACITY = 100;
export const LEVEL_2_WATER_CAPACITY = 60;
export const WATER_DRAIN_RATE = 26;
export const LEVEL_BASE_TIME = 45;
export const TOTAL_LEVELS = 2;
export const WATER_RANGE = 230;
export const WATER_NEAR_HALF_WIDTH = 6;
export const WATER_FAR_HALF_WIDTH = 26;

const LANES = [120, 220, 320, 420];
// City street geometry (matches renderer.js zones)
const BUILDING_LEFT_END = 54;
const SIDEWALK_LEFT_END = 70;
const ROAD_LEFT = 78;
const ROAD_RIGHT = 462;
const SIDEWALK_RIGHT_START = 470;
const BUILDING_RIGHT_START = 486;
const ROAD_TOP = 92;
const ROAD_BOTTOM = 784;
const LOGICAL_HEIGHT = 800;
const MAX_VX = 340;
const MAX_VY = 260;
const MIN_ROAD_SPEED = 220;
const MAX_ROAD_SPEED = 760;
const BEST_SCORE_KEY = 'fire_truck_run_best_v1';

export class Game {
  constructor(canvas, audio, callbacks) {
    this.canvas = canvas;
    this.audio = audio;
    this.callbacks = callbacks;

    this.bestScore = Number(localStorage.getItem(BEST_SCORE_KEY) || 0);
    this.input = {
      left: false,
      right: false,
      up: false,
      down: false,
      spray: false,
    };

    this.reset();
  }

  reset() {
    this.status = 'start';
    this.time = 0;
    this.score = 0;
    this.levelStartScore = 0;
    this.firesExtinguished = 0;
    this.levelStartFires = 0;
    this.level = 1;
    this.levelFires = 0;
    this.levelTargetFires = 3;
    this.timeRemaining = LEVEL_BASE_TIME;
    this.loseReason = 'HULL DESTROYED';
    this.lives = 3;

    // Guided Level 1 onboarding flags
    this.guide = {
      moved: false,
      sprayed: false,
      extinguished: false,
      bannerTimer: 0,
    };
    this.maxWater = MAX_WATER_CAPACITY;
    this.water = this.maxWater;
    this.baseSpeed = 340;
    this.speed = 340;
    this.roadOffset = 0;
    this.spawnTimer = 0.6;
    this.fireTimer = 1.0;
    this.hydrantTimer = 2.4;
    this.switchTimer = 3.5;
    this.nextSwitchId = 1;
    this.shakeTime = 0;
    this.damageFlash = 0;
    this.invulnTimer = 0;
    this.curbSparkTimer = 0;
    this.emptyWaterNoticeTimer = 0;
    this.isSpraying = false;

    this.player = {
      x: 242,
      y: 635,
      width: 56,
      height: 100,
      vx: 0,
      vy: 0,
      tilt: 0,
    };

    this.entities = [];
    this.particles = [];
    this.popups = [];
  }

  start() {
    this.reset();
    this.status = 'playing';
    this.seedStarterStage();
    this.audio.startSiren();
    this.callbacks.onStateChange(this.status);
  }

  restartCurrentLevel() {
    const targetLevel = this.level;
    const savedScore = targetLevel > 1 ? this.levelStartScore : 0;
    const savedFires = targetLevel > 1 ? this.levelStartFires : 0;

    this.reset();

    this.level = targetLevel;
    this.score = savedScore;
    this.levelStartScore = savedScore;
    this.firesExtinguished = savedFires;
    this.levelStartFires = savedFires;
    this.levelFires = 0;
    this.levelTargetFires = 2 + targetLevel;
    this.timeRemaining = LEVEL_BASE_TIME + (targetLevel - 1) * 5;
    this.maxWater = targetLevel >= 2 ? LEVEL_2_WATER_CAPACITY : MAX_WATER_CAPACITY;
    this.water = this.maxWater;
    this.baseSpeed = targetLevel === 1 ? 300 : 390;
    this.speed = this.baseSpeed;
    this.input = { left: false, right: false, up: false, down: false, spray: false };

    this.status = 'playing';
    if (targetLevel === 1) {
      this.seedStarterStage();
    } else {
      this.seedLevel2Stage();
    }

    this.audio.startSiren();
    this.callbacks.onStateChange(this.status);
  }

  seedStarterStage() {
    // Place an easily accessible starter fire target and water hydrant ahead in Level 1
    this.entities.push({
      kind: 'fire',
      sprite: 'fire_hazard',
      state: 'active',
      fireHealth: 100,
      maxFireHealth: 100,
      animOffset: 0,
      x: 220 - 27,
      y: 150,
      width: 54,
      height: 54,
      speedOffset: 0,
    });
    this.entities.push({
      kind: 'hydrant',
      sprite: 'hydrant',
      x: 320 - 21,
      y: 30,
      width: 42,
      height: 42,
      speedOffset: 0,
    });
  }

  returnToMenu() {
    this.reset();
    this.status = 'start';
    this.audio.stopSiren();
    this.callbacks.onStateChange(this.status);
  }

  togglePause() {
    if (this.status === 'playing') {
      this.status = 'paused';
      this.audio.stopSiren();
      this.callbacks.onStateChange(this.status);
    } else if (this.status === 'paused') {
      this.status = 'playing';
      this.audio.startSiren();
      this.callbacks.onStateChange(this.status);
    }
  }

  update(dt) {
    const safeDt = Math.min(dt, 0.05);
    if (this.status !== 'playing') return;

    this.time += safeDt;
    this.timeRemaining = Math.max(0, this.timeRemaining - safeDt);
    if (this.timeRemaining <= 0 && this.levelFires < this.levelTargetFires) {
      this.loseReason = "TIME'S UP!";
      this.endGame();
      return;
    }

    // Lose if water is exhausted and no hydrant can be reached before time expires
    if (this.water <= 0 && this.levelFires < this.levelTargetFires) {
      const hydrantOnRoad = this.entities.some((e) => e.kind === 'hydrant');
      if (!hydrantOnRoad && this.hydrantTimer >= this.timeRemaining) {
        this.loseReason = 'OUT OF RESOURCES!';
        this.endGame();
        return;
      }
    }

    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - safeDt);
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - safeDt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - safeDt);
    if (this.curbSparkTimer > 0) this.curbSparkTimer = Math.max(0, this.curbSparkTimer - safeDt);
    if (this.emptyWaterNoticeTimer > 0) {
      this.emptyWaterNoticeTimer = Math.max(0, this.emptyWaterNoticeTimer - safeDt);
    }

    // Difficulty ramps smoothly; Level 1 keeps a comfortable medium starter pace,
    // while Level 2+ raises traffic speed and city density
    const maxBase = this.level === 1 ? 430 : 700;
    const startBase = this.level === 1 ? 300 : 390;
    this.baseSpeed = Math.min(maxBase, startBase + this.time * 5.5);
    let targetSpeed = this.baseSpeed;
    if (this.input.up) targetSpeed += 120;
    if (this.input.down) targetSpeed -= 110;
    targetSpeed = Math.max(MIN_ROAD_SPEED, Math.min(MAX_ROAD_SPEED, targetSpeed));
    this.speed += (targetSpeed - this.speed) * Math.min(1, safeDt * 8);

    if (this.guide.bannerTimer > 0) {
      this.guide.bannerTimer = Math.max(0, this.guide.bannerTimer - safeDt);
    }

    this.roadOffset += this.speed * safeDt;
    this.score += (this.speed * safeDt) * 0.08;

    this.updatePlayer(safeDt);
    this.updateWaterCannon(safeDt);
    this.updateSpawners(safeDt);
    this.updateEntities(safeDt);
    this.updateParticles(safeDt);
    this.updatePopups(safeDt);
  }

  updatePlayer(dt) {
    const p = this.player;
    const moveX = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
    const moveY = (this.input.down ? 1 : 0) - (this.input.up ? 1 : 0);

    if (moveX !== 0 || moveY !== 0) {
      this.guide.moved = true;
    }

    const targetVx = moveX * MAX_VX;
    const targetVy = moveY * MAX_VY;

    const smoothing = Math.min(1, dt * 14);
    p.vx += (targetVx - p.vx) * smoothing;
    p.vy += (targetVy - p.vy) * smoothing;

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    this.clampToRoad(p, true);

    p.tilt = (p.vx / MAX_VX) * 0.12;
  }

  clampToRoad(p, emitCurbSparks = false) {
    // Prevent entering sidewalks (54..70, 470..486) and buildings (0..54, 486..540)
    if (p.x < ROAD_LEFT) {
      if (emitCurbSparks && p.vx < -40 && this.curbSparkTimer <= 0) {
        this.spawnBurst(ROAD_LEFT, p.y + p.height / 2, '#facc15', 4);
        this.curbSparkTimer = 0.18;
      }
      p.x = ROAD_LEFT;
      p.vx = 0;
    } else if (p.x + p.width > ROAD_RIGHT) {
      if (emitCurbSparks && p.vx > 40 && this.curbSparkTimer <= 0) {
        this.spawnBurst(ROAD_RIGHT, p.y + p.height / 2, '#facc15', 4);
        this.curbSparkTimer = 0.18;
      }
      p.x = ROAD_RIGHT - p.width;
      p.vx = 0;
    }

    // Vertical playable-area boundary restrictions (below HUD, above bottom edge)
    if (p.y < ROAD_TOP) {
      p.y = ROAD_TOP;
      p.vy = 0;
    } else if (p.y + p.height > ROAD_BOTTOM) {
      p.y = ROAD_BOTTOM - p.height;
      p.vy = 0;
    }
  }

  updateWaterCannon(dt) {
    if (this.input.spray && this.water <= 0) {
      this.isSpraying = false;
      if (this.emptyWaterNoticeTimer <= 0) {
        this.addPopup(this.player.x + this.player.width / 2, this.player.y - 10, 'OUT OF WATER!', '#f97316');
        this.emptyWaterNoticeTimer = 1.2;
      }
      return;
    }

    this.isSpraying = this.input.spray && this.water > 0;
    if (!this.isSpraying) return;

    this.guide.sprayed = true;
    this.water = Math.max(0, this.water - WATER_DRAIN_RATE * dt);
    this.audio.play('spray');

    const cx = this.player.x + this.player.width / 2;
    const topY = this.player.y;

    for (let i = 0; i < 2; i++) {
      this.particles.push({
        x: cx + (Math.random() - 0.5) * 14,
        y: topY - Math.random() * 24,
        vx: (Math.random() - 0.5) * 75,
        vy: -560 - Math.random() * 140,
        size: 3 + Math.random() * 3,
        color: Math.random() > 0.35 ? '#7dd3fc' : '#e0f2fe',
        life: 0.3,
        maxLife: 0.3,
      });
    }

    // Check if water stream hits any active fire target within its conical range
    const streamTop = topY - WATER_RANGE;

    for (let i = this.entities.length - 1; i >= 0; i--) {
      const ent = this.entities[i];
      if (ent.kind !== 'fire' || ent.state !== 'active') continue;

      const entBottom = ent.y + ent.height;
      if (entBottom < streamTop || ent.y > topY) continue;

      const targetY = Math.min(topY, Math.max(streamTop, ent.y + ent.height / 2));
      const t = (topY - targetY) / WATER_RANGE;
      const halfWidth = WATER_NEAR_HALF_WIDTH + (WATER_FAR_HALF_WIDTH - WATER_NEAR_HALF_WIDTH) * t;

      const hitX = ent.x + ent.width > cx - halfWidth && ent.x < cx + halfWidth;
      if (hitX) {
        ent.fireHealth = Math.max(0, ent.fireHealth - 360 * dt);
        if (Math.random() < 0.45) {
          this.spawnBurst(ent.x + ent.width / 2, ent.y + ent.height / 2, '#cbd5e1', 2);
        }
        if (ent.fireHealth <= 0) {
          this.extinguishFire(ent);
        }
      }
    }
  }

  extinguishFire(ent) {
    if (ent.state === 'extinguished') return;

    ent.state = 'extinguished';
    ent.extinguishAnimTimer = 0.45;
    ent.fireHealth = 0;
    if (!this.guide.extinguished) {
      this.guide.extinguished = true;
      this.guide.bannerTimer = 2.6;
    }
    this.score += 150;
    this.firesExtinguished += 1;
    this.levelFires += 1;
    this.audio.play('extinguish');

    const cx = ent.x + ent.width / 2;
    const cy = ent.y + ent.height / 2;
    this.addPopup(cx, cy, '+150 EXTINGUISHED!', '#4ade80');
    this.spawnBurst(cx, cy, '#e2e8f0', 16);

    // Check level objective completion: Victory on final level, else Level Complete screen
    if (this.levelFires >= this.levelTargetFires) {
      const bonus = 300 + (this.level - 1) * 200;
      this.score += bonus;
      this.audio.stopSiren();
      this.audio.play('levelcomplete');

      if (this.level >= TOTAL_LEVELS) {
        this.winGame();
        return;
      }

      this.status = 'levelcomplete';
      this.callbacks.onLevelComplete({
        level: this.level,
        nextLevel: this.level + 1,
        score: Math.floor(this.score),
        fires: this.firesExtinguished,
        timeLeft: Math.ceil(this.timeRemaining),
      });
    }
  }

  winGame() {
    this.status = 'victory';
    const finalScore = Math.floor(this.score);
    if (finalScore > this.bestScore) {
      this.bestScore = finalScore;
      localStorage.setItem(BEST_SCORE_KEY, String(this.bestScore));
    }
    this.callbacks.onVictory({
      score: finalScore,
      fires: this.firesExtinguished,
      best: this.bestScore,
    });
  }

  continueToNextLevel() {
    this.level += 1;
    this.levelStartScore = Math.floor(this.score);
    this.levelStartFires = this.firesExtinguished;
    this.levelFires = 0;
    this.levelTargetFires = 2 + this.level;
    this.timeRemaining = LEVEL_BASE_TIME + (this.level - 1) * 5;
    // Strict reduced water capacity in Level 2+
    this.maxWater = this.level >= 2 ? LEVEL_2_WATER_CAPACITY : MAX_WATER_CAPACITY;
    this.water = this.maxWater;
    this.entities = [];
    this.particles = [];
    this.popups = [];
    this.spawnTimer = 0.9;
    this.fireTimer = 1.4;
    this.switchTimer = 5.5;
    this.status = 'playing';
    this.seedLevel2Stage();
    this.audio.startSiren();
    this.callbacks.onStateChange(this.status);
    this.addPopup(
      this.player.x + this.player.width / 2,
      this.player.y - 20,
      `LEVEL ${this.level} START!`,
      '#facc15'
    );
  }

  seedLevel2Stage() {
    // Immediate Level 2 tactical setup: switch-controlled gate, fire target, and hydrant
    const switchId = this.nextSwitchId++;
    this.entities.push(
      {
        kind: 'switch',
        switchId,
        mode: 'barrier',
        activated: false,
        x: 120 - 22,
        y: 120,
        width: 44,
        height: 44,
        speedOffset: 0,
      },
      {
        kind: 'gate_barrier',
        switchId,
        mode: 'barrier',
        isOpen: false,
        x: 86,
        y: -10,
        width: 178,
        height: 30,
        speedOffset: 0,
      },
      {
        kind: 'traffic_signal',
        switchId,
        signalState: 'red',
        x: 266,
        y: -22,
        width: 24,
        height: 44,
        speedOffset: 0,
      },
      {
        kind: 'fire',
        sprite: 'fire_hazard',
        state: 'active',
        fireHealth: 100,
        maxFireHealth: 100,
        animOffset: 1.2,
        x: 220 - 27,
        y: -95,
        width: 54,
        height: 54,
        speedOffset: 0,
      },
      {
        kind: 'hydrant',
        sprite: 'hydrant',
        x: 420 - 21,
        y: 40,
        width: 42,
        height: 42,
        speedOffset: 0,
      }
    );
  }

  updateSpawners(dt) {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnObstacle();
      // Level 2+ occasionally spawns a second obstacle in another lane for tighter navigation
      if (this.level >= 2 && Math.random() < 0.35) {
        this.spawnObstacle();
      }
      const minInterval = this.level === 1 ? 1.05 : Math.max(0.42, 0.78 - (this.level - 2) * 0.08);
      this.spawnTimer = minInterval + Math.random() * (this.level === 1 ? 0.42 : 0.3);
    }

    this.fireTimer -= dt;
    if (this.fireTimer <= 0) {
      this.spawnFireEmergency();
      this.fireTimer = this.level === 1 ? 2.4 + Math.random() * 1.0 : 1.45 + Math.random() * 0.95;
    }

    this.hydrantTimer -= dt;
    if (this.hydrantTimer <= 0) {
      this.spawnHydrant();
      this.hydrantTimer = this.level >= 2 ? 4.8 + Math.random() * 2.4 : 3.2 + Math.random() * 2.2;
    }

    if (this.level >= 2) {
      this.switchTimer -= dt;
      if (this.switchTimer <= 0) {
        this.spawnSwitchSet();
        this.switchTimer = 5.2 + Math.random() * 2.4;
      }
    }
  }

  spawnSwitchSet() {
    const switchId = this.nextSwitchId++;
    const mode = Math.random() < 0.5 ? 'barrier' : 'signal';

    // Place the interactive switch ahead of a gated barrier/signal so the player can trigger it
    const switchLane = Math.random() < 0.5 ? 120 : 420;
    const gateY = -170;
    const switchY = -40;

    this.entities.push({
      kind: 'switch',
      switchId,
      mode,
      activated: false,
      x: switchLane - 22,
      y: switchY,
      width: 44,
      height: 44,
      speedOffset: 0,
    });

    // Place a 2-lane gated road barrier controlled by this switch
    const blockLeftSide = switchLane === 120;
    const gateX = blockLeftSide ? 86 : 276;
    this.entities.push({
      kind: 'gate_barrier',
      switchId,
      mode,
      isOpen: false,
      x: gateX,
      y: gateY,
      width: 178,
      height: 30,
      speedOffset: 0,
    });

    // Place a traffic signal post beside the gate
    const signalX = blockLeftSide ? 266 : 244;
    this.entities.push({
      kind: 'traffic_signal',
      switchId,
      signalState: 'red',
      x: signalX,
      y: gateY - 12,
      width: 24,
      height: 44,
      speedOffset: 0,
    });
  }

  activateNearestSwitch() {
    if (this.status !== 'playing' || this.level < 2) return;

    const px = this.player.x + this.player.width / 2;
    const py = this.player.y + this.player.height / 2;
    const maxRange = 220;

    let bestSwitch = null;
    let bestDist = Infinity;

    for (const ent of this.entities) {
      if (ent.kind !== 'switch' || ent.activated) continue;
      const ex = ent.x + ent.width / 2;
      const ey = ent.y + ent.height / 2;
      const dist = Math.hypot(ex - px, ey - py);
      if (dist <= maxRange && dist < bestDist) {
        bestDist = dist;
        bestSwitch = ent;
      }
    }

    if (!bestSwitch) return;

    bestSwitch.activated = true;
    this.score += 75;
    this.audio.play('pickup');
    this.addPopup(bestSwitch.x + bestSwitch.width / 2, bestSwitch.y, 'SWITCH ON! ROUTE OPEN', '#4ade80');
    this.spawnBurst(bestSwitch.x + bestSwitch.width / 2, bestSwitch.y + bestSwitch.height / 2, '#facc15', 12);

    // Update linked environmental elements (barriers & traffic signals)
    for (const ent of this.entities) {
      if (ent.switchId !== bestSwitch.switchId) continue;
      if (ent.kind === 'gate_barrier') {
        ent.isOpen = true;
      } else if (ent.kind === 'traffic_signal') {
        ent.signalState = 'green';
      }
    }
  }

  spawnFireEmergency() {
    // Level 1 places fire targets in easily accessible road lanes; later levels add curb edges
    const fireSpots = this.level === 1 ? LANES : [44, ...LANES, 496];
    const centerX = fireSpots[Math.floor(Math.random() * fireSpots.length)];
    const width = 54;
    const height = 54;
    const x = centerX - width / 2;
    const y = -height - 20;

    const blocked = this.entities.some(
      (e) => e.y < 90 && x < e.x + e.width && x + width > e.x
    );
    if (!blocked) {
      this.entities.push({
        kind: 'fire',
        sprite: 'fire_hazard',
        state: 'active',
        fireHealth: 100,
        maxFireHealth: 100,
        animOffset: Math.random() * 10,
        x,
        y,
        width,
        height,
        speedOffset: 0,
      });
    }
  }

  spawnObstacle() {
    const laneIdx = Math.floor(Math.random() * LANES.length);
    const laneCenter = LANES[laneIdx];
    const roll = Math.random();

    let entity;
    if (roll < 0.28) {
      entity = {
        kind: 'obstacle',
        sprite: 'car_blue',
        width: 50,
        height: 84,
        speedOffset: this.level >= 2 ? -170 : -140,
        vx: this.level >= 2 && Math.random() < 0.35 ? (Math.random() < 0.5 ? 55 : -55) : 0,
      };
    } else if (roll < 0.52) {
      entity = {
        kind: 'obstacle',
        sprite: 'car_yellow',
        width: 50,
        height: 84,
        speedOffset: this.level >= 2 ? -150 : -120,
        vx: this.level >= 2 && Math.random() < 0.35 ? (Math.random() < 0.5 ? 65 : -65) : 0,
      };
    } else if (roll < 0.72) {
      entity = {
        kind: 'obstacle',
        sprite: 'cone',
        width: 38,
        height: 38,
        speedOffset: 0,
      };
    } else if (roll < 0.86) {
      entity = {
        kind: 'obstacle',
        sprite: 'barrier',
        width: 78,
        height: 28,
        speedOffset: 0,
      };
    } else {
      entity = {
        kind: 'fire',
        sprite: 'fire_hazard',
        state: 'active',
        fireHealth: 100,
        maxFireHealth: 100,
        animOffset: Math.random() * 10,
        width: 54,
        height: 54,
        speedOffset: 0,
      };
    }

    entity.x = laneCenter - entity.width / 2;
    entity.y = -entity.height - 20;

    // Avoid overlapping another entity at the spawn line
    const blocked = this.entities.some(
      (e) => Math.abs(e.x - entity.x) < 56 && e.y < 80
    );
    if (!blocked) {
      this.entities.push(entity);
    }
  }

  spawnHydrant() {
    const laneCenter = LANES[Math.floor(Math.random() * LANES.length)];
    const width = 42;
    const height = 42;
    const x = laneCenter - width / 2;
    const y = -height - 20;

    const blocked = this.entities.some(
      (e) => e.y < 60 && x < e.x + e.width && x + width > e.x
    );
    if (!blocked) {
      this.entities.push({
        kind: 'hydrant',
        sprite: 'hydrant',
        x,
        y,
        width,
        height,
        speedOffset: 0,
      });
    }
  }

  updateEntities(dt) {
    const p = this.player;
    const pad = 8;

    for (let i = this.entities.length - 1; i >= 0; i--) {
      const ent = this.entities[i];
      if (ent.extinguishAnimTimer > 0) {
        ent.extinguishAnimTimer = Math.max(0, ent.extinguishAnimTimer - dt);
      }
      ent.y += (this.speed + ent.speedOffset) * dt;
      if (ent.vx) {
        ent.x += ent.vx * dt;
        if (ent.x < ROAD_LEFT || ent.x + ent.width > ROAD_RIGHT) {
          ent.vx *= -1;
          ent.x = Math.max(ROAD_LEFT, Math.min(ROAD_RIGHT - ent.width, ent.x));
        }
      }

      if (ent.y > LOGICAL_HEIGHT + 120) {
        this.entities.splice(i, 1);
        continue;
      }

      const collided =
        p.x + pad < ent.x + ent.width - 4 &&
        p.x + p.width - pad > ent.x + 4 &&
        p.y + pad < ent.y + ent.height - 4 &&
        p.y + p.height - pad > ent.y + 4;

      if (!collided) continue;

      if (ent.kind === 'hydrant') {
        this.entities.splice(i, 1);
        const refill = this.level >= 2 ? 20 : 30;
        this.water = Math.min(this.maxWater, this.water + refill);
        this.score += 50;
        this.audio.play('pickup');
        this.addPopup(ent.x + ent.width / 2, ent.y, `+${refill} WATER`, '#38bdf8');
        this.spawnBurst(ent.x + ent.width / 2, ent.y + ent.height / 2, '#38bdf8', 10);
      } else if (ent.kind === 'obstacle' || (ent.kind === 'gate_barrier' && !ent.isOpen)) {
        this.resolveSolidCollision(p, ent, pad);
        if (this.invulnTimer <= 0) {
          this.handleCrash(ent);
        }
      } else if (ent.kind === 'fire' && ent.state === 'active' && this.invulnTimer <= 0) {
        this.entities.splice(i, 1);
        this.handleCrash(ent);
      }
    }
  }

  resolveSolidCollision(p, ent, pad) {
    const pLeft = p.x + pad;
    const pRight = p.x + p.width - pad;
    const pTop = p.y + pad;
    const pBottom = p.y + p.height - pad;

    const eLeft = ent.x + 4;
    const eRight = ent.x + ent.width - 4;
    const eTop = ent.y + 4;
    const eBottom = ent.y + ent.height - 4;

    const overlapLeft = pRight - eLeft;
    const overlapRight = eRight - pLeft;
    const overlapTop = pBottom - eTop;
    const overlapBottom = eBottom - pTop;

    const minOverlapX = Math.min(overlapLeft, overlapRight);
    const minOverlapY = Math.min(overlapTop, overlapBottom);

    if (minOverlapX < minOverlapY) {
      if (overlapLeft < overlapRight) {
        if (p.x - overlapLeft >= ROAD_LEFT) {
          p.x -= overlapLeft;
        } else {
          ent.x += overlapLeft;
        }
      } else {
        if (p.x + overlapRight + p.width <= ROAD_RIGHT) {
          p.x += overlapRight;
        } else {
          ent.x -= overlapRight;
        }
      }
      p.vx = 0;
    } else {
      if (overlapTop < overlapBottom) {
        if (p.y - overlapTop >= ROAD_TOP) {
          p.y -= overlapTop;
        } else {
          ent.y += overlapTop;
        }
      } else {
        if (p.y + overlapBottom + p.height <= ROAD_BOTTOM) {
          p.y += overlapBottom;
        } else {
          // Avoid pinning the truck against the bottom edge: nudge obstacle up
          ent.y -= overlapBottom;
        }
      }
      p.vy = 0;
    }

    this.clampToRoad(p, false);
  }

  handleCrash(ent) {
    this.lives -= 1;
    this.shakeTime = 0.35;
    this.damageFlash = 0.28;
    this.invulnTimer = 1.4;
    const cx = ent.x + ent.width / 2;
    const cy = ent.y + ent.height / 2;
    this.spawnBurst(cx, cy, '#f97316', 14);
    this.spawnBurst(cx, cy, '#fef08a', 8);

    if (this.lives <= 0) {
      this.loseReason = 'HULL DESTROYED';
      this.endGame();
    } else {
      this.audio.play('crash');
      const label = ent.kind === 'fire' ? 'FIRE BURN! -1 HULL' : 'CRASH! -1 HULL';
      this.addPopup(this.player.x + this.player.width / 2, this.player.y, label, '#ef4444');
    }
  }

  endGame() {
    this.status = 'gameover';
    this.audio.stopSiren();
    this.audio.play('gameover');

    const finalScore = Math.floor(this.score);
    if (finalScore > this.bestScore) {
      this.bestScore = finalScore;
      localStorage.setItem(BEST_SCORE_KEY, String(this.bestScore));
    }

    this.callbacks.onGameOver({
      score: finalScore,
      fires: this.firesExtinguished,
      best: this.bestScore,
      reason: this.loseReason,
    });
  }

  spawnBurst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 180;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        size: 2.5 + Math.random() * 4,
        color,
        life: 0.45,
        maxLife: 0.45,
      });
    }
  }

  addPopup(x, y, text, color) {
    this.popups.push({
      x,
      y,
      text,
      color,
      life: 0.9,
      maxLife: 0.9,
    });
  }

  updateParticles(dt) {
    if (this.particles.length > 120) {
      this.particles.splice(0, this.particles.length - 120);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
  }

  updatePopups(dt) {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.y -= 42 * dt;
      pop.life -= dt;
      if (pop.life <= 0) this.popups.splice(i, 1);
    }
  }
}
