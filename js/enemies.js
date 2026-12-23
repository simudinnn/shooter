import { getDoorWorldPos, entityFeetZ } from './buildingGen.js';
import { collectCollisionTargets, moveWithEntityCollision, applyApproachPush, didDisplace, MOTION_IDLE_EPS, entityPushRadius, windowVaultLanding } from './collision.js';
import { customEnemies } from './customContent.js';
import { RAIDER_SPRITE_VARIANTS } from './sprites.js';
import {
  updateChaseNav,
  getDoorPursuitGoal,
  canMeleeTarget,
  hasCombatSight,
  ensureNavState,
  updateEnemySpotTimer,
  isEnemySpotted,
  shouldEnemyChase,
  isEnemyAlert,
  hasLostSightForGood,
  clearEnemyCombatState,
  getEnemyDetectRange,
  updateEnemyLastKnown,
  advanceEnemySearchPhase,
  canEnemySeePlayer,
  getEnemyStatusIcon,
  ENEMY_ALERT_WANDER_SPEED,
  noteChaseMoveResult,
  resetNavPlan,
  SPIDER_DETECT_RANGE,
  SCOUT_DETECT_RANGE,
} from './enemyNav.js';
import { getEnemyNativePx, getEnemyDrawScale, spriteFeetOffset, resolveFlipX } from './sprites.js';
import { PLAYER_MOVE_W_PX, PLAYER_MOVE_H_PX, WEAPONS, MELEE_WEAPONS, getHumanMoveCollider, HUMAN_WALK_RATE, HUMAN_SPRINT_RATE } from './player.js';
import { PPU } from './renderConfig.js';
import { TILE } from './worldGen.js';

function playerMoveRadius(ppu) {
  const halfW = (PLAYER_MOVE_W_PX / ppu) * 0.5;
  const halfH = (PLAYER_MOVE_H_PX / ppu) * 0.5;
  return Math.sqrt(halfW * halfH);
}

/** Base robot enemy — `type` selects sprite sheet (spider, walker, scout, …). */
export const SCOUT_SPAWN_SHARE = 0.12;

export const isZombieType = type => type === 'spider' || type === 'spitter';

export class Robot {
  constructor(x, z, wave = 1, type = 'spider') {
    this.type = type;
    this.x = x;
    this.z = z;
    this.spawnWave = wave;
    this.angle = Math.random() * Math.PI * 2;
    const waveScale = 1 + (wave - 1) * 0.1;
    const spitter = type === 'spitter';
    const speedMultiplier = spitter ? 0.70 : isZombieType(type) ? 0.9 : 1;
    this.health = Math.floor((spitter ? 80 : 60) * waveScale);
    this.maxHealth = this.health;
    this.alive = true;
    this.baseSpeed = (10 + Math.random() * 2.2) * speedMultiplier * (1 + (wave - 1) * 0.05);
    this.speed = this.baseSpeed;
    this.zombieRunSpeed = isZombieType(type) && Math.random() < (spitter ? 0.35 : 0.55)
      ? (13 + Math.random() * 4) * speedMultiplier * (1 + (wave - 1) * 0.05)
      : 0;
    this.canVaultWindow = isZombieType(type) && Math.random() < 0.35;
    this.nextWindowVault = 0;
    this.nextDodge = null;
    this.dodge = null;
    this.zombieHitPause = 0;
    this.zombieRunning = false;
    this.radius = 1.45;
    this.moveRadius = 0.95;
    this.meleeDamage = Math.floor((12 + Math.random() * 10) * (spitter ? 1.3 : 1) * (1 + (wave - 1) * 0.07));
    this.meleeRange = isZombieType(type) ? 1.35 : 2.1;
    this.attackRate = Math.max(0.45, 0.75 + Math.random() * 0.35 - (wave - 1) * 0.03);
    this.meleeCooldown = 0.3 + Math.random() * 0.5;
    this.walkPhase = Math.random() * Math.PI * 2;
    this.wanderAngle = Math.random() * Math.PI * 2;
    this.wanderPhase = Math.random() < 0.4 ? 'idle' : 'moving';
    this.wanderTimer = this.wanderPhase === 'idle'
      ? 0.8 + Math.random() * 2
      : 1.2 + Math.random() * 2.5;
    this.chasing = false;
    this.aggroByHit = false;
    this.spotTimer = 0;
    this.reactionDelay = isZombieType(type) ? 0.8 + Math.random() * 0.7 : 0.3 + Math.random() * 1.7;
    this.lostSightTimer = 0;
    this.moving = false;
    this.moveSpeed = 0;
    this.knockVX = 0;
    this.knockVZ = 0;
    this.stagger = 0;
    this.emerging = false;
    this.emergeTime = 0;
    this.emergeDuration = 0.95;
    this.groundSpewAcc = 0;
    this.emergeSeed = Math.random() * 1000;
    this.statusFxAcc = 0;
    this.jump = {
      active: false,
      charging: false,
      chargeLeft: 0,
      dirX: 0,
      dirZ: 0,
      vx: 0,
      vz: 0,
      until: 0,
      duration: 0,
    };
    this.jumpCooldown = 0;
    this.jumpTryTimer = 0;
    this._stuckTimer = 0;
    const custom = customEnemies[type];
    if (custom) {
      this.name = custom.name;
      this.passive = custom.behavior === 'passive';
      this.health = this.maxHealth = Math.floor(custom.health * waveScale);
      this.speed = this.baseSpeed = custom.speed;
      this.meleeDamage = custom.damage;
      this.meleeRange = custom.attackRange;
      this.attackRate = custom.attackRate;
      this.detectRange = custom.detectRange;
    }
  }

  get healthRatio() {
    return this.maxHealth > 0 ? this.health / this.maxHealth : 0;
  }

  /** World wall collision — circular feet collider. */
  getWorldCollider(ppu = PPU) {
    const move = this.getMoveCollider(ppu);
    return { kind: 'circle', radius: move.radius };
  }

  /** Feet-level movement circle — slightly larger than the player's. */
  _tryWindowVault(world, player, robots) {
    const feet = this.z + this.getMoveCollider().zOff;
    const playerFeet = player.z + player.getMoveCollider().zOff;
    for (const window of world.mapWindows ?? []) {
      const obstacle = window.windowObstacle;
      if (Math.hypot(this.x - obstacle.x, feet - obstacle.z) > TILE * 0.95) continue;
      const playerSide = Math.sign(window.windowVertical ? player.x - obstacle.x : playerFeet - obstacle.z);
      const landing = windowVaultLanding(world, window, this, [player, ...robots]);
      if (!landing || landing.side !== -playerSide) continue;
      this.x = landing.x;
      this.z = landing.z;
      this.moving = false;
      this.bob = 0;
      resetNavPlan(ensureNavState(this));
      return true;
    }
    return false;
  }

  getMoveCollider(ppu = PPU) {
    const nativePx = getEnemyNativePx(this.type);
    const scale = getEnemyDrawScale(this.type);
    const feetSouth = spriteFeetOffset(nativePx, scale) / ppu;
    const base = playerMoveRadius(ppu);
    const sizeMul = (nativePx / 16) * (scale / getEnemyDrawScale('spider'));
    const radius = base * (1.1 + Math.max(0, sizeMul - 1) * 0.08);
    return {
      kind: 'circle',
      radius,
      zOff: feetSouth - radius,
    };
  }

  getPushCollider(ppu = PPU) {
    const move = this.getMoveCollider(ppu);
    return {
      kind: 'circle',
      radius: move.radius * 0.92,
      zOff: move.zOff,
    };
  }

  getHitCollider(ppu = PPU) {
    return this.getPushCollider(ppu);
  }

  static createEmerging(x, z, wave, world, type = 'spider') {
    const robot = new Robot(x, z, wave, type);
    robot.emerging = true;
    robot.emergeTime = 0;
    robot.emergeDuration = 0.85 + Math.random() * 0.25;
    robot.groundSpewAcc = 0;
    robot.alive = true;
    return robot;
  }

  getEmergeT() {
    if (!this.emerging) return 1;
    const t = Math.min(1, this.emergeTime / this.emergeDuration);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
  }

  getEmergeShake() {
    if (!this.emerging) return { x: 0, y: 0 };
    const fade = 1 - this.getEmergeT();
    const t = this.emergeTime + this.emergeSeed;
    return {
      x: (Math.sin(t * 44) * 3.5 + Math.sin(t * 71) * 2) * fade,
      y: (Math.sin(t * 53) * 2.5 + Math.cos(t * 37) * 1.5) * fade,
    };
  }

  applyHit(damage, fromX, fromZ, world, opts = {}) {
    if (!this.alive || this.emerging) return false;
    this.health -= damage;

    const dx = this.x - fromX;
    const dz = this.z - fromZ;
    const len = Math.hypot(dx, dz) || 1;
    const nx = dx / len;
    const nz = dz / len;
    const knockMult = (opts.knockMult ?? 1) * (opts.fromBullet ? 1.1 : 1);

    const col = this.getWorldCollider();
    const instantPush = damage * 0.035 * knockMult;
    const push = world.moveAxisShape(this.x, this.z, nx * instantPush, nz * instantPush, col);
    this.x = push.x;
    this.z = push.z;

    const force = damage * 0.22 * knockMult;
    const jumpCommit = this.jump.charging || this.jump.active;
    if (!jumpCommit && !opts.noStagger) {
      this.knockVX = nx * force;
      this.knockVZ = nz * force;
      this.stagger = Math.min(0.22, (0.06 + damage * 0.004) * knockMult);
    }

    if (this.health <= 0) {
      this.alive = false;
      this.jump.active = false;
      this.jump.charging = false;
    } else if (!this.passive && opts.alert !== false) {
      this.chasing = true;
      this.aggroByHit = true;
    }
    return true;
  }

  _applyKnockback(dt, world, player, robots) {
    if (Math.abs(this.knockVX) < 0.1 && Math.abs(this.knockVZ) < 0.1) {
      this.knockVX = 0;
      this.knockVZ = 0;
      return false;
    }
    const targets = collectCollisionTargets({ player, robots, exclude: this });
    const body = this.getMoveCollider(PPU);
    const worldCol = body;
    const r = moveWithEntityCollision(
      world,
      this.x,
      this.z,
      this.knockVX * dt,
      this.knockVZ * dt,
      body,
      worldCol,
      targets,
      this,
    );
    this.x = r.x;
    this.z = r.z;
    const friction = Math.exp(-9 * dt);
    this.knockVX *= friction;
    this.knockVZ *= friction;
    return true;
  }

  takeDamage(amount) {
    if (!this.alive) return false;
    this.health -= amount;
    if (this.health <= 0) this.alive = false;
    return true;
  }

  _move(dt, world, player, robots, vx, vz, speedMult = 1, opts = {}) {
    const len = Math.sqrt(vx * vx + vz * vz) || 1;
    if (performance.now() / 1000 < (this.ammoSlowUntil ?? 0)) speedMult *= 0.65;
    const stepX = (vx / len) * this.speed * speedMult * dt;
    const stepZ = (vz / len) * this.speed * speedMult * dt;
    const prevX = this.x;
    const prevZ = this.z;
    const ignoreRobots = opts.ignoreRobots === true;
    const targets = ignoreRobots
      ? []
      : collectCollisionTargets({ player, robots, exclude: this });
    const blockTargets = ignoreRobots && player?.alive && player !== this
      ? [player]
      : targets;
    const worldCol = this.getMoveCollider();
    const moveOpts = { axisSlide: this.type !== 'raider', buildings: opts.buildings };
    const move = (dx, dz) => moveWithEntityCollision(
      world, prevX, prevZ, dx, dz, worldCol, worldCol, blockTargets, this, moveOpts,
    );
    let r = move(stepX, stepZ);
    const stepSq = stepX * stepX + stepZ * stepZ;
    const progress = (r.x - prevX) * stepX + (r.z - prevZ) * stepZ;
    if (!opts.doorCrossing && stepSq > 1e-8 && progress < stepSq * 0.2) {
      const preferred = this._avoidSide ?? 1;
      for (const side of [preferred, -preferred]) {
        const slide = move(-stepZ * side, stepX * side);
        const slideProgress = ((slide.z - prevZ) * stepX - (slide.x - prevX) * stepZ) * side;
        if (slideProgress < stepSq * 0.35
          || world.checkCollisionShape(slide.x, slide.z, worldCol, false, moveOpts)) continue;
        r = slide;
        this._avoidSide = side;
        break;
      }
    }
    this.x = r.x;
    this.z = r.z;
    if (!ignoreRobots) {
      applyApproachPush(this, prevX, prevZ, this.x, this.z, entityPushRadius(this, PPU), targets, 0.24, world, PPU);
    }
    if (ignoreRobots && !opts.doorCrossing) this._softSeparateFromRobots(robots, world, worldCol, moveOpts);
    if (world.checkCollisionShape(this.x, this.z, worldCol, false, moveOpts)) {
      if (this.type === 'raider' && !world.checkCollisionShape(prevX, prevZ, worldCol)) {
        this.x = prevX;
        this.z = prevZ;
        return;
      }
      const dep = world.depenetrateShape(this.x, this.z, worldCol);
      this.x = dep.x;
      this.z = dep.z;
    }
  }

  /** Mild spacing so chasing robots do not stack on the same pixel. */
  _softSeparateFromRobots(robots, world, shape, moveOpts) {
    for (const other of robots) {
      if (other === this || !other.alive || other.emerging) continue;
      const dx = this.x - other.x;
      const dz = this.z - other.z;
      const minDist = (this.radius + other.radius) * 0.72;
      const distanceSquared = dx * dx + dz * dz;
      if (distanceSquared >= minDist * minDist || distanceSquared < 1e-10) continue;
      const dist = Math.sqrt(distanceSquared);
      const push = ((minDist - dist) / dist) * 0.45;
      const position = world.moveAxisShape(this.x, this.z, dx * push, dz * push, shape, moveOpts);
      this.x = position.x;
      this.z = position.z;
    }
  }

  _updateDodge(time, canDodge) {
    if (!canDodge) {
      this.dodge = null;
      this.nextDodge = null;
      return;
    }
    this.nextDodge ??= time + 0.6 + Math.random() * 1.5;
    if (this.dodge && time >= this.dodge.end) this.dodge = null;
    if (time < this.nextDodge) return;

    this.nextDodge = time + 2.4 + Math.random() * 2.2;
    if (Math.random() >= 0.65) return;
    const mode = Math.random();
    this.dodge = {
      start: time,
      end: time + 0.48,
      side: mode < 0.5 ? (Math.random() < 0.5 ? -1 : 1) : 0,
      pace: mode < 0.5 ? 0 : mode < 0.75 ? -0.23 : 0.16,
    };
  }

  /** Pathfind toward player (or door) while chasing; returns true if position changed. */
  _chaseMove(dt, player, world, robots, buildings, time, approachGoal = null) {
    const prevX = this.x;
    const prevZ = this.z;
    const targetFeet = { x: player.x, z: entityFeetZ(player) };
    const direct = isZombieType(this.type) ? this._directHuntTarget === player && this.searchPhase !== 'investigate'
      : this.type === 'raider' && !world.segmentBlocked(this.x, entityFeetZ(this), targetFeet.x, targetFeet.z,
        this.getMoveCollider().radius, false, null, { solidTrace: true });
    const doorGoal = approachGoal ?? (direct ? { x: player.x, z: player.z, kind: 'target' }
      : isZombieType(this.type) ? this._doorGoal
      : this.type === 'raider' && world.raidMap ? getDoorPursuitGoal(this, targetFeet, world, buildings, time, 1) : null);
    const nav = updateChaseNav(this, player, world, buildings, time, dt,doorGoal);
    if (nav.forget) {
      resetNavPlan(ensureNavState(this));
      return false;
    }
    const dirX = nav.dirX;
    const dirZ = nav.dirZ;
    const len = Math.hypot(dirX, dirZ) || 1;
    const remaining = Math.hypot(nav.goalX - prevX, nav.goalZ - prevZ);
    const speed = Math.min(1, remaining / Math.max(0.001, this.speed * dt));
    const distance = Math.hypot(player.x - this.x, player.z - this.z);
    const dodge = direct && isZombieType(this.type) && distance > this.meleeRange + player.radius + 0.5
      ? this.dodge : null;
    const phase = dodge ? (time - dodge.start) / (dodge.end - dodge.start) : 0;
    const sway = dodge ? dodge.side * 0.31 * Math.sin(phase * 2 * Math.PI) : 0;
    const pace = dodge ? 1 + dodge.pace * Math.sin(phase * Math.PI) : 1;
    const moveX = (dirX - dirZ * sway) / len;
    const moveZ = (dirZ + dirX * sway) / len;
    this._move(dt, world, player, robots, moveX, moveZ, Math.min(speed * pace, speed < 1 ? speed : 1.16),
      { ignoreRobots: true, buildings });
    const moved = didDisplace(prevX, prevZ, this.x, this.z);
    const forward = ((this.x - prevX) * dirX + (this.z - prevZ) * dirZ) / len;
    noteChaseMoveResult(this, forward > this.speed * dt * 0.2, dt);
    return moved;
  }

  /** Chase — flow-field path around props; search wander when mind says so. */
  _updateHuntMove(dt, player, world, robots, buildings, time, dx, dz) {
    if (isEnemyAlert(this)) {
      if (this.hasLastKnown) {
        if (!this.searchPoint || this.searchPoint.until <= time
          || Math.hypot(this.x - this.searchPoint.x, this.z - this.searchPoint.z) < 0.6) {
          const angle = Math.random() * Math.PI * 2;
          const distance = 1.5 + Math.random() * 2.5;
          this.searchPoint = {
            x: this.lastKnownX + Math.sin(angle) * distance,
            z: this.lastKnownZ + Math.cos(angle) * distance,
            kind: 'search',
            until: time + 1.4 + Math.random() * 0.8,
          };
        }
        return this._chaseMove(dt, player, world, robots, buildings, time, this.searchPoint);
      }
      return this._updateWander(dt, world, player, robots, ENEMY_ALERT_WANDER_SPEED, true);
    }
    this.searchPoint = null;
    return this._chaseMove(dt, player, world, robots, buildings, time);
  }

  /** Idle / walk cycles while not chasing — pauses between direction changes. */
  _updateWander(dt, world, player, robots, speedMult = 0.45, aggressive = false) {
    this.wanderTimer -= dt;
    if (this.wanderTimer <= 0) {
      if (this.wanderPhase === 'moving') {
        this.wanderPhase = 'idle';
        this.wanderTimer = aggressive
          ? 0.12 + Math.random() * 0.35
          : 0.7 + Math.random() * 2.2;
      } else {
        this.wanderPhase = 'moving';
        this.wanderAngle += (Math.random() - 0.5) * (aggressive ? 3.4 : 2.4);
        this.wanderTimer = aggressive
          ? 0.45 + Math.random() * 0.95
          : 1.4 + Math.random() * 3.2;
      }
    }
    if (this.wanderPhase !== 'moving') return false;
    this._move(dt, world, player, robots, Math.sin(this.wanderAngle), Math.cos(this.wanderAngle), speedMult);
    this.angle = this.wanderAngle;
    return true;
  }

  _applyLocomotion(prevX, prevZ, dt, walkRate = 0) {
    const dx = this.x - prevX;
    const dz = this.z - prevZ;
    this.moveSpeed = dt > 0 ? Math.hypot(dx, dz) / dt : 0;
    const displaced = (dx * dx + dz * dz) > MOTION_IDLE_EPS * MOTION_IDLE_EPS;
    this.moving = displaced || walkRate > 0;
    if (walkRate > 0) {
      this.walkPhase += dt * walkRate;
    }
    if (!isZombieType(this.type)) {
      this._flipX = resolveFlipX(this.angle, this._flipX ?? false);
      return;
    }
    const distance = Math.hypot(dx, dz);
    const horizontal = displaced ? dx / distance : 0;
    const flip = horizontal < 0;
    if (Math.abs(horizontal) < 0.34 || flip === (this._flipX ?? false)) {
      this._flipHoldTime = 0;
      return;
    }
    this._flipHoldTime = (this._flipHoldTime ?? 0) + dt;
    if (this._flipHoldTime >= 0.12) {
      this._flipX = flip;
      this._flipHoldTime = 0;
    }
  }

  _endJump() {
    this.jump.active = false;
    this.jump.charging = false;
    this.jump.vx = 0;
    this.jump.vz = 0;
    this.jump.until = 0;
    this.bob = 0;
  }

  _beginJumpCharge(dx, dz, dist) {
    const nx = dx / dist;
    const nz = dz / dist;
    this.jump.charging = true;
    this.jump.chargeLeft = 0.5;
    this.jump.dirX = nx;
    this.jump.dirZ = nz;
    this.jump.active = false;
    this.angle = Math.atan2(dx, dz);
  }

  _launchJump(world) {
    const speed = 21 + Math.random() * 7;
    const duration = 0.48 + Math.random() * 0.2;
    const worldCol = this.getMoveCollider();
    const landX = this.x + this.jump.dirX * speed * duration * 0.55;
    const landZ = this.z + this.jump.dirZ * speed * duration * 0.55;
    if (world?.checkCollisionShape(landX, landZ, worldCol, false)) {
      this._endJump();
      this.jumpCooldown = 0.6;
      return;
    }
    this.jump.charging = false;
    this.jump.active = true;
    this.jump.vx = this.jump.dirX * speed;
    this.jump.vz = this.jump.dirZ * speed;
    this.jump.duration = duration;
    this.jump.until = duration;
    this.jumpCooldown = 1.2 + Math.random() * 1.5;
  }

  _updateJumpCharge(dt, world) {
    this.jump.chargeLeft -= dt;
    const chargeT = 1 - this.jump.chargeLeft / 0.5;
    this.bob = -0.12 - chargeT * 0.28;
    this.moving = false;
    if (this.jump.chargeLeft <= 0) this._launchJump(world);
  }

  _updateJump(dt, world, player, robots) {
    const prevX = this.x;
    const prevZ = this.z;
    const worldCol = this.getMoveCollider();
    const steps = 4;
    const subDt = dt / steps;

    for (let s = 0; s < steps; s++) {
      const prevRX = this.x;
      const prevRZ = this.z;
      const stepX = this.jump.vx * subDt;
      const stepZ = this.jump.vz * subDt;
      const nextX = this.x + stepX;
      const nextZ = this.z + stepZ;
      if (world.checkCollisionShape(nextX, nextZ, worldCol, false)) {
        this._endJump();
        return;
      }
      const targets = collectCollisionTargets({ player, robots, exclude: this });
      const r = moveWithEntityCollision(
        world,
        this.x,
        this.z,
        stepX,
        stepZ,
        worldCol,
        worldCol,
        targets,
        this,
      );
      this.x = r.x;
      this.z = r.z;
      if (player?.alive) {
        const pdx = player.x - this.x;
        const pdz = player.z - this.z;
        const hitR = this.radius + player.radius;
        if (pdx * pdx + pdz * pdz < hitR * hitR) {
          this.x = prevRX;
          this.z = prevRZ;
          this._endJump();
          return;
        }
      }
      if (!didDisplace(prevRX, prevRZ, this.x, this.z, MOTION_IDLE_EPS * 3) && Math.hypot(stepX, stepZ) > 0.008) {
        this._endJump();
        return;
      }
    }

    const dep = world.depenetrateShape(this.x, this.z, worldCol);
    this.x = dep.x;
    this.z = dep.z;

    this.jump.until -= dt;
    if (this.jump.until <= 0) {
      this._endJump();
      return;
    }
    const dur = this.jump.duration || 0.5;
    const t = 1 - this.jump.until / dur;
    this.bob = Math.sin(t * Math.PI) * 0.72;
    this._applyLocomotion(prevX, prevZ, dt, 14);
  }

  update(dt, player, world, robots, onMeleeHit, onShoot = null, buildings = null, time = 0, engineObstacle = null) {
    if (!this.alive) return;
    this.meleeCooldown -= dt;
    this.jumpCooldown -= dt;

    if (this.emerging) {
      this.emergeTime += dt;
      if (this.emergeTime >= this.emergeDuration) this.emerging = false;
      this.moving = false;
      const shakeAmt = (1 - this.getEmergeT()) * 0.22;
      this.bob = Math.sin(this.emergeTime * 18) * shakeAmt;
      return;
    }

    if (isZombieType(this.type)) {
      this.zombieRunning = false;
      this.speed = this.baseSpeed;
      if (this.zombieHitPause > 0) {
        this.zombieHitPause = Math.max(0, this.zombieHitPause - dt);
        if (this.zombieHitPause > 0) {
          this.moving = false;
          this.bob = 0;
          return;
        }
      }
    }

    if (this.jump.charging) {
      this._updateJumpCharge(dt, world);
      this.moving = false;
      return;
    }

    if (this.jump.active) {
      this._updateJump(dt, world, player, robots);
      return;
    }

    if (this.stagger > 0) {
      this.stagger -= dt;
      this._applyKnockback(dt, world, player, robots);
    }

    const prevX = this.x;
    const prevZ = this.z;
    let moving = false;

    if (this.passive) {
      moving = this._updateWander(dt, world, player, robots, 0.45);
      this._applyLocomotion(prevX, prevZ, dt, moving ? 6 : 0);
      return;
    }

    if (!player.alive) {
      this.chasing = false;
      this.aggroByHit = false;
      this.bob = 0;
      this.moving = false;
      return;
    }

    const dx = player.x - this.x;
    const dz = player.z - this.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    const chaseRange = 58 * (player.getStealthMult?.() ?? 1);
    const detectRange = getEnemyDetectRange(this, player, this.detectRange ?? SPIDER_DETECT_RANGE);
    const hasSight = canEnemySeePlayer(this, player, world, buildings, detectRange);
    if (this.exitedCarPosition) {
      const car = this.exitedCarPosition;
      this.exitedCarPosition = null;
      if (hasSight) {
        this.spotTimer = this.reactionDelay;
      } else {
        this.wanderPhase = 'moving';
        this.wanderTimer = 2 + Math.random() * 1.5;
        this.wanderAngle = Math.atan2(this.x - car.x, this.z - car.z) + (Math.random() - 0.5) * 0.6;
      }
    }
    updateEnemySpotTimer(this, hasSight, dt);
    const canSee = hasSight && (!isZombieType(this.type) || isEnemySpotted(this));
    updateEnemyLastKnown(this, player, canSee || Boolean(engineObstacle));

    this._doorNow=time;
    if (canSee || engineObstacle) {
      this._doorMemoryUntil = time + 14;
      this._doorTarget = { x: player.x, z: entityFeetZ(player) };
    }
    const pursuit = engineObstacle ?? player;
    const pursuitZ = engineObstacle?.z ?? entityFeetZ(player);
    if (engineObstacle) {
      this.lastKnownX = pursuit.x;
      this.lastKnownZ = pursuitZ;
      this._doorTarget = { x: pursuit.x, z: pursuitZ };
    }
    const direct = (canSee || engineObstacle) && !world.segmentBlocked(this.x, entityFeetZ(this), pursuit.x, pursuitZ,
      this.getMoveCollider().radius, false, null, { solidTrace: true, ignoreObstacle: engineObstacle });
    if (!direct && this.canVaultWindow && time >= this.nextWindowVault
      && (this.chasing || this.aggroByHit || canSee) && this._tryWindowVault(world, player, robots)) {
      this.nextWindowVault = time + 2;
      return;
    }
    this._directHuntTarget = direct ? player : null;
    this._doorGoal = !direct && (this.chasing || this.aggroByHit || canSee || engineObstacle) && time < (this._doorMemoryUntil ?? 0)
      ? getDoorPursuitGoal(this, this._doorTarget, world, buildings, time) : null;
    if (direct) {
      this.searchPhase = 'chase';
      this.searchTimer = 0;
    } else if (!engineObstacle && advanceEnemySearchPhase(this, canSee, dt, player, buildings).forget) {
      clearEnemyCombatState(this);
    }

    const chasing = engineObstacle || shouldEnemyChase(this, dist, chaseRange, canSee);
    if (isZombieType(this.type)) {
      this._updateDodge(time, chasing && direct && dist <= 26
        && dist > this.meleeRange + player.radius + 0.5);
    }
    if (chasing) {
      this.chasing = true;
      this.angle = isZombieType(this.type) && (!canSee || engineObstacle) && this.hasLastKnown
        ? Math.atan2(this.lastKnownX - this.x, this.lastKnownZ - this.z)
        : Math.atan2(dx, dz);

      const carGoal = engineObstacle && this._carApproachGoal(engineObstacle);
      if (!engineObstacle && this.meleeCooldown <= 0 &&
        canSee
        && dist < this.meleeRange + player.radius
        && canMeleeTarget(world, this, player)
      ) {
        const hit = onMeleeHit(this);
        this.meleeCooldown = this.attackRate;
        if (isZombieType(this.type) && hit) {
          this.zombieHitPause = 0.2;
          this.moving = false;
          this.bob = 0;
          return;
        }
      }
      if (this.zombieRunSpeed && (canSee || this._doorGoal || engineObstacle)) {
        this.zombieRunning = true;
        this.speed = this.zombieRunSpeed;
      }
      const detour = !direct && canSee && !engineObstacle && this._getCarDetour(player, world, time);
      moving = engineObstacle || detour
        ? this._chaseMove(dt, player, world, robots, buildings, time, detour || (direct ? carGoal : null))
        : this._updateHuntMove(dt, player, world, robots, buildings, time, dx, dz);
    } else if (!this.chasing) {
      moving = this._updateWander(dt, world, player, robots, 0.45);
    }

    this._applyLocomotion(prevX, prevZ, dt, moving ? (this.chasing ? 10 : 6) : 0);
  }

  _carApproachGoal(car) {
    const shape = this.getMoveCollider();
    const dx = this.x - car.x;
    const dz = this.z + shape.zOff - car.z;
    const sin = Math.sin(car.angle);
    const cos = Math.cos(car.angle);
    const width = car.halfW + shape.radius + 0.35;
    const depth = car.halfH + shape.radius + 0.35;
    const side = dx * cos - dz * sin;
    const along = dx * sin + dz * cos;
    const scale = Math.max(0.001, Math.abs(side) / width, Math.abs(along) / depth);
    return {
      x: car.x + (side * cos + along * sin) / scale,
      z: car.z + (-side * sin + along * cos) / scale - shape.zOff,
      kind: 'target',
    };
  }

  _getCarDetour(player, world, time) {
    const { radius, zOff } = this.getMoveCollider();
    const start = { x: this.x, z: this.z + zOff };
    const goal = { x: player.x, z: entityFeetZ(player) };
    const blocked = (a, b, onlyObstacle) => world.segmentBlocked(a.x, a.z, b.x, b.z,
      radius, false, null, { solidTrace: true, onlyObstacle });
    const car = (world.driveCars ?? []).find(({ obstacle }) => {
      const pad = Math.hypot(obstacle.halfW, obstacle.halfH) + radius;
      return obstacle.x >= Math.min(start.x, goal.x) - pad && obstacle.x <= Math.max(start.x, goal.x) + pad
        && obstacle.z >= Math.min(start.z, goal.z) - pad && obstacle.z <= Math.max(start.z, goal.z) + pad
        && blocked(start, goal, obstacle);
    });
    if (!car) return null;
    const cached = this._carDetour;
    if (cached?.car === car && time < cached.until && Math.hypot(goal.x - cached.x, goal.z - cached.z) < 1
      && cached.angle === car.angle && Math.hypot(cached.carX - car.x, cached.carZ - car.z) < 0.2
      && (!cached.point || Math.hypot(cached.point.x - this.x, cached.point.z - this.z) > 0.4)) {
      return cached.point;
    }
    const { halfW, halfH, angle } = car.obstacle;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const pad = radius + 0.55;
    const points = [start, goal, ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([side, end]) => ({
      x: car.x + side * (halfW + pad) * cos + end * (halfH + pad) * sin,
      z: car.z - side * (halfW + pad) * sin + end * (halfH + pad) * cos,
    }))];
    const costs = [0, Infinity, Infinity, Infinity, Infinity, Infinity];
    const first = [];
    const open = new Set(points.keys());
    while (open.size) {
      const i = [...open].reduce((best, index) => costs[index] < costs[best] ? index : best);
      if (!Number.isFinite(costs[i]) || i === 1) break;
      open.delete(i);
      for (const j of open) {
        const cost = costs[i] + Math.hypot(points[i].x - points[j].x, points[i].z - points[j].z);
        if (cost >= costs[j] || blocked(points[i], points[j])) continue;
        costs[j] = cost;
        first[j] = i === 0 ? points[j] : first[i];
      }
    }
    const next = first[1];
    const point = next && { x: next.x, z: next.z - zOff, kind: 'target' };
    this._carDetour = { car, carX: car.x, carZ: car.z, angle: car.angle, x: goal.x, z: goal.z, point, until: time + 0.23 };
    return point;
  }

  static findSpawnPoint(world, existing, minPlayerDist = 14, player = null) {
    const spawnR = 1.05;
    const minD = minPlayerDist;
    const maxD = 58;
    for (let i = 0; i < 200; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = minD + Math.random() * (maxD - minD);
      const x = Math.sin(a) * d;
      const z = Math.cos(a) * d;
      if (Robot._isValidSpawn(world, x, z, spawnR, existing, player, minPlayerDist)) {
        return { x, z };
      }
    }
    return world.getPlayerSpawn();
  }

  static _isValidSpawn(world, x, z, radius, existing, player, minPlayerDist) {
    const move = Robot.prototype.getMoveCollider.call({ type: 'spider' });
    const clearance = 0.65;
    const shape = { ...move, radius: Math.max(radius, move.radius) + clearance };
    if (world.checkCollisionShape(x, z, shape)) return false;
    // Validate room to leave the spawn instead of accepting a narrow pocket beside a wall.
    const step = shape.radius;
    let exits = 0;
    for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
      if (!world.checkCollisionShape(x + dx, z + dz, shape)) exits++;
    }
    if (exits < 2) return false;
    if (player) {
      const pdx = x - player.x;
      const pdz = z - player.z;
      if (pdx * pdx + pdz * pdz < minPlayerDist * minPlayerDist) return false;
    }
    const minSep = (radius + 0.9) ** 2;
    return existing.every((other) => {
      const dx = x - other.x;
      const dz = z - other.z;
      return dx * dx + dz * dz >= minSep;
    });
  }
}

/** Larger ranged robot — charges, fires a burst, then reloads while walking. */
export class Scout extends Robot {
  constructor(x, z, wave = 1) {
    super(x, z, wave, 'scout');
    const waveScale = 1 + (wave - 1) * 0.1;
    this.health = Math.floor(280 * waveScale);
    this.maxHealth = this.health;
    this.baseSpeed = (4 + Math.random() * 1.0) * (1 + (wave - 1) * 0.04);
    this.speed = this.baseSpeed;
    this.radius = 1.6;
    this.moveRadius = 1.1;
    this.meleeDamage = Math.floor((18 + Math.random() * 14) * (1 + (wave - 1) * 0.07));
    this.meleeRange = 3;
    this.attackRate = Math.max(0.5, 0.8 + Math.random() * 0.35 - (wave - 1) * 0.02);
    this.shoot = {
      phase: 'ready',
      chargeLeft: 0,
      reloadLeft: 0,
      aimTime: 0,
      burstLeft: 0,
      burstTimer: 0,
      animStart: null,
      chargeDuration: 2,
      reloadDuration: 4,
      burstCount: 10,
      burstInterval: 0.10,
      bulletDamage: 8,
      /** Radians — random ±spread/2 per shot in the burst (shotgun-style cone). */
      bulletSpread: 0.32,
    };
  }

  static createEmerging(x, z, wave, world) {
    const scout = new Scout(x, z, wave);
    scout.emerging = true;
    scout.emergeTime = 0;
    scout.emergeDuration = 0.9 + Math.random() * 0.28;
    scout.groundSpewAcc = 0;
    scout.alive = true;
    return scout;
  }

  applyHit(damage, fromX, fromZ, world, opts = {}) {
    return super.applyHit(damage, fromX, fromZ, world, {
      ...opts,
      knockMult: 0.28,
      noStagger: true,
    });
  }

  _abortShoot(force = false) {
    if (!force && (this.shoot.phase === 'charging' || this.shoot.phase === 'firing')) return;
    this.shoot.phase = 'ready';
    this.shoot.chargeLeft = 0;
    this.shoot.burstLeft = 0;
    this.shoot.burstTimer = 0;
    this.shoot.animStart = null;
    this.bob = 0;
  }

  _beginBurst(onShoot) {
    this.shoot.phase = 'firing';
    this.shoot.burstLeft = this.shoot.burstCount;
    this.shoot.burstTimer = 0;
    this._fireBurstShot(onShoot);
  }

  _fireBurstShot(onShoot) {
    if (this.shoot.burstLeft <= 0 || !onShoot) return;
    onShoot(this, this.angle, this.shoot.bulletDamage);
    this.shoot.burstLeft -= 1;
    this.shoot.burstTimer = this.shoot.burstInterval;
  }

  update(dt, player, world, robots, onMeleeHit, onShoot = null, buildings = null, time = 0) {
    if (!this.alive) return;
    this.meleeCooldown -= dt;

    if (this.emerging) {
      this.emergeTime += dt;
      if (this.emergeTime >= this.emergeDuration) this.emerging = false;
      this.moving = false;
      const shakeAmt = (1 - this.getEmergeT()) * 0.22;
      this.bob = Math.sin(this.emergeTime * 18) * shakeAmt;
      return;
    }

    if (this.stagger > 0) {
      this.stagger -= dt;
      this._applyKnockback(dt, world, player, robots);
    }

    const prevX = this.x;
    const prevZ = this.z;
    let moving = false;

    if (!player.alive) {
      this.chasing = false;
      this.aggroByHit = false;
      this._abortShoot(true);
      this.bob = 0;
      this.moving = false;
      return;
    }

    const dx = player.x - this.x;
    const dz = player.z - this.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    const chaseRange = 58 * (player.getStealthMult?.() ?? 1);
    const detectRange = getEnemyDetectRange(this, player, SCOUT_DETECT_RANGE);
    const canSee = canEnemySeePlayer(this, player, world, buildings, detectRange);
    this.shoot.reloadLeft = Math.max(0, this.shoot.reloadLeft - dt);
    const canStartCharge = canSee && dist < detectRange && dist >= this.meleeRange + player.radius
      && this.shoot.reloadLeft === 0 && onShoot;
    this.shoot.aimTime = canStartCharge ? this.shoot.aimTime + dt : 0;
    updateEnemySpotTimer(this, canSee, dt);
    updateEnemyLastKnown(this, player, canSee);

    const search = advanceEnemySearchPhase(this, canSee, dt, player, buildings);
    if (search.forget) {
      clearEnemyCombatState(this);
      this._abortShoot(true);
    }

    const meleeDist = this.meleeRange + player.radius;
    const inAttack = this.shoot.phase === 'charging' || this.shoot.phase === 'firing';

    if (shouldEnemyChase(this, dist, chaseRange, canSee) || inAttack) {
      this.chasing = true;
      this.angle = Math.atan2(dx, dz);

      if (inAttack) {
        if (this.shoot.phase === 'charging') {
          this.shoot.chargeLeft -= dt;
          this.bob = 0;
          if (this.shoot.chargeLeft <= 0) {
            if (hasCombatSight(world, this, player)) this._beginBurst(onShoot);
            else {
              this._abortShoot(true);
              this.shoot.reloadLeft = 1;
            }
          }
        } else if (!hasCombatSight(world, this, player)) {
          this._abortShoot(true);
          this.shoot.reloadLeft = 1;
        } else {
          this.shoot.burstTimer -= dt;
          while (this.shoot.burstTimer <= 0 && this.shoot.burstLeft > 0) {
            this._fireBurstShot(onShoot);
          }
          if (this.shoot.burstLeft <= 0) {
            this.shoot.phase = 'ready';
            this.shoot.reloadLeft = this.shoot.reloadDuration;
            this.shoot.animStart = null;
            this.bob = 0;
          }
        }
      } else if (canSee && dist < meleeDist) {
        this._abortShoot();
        moving = this._updateHuntMove(dt, player, world, robots, buildings, time, dx, dz);
        if (
          moving
          && this.meleeCooldown <= 0
          && canMeleeTarget(world, this, player)
        ) {
          onMeleeHit(this);
          this.meleeCooldown = this.attackRate;
        }
      } else if (canSee && dist < detectRange && onShoot) {
        if (this.shoot.aimTime < 0.65) {
          this._abortShoot();
          moving = this._updateHuntMove(dt, player, world, robots, buildings, time, dx, dz);
        } else if (this.shoot.phase === 'ready') {
          this.shoot.phase = 'charging';
          this.shoot.aimTime = 0;
          this.shoot.chargeLeft = this.shoot.chargeDuration;
          this.shoot.animStart = performance.now() / 1000;
        }
      } else if (isEnemyAlert(this)) {
        this._abortShoot();
        moving = this._updateWander(dt, world, player, robots, ENEMY_ALERT_WANDER_SPEED, true);
      } else {
        this._abortShoot();
        moving = this._updateHuntMove(dt, player, world, robots, buildings, time, dx, dz);
      }
    } else if (!this.chasing) {
      this._abortShoot();
      moving = this._updateWander(dt, world, player, robots, 0.45);
    }

    this._applyLocomotion(prevX, prevZ, dt, moving ? (this.chasing ? 10 : 6) : 0);
  }
}

export { updateParticles } from './particles.js';

const RAIDER_WEAPONS = ['revolver', 'glock', 'm870', 'm16', 'knife', 'wooden_bat'];

export class Raider extends Robot {
  constructor(x, z, chest) {
    super(x, z, 1, 'raider');
    this.spriteVariant = RAIDER_SPRITE_VARIANTS[Math.floor(Math.random() * RAIDER_SPRITE_VARIANTS.length)];
    this.health = this.maxHealth = 100;
    this.speed = this.baseSpeed = 9;
    this.radius = 1.25;
    this.weaponKey = RAIDER_WEAPONS[Math.floor(Math.random() * RAIDER_WEAPONS.length)];
    this.ammo = WEAPONS[this.weaponKey]?.magSize ?? 0;
    this.reloadLeft = 0;
    this.dodgeCooldown = 0;
    this.fleeUntil = 0;
    this.bandages = 2;
    this.lastCombatSight = null;
    const vests = [null, 'vest', 'hunting_vest', 'police_vest', 'military_vest'];
    const packs = [null, 'backpack1', 'backpack2', 'backpack3'];
    this.vestSprite = vests[Math.floor(Math.random() * vests.length)];
    this.backpackSprite = packs[Math.floor(Math.random() * packs.length)];
    this.loot = [];
    this.lootTarget = chest;
    this.guardPost = { x, z };
    this.guardLookTimer = 0.35 + Math.random() * 0.85;
    this.guardPatrol = null;
    this.fireCooldown = 0.6;
    this.lootCooldown = 0;
    this.lootedChests = new Set();
    this.indoorTime = 0;
  }

  getMoveCollider(ppu = PPU) {
    return getHumanMoveCollider(ppu);
  }

  getPushCollider(ppu = PPU) {
    const move = this.getMoveCollider(ppu);
    return { ...move, radius: move.radius * 0.88 };
  }

  updateRaider(dt, player, world, robots, chests, corpses, groundDrops, bullets, buildings, time, attack) {
    this.isBandaging = false;
    const shape = this.getMoveCollider();
    if (world.checkCollisionShape(this.x, this.z, shape)) {
      const clear = this.lastClearPosition;
      const recovered = clear && !world.checkCollisionShape(clear.x, clear.z, shape)
        ? clear : world.depenetrateShape(this.x, this.z, shape);
      this.x = recovered.x;
      this.z = recovered.z;
    } else {
      this.lastClearPosition = { x: this.x, z: this.z };
    }
    const startX = this.x;
    const startZ = this.z;
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    this.shotBloom = Math.max(0, (this.shotBloom ?? 0) - dt * 0.13);
    if (this.reloadLeft > 0) {
      this.reloadLeft = Math.max(0, this.reloadLeft - dt);
      if (this.reloadLeft === 0) this.ammo = WEAPONS[this.weaponKey].magSize;
    }
    const melee = MELEE_WEAPONS[this.weaponKey];
    const gun = WEAPONS[this.weaponKey];
    let target = null;
    let range = 30;
    let bestScore = Infinity;
    let secondScore = Infinity;
    for (const candidate of [player, ...robots]) {
      if (candidate === this || !candidate.alive || candidate.emerging) continue;
      if (candidate.type === 'raider' && candidate !== this.lootRival && !candidate.escapeLoot && !candidate.loot?.length) continue;
      const distance = Math.hypot(candidate.x - this.x, candidate.z - this.z);
      const score = distance + (candidate === player ? 0 : 9) - (candidate === this.reactionTarget ? 3 : 0);
      if (distance >= 30 || score >= secondScore) continue;
      const visible = candidate === player ? canEnemySeePlayer(this, player, world, buildings, 30)
        : hasCombatSight(world, this, candidate);
      if (!visible) continue;
      if (score >= bestScore) {
        secondScore = score;
        continue;
      }
      secondScore = bestScore;
      bestScore = score;
      const carGoal = melee && candidate === player && player.vehicleObstacle
        && this._carApproachGoal(player.vehicleObstacle);
      range = carGoal ? Math.hypot(carGoal.x - this.x, carGoal.z - this.z) : distance;
      target = candidate;
    }
    if (target !== this.reactionTarget) {
      this.reactionTarget = target;
      this.burstShots = 0;
      this.reactionLeft = !target ? 0 : isZombieType(target.type)
        ? 0.2 + Math.random() * 0.45
        : 0.3 + Math.random() * 1.7;
    }
    this.reactionLeft = Math.max(0, (this.reactionLeft ?? 0) - dt);
    const attackReady = this.reactionLeft === 0;
    this.chasing = Boolean(target);
    this.combatTarget = target;
    this.searchPhase = null;
    const inside = buildings.getEntityBuildingAt(this);
    if (target) {
      this.guardPatrol = null;
      this.exitBuilding = null;
      this.lastCombatSight = { x: target.x, z: target.z, building: buildings.getEntityBuildingAt(target), target, until: time + 12 };
    }
    if (this.lastCombatSight && time >= this.lastCombatSight.until) this.lastCombatSight = null;
    const lastSight = this.lastCombatSight;
    const incoming = melee ? this._incomingShotDodge(bullets) : null;
    const threat = incoming?.threat ?? target
      ?? lastSight;
    const needsHeal = this.health <= this.maxHealth * 0.4 && this.bandages > 0;
    const pressed = target && range < 8;
    const outnumbered = target && range < 17 && secondScore - bestScore < 7;
    const lowAmmo = gun && this.ammo <= Math.max(1, Math.floor(gun.magSize * 0.2));
    const escape = this._crowdEscape(robots, world, shape);
    if (!this.retreat && threat && ((needsHeal && !pressed) || incoming || outnumbered || (lowAmmo && !pressed))
      && time >= this.fleeUntil) {
      const cover = this._findBuildingCover(world, buildings, threat);
      this.fleeUntil = time + 2.5;
      if (cover) {
        this.retreat = { cover, threat, until: time + 8, healTime: 0, health: this.health };
        this.exitBuilding = null;
      }
    }
    this.indoorTime = inside ? this.indoorTime + dt : 0;
    if (!this.retreat && !target && !lastSight && inside && this.indoorTime > 15 && this.lootTarget?.homeBuilding !== inside) {
      this.exitBuilding = inside;
      if (this.lootTarget?.homeBuilding === inside) {
        this.lootTarget = null;
      }
    }
    if (this.lootEscape && !escape) {
      this._runToward(dt, this.lootEscape, world, robots, buildings, time, 1.65);
      if (target && attackReady && this.fireCooldown === 0 && this.reloadLeft === 0 && gun && this.ammo > 0
        && !this._coverBlocksShot(world, target, this, shape.zOff)) {
        this.fireCooldown = attack(this, Math.atan2(target.x - this.x, target.z - this.z), target);
        if (--this.ammo === 0) this.reloadLeft = gun.reloadTime;
      }
    } else if (escape) {
      this.speed = this.baseSpeed * 1.4;
      this._move(dt, world, player, robots, escape.x, escape.z, 1, { buildings, ignoreRobots: true });
      if (target) {
        this.angle = Math.atan2(target.x - this.x, target.z - this.z);
        if (attackReady && this.fireCooldown === 0 && this.reloadLeft === 0 && gun && this.ammo > 0
          && !this._coverBlocksShot(world, target, this, shape.zOff)) {
          this.fireCooldown = attack(this, this.angle, target);
          if (--this.ammo === 0) this.reloadLeft = gun.reloadTime;
        }
      } else {
        this.angle = Math.atan2(escape.x, escape.z);
      }
    } else if (this.retreat) {
      const retreat = this.retreat;
      if (time >= retreat.until || (pressed && !incoming && this.reloadLeft <= 0)) {
        this.retreat = null;
      } else if (Math.hypot(retreat.cover.x - this.x, retreat.cover.z - this.z) > 1.2) {
        if (inside && !inside.doorOpen) buildings.toggleDoor(inside);
        this._runToward(dt, retreat.cover, world, robots, buildings, time);
      } else if (this._coverBlocksShot(world, retreat.threat, this, shape.zOff)
        && (!target || this._coverBlocksShot(world, target, this, shape.zOff))) {
        this.isBandaging = needsHeal;
        retreat.healTime += dt;
        if (gun && lowAmmo && this.reloadLeft === 0) this.reloadLeft = gun.reloadTime;
        if (retreat.healTime >= 1.4) {
          if (needsHeal) {
            this.health = Math.min(this.maxHealth, this.health + 30);
            this.bandages--;
          }
          if (!gun || this.reloadLeft === 0) this.retreat = null;
        }
      } else {
        this.retreat = null;
      }
    } else if (!target && !lastSight && (this.rivalLootTarget || (this.lootRunChest && !this.lootRunChest.opened))) {
      this._runToward(dt, this.rivalLootTarget ?? this.lootRunChest, world, robots, buildings, time, 1.05);
    } else if (this.exitBuilding) {
      const building = this.exitBuilding;
      const exit = this._doorApproach(building);
      this._crossDoor(dt, building, false, world, robots, buildings, time);
      if (!inside && Math.hypot(exit.x - this.x, exit.z - this.z) < 2.5) {
        this.exitBuilding = null;
        this.lootCooldown = 4;
        this.wanderPhase = 'moving';
        this.wanderTimer = 2;
        this.wanderAngle = 0;
      }
    } else if (target && melee) {
      const weapon = melee;
      this.angle = Math.atan2(target.x - this.x, target.z - this.z);
      const detour = !player.vehicleObstacle && this._getCarDetour(target, world, time);
      if (range > weapon.range || detour) {
        if (target === player || Math.hypot(target.x - this.guardPost.x, target.z - this.guardPost.z) < TILE * 5) {
          this._runToward(dt, detour || (target === player && player.vehicleObstacle
            ? this._carApproachGoal(player.vehicleObstacle) : target), world, robots, buildings, time);
        }
      }
      else if (attackReady && this.fireCooldown === 0) this.fireCooldown = attack(this, this.angle, target);
    } else if (target) {
      this.speed = this.baseSpeed;
      this.angle = Math.atan2(target.x - this.x, target.z - this.z);
      this.combatStrafeTime = (this.combatStrafeTime ?? 0) - dt;
      if (this.combatStrafeTime <= 0) {
        this.combatStrafeTime = 0.65 + Math.random() * 0.75;
        this.strafeSide = (this.strafeSide ?? -1) * -1;
      }
      const preferredRange = gun.automatic ? 14 : gun.magSize <= 6 ? 18 : 15;
      const forward = range < preferredRange - 4 ? -0.8 : range > preferredRange + 3 ? 0.7 : 0;
      const sin = Math.sin(this.angle);
      const cos = Math.cos(this.angle);
      const dodge = this.dodgeCooldown === 0 ? this._incomingShotDodge(bullets) : null;
      if (dodge) this.dodgeCooldown = 0.95;
      const supporting = target === player && this._hasFlankingPartner(robots, player, time);
      if (!supporting) this.coverPeek = null;
      if (supporting && this.coverPeek?.returning) {
        this._updateCoverPeek(dt, { x: target.x, z: target.z }, player, world, robots, buildings, time, shape);
      } else if (dodge) this._move(dt, world, player, robots, dodge.x, dodge.z, 0.95, { buildings });
      else if (!supporting && forward > 0 && this.reloadLeft === 0) {
        this._runToward(dt, this._getCarDetour(target, world, time) ?? target, world, robots, buildings, time, 0.85);
        this.angle = Math.atan2(target.x - this.x, target.z - this.z);
      } else if ((!supporting || forward < 0 || this.reloadLeft > 0)
        && (forward || this.reloadLeft > 0 || this.fireCooldown > 0.12)) {
        this._move(dt, world, player, robots, sin * forward + cos * this.strafeSide,
          cos * forward - sin * this.strafeSide, 0.75, { buildings });
      }
      if (attackReady && this.ammo > 0 && this.reloadLeft === 0 && this.fireCooldown === 0
        && !this.coverPeek?.returning
        && !this._coverBlocksShot(world, target, this, shape.zOff, player.vehicleObstacle && target === player ? player.vehicleObstacle : null)) {
        this.fireCooldown = attack(this, this.angle, target);
        this.ammo--;
        if (supporting && this.coverPeek) this.coverPeek.returning = true;
        if (gun.automatic) {
          if (!this.burstShots) this.burstShots = 2 + Math.floor(Math.random() * 3);
          if (--this.burstShots === 0) this.fireCooldown += 0.28 + Math.random() * 0.32;
        }
        if (this.ammo === 0) this.reloadLeft = WEAPONS[this.weaponKey].reloadTime;
      }
    } else {
      this.fireCooldown = Math.max(this.fireCooldown, 0.4);
      const heard = this.heardPlayerAt;
      const lead = heard && time < heard.until ? heard : lastSight;
      const flank = lastSight?.target === player && this._getFlank(lastSight, world, robots, time, shape);
      if (lead) {
        this.searchPhase = 'investigate';
        if (flank?.point) {
          this._runToward(dt, flank.point, world, robots, buildings, time, 1.25);
        } else if (flank?.support) {
          this.angle = Math.atan2(lastSight.x - this.x, lastSight.z - this.z);
          this._updateCoverPeek(dt, lastSight, player, world, robots, buildings, time, shape);
        } else if (this.investigatedLead !== lead && Math.hypot(lead.x - this.x, lead.z - this.z) > 2) {
          this._runToward(dt, lead, world, robots, buildings, time, lastSight ? 0.85 : 0.75);
        } else {
          if (this.investigatedLead !== lead) {
            this.investigatedLead = lead;
            this.nextSearchSweep = time + 0.45;
            this.searchSweep = null;
          }
          if (time >= this.nextSearchSweep) {
            this.nextSearchSweep = time + 1.5 + Math.random();
            const heading = this.angle + (Math.random() - 0.5) * Math.PI * 1.5;
            const point = { x: lead.x + Math.sin(heading) * 3, z: lead.z + Math.cos(heading) * 3 };
            this.searchSweep = world.checkCollisionShape(point.x, point.z, shape) ? null : point;
          }
          if (this.searchSweep && Math.hypot(this.searchSweep.x - this.x, this.searchSweep.z - this.z) > 0.65) {
            this._runToward(dt, this.searchSweep, world, robots, buildings, time, 0.8);
          } else {
            this.searchPhase = 'search';
            this.angle += Math.cos(time * 2) * dt * 1.65;
          }
        }
      } else {
        this.heardPlayerAt = null;
        this.investigatedLead = null;
        this.searchSweep = null;
        this._patrolGuardPost(dt, world, robots, buildings, time);
      }
    }
    const moving = didDisplace(startX, startZ, this.x, this.z, MOTION_IDLE_EPS);
    this.isMoving = moving;
    this.moveDirX = moving ? this.x - startX : 0;
    this.isSprinting = moving && dt > 0 && Math.hypot(this.x - startX, this.z - startZ) / dt > this.baseSpeed * 1.15;
    this._applyLocomotion(startX, startZ, dt, moving ? (this.isSprinting ? HUMAN_SPRINT_RATE : HUMAN_WALK_RATE) : 0);
  }

  _hasFlankingPartner(robots, player, time) {
    return robots.some(other => other !== this && other.alive && other.type === 'raider'
      && other.flankPlan?.support === this && other.flankPlan.target === player
      && other.flankPlan.until > time && Math.hypot(other.x - this.x, other.z - this.z) < 24);
  }

  _getFlank(lead, world, robots, time, shape) {
    const plan = this.flankPlan;
    if (plan?.target === lead.target && time < plan.until
      && (!plan.point || Math.hypot(plan.point.x - this.x, plan.point.z - this.z) > 0.7)) return plan;
    const support = robots.find(other => other !== this && other.alive && other.type === 'raider'
      && WEAPONS[other.weaponKey] && other.ammo > 0 && Math.hypot(other.x - this.x, other.z - this.z) < 24
      && (other.combatTarget === lead.target || (other.lastCombatSight?.target === lead.target
        && other.lastCombatSight.until > time && robots.indexOf(other) < robots.indexOf(this))));
    const newPlan = { target: lead.target, support, point: null, until: time + 0.65 };
    if (this._hasFlankingPartner(robots, lead.target, time)) return { ...newPlan, support: true };
    this.coverPeek = null;
    if (this._coverBlocksShot(world, lead, this, shape.zOff)) {
      const along = Math.atan2(lead.x - this.x, lead.z - this.z);
      let occupiedSides = 0;
      for (const ally of robots) {
        if (ally === this || !ally.alive || ally.flankPlan?.target !== lead.target || ally.flankPlan.until <= time
          || Math.hypot(ally.x - this.x, ally.z - this.z) >= 24) continue;
        occupiedSides += ally.flankPlan.side ?? 0;
      }
      const preferredSide = occupiedSides > 0 ? -1 : 1;
      for (const side of [preferredSide, -preferredSide]) {
        for (const [distance, spread] of [[4, 1.1], [4, 1.65], [8, 1.1], [8, 1.65], [12, 1.1], [12, 1.65]]) {
          const offset = side * spread;
          const point = { x: this.x + Math.sin(along + offset) * distance, z: this.z + Math.cos(along + offset) * distance };
          if (world.checkCollisionShape(point.x, point.z, shape)
            || this._coverBlocksShot(world, lead, point, shape.zOff)
            || world.segmentBlocked(this.x, this.z + shape.zOff, point.x, point.z + shape.zOff,
              shape.radius, false, null, { solidTrace: true })) continue;
          this.flankPlan = { ...newPlan, point, side, until: time + 4 };
          return this.flankPlan;
        }
      }
    }
    this.flankPlan = { ...newPlan, support: null };
    return this.flankPlan;
  }

  _updateCoverPeek(dt, lead, player, world, robots, buildings, time, shape) {
    let peek = this.coverPeek;
    if (peek) {
      if (time >= peek.until) peek.returning = true;
      const goal = peek.returning ? peek.home : peek.point;
      if (Math.hypot(goal.x - this.x, goal.z - this.z) > 0.45) {
        this._runToward(dt, goal, world, robots, buildings, time, 0.9);
      } else if (peek.returning) {
        this.coverPeek = null;
        this.nextCoverPeek = time + 0.7 + Math.random() * 0.6;
      }
      return;
    }
    if (!WEAPONS[this.weaponKey] || this.reloadLeft > 0 || time < (this.nextCoverPeek ?? 0)
      || !this._coverBlocksShot(world, lead, this, shape.zOff)) return;
    this.nextCoverPeek = time + 0.6;
    const heading = Math.atan2(lead.x - this.x, lead.z - this.z);
    for (const distance of [1.5, 2.7, 4]) {
      for (const side of [this.strafeSide || 1, -(this.strafeSide || 1)]) {
        const point = { x: this.x + Math.cos(heading) * side * distance, z: this.z - Math.sin(heading) * side * distance };
        if (world.checkCollisionShape(point.x, point.z, shape)
          || this._coverBlocksShot(world, lead, point, shape.zOff)
          || world.segmentBlocked(this.x, this.z + shape.zOff, point.x, point.z + shape.zOff,
            shape.radius, false, null, { solidTrace: true })) continue;
        this.coverPeek = { home: { x: this.x, z: this.z }, point, until: time + 2.5, returning: false };
        return;
      }
    }
  }

  _crowdEscape(robots, world, shape) {
    let count = 0, awayX = 0, awayZ = 0;
    for (const zombie of robots) {
      if (!zombie.alive || zombie.emerging || !isZombieType(zombie.type)) continue;
      const dx = this.x - zombie.x, dz = this.z - zombie.z;
      const distance = dx * dx + dz * dz;
      if (distance > 36 || distance < 0.01) continue;
      count++;
      awayX += dx / distance;
      awayZ += dz / distance;
    }
    if (count < 2) return null;
    const heading = Math.atan2(awayX, awayZ);
    for (const offset of [0, 0.6, -0.6, 1.2, -1.2, Math.PI]) {
      const x = Math.sin(heading + offset), z = Math.cos(heading + offset);
      if (!world.segmentBlocked(this.x, this.z + shape.zOff, this.x + x * 2.5,
        this.z + shape.zOff + z * 2.5, shape.radius, false, null, { solidTrace: true })) return { x, z };
    }
    return null;
  }

  _patrolGuardPost(dt, world, robots, buildings, time) {
    const post = this.guardPost;
    if (Math.hypot(post.x - this.x, post.z - this.z) > TILE * 2.5) {
      this.guardPatrol = null;
      this._runToward(dt, post, world, robots, buildings, time, 0.8);
      return;
    }

    const patrol = this.guardPatrol;
    if (patrol) {
      if (time < patrol.until && Math.hypot(patrol.x - this.x, patrol.z - this.z) > 0.6) {
        this._runToward(dt, patrol, world, robots, buildings, time, 0.7);
        return;
      }
      this.guardPatrol = null;
      this.guardLookTimer = 0.4 + Math.random() * 1.15;
    }
    this.guardLookTimer -= dt;
    if (this.guardLookTimer > 0) return;
    this.guardLookTimer = 0.8 + Math.random() * 1.5;

    const shape = this.getMoveCollider();
    for (let attempt = 0; attempt < 8; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const distance = TILE * (0.7 + Math.random() * 1.2);
      const x = post.x + Math.sin(angle) * distance;
      const z = post.z + Math.cos(angle) * distance;
      if (Math.hypot(x - this.x, z - this.z) < TILE * 0.55
        || world.checkCollisionShape(x, z, shape)
        || !world.hasLineOfSight(this.x, this.z, x, z)) continue;
      this.guardPatrol = { x, z, until: time + 4 };
      return;
    }
    this.angle += (Math.random() - 0.5) * Math.PI;
  }

  _incomingShotDodge(bullets) {
    for (const shot of bullets) {
      if (!shot.active || shot.enemyOwner === this) continue;
      const dx = this.x - shot.x;
      const dz = this.z - shot.z;
      if (dx * dx + dz * dz > 625) continue;
      const speed = Math.hypot(shot.vx, shot.vz);
      if (!speed) continue;
      const ahead = (dx * shot.vx + dz * shot.vz) / speed;
      const side = (dx * shot.vz - dz * shot.vx) / speed;
      if (ahead <= 0 || ahead / speed > 0.24 || Math.abs(side) > this.radius + 0.8) continue;
      const sign = Math.sign(side) || this.strafeSide;
      return {
        x: shot.vz / speed * sign, z: -shot.vx / speed * sign,
        threat: shot.enemyOwner ?? { x: shot.spawnX ?? shot.x, z: shot.spawnZ ?? shot.z },
      };
    }
    return null;
  }

  _findBuildingCover(world, buildings, threat) {
    let best = null;
    let bestScore = 48;
    const collider = this.getMoveCollider();
    for (const distance of [3, 6, 10]) {
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4;
        const point = { x: this.x + Math.sin(angle) * distance, z: this.z + Math.cos(angle) * distance };
        if (world.checkCollisionShape(point.x, point.z, collider)
          || !this._coverBlocksShot(world, threat, point, collider.zOff)
          || world.segmentBlocked(this.x, this.z + collider.zOff, point.x, point.z + collider.zOff,
            collider.radius, false, null, { solidTrace: true })) continue;
        return point;
      }
    }
    for (const building of buildings.buildings) {
      const { originX, originZ } = building;
      const maxX = originX + building.w * TILE;
      const maxZ = originZ + building.h * TILE;
      const x = (originX + maxX) / 2;
      const z = (originZ + maxZ) / 2;
      for (const point of [
        { x, z: originZ - TILE }, { x, z: maxZ + TILE },
        { x: originX - TILE, z }, { x: maxX + TILE, z },
      ]) {
        const score = Math.hypot(point.x - this.x, point.z - this.z);
        if (score >= bestScore || world.checkCollisionShape(point.x, point.z, collider)) continue;
        if (!this._coverBlocksShot(world, threat, point, collider.zOff)) continue;
        best = point;
        bestScore = score;
      }
    }
    return best;
  }

  _coverBlocksShot(world, threat, point, zOff, ignoreObstacle = null) {
    const threatZ = threat.z + (threat.getMoveCollider?.().zOff ?? 0);
    return world.segmentBlocked(threat.x, threatZ, point.x, point.z + zOff, 0.08, false, null,
      { feetTrace: true, ignoreObstacle });
  }

  _enterBuilding(dt, building, world, robots, buildings, time) {
    const door = this.enteringBuilding === building && this.entryDoor
      ? this.entryDoor
      : [building, building.rearDoor].filter(Boolean).reduce((best, candidate) => {
        const point = this._doorApproach(candidate);
        const previous = this._doorApproach(best);
        return Math.hypot(point.x - this.x, point.z - this.z)
          < Math.hypot(previous.x - this.x, previous.z - this.z) ? candidate : best;
      });
    this.enteringBuilding = building;
    this.entryDoor = door;
    this._crossDoor(dt, door, true, world, robots, buildings, time);
  }

  _crossDoor(dt, door, entering, world, robots, buildings, time) {
    const center = getDoorWorldPos(door);
    const shape = this.getMoveCollider();
    const outward = door.doorFacing === 'north' ? -1 : 1;
    const fromSide = entering ? outward : -outward;
    const feetZ = this.z + shape.zOff;
    const depth = (feetZ - center.z) * fromSide;
    const sideX = this.x - center.x;
    const stagingDepth = TILE * 0.95;
    const aligned = Math.abs(sideX) < TILE * 0.045;
    const close = Math.hypot(sideX, depth) < TILE * 1.45;
    if (close && !door.doorOpen && !buildings.toggleDoor(door)) return;

    if (door.doorOpen && aligned && depth <= stagingDepth + TILE * 0.1) {
      const endZ = center.z - fromSide * TILE * 1.05 - shape.zOff;
      const remaining = endZ - this.z;
      if (remaining * fromSide >= 0) return;
      this.speed = this.baseSpeed * 1.5;
      this.angle = remaining < 0 ? Math.PI : 0;
      this._move(dt, world, null, robots, 0, Math.sign(remaining),
        Math.min(1, Math.abs(remaining) / Math.max(0.001, dt * this.speed)),
        { ignoreRobots: true, buildings, doorCrossing: true });
      return;
    }

    const stagingZ = center.z + fromSide * stagingDepth - shape.zOff;
    // Back out onto the approach line before moving sideways along the wall.
    const x = !aligned && depth < stagingDepth - TILE * 0.08 ? this.x : center.x;
    this._runToward(dt, { x, z: stagingZ }, world, robots, buildings, time);
  }

  _doorApproach(building) {
    const { x, z } = getDoorWorldPos(building);
    const direction = building.doorFacing === 'north' ? -1 : 1;
    return { x, z: z + direction * TILE * 0.85 - this.getMoveCollider().zOff };
  }

  _runToward(dt, goal, world, robots, buildings, time, speedMultiplier = 1.5) {
    this.speed = this.baseSpeed * speedMultiplier;
    this.angle = Math.atan2(goal.x - this.x, goal.z - this.z);
    this.searchPhase = 'investigate';
    this.hasLastKnown = true;
    this.lastKnownX = goal.x;
    this.lastKnownZ = goal.z;
    this._chaseMove(dt, goal, world, robots, buildings, time);
  }
}

export function createGroundSpew(x, z, intensity = 1) {
  const particles = [];
  const count = 2 + Math.floor(Math.random() * 3 * intensity);
  for (let i = 0; i < count; i++) {
    const a = (Math.random() - 0.5) * Math.PI * 1.6;
    const speed = 3 + Math.random() * 7 * intensity;
    particles.push({
      x: x + (Math.random() - 0.5) * 0.35,
      z: z + (Math.random() - 0.5) * 0.35,
      vx: Math.sin(a) * speed,
      vz: Math.cos(a) * speed * 0.35,
      life: 0.25 + Math.random() * 0.65,
      color: i % 3 === 0 ? '#3a3020' : (i % 3 === 1 ? '#5a4830' : '#7a6848'),
      size: 0.04 + Math.random() * 0.12,
      drag: 0.78 + Math.random() * 0.12,
      lift: 0,
      liftVel: 2 + Math.random() * 8,
      kind: 'spew',
    });
  }
  return particles;
}

export function createGroundErupt(x, z) {
  const particles = [];
  for (let i = 0; i < 28; i++) {
    const a = (Math.random() - 0.5) * Math.PI * 2;
    const speed = 3 + Math.random() * 8;
    particles.push({
      x: x + (Math.random() - 0.5) * 0.5,
      z: z + (Math.random() - 0.5) * 0.5,
      vx: Math.sin(a) * speed,
      vz: Math.cos(a) * speed * 0.5,
      life: 0.35 + Math.random() * 0.85,
      color: i % 4 === 0 ? '#2a2818' : (i % 4 === 1 ? '#4a4030' : '#6a5840'),
      size: 0.05 + Math.random() * 0.14,
      drag: 0.76 + Math.random() * 0.14,
      lift: 0,
      liftVel: 3 + Math.random() * 10,
      kind: 'spew',
    });
  }
  return particles;
}

export function createExplosion(x, z) {
  const particles = [];
  const count = 3 + Math.floor(Math.random() * 2);
  const colors = ['#ffe060', '#c84820', '#9098a8', '#fff8c0'];
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const speed = 1.5 + Math.random() * 5.5;
    const life = 0.2 + Math.random() * 0.45;
    particles.push({
      x: x + (Math.random() - 0.5) * 0.4,
      z: z + (Math.random() - 0.5) * 0.4,
      vx: Math.sin(a) * speed,
      vz: Math.cos(a) * speed,
      life,
      lifeMax: life,
      animOffset: Math.random() * 0.12,
      color: colors[i % colors.length],
      size: 0.06 + Math.random() * 0.14,
      drag: 0.82 + Math.random() * 0.1,
      screenRise: 0,
      screenRiseVel: -(20 + Math.random() * 50),
      screenRiseDrag: 0.9 + Math.random() * 0.06,
      sprite: 'particle_spark',
      kind: 'spark',
    });
  }
  return particles;
}
