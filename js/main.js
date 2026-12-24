import { resolveBlueprint } from './blueprints.js';
import { isCarKeyItem } from './materials.js';
import { isPack } from './containers.js';
import { doorAccessError, findDoorCredentialSlot, isAccessItem } from './doorAccess.js';
import { loadStructures, generateStructureMap } from './structures.js';
import { driveCarFrame, driveCarSortZ, driveCarBlastLift } from './parkedCar.js';
import { PLACEABLE_TOOLS, isBinoculars, nearestPackChest, segmentDistance } from './tools.js';
import { cashTotal, changeCash } from './cash.js';
import { normalizeThrowableItem } from './throwables.js';
import { RaidBase, raidLevel, challengeProgress, newRaidProfile, deployProfile, extractProfile, loseRaidProfile, normalizeRaidProfile, EXTRACT_RADIUS, EXTRACT_SECONDS } from './raidBase.js';
import { collectWallOccluders, collectPropOccluders, computeWallVisibility, makeWallLightPath, pointInWallLight, rasterizeWallShadow, resolveWallLightOrigin } from './wallShadows.js';
import { createPixelTextImg, drawPixelText, setElementPixelText, setElementWrappedPixelText, preloadPixelTextAtlas, PIXEL_TEXT_SCALE, PIXEL_TEXT_SCALE_SM } from './pixelText.js';
import { World, TILE } from './world.js';
import { AuthoredRaidWorld, MAP_FOG_TILES, parseRaidMap, isRoofAsset, isMapOverlay, isEdgeGrass } from './authoredRaidMap.js';
import { ChunkEntityManager } from './chunkEntities.js';
import { unpackTintGradient, isTreeFoliage, treeOccludesPlayer, rollWorldSeed, setWorldSeed, getWorldSeed } from './worldGen.js';
import { Robot, Raider, isZombieType, createGroundSpew, updateParticles, createExplosion } from './enemies.js';
import { CorpseManager, corpseSpriteName, CORPSE_DRAW_SCALE } from './corpses.js';
import { Player, BulletPool, WEAPONS, MELEE_WEAPONS, GUN_HOLD_OFFSET, HUMAN_WALK_RATE, HUMAN_SPRINT_RATE, findBulletSpawn } from './player.js';
import {
  capturePlayerState,
  readSave,
  writeSave,
} from './saveGame.js';
import { SoundManager } from './audio.js';
import { ItemManager } from './items.js';
import { GroundDropManager, GROUND_DROP_DISPLAY_PX, GROUND_DROP_RES_PX } from './groundDrops.js';
import { canMeleeTarget, clearEnemyCombatState, hearPlayerNoise, hasCombatSight, playerFootstepRadius } from './enemyNav.js';
import { ChestManager, CHEST_DRAW_SCALE, CHEST_OPAQUE_HALF_W, CHEST_OPAQUE_HALF_H, CHEST_DRAW_PIVOT } from './chests.js';
import {
  BuildingManager,
  drawBuildingFloors,
  drawBuildingWall,
  drawBuildingDoor,
  drawBuildingDecor,
  drawDecorPiece,
  getDoorScreenHitBox,
} from './buildings.js';
import {
  wallDrawsInFront,
  wallFrontDrawZ,
  wallBackDrawZ,
  buildingGunClipBounds,
  doorDrawsInFront,
  getDoorWorldPos,
  doorBackDrawZ,
  doorFrontDrawZ,
  bulletDrawSortZ,
  entityFeetZ,
  BUILDING_ART_PX,
} from './buildingGen.js';
import { chestSpriteName, getItemDisplayName, getItemIconSrc, rollChestLoot, rollChestLootSlot } from './loot.js';
import { SpriteBank, gunAimTransform, gunPivotHoldOffset, getReloadPoseBlend, getReloadHoldScreenX, getMeleeHoldPose, getHandHoldPose, getWalkSheet, getWalkAnim, getEnemyBodySheet, getEnemyBodyAnim, velToSpriteAngle, getPlayerSheet, getPlayerAnim, getPlayerFlipX, getPlayerBounceY, getPlayerIdleBreathY, getWalkBounceY, resolveFlipX, isMovingForward, CHAR_NATIVE_PX, CHARACTER_SIZE_RATIO, getEnemyNativePx, getEnemyDrawScale, spriteFeetOffset, PARTICLE_FX_NATIVE_PX, getParticleFxSprite, getParticleFxAnim } from './sprites.js';
import { collectCollisionTargets, moveWithEntityCollision, applyApproachPush, updateLocomotion, isSprintAnimSpeed, entityPushRadius, windowVaultLanding } from './collision.js';
import { drawCollisionDebug } from './collisionDebug.js';
import { createBulletCasing, createBloodSplatter, createRobotHitSparks, createRobotSmoke, createRobotFire, createRobotDeathFx, PARTICLE_SIZE_UNIT } from './particles.js';
import { VirtualJoystick } from './joystick.js';
import { InventoryUI, INV_CURSOR_SRC } from './inventory.js';
import { getWeaponAmmoType, AMMO_TYPES } from './ammo.js';
import { DayNightCycle, applyNightOverlay } from './dayNight.js';
import { getWorldBoundsWorld } from './highwayGen.js';
import { followMovingAxis, worldToScreen, camPixelsFromPlayer, drawPixelEllipseShadow, PPU, INTERNAL_W, INTERNAL_H, RENDER_SCALE } from './renderConfig.js';
import {
  computeViewBounds,
  pointInViewBounds,
  VIEW_MARGIN_TILES,
  VIEW_SPRITE_PAD,
} from './viewCull.js';
const npcCollisionZ = (npc) => npc.z + (npc.getMoveCollider().zOff ?? 0);

const SHADOW_MODE = new URLSearchParams(location.search).get('shadows');

const DYNAMIC_SHADOWS = SHADOW_MODE === 'dynamic';
const BAKED_SHADOWS = !DYNAMIC_SHADOWS && SHADOW_MODE !== '0';

/** Y-sort bias — shadows on the floor, under walls and bodies. */
const SORT_WALL_BACK = 1;
const SORT_ENTITY = 2;
const SORT_GUN = 3;
const SORT_WALL_FRONT = 6;

const SPRITE_PLAYER = 1.58;
const CHARACTER_SHADOW_RX = 8;
const CHARACTER_SHADOW_RY = 3;
const SPRITE_CHEST = CHEST_DRAW_SCALE;
const SPRITE_CRATE = 2.2;
const SPRITE_BULLET = 1.2;
const SPRITE_CASING = 1.5;
const SPRITE_GUN = 1.35 * CHARACTER_SIZE_RATIO;

const GAME_CURSOR_SRC = {
  inv_cursor: INV_CURSOR_SRC,
  cursor: 'assets/ui/cursor.png',
  cursor_melee: 'assets/ui/cursor_melee.png',
  cursor_shotgun: 'assets/ui/cursor_shotgun.png',
};
const MOBILE_STICK_DEADZONE = 0.15;
/** Subtle camera lean toward cursor (world units = px / PPU). */
const CAM_FOLLOW_STRENGTH = 0.15;
const CAM_FOLLOW_MAX_PX = 64;
const CAM_FOLLOW_SMOOTH = 50;
const CAM_PLAYER_SMOOTH = 10;

class Game {
  constructor() {
    this.running = false;
    this.paused = false;
    this.kills = 0;
    this.startTime = 0;
    this.particles = [];
    this._weaponBreathY = 0;
    this._lastWalkStep = -1;
    this.mouseDown = false;
    this.prevMouseDown = false;
    this._lastMoveDirX = 0;
    this._lastMoveDirZ = 0;
    this._lastMoveTime = 0;
    this.keys = {};
    this.modifiers = { ctrl: false, shift: false };
    this.audio = new SoundManager();
    this.sprites = new SpriteBank();
    this._spritePreload = this.sprites.preloadAll();
    this.mouse = { sx: INTERNAL_W / 2, sy: INTERNAL_H / 2, wx: 0, wz: 0, clientX: 0, clientY: 0 };
    this.camOffset = { x: 0, z: 0 };
    this._camPxX = 0;
    this._camPxZ = 0;
    this._camLeanPxX = 0;
    this._camLeanPxZ = 0;
    this._visCamX = null;
    this._visCamZ = null;
    this._visPx = null;
    this._visPz = null;
    this._visTick = 0;
    this._drawListScratch = [];
    this._quickSlotIcons = new WeakMap();
    this._frameRequest = null;
    this.debugCollision = false;
    this.touchMove = { x: 0, z: 0 };
    this.touchAim = { x: 0, z: 0 };
    this.mobile = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    this._treeFadeAlpha = new Map();
    this._cachedYsortFoliage = [];
    this._exportingMap = false;
    this._spawnReveal = null;

    this._initCanvas();
    this._initUI();
    this._bindEvents();
    this.raidBase = new RaidBase(document.getElementById('raid-base'), {
      save: (profile) => this._writeRaidProfile(profile),
      deploy: (mode) => this._deployRaid(mode),
      playUi: (name) => this.audio.playUi(name),
      setSound: (enabled, volume) => this.audio.setEnabled(enabled, volume),
    });
    this.binocularRange = document.getElementById('binocular-range');
    this.binocularDistance = document.getElementById('binocular-distance');
    this.binocularMetres = document.getElementById('binocular-metres');
    this.raidBase.styleSlider(this.binocularDistance);
    this._loadGameAssets().catch((error) => {
      console.error('Game startup failed:', error);
      this._hideLoadingScreen();
      document.getElementById('startup-error').classList.remove('hidden');
    });
  }

  _initCanvas() {
    this.canvas = document.getElementById('game-canvas');
    this.canvas.setAttribute('tabindex', '0');
    this.canvas.style.outline = 'none';
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    this.renderScale = RENDER_SCALE;
    this.canvas.width = INTERNAL_W * this.renderScale;
    this.canvas.height = INTERNAL_H * this.renderScale;
    this.ctx.imageSmoothingEnabled = false;
    this._resizeCanvas();
  }

  _resizeCanvas() {

    const vw = window.visualViewport?.width ?? window.innerWidth;
    const vh = window.visualViewport?.height ?? window.innerHeight;
    const dpr = window.devicePixelRatio || 1;
    const logicalScale = Math.max(vw / INTERNAL_W, vh / INTERNAL_H);
    // Scale the scene to the viewport in CSS instead of rendering a larger backing buffer.
    this.renderScale = Math.min(RENDER_SCALE, Math.max(1, logicalScale * dpr));
    const bufW = Math.ceil(INTERNAL_W * this.renderScale);
    const bufH = Math.ceil(INTERNAL_H * this.renderScale);
    if (this.canvas.width !== bufW) this.canvas.width = bufW;
    if (this.canvas.height !== bufH) this.canvas.height = bufH;
    const scale = logicalScale / this.renderScale;
    this._visibleHalfWidth = Math.min(INTERNAL_W, vw / (scale * this.renderScale)) / 2;
    this._visibleHalfHeight = Math.min(INTERNAL_H, vh / (scale * this.renderScale)) / 2;
    this.displayScale = scale;
    const width = INTERNAL_W * logicalScale;
    const height = INTERNAL_H * logicalScale;
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.canvas.style.left = `${(vw - width) / 2}px`;
    this.canvas.style.top = `${(vh - height) / 2}px`;
    this.canvas.style.transform = 'none';
  }

  _initUI() {
    this.el = {
      pauseMenu: document.getElementById('pause-menu'),
      confirmDialog: document.getElementById('confirm-dialog'),
      confirmMessage: document.getElementById('confirm-message'),
      hud: document.getElementById('hud'),
      healthBar: document.getElementById('health-bar'),
      armorWrap: document.getElementById('armor-meter-row'),
      armorBar: document.getElementById('armor-bar'),
      armorText: document.getElementById('armor-text'),
      healthText: document.getElementById('health-text'),
      pickupStatus: document.getElementById('pickup-status'),
      powerupStatus: document.getElementById('powerup-status'),
      interactPrompt: document.getElementById('interact-prompt'),
      weaponName: document.getElementById('weapon-name'),
      ammoDisplay: document.getElementById('ammo-display'),
      ammoCurrent: document.getElementById('ammo-current'),
      ammoReserve: document.getElementById('ammo-reserve'),
      ammoIcon: document.getElementById('ammo-icon'),
      reloadIndicator: document.getElementById('reload-indicator'),
      zoneLabel: document.getElementById('zone-label'),
      damageFlash: document.getElementById('damage-flash'),
      resumeBtn: document.getElementById('resume-btn'),
      backToMenuBtn: document.getElementById('back-to-menu-btn'),
      confirmYesBtn: document.getElementById('confirm-yes-btn'),
      confirmNoBtn: document.getElementById('confirm-no-btn'),
      mobileControls: document.getElementById('mobile-controls'),
      waveBanner: document.getElementById('wave-banner'),
      inventory: document.getElementById('inventory'),
      loadingScreen: document.getElementById('loading-screen'),
      loadingBarFill: document.getElementById('loading-bar-fill'),
      spawnCurtain: document.getElementById('spawn-curtain'),
      spawnCurtainStatus: document.getElementById('spawn-curtain-status'),
    };
    this.inventoryUI = new InventoryUI(this);
    this._menuCursorEl = null;
    this._onMenuPointerMove = (e) => this._moveMenuCursor(e);
    this._waveBannerTimer = null;
    this._confirmYes = null;
    this._confirmNo = null;
    preloadPixelTextAtlas().then(() => this._initStaticPixelLabels());
  }

  _setPixelText(el, text, scale = PIXEL_TEXT_SCALE) {
    if (!el) return;
    if (!text) {
      el.replaceChildren?.();
      return;
    }
    setElementPixelText(el, text, scale);
  }

  _setPixelBtn(btn, text, scale = PIXEL_TEXT_SCALE) {
    this._setPixelText(btn, text, scale);
  }

  _initStaticPixelLabels() {
    const T = PIXEL_TEXT_SCALE;
    const S = PIXEL_TEXT_SCALE_SM;
    document.querySelectorAll('#overlay button.ui-slice-button, #mobile-controls button.ui-slice-button').forEach((btn) => {
      const label = btn.textContent.trim();
      if (label) this._setPixelBtn(btn, label, T);
    });
    document.querySelectorAll('#loading-screen .menu-heading, #pause-menu .menu-heading').forEach((el) => {
      const label = el.textContent.trim();
      if (label) this._setPixelText(el, label, T);
    });
    for (const key of document.querySelectorAll('#desktop-hotbar kbd')) this._setPixelText(key, key.textContent, T);
    this._setPixelText(document.getElementById('reload-label'), 'Reloading', T);
    this._setPixelText(this.el.spawnCurtainStatus, 'Entering the ruins...', T);
  }

  _showPauseMenu() {
    this.paused = true;
    this.audio.carEngine();
    const challenges = document.getElementById('raid-pause-challenges');
    challenges.replaceChildren();
    if (this.raidProfile) {
      for (const challenge of challengeProgress(this.raidProfile, this.kills,this.player?.raidStats).filter((entry) => !entry.claimed)) {
        const row = document.createElement('p');
        const label = `${challenge.title} / ${challenge.progress}/${challenge.goal}`;
        row.setAttribute('aria-label', label);
        this._setPixelText(row, label, PIXEL_TEXT_SCALE_SM);
        const description = document.createElement('p');
        description.className = 'raid-pause-objective';
        description.setAttribute('aria-label', challenge.description);
        setElementWrappedPixelText(description, challenge.description, 270, PIXEL_TEXT_SCALE_SM);
        const progress = document.createElement('progress');
        progress.max = challenge.goal;
        progress.value = challenge.progress;
        progress.setAttribute('aria-label', challenge.title);
        const card = document.createElement('article');
        card.append(row, description, progress);
        challenges.append(card);
      }
    }
    this.el.pauseMenu?.classList.remove('hidden');
    this._hideGameCursor();
    this._enableMenuCursor();
    this._clearKeyboardInput();
    this.prevMouseDown = false;
    this.mouseDown = false;
    this.inventoryUI?.forceClose();
  }

  _hidePauseMenu() {
    this._clearKeyboardInput();this.mouseDown=false;this.prevMouseDown=false;
    this.lastTime=performance.now();
    this.paused = false;
    this.el.pauseMenu?.classList.add('hidden');
    this._disableMenuCursor();
    this.canvas.focus();
    if (this.running && this._frameRequest === null) {
      this.lastTime = performance.now();
      this._scheduleFrame();
    }
  }

  _ensureMenuCursor() {
    if (this._menuCursorEl) return;
    this._menuCursorEl = document.createElement('img');
    this._menuCursorEl.className = 'menu-cursor-follow';
    this._menuCursorEl.src = INV_CURSOR_SRC;
    this._menuCursorEl.alt = '';
    this._menuCursorEl.draggable = false;
    document.body.appendChild(this._menuCursorEl);
  }

  _enableMenuCursor() {
    if (this.mobile) return;
    this._ensureMenuCursor();
    document.body.classList.add('menu-custom-cursor');
    document.addEventListener('pointermove', this._onMenuPointerMove);
    if (this._menuCursorEl) this._menuCursorEl.style.visibility = 'visible';
  }

  _disableMenuCursor() {
    document.removeEventListener('pointermove', this._onMenuPointerMove);
    document.body.classList.remove('menu-custom-cursor');
    if (this._menuCursorEl) this._menuCursorEl.style.visibility = 'hidden';
  }

  _ensureGameCursor() {
    if (this._gameCursorEl) return;
    this._gameCursorEl = document.createElement('img');
    this._gameCursorEl.className = 'game-cursor-follow';
    this._gameCursorEl.alt = '';
    this._gameCursorEl.draggable = false;
    document.body.appendChild(this._gameCursorEl);
  }

  _hideGameCursor() {
    if (this._gameCursorEl) this._gameCursorEl.style.visibility = 'hidden';
  }

  _panelOpen() {
    return !!this.inventoryUI?.isOpen();
  }

  _internalScreenToClient(sx, sy) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: rect.left + (sx / INTERNAL_W) * rect.width,
      y: rect.top + (sy / INTERNAL_H) * rect.height,
    };
  }

  _syncGameCursor() {
    if (!this.running || this.paused || this._panelOpen() || this._isSpawnRevealActive()
      || this._usingBinoculars() || this._binocularMaskOpacity > 0) {
      this._hideGameCursor();
      return;
    }
    this._ensureGameCursor();
    const sprite = this._getCursorSprite();
    const src = GAME_CURSOR_SRC[sprite] ?? INV_CURSOR_SRC;
    const path = src.startsWith('http') || src.startsWith('/') ? src : new URL(src, location.href).href;
    if (this._gameCursorEl.dataset.sprite !== sprite) {
      this._gameCursorEl.dataset.sprite = sprite;
      this._gameCursorEl.src = path;
    }
    const size = sprite === 'inv_cursor' ? 112 : (this.mobile ? 36 : 120);
    this._gameCursorEl.style.width = `${size}px`;
    this._gameCursorEl.style.height = `${size}px`;
    if (this.mobile) {
      const pt = this._internalScreenToClient(this.mouse.sx, this.mouse.sy);
      this._gameCursorEl.style.left = `${pt.x}px`;
      this._gameCursorEl.style.top = `${pt.y}px`;
      this._gameCursorEl.style.transform = 'translate(-50%, -50%)';
    } else {
      this._gameCursorEl.style.left = `${this.mouse.clientX}px`;
      this._gameCursorEl.style.top = `${this.mouse.clientY}px`;
      this._gameCursorEl.style.transform = 'translate(-50%, -50%)';
    }
    this._gameCursorEl.style.visibility = 'visible';
  }

  _moveMenuCursor(e) {
    if (!this._menuCursorEl || this.mobile) return;
    this._menuCursorEl.style.visibility = 'visible';
    this._menuCursorEl.style.left = `${e.clientX}px`;
    this._menuCursorEl.style.top = `${e.clientY}px`;
  }

  async _loadGameAssets() {
    await this._paintLoadingProgress(0.1, 'Loading sprites and fonts');
    await Promise.all([this._spritePreload, preloadPixelTextAtlas()]);
    await this._paintLoadingProgress(0.8, 'Loading sounds');
    await this.audio.init();
    await this._paintLoadingProgress(1, 'Opening Safe Zone');
    await this._fadeToSafeZone(() => {
      this._openSavedBase();
      this._hideLoadingScreen();
    });
  }

  _showLoadingScreen() {
    this._setPixelText(document.getElementById('loading-heading'), 'Loading Raid', PIXEL_TEXT_SCALE);
    this._disableMenuCursor();
    this.el.loadingScreen?.classList.remove('hidden');
    this._setLoadingProgress(0, 'Preparing…');
  }

  async _paintLoadingProgress(fraction, message) {
    if (this.el.loadingScreen?.classList.contains('hidden')) return;
    this._setLoadingProgress(fraction, message);
    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
  }

  _hideLoadingScreen() {
    this.el.loadingScreen?.classList.add('hidden');
  }

  _setLoadingProgress(fraction, message) {
    const pct = Math.max(0, Math.min(1, fraction)) * 100;
    if (this.el.loadingBarFill) this.el.loadingBarFill.style.width = `${pct}%`;
    this.el.loadingBarFill?.parentElement.setAttribute('aria-valuenow', String(Math.round(pct)));
    if (message) this.el.loadingBarFill?.parentElement.setAttribute('aria-valuetext', message);
  }

  async _fadeToSafeZone(showSafeZone) {
    const curtain = document.getElementById('safe-zone-fade');
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220;
    curtain.classList.add('visible');
    try {
      await curtain.animate?.([{ opacity: 0 }, { opacity: 1 }], {
        duration, easing: 'ease-in', fill: 'forwards',
      })?.finished.catch(() => {});
      showSafeZone();
      await curtain.animate?.([{ opacity: 1 }, { opacity: 0 }], {
        duration: duration * 1.5, easing: 'ease-out', fill: 'forwards',
      })?.finished.catch(() => {});
    } finally {
      curtain.classList.remove('visible');
      curtain.getAnimations?.().forEach(animation => animation.cancel());
    }
  }

  _isSpawnRevealActive() {
    return !!this._spawnReveal && this._spawnReveal.phase !== 'done';
  }

  _beginSpawnReveal() {
    this._spawnReveal = {
      phase: 'foliage',
      opacity: 1,
      fadeOutDuration: 0.65,
      holdElapsed: 0,
      minHold: 0.25,
      maxHold: 10,
      radiusChunks: 5,
    };
    this._disableMenuCursor();
    this._hideGameCursor();
    this.inventoryUI?._disableInvCursor?.();
    if (this.el.spawnCurtainStatus) {
      this._setPixelText(this.el.spawnCurtainStatus, 'Entering the ruins...', PIXEL_TEXT_SCALE);
      this.el.spawnCurtainStatus.style.opacity = '0.85';
    }
    this.el.spawnCurtain?.classList.remove('hidden');
    this.el.spawnCurtain?.classList.remove('is-fading-out');
    if (this.el.spawnCurtain) {
      this.el.spawnCurtain.classList.remove('is-entering');
      this.el.spawnCurtain.style.opacity = '1';
    }
  }

  _syncSpawnCurtain(opacity) {
    const el = this.el.spawnCurtain;
    if (!el) return;
    const a = Math.max(0, Math.min(1, opacity));
    el.style.opacity = String(a);
    if (this.el.spawnCurtainStatus) {
      this.el.spawnCurtainStatus.style.opacity = String(Math.min(0.85, a * 0.9));
    }
  }

  _updateSpawnReveal(dt) {
    const reveal = this._spawnReveal;
    if (!reveal || reveal.phase === 'done') return;

    if (reveal.phase === 'foliage') {
      if (this.player && this.world && !reveal.areaBootstrapped) {
        reveal.areaBootstrapped = true;
        this.world.touchChunksAround(this.player.x, this.player.z, reveal.radiusChunks + 1, { eager: true });
        if (!this.world.raidMap) this.chunkEntities?._populateBuildingsOnly(this.player, reveal.radiusChunks);
        const cleared = this.world.raidMap ? this.player : this.world.ensureClearSpawnPosition(this.player.x, this.player.z);
        if (cleared.x !== this.player.x || cleared.z !== this.player.z) {
          this.player.x = cleared.x;
          this.player.z = cleared.z;
          this.camFollow = { ...cleared };
          this._previousCameraTarget = { ...cleared };
          this.world._cachedPlayerSpawn = { x: cleared.x, z: cleared.z };
        }
        const view = this.getViewBoundsWorld();
        this._cachedYsortFoliage = this.world.collectYsortFoliage(
          view.minX,
          view.maxX,
          view.minZ,
          view.maxZ,
        );
      }
      reveal.holdElapsed += dt;
      const areaReady = this.world?.isSpawnAreaReadyAround(
        this.player.x,
        this.player.z,
        reveal.radiusChunks,
      );
      const timedOut = reveal.holdElapsed >= reveal.maxHold;
      if ((areaReady || timedOut) && reveal.holdElapsed >= reveal.minHold) {
        reveal.phase = 'fadeOut';
        reveal.opacity = 1;
        this._syncSpawnCurtain(1);
        if (this.el.spawnCurtainStatus) {
          this.el.spawnCurtainStatus.style.opacity = '0';
        }
      }
      return;
    }

    if (reveal.phase === 'fadeOut') {
      reveal.opacity = Math.max(0, reveal.opacity - dt / reveal.fadeOutDuration);
      this._syncSpawnCurtain(reveal.opacity);
      if (reveal.opacity <= 0) this._endSpawnReveal();
    }
  }

  _endSpawnReveal() {
    if (this._spawnReveal) this._spawnReveal.phase = 'done';
    this._spawnReveal = null;
    this.el.spawnCurtain?.classList.add('hidden');
    if (this.el.spawnCurtain) this.el.spawnCurtain.style.opacity = '';
    this.canvas?.focus();
  }

  _showConfirm(message, onYes, onNo) {
    const frame = this.el.confirmDialog?.querySelector('.menu-frame--confirm');
    const maxWidth = Math.max(200, Math.min(432, (frame?.clientWidth || 432) - 48));
    setElementWrappedPixelText(this.el.confirmMessage, message, maxWidth, PIXEL_TEXT_SCALE_SM);
    this.el.confirmDialog?.classList.remove('hidden');
    this._confirmYes = onYes;
    this._confirmNo = onNo ?? (() => this.el.confirmDialog?.classList.add('hidden'));
  }

  _closeConfirm() {
    this.el.confirmDialog?.classList.add('hidden');
    this._confirmYes = null;
    this._confirmNo = null;
  }

  _togglePause() {
    if(!this.running||!this.player?.alive)return;
    if(this.el.confirmDialog&&!this.el.confirmDialog.classList.contains('hidden'))return;
    if(this.paused){this.inventoryUI?.forceClose();this._hidePauseMenu();this.audio.cue('resume');return;}
    if(this._panelOpen())return;
    this._showPauseMenu();
    this.audio.cue('pause');
  }

  _writeRaidProfile(profile) {
    profile.cash=cashTotal(profile);
    if (!writeSave({ profile })) return false;
    this.raidProfile = profile;
    return true;
  }

  _showRaidBase(profile, message = '') {
    this.running = false;
    this._refreshRadar();
    for(const item of [...(profile.stash??[]),...(profile.kit?.itemSlots??[])])if(item?.key==='radar')item.radarOn=false;
    this.paused = false;
    this.inventoryUI.forceClose();
    this._clearKeyboardInput();
    this._hideLoadingScreen();
    this.el.pauseMenu?.classList.add('hidden');
    this.el.confirmDialog?.classList.add('hidden');
    this.el.hud?.classList.add('hidden');
    this.el.mobileControls?.classList.add('hidden');
    document.body.classList.remove('game-active');
    this._hideGameCursor();
    this._endSpawnReveal();
    this._disableMenuCursor();
    this.raidBase.show(profile, message);
  }

  _requestBackToMenu() {
    this._showConfirm('Abandon this raid? You will lose all carried gear and loot.', () => {
      this._closeConfirm();
      this._finishRaid(false, true);
    }, () => this._closeConfirm());
  }

  _openSavedBase() {
    const save = readSave();
    let profile = save?.profile ? normalizeRaidProfile(save.profile) : newRaidProfile(save);
    let message = '';
    if (profile.deployed) {
      const { raidCheckpoint, ...previous } = profile;
      const next = loseRaidProfile(previous, raidCheckpoint?.carried?.safePocket);
      this.raidProfile = next;
      this._showRaidResult({
        previous, next, abandoned: true,
        carried: raidCheckpoint?.carried ?? previous.kit,
        seconds: raidCheckpoint?.seconds,
        kills: raidCheckpoint?.kills,
        raiderKills: raidCheckpoint?.raiderKills,
        onContinue: () => this._writeRaidProfile(next) ? '' : 'Could not save the profile.',
      });
      return;
    }
    if (!this._writeRaidProfile(profile)) message = 'Could not save the profile.';
    this.raidProfile = profile;
    this._showRaidBase(profile, message);
  }

  _saveRaidCheckpoint() {
    if (!this.running || !this.raidProfile?.deployed || this.inventoryUI.drag) return;
    this._writeRaidProfile({
      ...this.raidProfile,
      raidCheckpoint: {
        carried: capturePlayerState(this.player),
        seconds: Math.max(0, Math.floor((performance.now() - this.raidStartedAt) / 1000)),
        kills: this.kills,
        raiderKills: this.raiderKills,
      },
    });
  }

  async _deployRaid(mode = 'day') {
    if (this._deploying || this.running) return;
    let raidMap = null;
    this._deploying = true;
    try {
      const previewMap = new URLSearchParams(location.search).get('map') === 'freight-yard';
      const response = await fetch(previewMap ? './maps/raid-map_chat.json' : './maps/raid-map.json', { cache: 'no-store' });
      if (!response.ok) throw new Error('Map file could not be loaded.');
      raidMap = parseRaidMap(await response.json());
    } catch (error) {
      this._deploying = false;
      this.raidBase.show(this.raidProfile, 'Could not load Raid map. ' + error.message);
      return;
    }
    const previous = this.raidProfile;
    if (!this._writeRaidProfile(deployProfile(previous))) {
      this._deploying = false;
      this.raidBase.show(previous, 'Could not save your raid checkpoint.');
      return;
    }
    this.audio.playUi('deploy');
    this.raidBase.hide();
    this._showLoadingScreen();
    try {
      await this._paintLoadingProgress(0.08, 'Preparing raid…');
      await this._bootGame(null, previous.kit, raidMap, mode);
      if (raidMap?.warnings.size) {
        const names = [...raidMap.warnings].slice(0, 3).join(', ');
        const rest = raidMap.warnings.size - 3;
        this.showWaveBanner('Map assets skipped: ' + names + (rest > 0 ? ' +' + rest : ''), 5);
      }
    } catch (error) {
      console.error('Deploy failed:', error);
      const restored = this._writeRaidProfile(previous);
      this.raidProfile = previous;
      this._showRaidBase(previous, restored ? (mapFile ? 'Custom map failed. ' + error.message : 'Deploy failed. Your loadout was restored.') : 'Deploy failed. Loadout restored for this session only.');
    } finally {
      this._deploying = false;
    }
  }

  _placeHatches() {
    const origin = this.player;
    const startAngle = Math.random() * Math.PI * 2;
    const hatches = [];
    const bounds = getWorldBoundsWorld();
    for (let sector = 0; sector < 4; sector++) {
      for (let attempt = 0; attempt < 16; attempt++) {
        const angle = startAngle + sector * Math.PI / 2 + (attempt % 2 ? -1 : 1) * attempt * 0.055;
        const radius = (101 + (attempt % 4) * 4) * TILE;
        const x = Math.round((origin.x + Math.sin(angle) * radius) / TILE) * TILE;
        const z = Math.round((origin.z + Math.cos(angle) * radius) / TILE) * TILE;
        if (x < bounds.minX + 12 || x > bounds.maxX - 12 || z < bounds.minZ + 12 || z > bounds.maxZ - 12) continue;
        this.world.prewarmGround(x, z, 1);
        if (!this.world.isValidHatchSite(x, z)) continue;
        if (hatches.some((entry) => Math.hypot(x - entry.x, z - entry.z) < 140)) continue;
        hatches.push({ x, z, state: 'closed', remaining: 0 });
        break;
      }
    }
    if (!hatches.length) throw new Error('No clear hatch site outside town.');
    return hatches;
  }

  _callHatch(hatch = this.nearestHatch) {
    if (!this.running || this.paused || this._panelOpen() || this._isSpawnRevealActive()
      || hatch?.state !== 'closed'
      || Math.hypot(hatch.x - this.player.x, hatch.z - this.player.z) > EXTRACT_RADIUS) return false;
    hatch.state = 'calling';
    hatch.remaining = 10;
    this.audio.cue('hatchCall');
    return true;
  }

  _canCallHatch() {
    const hatch = this.nearestHatch;
    if (this.inventoryUI.isOpen() || hatch?.state !== 'closed'
      || Math.hypot(hatch.x - this.player.x, hatch.z - this.player.z) > EXTRACT_RADIUS) return false;
    if (this.mobile) return true;
    const point = this._worldToScreen(hatch.x, hatch.z);
    const halfSize = TILE * PPU;
    return Math.abs(point.x - this.mouse.sx) <= halfSize && Math.abs(point.y - this.mouse.sy) <= halfSize;
  }

  _updateExtraction(dt) {
    if (!this.hatches?.length || this._isSpawnRevealActive()) return;
    let nearest = null;
    let distance = Infinity;
    for (const hatch of this.hatches) {
      if (hatch.state === 'calling') {
        hatch.remaining = Math.max(0, hatch.remaining - dt);
        if (hatch.remaining === 0) {
          hatch.state = 'open';
          this.audio.cue('hatchOpen', this._soundOffset(hatch, hatch.z));
          for (let puff = 0; puff < 5; puff++) {
            this.particles.push(...createRobotSmoke(hatch.x, hatch.z, .5));
          }
        }
      }
      const gap = Math.hypot(hatch.x - this.player.x, hatch.z - this.player.z);
      if (gap < distance) {
        nearest = hatch;
        distance = gap;
      }
    }
    this.nearestHatch = nearest;
    const nearby = distance <= EXTRACT_RADIUS;
    if (nearby && nearest.state === 'open') {
      if (this._extractElapsed === 0) this.audio.cue('extractStart');
      this._extractElapsed += dt;
      if (this._extractElapsed >= EXTRACT_SECONDS) {
        this._finishRaid(true);
        return;
      }
    } else this._extractElapsed = 0;
  }

  _finishRaid(extracted, abandoned = false) {
    if (!this.running) return;
    this.running = false;
    this.audio.carEngine();
    this._refreshRadar();
    this.inventoryUI.forceClose();
    this._clearKeyboardInput();
    const { raidCheckpoint: _checkpoint, ...previous } = this.raidProfile;
    const carried = capturePlayerState(this.player);
    if (extracted) this.audio.win();
    const next = extracted ? extractProfile(previous, this.player, this.kills, this.world.nightRaid) : loseRaidProfile(previous, carried.safePocket);
    const saved = this._writeRaidProfile(next);
    this.raidProfile = next;
    this.hatches = [];
    this.nearestHatch = null;
    this.el.pauseMenu.classList.add('hidden');
    this.el.hud.classList.add('hidden');
    this.el.mobileControls.classList.add('hidden');
    document.body.classList.remove('game-active');
    this._hideGameCursor();
    this._disableMenuCursor();
    this._showRaidResult({
      previous, next, carried, extracted, abandoned, saved,
      seconds: Math.max(0, Math.floor((performance.now() - this.raidStartedAt) / 1000)),
      kills: this.kills, raiderKills: this.raiderKills,
    });
  }

  _showRaidResult({ previous, next, carried, extracted = false, abandoned = false,
    saved = true, seconds, kills, raiderKills, onContinue }) {
    for(const item of carried?.itemSlots??[])if(item?.key==='radar')item.radarOn=false;
    const summary = document.getElementById('raid-results');
    summary.dataset.outcome = extracted ? 'success' : 'loss';
    const setLabel = (selector, text) => {
      const element = summary.querySelector(selector);
      element.setAttribute('aria-label', text);
      this._setPixelText(element, text, PIXEL_TEXT_SCALE_SM);
    };
    setLabel('h2', extracted ? 'Extraction successful' : abandoned ? 'Raid abandoned' : 'Raid lost');
    setLabel('#raid-result-time-label', 'Time');
    setLabel('#raid-result-zombies-label', 'Zombies');
    setLabel('#raid-result-raiders-label', 'Raiders');
    setLabel('#raid-result-xp-label', 'Raid XP');
    setLabel('#raid-result-duration', seconds == null ? '—' : Math.floor(seconds / 60) + 'm ' + seconds % 60 + 's');
    setLabel('#raid-result-kills', String(kills ?? '—'));
    setLabel('#raid-result-raiders', String(raiderKills ?? '—'));
    setLabel('#raid-result-xp', '+' + (next.xp - previous.xp));
    setLabel('#raid-result-items-title', extracted ? 'New loot extracted' : 'Items lost');
    const items = summary.querySelector('#raid-result-items');
    items.replaceChildren();
    const totals = new Map();
    const itemKey = (item) => item.kind + ':' + (item.key ?? item.ammoType ?? '');
    const slots = (kit) => [...kit.itemSlots, ...kit.handSlots, ...kit.equipmentSlots].filter(Boolean);
    for (const item of slots(carried)) {
      if (extracted && isCarKeyItem(item)) continue;
      const key = itemKey(item);
      const existing = totals.get(key);
      totals.set(key, { ...item, amount: (existing?.amount ?? 0) + (item.amount ?? 1) });
    }
    if (extracted) {
      for (const item of slots(this.raidStartingKit)) {
        const entry = totals.get(itemKey(item));
        if (entry) entry.amount -= item.amount ?? 1;
      }
    }
    for (const item of totals.values()) {
      if (item.amount <= 0) continue;
      const cell = document.createElement('div');
      cell.className = 'raid-result-item';
      cell.style.setProperty('--result-delay', Math.min(items.childElementCount * 35, 350) + 'ms');
      const icon = document.createElement('img');
      icon.src = getItemIconSrc(item);
      icon.alt = getItemDisplayName(item);
      cell.title = icon.alt;
      const count = document.createElement('span');
      this._setPixelText(count, String(item.amount), PIXEL_TEXT_SCALE_SM);
      cell.append(icon, count);
      items.append(cell);
    }
    if (!items.childElementCount) {
      const empty = document.createElement('p');
      this._setPixelText(empty, extracted ? 'No new loot extracted' : 'No items lost', PIXEL_TEXT_SCALE_SM);
      items.append(empty);
    }
    const completed = extracted ? challengeProgress(next).filter((challenge) =>
      !challenge.claimed && challenge.progress >= challenge.goal &&
      challengeProgress(previous).some((entry) => entry.id === challenge.id && entry.progress < entry.goal)) : [];
    const notes = completed.map((challenge) => 'Challenge complete / ' + challenge.title);
    if (carried?.safePocket && !isCarKeyItem(carried.safePocket)) {
      notes.unshift('Safe Pocket / ' + getItemDisplayName(carried.safePocket) + ' sent to stash');
    }
    if (!saved) notes.push('Save failed. Progress is available for this session only.');
    const noteList = summary.querySelector('#raid-result-note');
    noteList.replaceChildren();
    for (const note of notes) {
      const line = document.createElement('p');
      line.setAttribute('aria-label', note);
      setElementWrappedPixelText(line, note, 360, PIXEL_TEXT_SCALE_SM);
      noteList.append(line);
    }
    const button = summary.querySelector('#raid-result-continue');
    button.disabled = false;
    button.onclick = async () => {
      if (button.disabled) return;
      button.disabled = true;
      try {
        this.audio.stopLose();
        await this._fadeToSafeZone(() => {
          this._showRaidBase(next, onContinue?.() ?? '');
          summary.classList.add('hidden');
        });
      } catch (error) {
        console.error('Could not return to the Safe Zone:', error);
        button.disabled = false;
        button.focus({ preventScroll: true });
      }
    };
    summary.classList.remove('hidden');
    summary.scrollTop = 0;
    button.focus({ preventScroll: true });
  }

  showWaveBanner(text, duration = 2) {
    if (!this.el.waveBanner) return;
    const banner = this.el.waveBanner;
    this._setPixelText(banner, text, PIXEL_TEXT_SCALE + 1);
    banner.classList.toggle('cleared', text.toLowerCase().includes('cleared'));
    banner.classList.remove('hidden');
    requestAnimationFrame(() => banner.classList.add('show'));
    clearTimeout(this._waveBannerTimer);
    this._waveBannerTimer = setTimeout(() => {
      banner.classList.remove('show');
      setTimeout(() => {
        banner.classList.add('hidden');
        banner.classList.remove('cleared');
      }, 280);
    }, duration * 1000);
  }

  _syncKeyboardModifiers(e) {
    this.modifiers.ctrl = e.ctrlKey;
    this.modifiers.shift = e.shiftKey;
  }

  _isShiftHeld() {
    return this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.modifiers.shift;
  }

  _blockGameShortcuts(e) {
    if (!this.running) return false;
    if (e.code === 'F5') return false;
    if (e.ctrlKey || e.metaKey) return true;
    if (e.altKey && (e.code.startsWith('Key') || e.code.startsWith('Digit'))) return true;
    return false;
  }

  _onGameKeyDown(e) {
    if (this.paused && document.querySelector('#pause-menu #raid-settings[open]')) return;
    if (this.inventoryUI?.quantityDialog?.open) {
      if (e.code === 'Escape') {
        e.preventDefault();
        this.inventoryUI.quantityDialog.close();
      }
      return;
    }
    if (e.code === 'F7') {
      e.preventDefault();
      if (!e.repeat && this.raidProfile && !this._deploying) {
        const profile = structuredClone(this.raidProfile);
        changeCash(profile,1000);
        if (this._writeRaidProfile(profile) && !this.raidBase.root.classList.contains('hidden')) {
          this.raidBase.profile = profile;
          this.raidBase.render();
        }
      }
      return;
    }
    const confirmOpen = this.el.confirmDialog && !this.el.confirmDialog.classList.contains('hidden');
    const menu = confirmOpen ? this.el.confirmDialog : this.running ? this.el.pauseMenu : undefined;
    if ((!this.running || this.paused || confirmOpen) && this.raidBase?.handleMenuKey(e, menu)) {
      e.preventDefault();
      return;
    }
    if (this.running && e.ctrlKey && (e.code === 'KeyW' || e.key?.toLowerCase() === 'w')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    this._syncKeyboardModifiers(e);
    if (this._blockGameShortcuts(e)) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (e.code === 'Tab' && this.running) {
      e.preventDefault();
      return;
    }
    if (e.code === 'Escape') {
      e.preventDefault();
      if(e.repeat)return;
      if (this.el.confirmDialog && !this.el.confirmDialog.classList.contains('hidden')) {
        if (this._confirmNo) this._confirmNo();
        return;
      }
      if (this.running && this._usingBinoculars()) this._lowerBinoculars();
      else if (this.running) this._togglePause();
      return;
    }
    if (!e.repeat) this.keys[e.code] = true;
    if (e.code === 'KeyE' && !e.repeat) {
      e.preventDefault();
      if (this.inventoryUI?.isOpen()) {
        this.inventoryUI.close();
        return;
      }
      if (!this.running || this.paused) return;
      if (this._toggleDriveCar(this.mobile)) return;
      if (this.mobile) {
        this._tryInteract();
      } else if (!this._canCallHatch() || !this._callHatch()) {
        this.inventoryUI.toggle();
      }
      return;
    }
    if (!this.running || this.paused) return;
    if (!this.mobile && this.drivenCar && e.code === 'Space') {
      e.preventDefault();
      return;
    }
    if (e.repeat) return;
    if (this._panelOpen()) return;
    if (e.code === 'F3') {
      e.preventDefault();
      this.debugCollision = !this.debugCollision;
      return;
    }
    if (!this.mobile && e.code === 'Space' && this._tryVaultWindow(this._getInteractWindow())) {
      e.preventDefault();
      return;
    }
    if (e.code === 'KeyR') {
      this._tryStartReload(performance.now() / 1000);
    }
    if (e.code === 'Digit3' && !e.repeat && !this.mobile) this._quickUseItem();
    if (e.code === 'Digit1' || e.code === 'Digit2') this._selectRaidHand(e.code === 'Digit1' ? 0 : 1);
  }

  _onGameKeyUp(e) {
    this.keys[e.code] = false;
    this._syncKeyboardModifiers(e);
    if (this._blockGameShortcuts(e)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  _clearKeyboardInput() {
    this.keys = {};
    this.modifiers = { ctrl: false, shift: false };
    this.mouseDown = false;
    this.driveGasHeld = false;
    this.driveBrakeHeld = false;
    this.moveJoystick?.reset();
    this.aimJoystick?.reset();
  }

  _bindEvents() {
    document.addEventListener('click', (event) => {
      if (!event.target.closest?.('#overlay, #inventory, .inv-raid-context, #hud button, #mb-pause')) return;
      const control = event.target.closest?.('button, [role="button"], .inv-slot-sprite, input, select, label');
      if (control?.matches(':disabled, [aria-disabled="true"]')) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      if (control?.dataset.uiCue === 'manual' || control?.id === 'raid-deploy-confirm') return;
      const button = control?.matches('button:not(.inv-slot-sprite), [role="button"]')
        && !control.disabled && control.getAttribute('aria-disabled') !== 'true';
      this.audio.playUi(button ? 'button1' : 'click1');
      if (control && !control.disabled && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        control.animate([{ scale: '0.95' }, { scale: '1' }], { duration: 160, easing: 'ease-out' });
      }
    }, true);
    const shortcuts = [
      ['desktop-hand-0', () => this._selectRaidHand(0)],
      ['desktop-hand-1', () => this._selectRaidHand(1)],
      ['desktop-quick-use', () => this._quickUseItem()],
    ];
    for (const [id, action] of shortcuts) {
      document.getElementById(id).addEventListener('click', () => {
        if (this.mobile || !this.running || !this.player?.alive || this.paused || this._panelOpen()) return;
        this.canvas.focus({ preventScroll: true });
        action();
      });
    }
    this.el.resumeBtn?.addEventListener('click', () => this._hidePauseMenu());
    this.el.backToMenuBtn?.addEventListener('click', () => this._requestBackToMenu());
    this.el.confirmYesBtn?.addEventListener('click', () => this._confirmYes?.());
    this.el.confirmNoBtn?.addEventListener('click', () => this._confirmNo?.());
    window.addEventListener('resize', () => this._resizeCanvas());
    window.addEventListener('pagehide', () => {
      if (!this.running) return;
      this.inventoryUI.forceClose();
      this._saveRaidCheckpoint();
    });
    window.addEventListener('pageshow', (event) => {
      if (event.persisted && this.running && this.raidProfile?.deployed) this._finishRaid(false, true);
    });
    window.visualViewport?.addEventListener('resize', () => this._resizeCanvas());
    window.visualViewport?.addEventListener('scroll', () => this._resizeCanvas());

    window.addEventListener('keydown', (e) => this._onGameKeyDown(e), true);
    window.addEventListener('keyup', (e) => this._onGameKeyUp(e), true);
    window.addEventListener('blur', () => {
      if (this._panelOpen()) return;
      this._clearKeyboardInput();
    });

    document.addEventListener('pointerdown', e => {
      if (!this.mobile || !this.running || this.paused || this._panelOpen() || !this._usingBinoculars()
        || e.target.closest?.('#mobile-move, #mobile-aim, #mb-pause, #binocular-range')) return;
      e.preventDefault();
      e.stopPropagation();
      this._lowerBinoculars();
    }, { capture: true, passive: false });

    this.canvas.addEventListener('pointerdown', e => {
      if (this.mobile && this.heldThrowable && !this._usingBinoculars() && this.running && !this.paused && !this._panelOpen())
        this._worldTap = { id:e.pointerId, x:e.clientX, y:e.clientY, time:performance.now() };
    });
    this.canvas.addEventListener('pointercancel', () => { this._worldTap = null; });
    this.canvas.addEventListener('pointerup', e => {
      const tap = this._worldTap; this._worldTap = null;
      if (!tap || tap.id !== e.pointerId || this.inventoryUI.pendingHeal?.player === this.player || !this.heldThrowable || !this.running || this.paused || this._panelOpen()
        || performance.now()-tap.time>500 || Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>12) return;
      e.preventDefault(); this._onMouseMove(e); this._throwHeldItem(); this.mouseDown=false;
    });
    this.canvas.addEventListener('mousedown', (e) => {
      if (this.mobile || this.drivenCar) return;
      if ((e.button === 0 || e.button === 2) && this.running && !this.paused && !this._panelOpen()
        && this._usingBinoculars()) {
        e.preventDefault();
        this._lowerBinoculars();
        return;
      }
      if (e.button === 0) {
        this.canvas.focus();
      this.audio.resume();
        if (!this.paused) this.mouseDown = true;
      } else if (e.button === 2 && this.running && !this.paused && !this._panelOpen()) {
        this._onMouseMove(e);
        if (this._nearbyDriveCar()?.locked && this._toggleDriveCar()) return;
        if (this._tryOpenVehicleTrunk(true)) return;
        if (!this.mobile && this._canCallHatch() && this._callHatch()) return;
        const door = this._getInteractDoor();
        if (door?.lockType && !door.unlocked && this._tryToggleNearbyDoor(door)) return;
        if (this._tryPickupGroundDrop()) {
          /* hovered ground drop takes priority over chest / door */
        } else if (!this._tryToggleNearbyDoor(door)) {
          const container = this._getLootContainerUnderCursor();
          if (container) {
            this.inventoryUI.openChest(container);
          }
        }
      }
    });

    this.canvas.addEventListener('mousemove', (e) => this._onMouseMove(e));
    document.addEventListener('mousemove', (e) => this._onMouseMove(e));
    document.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDown = false;
    });
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('selectstart', (e) => e.preventDefault());
    document.addEventListener('dragstart', (e) => e.preventDefault());

    this.canvas.addEventListener('wheel', (e) => {
      if (!this.running || this.paused || this._panelOpen()) return;
      e.preventDefault();
      if (this._usingBinoculars() && e.deltaY !== 0) {
        this.binocularDistance.valueAsNumber -= Math.sign(e.deltaY) * Number(this.binocularDistance.step);
        this.binocularDistance.dispatchEvent(new Event('input'));
      } else if (this.player && !this._usingBinoculars()) this._selectRaidHand(1 - this.player.activeHandSlot);
    }, { passive: false });

    this._bindMobileControls();
  }

  _bindMobileControls() {
    if (!this.el.mobileControls) return;

    const bindPress = (id, onPress) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      let lastAt = 0;
      const clearPressed = () => btn.classList.remove('mb-pressed');
      const run = (e) => {
        e.preventDefault();
        e.stopPropagation();
        btn.classList.add('mb-pressed');
        const now = performance.now();
        if (now - lastAt < 250) {
          clearPressed();
          return;
        }
        lastAt = now;
        onPress();
        setTimeout(clearPressed, 120);
      };
      btn.addEventListener('pointerdown', run, { passive: false });
      btn.addEventListener('pointerup', clearPressed);
      btn.addEventListener('pointercancel', clearPressed);
    };

    const bindHold = (id, onDown, onUp) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      let pointerId = null;
      const start = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (pointerId != null) return;
        pointerId = e.pointerId;
        btn.setPointerCapture(pointerId);
        btn.classList.add('mb-pressed');
        onDown();
      };
      const end = (e) => {
        if (e.pointerId !== pointerId) return;
        pointerId = null;
        btn.classList.remove('mb-pressed');
        e.preventDefault();
        onUp();
      };
      btn.addEventListener('pointerdown', start, { passive: false });
      btn.addEventListener('pointerup', end);
      btn.addEventListener('pointercancel', end);
      btn.addEventListener('lostpointercapture', end);
    };

    this.moveJoystick = new VirtualJoystick(
      document.getElementById('move-joystick-base'),
      document.getElementById('move-joystick-knob'),
      {
        onChange: (x, y) => {
          this.touchMove.x = x;
          this.touchMove.z = y;
        },
      },
    );

    this.aimJoystick = new VirtualJoystick(
      document.getElementById('aim-joystick-base'),
      document.getElementById('aim-joystick-knob'),
      { onChange: (x, z) => { this.touchAim = { x, z }; } },
    );

    bindHold('mb-drive-gas', () => { this.driveGasHeld = Boolean(this.drivenCar); },
      () => { this.driveGasHeld = false; });
    bindHold('mb-drive-brake', () => { this.driveBrakeHeld = Boolean(this.drivenCar); },
      () => { this.driveBrakeHeld = false; });

    bindHold('mb-fire', () => {
      if (this._usingBinoculars()) {
        this._lowerBinoculars();
        return;
      }
      if (this.heldThrowable) return;
      this.audio.resume();
      this.mouseDown = true;
    }, () => { this.mouseDown = false; });

    bindPress('mb-reload', () => {
      if (this.running) {
        this._tryStartReload(performance.now() / 1000);
      }
    });

    bindPress('mb-pause', () => this._togglePause());
    bindPress('mb-hand-0', () => { if (this.running) this._selectRaidHand(0); });
    bindPress('mb-quick-use', () => this._quickUseItem());
    bindPress('mb-hand-1', () => { if (this.running) this._selectRaidHand(1); });
    bindPress('mb-interact', () => {
      if (this.running) {
        this.audio.resume();
        this._tryInteract();
      }
    });
    bindPress('interact-prompt', () => {
      if (!this.mobile || !this.running || this.paused || this._panelOpen() || this._isSpawnRevealActive()) return;
      const { action, target } = this._mobileCredentialPrompt ?? {};
      if (action === 'vehicle' && target === this._nearbyDriveCar() && target.locked && !this._carRequiresKeys(target)) {
        this.audio.resume();
        this._toggleDriveCar();
      } else if (action === 'door' && target === this._getInteractDoor() && !target.unlocked
        && findDoorCredentialSlot(target, this.player) >= 0) {
        this.audio.resume();
        this._tryToggleNearbyDoor(target);
      }
    });

    bindPress('mb-inventory', () => {
      if (this.running) this.inventoryUI.toggle();
    });

    if (this.mobile) {
      document.body.classList.add('mobile-ui');
    }
  }

  _getMoveInput() {
    let moveX = 0;
    let moveZ = 0;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) moveX += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) moveX -= 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) moveZ += 1;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) moveZ -= 1;
    const stickMag = Math.hypot(this.touchMove.x, this.touchMove.z);
    if (stickMag > MOBILE_STICK_DEADZONE) {
      moveX += this.touchMove.x;
      moveZ += this.touchMove.z;
    }
    return { moveX, moveZ };
  }

  _onMouseMove(e) {
    const rect = this.canvas.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * INTERNAL_W;
    const sy = ((e.clientY - rect.top) / rect.height) * INTERNAL_H;
    this.mouse.sx = Math.max(0, Math.min(INTERNAL_W, sx));
    this.mouse.sy = Math.max(0, Math.min(INTERNAL_H, sy));
    this.mouse.clientX = e.clientX;
    this.mouse.clientY = e.clientY;
  }

  _angleDelta(from, to) {
    let d = to - from;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  _setAimCursorFromAngle(angle, distPx = 72) {
    this.mouse.sx = INTERNAL_W / 2 + Math.sin(angle) * distPx;
    this.mouse.sy = INTERNAL_H / 2 + Math.cos(angle) * distPx;
    if (this.player) {
      const worldDist = distPx / PPU;
      this.mouse.wx = this.player.x + Math.sin(angle) * worldDist;
      this.mouse.wz = this.player.z + Math.cos(angle) * worldDist;
    }
  }

  _syncAim(dt=1/60) {
    if (!this.running || !this.player) return;
    if (this.mobile) {
      const { x, z } = this.touchAim;
      this._aimInputActive=Math.hypot(x,z)>MOBILE_STICK_DEADZONE;
      if (this._aimInputActive) this._mobileAimAngle = Math.atan2(x, z);
      const rawAngle = this._mobileAimAngle ?? this.player.angle;
      const assisted=this._mobileAssistedAngle(rawAngle);
      const ease=1-Math.exp(-14*Math.min(0.05,Math.max(0,dt)));
      this.player.angle=this._aimAssistTarget?this.player.angle+this._angleDelta(this.player.angle,assisted)*ease:assisted;
      this._setAimCursorFromAngle(this.player.angle);
      this._syncPlayerFlip();
      return;
    }

    const target = this._screenToWorld(this.mouse.sx, this.mouse.sy);
    this.mouse.wx = target.x;
    this.mouse.wz = target.z;
    this.player.angle = this._resolveAimAngle(this.mouse.sx, this.mouse.sy);
    this._syncPlayerFlip();
  }

  _mobileAssistedAngle(rawAngle) {
    if (this.heldThrowable) { this._aimAssistTarget=null; return rawAngle; }
    const melee=this.player.usesMeleeCombat();
    const assistRange=melee ? (this.player.getActiveMelee()?.range ?? 1.9)+5 : 30;
    const valid = (enemy, cone=Infinity) => enemy?.alive && !enemy.emerging
      && Math.hypot(enemy.x-this.player.x,enemy.z-this.player.z)<assistRange
      && this.isWorldPointOnScreen(enemy.x,enemy.z)
      && Math.abs(this._angleDelta(rawAngle,Math.atan2(enemy.x-this.player.x,enemy.z-this.player.z)))<cone
      && hasCombatSight(this.world,this.player,enemy);
    if (!valid(this._aimAssistTarget,this._aimInputActive?(melee?Math.PI/2.2:Math.PI/3.6):Infinity)) this._aimAssistTarget=null;
    if (!this._aimAssistTarget) {
      let best=Infinity;
      for (const enemy of this.robots) {
        if (!valid(enemy,melee?Math.PI/3:Math.PI/6)) continue;
        const angle=Math.atan2(enemy.x-this.player.x,enemy.z-this.player.z);
        const score=Math.abs(this._angleDelta(rawAngle,angle));
        if(score<best){best=score;this._aimAssistTarget=enemy;}
      }
    }
    const target=this._aimAssistTarget;
    return target?Math.atan2(target.x-this.player.x,target.z-this.player.z):rawAngle;
  }

  _syncPlayerFlip() {
    if (!this.player) return;
    this.player._flipX = resolveFlipX(this.player.angle, this.player._flipX ?? false);
  }

  _updateCameraFollow(dt) {
    if (!this.player) return;
    const previous = this._previousCameraTarget;
    this.camFollow.x = followMovingAxis(this.camFollow.x, previous.x, this.player.x, CAM_PLAYER_SMOOTH, dt);
    this.camFollow.z = followMovingAxis(this.camFollow.z, previous.z, this.player.z, CAM_PLAYER_SMOOTH, dt);
    previous.x = this.player.x;
    previous.z = this.player.z;
    const decay = 1 - Math.exp(-CAM_FOLLOW_SMOOTH * dt);
    const binocularView = this._usingBinoculars();
    const motion = this._cameraMotion;
    const car = this.drivenCar;
    const canMoveCamera = !this._reducedMotion.matches && !binocularView && !this._binocularReturn;
    const lookAhead = canMoveCamera && car ? car.speed * 0.1 : 0;
    const leadBlend = 1 - Math.exp(-5 * dt);
    motion.leadX += ((car ? -Math.sin(car.angle) * lookAhead : 0) - motion.leadX) * leadBlend;
    motion.leadZ += ((car ? -Math.cos(car.angle) * lookAhead : 0) - motion.leadZ) * leadBlend;
    const recoilDecay = canMoveCamera ? Math.exp(-22 * dt) : 0;
    motion.recoilX *= recoilDecay;
    motion.recoilZ *= recoilDecay;
    const fadeStep = Math.max(0, dt) / 0.22;
    const opacity = this._binocularMaskOpacity ?? 0;
    this._binocularMaskOpacity = binocularView ? Math.min(1, opacity + fadeStep) : Math.max(0, opacity - fadeStep);
    if (binocularView && !this._panelOpen()) {
      const metres = this.binocularDistance.valueAsNumber;
      const distance = metres * TILE;
      if (this._lastBinocularMetres !== metres) {
        this._lastBinocularMetres = metres;
        this._setPixelText(this.binocularMetres, metres + ' m', PIXEL_TEXT_SCALE_SM);
        this.binocularDistance.setAttribute('aria-valuetext', metres + ' metres');
      }
      const dx = this.mobile ? this.touchAim.x : this.mouse.sx - INTERNAL_W / 2;
      const dz = this.mobile ? this.touchAim.z : this.mouse.sy - INTERNAL_H / 2;
      const deadzone = this.mobile ? 0.21 : 24;
      const magnitude = Math.hypot(dx, dz);
      const playerOnScreen = !this.mobile && this._entityToScreen(this.player.x, this.player.z);
      const nearPlayer = playerOnScreen
        && Math.hypot(this.mouse.sx - playerOnScreen.x, this.mouse.sy - playerOnScreen.y) < 24;
      if (!nearPlayer && !this.binocularRange.matches(':hover, :active') && magnitude > deadzone) {
        this.heldThrowable.angle = Math.atan2(dx, dz);
      }
      const stickStrength = Math.max(0, Math.min(1, (magnitude - deadzone) / Math.max(0.01, 1 - deadzone)));
      const sensitivity = this.mobile ? 0.85 * stickStrength : 1;
      const turn = 1 - Math.exp(-7 * sensitivity * dt);
      const step = this._angleDelta(this.player.angle, this.heldThrowable.angle) * turn;
      const maxStep = 2.4 * sensitivity * dt;
      this.player.angle += Math.max(-maxStep, Math.min(maxStep, step));
      this._syncPlayerFlip();
      if (this.mobile) this._setAimCursorFromAngle(this.player.angle);
      const angle = this.player.angle;
      this.camOffset.x += (Math.sin(angle) * distance - this.camOffset.x) * decay;
      this.camOffset.z += (Math.cos(angle) * distance - this.camOffset.z) * decay;
      return;
    }
    if (this._binocularReturn) {
      const returning = this._binocularReturn;
      returning.progress = Math.min(1, returning.progress + dt / 0.36);
      const t = returning.progress;
      const remaining = 1 - t * t * (3 - 2 * t);
      this.camOffset.x = returning.x * remaining;
      this.camOffset.z = returning.z * remaining;
      if (t === 1) this._binocularReturn = null;
      return;
    }
    if (this.mobile || this._panelOpen()) {
      this.camOffset.x += (0 - this.camOffset.x) * decay;
      this.camOffset.z += (0 - this.camOffset.z) * decay;
      return;
    }
    const dx = (this.mouse.sx - INTERNAL_W / 2) / PPU;
    const dz = (this.mouse.sy - INTERNAL_H / 2) / PPU;
    let tx = dx * CAM_FOLLOW_STRENGTH;
    let tz = dz * CAM_FOLLOW_STRENGTH;
    const maxW = CAM_FOLLOW_MAX_PX / PPU;
    const len = Math.hypot(tx, tz);
    if (len > maxW) {
      tx = tx / len * maxW;
      tz = tz / len * maxW;
    }
    this.camOffset.x += (tx - this.camOffset.x) * decay;
    this.camOffset.z += (tz - this.camOffset.z) * decay;
  }

  _syncCamPixels() {
    if (!this.player) {
      this._camPxX = 0;
      this._camPxZ = 0;
      this._camLeanPxX = 0;
      this._camLeanPxZ = 0;
      return;
    }
    const camera = this._camera();
    const cp = camPixelsFromPlayer(camera.x, camera.z);
    this._camPxX = cp.x;
    this._camPxZ = cp.z;
    this._camLeanPxX = 0;
    this._camLeanPxZ = 0;
  }

  _camTranslate() {
    return {
      x: -this._camPxX - this._camLeanPxX + (INTERNAL_W >> 1),
      y: -this._camPxZ - this._camLeanPxZ + (INTERNAL_H >> 1),
    };
  }

  _camera() {
    if (!this.player) return { x: 0, z: 0 };
    const follow = this.camFollow ?? this.player;
    const motion = this._reducedMotion?.matches ? null : this._cameraMotion;
    return {
      x: follow.x + this.camOffset.x + (this._shakeX ?? 0) + (motion ? motion.leadX + motion.recoilX : 0),
      z: follow.z + this.camOffset.z + (this._shakeZ ?? 0) + (motion ? motion.leadZ + motion.recoilZ : 0),
    };
  }

  /** Visible world rect — matches ground draw culling (+ optional margin in tiles). */
  getViewBoundsWorld(marginTiles = VIEW_MARGIN_TILES) {
    const cam = this._camera();
    return computeViewBounds(cam.x, cam.z, marginTiles);
  }

  isWorldPointOnScreen(wx, wz, extraPad = 0) {
    const v = this.getViewBoundsWorld();
    return pointInViewBounds(v, wx, wz, extraPad);
  }

  _entityToScreen(wx, wz) {
    const camera = this._camera();
    return { x: INTERNAL_W / 2 + (wx - camera.x) * PPU, y: INTERNAL_H / 2 + (wz - camera.z) * PPU };
  }

  _worldToScreen(wx, wz) {
    return worldToScreen(wx, wz, this._camPxX, this._camPxZ, this._camLeanPxX, this._camLeanPxZ);
  }

  /** Inverse of _worldToScreen — world point under a screen pixel. */
  _screenToWorld(sx, sy) {
    return {
      x: (sx - (INTERNAL_W >> 1) + this._camPxX + this._camLeanPxX) / PPU,
      z: (sy - (INTERNAL_H >> 1) + this._camPxZ + this._camLeanPxZ) / PPU,
    };
  }

  _gunWorldPos(angle) {
    const aim = gunAimTransform(angle);
    const hold = GUN_HOLD_OFFSET + gunPivotHoldOffset(aim.angle);
    return {
      x: this.player.x + Math.sin(angle) * hold,
      z: this.player.z + Math.cos(angle) * hold,
    };
  }

  /** Aim so the bullet path on screen passes through the cursor (accounts for barrel lift). */
  _resolveAimAngle(cursorSx, cursorSy) {
    let angle = this.player.angle;
    for (let i = 0; i < 6; i++) {
      const spawn = findBulletSpawn(this.world, this.player.x, this.player.z, angle);
      let ss;
      if (spawn) {
        ss = this._worldToScreen(spawn.x, spawn.z - spawn.spriteLift);
      } else {
        const gun = this._gunWorldPos(angle);
        ss = this._worldToScreen(gun.x, gun.z);
      }
      const next = Math.atan2(cursorSx - ss.x, cursorSy - ss.y);
      const delta = this._angleDelta(angle, next);
      angle = next;
      if (Math.abs(delta) < 0.00005) break;
    }
    return angle;
  }

  _updateTreeFades(dt) {
    if (!this.player?.alive || !this.world) return;
    const { x, z, radius = 0.35 } = this.player;
    const sortZ = this._playerSortZ();
    const head = {
      playerTopZ: z - (CHAR_NATIVE_PX * SPRITE_PLAYER) / PPU * 0.9,
      headRadius: Math.max(0.4, radius * 0.42),
    };
    const fades = this._treeFadeAlpha;
    const markOccluding = (tree, opacity) => {
      const fade = fades.get(tree);
      if (fade) fade.occluding = true;
      else fades.set(tree, { occluding: true, progress: 0, alpha: 1, opacity });
    };
    const feetZ = entityFeetZ(this.player);
    const nearPlayer = { minX: x, maxX: x, minZ: feetZ, maxZ: feetZ };
    const pixel = TILE / 16;
    for (const tree of this.world.mapPropsInView?.(nearPlayer, TILE * 4, true) ?? []) {
      if (!tree.tree || feetZ >= tree.z + TILE * 0.2) continue;
      const width = (tree.layout?.width ?? tree.image.width) * pixel;
      const height = (tree.layout?.height ?? tree.image.height) * pixel;
      const left = tree.layout ? tree.x - TILE / 2 + tree.layout.x * pixel : tree.x - width / 2;
      const top = tree.layout ? tree.z - TILE / 2 + tree.layout.y * pixel : tree.z + TILE / 2 - height;
      if (x >= left && x <= left + width && feetZ >= top && feetZ <= top + height) {
        markOccluding(tree, 0.38);
      }
    }
    const step = dt / 0.24;
    for (const tree of this._cachedYsortFoliage) {
      if (!isTreeFoliage(tree.kind)) continue;
      const span = TILE * (tree.drawSize ?? 1);
      if (Math.abs(tree.x - x) > span * 0.5 + head.headRadius ||
        head.playerTopZ < tree.z - span - head.headRadius ||
        head.playerTopZ > tree.z + head.headRadius) continue;
      if (!treeOccludesPlayer(tree, x, z, radius, sortZ, head)) continue;
      markOccluding(tree, 0.5);
    }
    for (const [tree, fade] of fades) {
      const progress = Math.max(0, Math.min(1, fade.progress + (fade.occluding ? step : -step)));
      if (!fade.occluding && progress === 0) {
        fades.delete(tree);
        continue;
      }
      fade.progress = progress;
      fade.alpha = 1 - (1 - fade.opacity) * progress * progress * (3 - 2 * progress);
      fade.occluding = false;
    }
  }


  /** World Z at sprite feet — used for depth sort vs foliage bases. */
  _feetSortZ(wx, wz, nativePx, scale) {
    return wz + spriteFeetOffset(nativePx, scale) / PPU;
  }

  _playerSortZ() {
    return this._feetSortZ(this.player.x, this.player.z, CHAR_NATIVE_PX, SPRITE_PLAYER);
  }

  /** Depth in front of enemy sprites — sparks sort at body center but enemies use feet Z. */
  _inFrontOfEnemySortZ(wx, wz) {
    let z = wz;
    for (const type of ['spider', 'spitter', 'scout']) {
      z = Math.max(z, this._feetSortZ(wx, wz, getEnemyNativePx(type), getEnemyDrawScale(type)));
    }
    return z + 0.04;
  }

  async _bootGame(saveData = null, raidKit = null, raidMap = null, mode = 'day') {
    const isSaveLoad = !!saveData;
    if (!isSaveLoad) {
      this._beginSpawnReveal();
    }
    this.audio.init().catch(() => {});
    this.audio.resume();

    await this._spritePreload;
    await this._paintLoadingProgress(0.32, raidMap ? 'Loading custom map…' : 'Generating terrain…');

    if (saveData?.worldSeed != null) {
      setWorldSeed(saveData.worldSeed);
    } else {
      rollWorldSeed();
    }

    if(!raidMap&&!saveData){
      await this._paintLoadingProgress(0.4,'Assembling structures…');
      const structures=await loadStructures();
      raidMap=parseRaidMap(generateStructureMap(structures,{seed:getWorldSeed()}));
      raidMap.generatedFromStructures=true;
    }
    this._treeFadeAlpha.clear();
    this.world = raidMap ? new AuthoredRaidWorld(raidMap, { bakeShadows: BAKED_SHADOWS && mode !== 'night' }) : new World();
    this.world.nightRaid = mode === 'night';
    this.world.shopBlueprints = this.raidProfile?.shopBlueprints ?? [];
    this.world.setSpriteBank(this.sprites);
    await this.world.build();
    await this._paintLoadingProgress(0.56, 'Preparing spawn area…');
    this.bullets = new BulletPool();
    this.robots = [];
    this.raiderSpawnSites = new Set();
    this._raidersSpawned = false;
    this._nextRaiderArrivalAt = 0;
    this._raidWeather = { kind: 'clear', strength: 0, next: 0, splashes: [], nextSplashAt: 0 };
    this.items = new ItemManager(this.world);
    this.chests = new ChestManager(this.world);
    this.corpses = new CorpseManager(this.world);
    this.groundDrops = new GroundDropManager(this.world);
    this.buildings = new BuildingManager(this.world, this.chests, (opening, point) => {
      const distance = Math.hypot(point.x - this.player.x, point.z - this.player.z);
      const volume = Math.max(0, 1 - distance / 44);
      if (volume > 0) this.audio.doorToggle(opening, this._soundOffset(point), volume);
    });
    this.world.setFoliagePopulatedHook((chunk) => {
      this.buildings.reconcileFoliageInChunk(chunk, this.world);
    });
    preloadPixelTextAtlas();
    this.particles = [];
    this.drivenCar = null;
    this.heldThrowable = null;
    this._binocularMaskOpacity = 0;
    this._binocularReturn = null;
    this.thrownItems = [];
    this.placedTools = [];
    this._pendingVault = null;
    this._handRestAt = 0;
    this._shakeUntil = this._shakeX = this._shakeZ = this._damageFlashUntil = 0;
    this._cameraMotion = { leadX: 0, leadZ: 0, recoilX: 0, recoilZ: 0 };
    this._reducedMotion ??= matchMedia('(prefers-reduced-motion: reduce)');
    this._lowHealthLevel = null;
    this._toolPositions = new WeakMap();
    this._radarNextUpdate=0;
    this.dayNight = new DayNightCycle();
    this._muzzleFlashes = [];
    if (raidKit) this.dayNight.startRaid(mode);
    this._interactHighlight = null;

    if (raidMap) {
      const carKeysChest = this.world.mapChests[Math.floor(Math.random() * this.world.mapChests.length)];
      for (const chest of this.world.mapChests) {
        const slots = rollChestLoot(chest.variant, this.world.nightRaid);
        if (chest === carKeysChest) {
          const empty = slots.indexOf(null);
          slots[Math.max(0, empty)] = { kind: 'material', key: 'car_keys', amount: 1 };
        }
        this.chests.restoreInBuilding({ ...chest, slots }, {}, { ...chest, authored: true });
      }
      for (const { x, y, item } of raidMap.layers.loot) {
        this.groundDrops.dropAt((x + 0.5) * TILE, (y + 0.5) * TILE, resolveBlueprint(item, this.world.shopBlueprints), null, { preserve: true, exact: true });
      }
    }

    if (saveData) {
      this.player = new Player();
      this.player.applySaveData(saveData.player);
      for (const drop of saveData.groundDrops ?? []) {
        this.groundDrops.dropAt(drop.x, drop.z, drop.item, null, { preserve: drop.preserve, exact: true });
      }
      this._applySaveState(saveData);
      this._finalizeLoadedSave(saveData);
      this._spillLockedInventory();
    } else {
      this.player = new Player();
      const spawn = this.world.getPlayerSpawn();
      if (raidKit) {
        this.player.applySaveData({ ...raidKit, x: spawn.x, z: spawn.z, health: 100, maxHealth: 100, shield: 0, armor: 0, alive: true, infectionRemaining: 0, infectionTick: 0, powerUps: {} });
      }
      this.player.x = spawn.x;
      this.player.z = spawn.z;
    }
    this.player.onDamage = () => this._lowerBinoculars();
    this.player.shopBlueprints = this.world.shopBlueprints;
    this.player.raidLevel = this.raidProfile ? raidLevel(this.raidProfile) : 1;
    this.world.prewarmGround(this.player.x, this.player.z, 4);
    this.player.canSeeEnemyOnScreen = (robot) => {
      const point = this._worldToScreen(robot.x, robot.z);
      return Math.abs(point.x - (INTERNAL_W >> 1)) <= this._visibleHalfWidth
        && Math.abs(point.y - (INTERNAL_H >> 1)) <= this._visibleHalfHeight;
    };
    this._nextTerrainWarmup = 0;
    await this._paintLoadingProgress(0.82, 'Locating extraction hatches…');
    this.player.raidStats = { ...saveData?.player?.raidStats };
    this.hatches = raidKit ? (raidMap ? this.world.mapHatches : this._placeHatches()) : [];
    await this._paintLoadingProgress(1, 'Entering the Ruins…');
    this.nearestHatch = null;
    this.raidStartedAt = performance.now();
    this._nextRaiderArrivalAt = this.raidStartedAt / 1000 + 55 + Math.random() * 25;
    this.camFollow = { x: this.player.x, z: this.player.z };
    this._previousCameraTarget = { ...this.camFollow };
    this.nextRaidCheckpointAt = this.raidStartedAt + 3000;
    this.raidStartingKit = capturePlayerState(this.player);
    this._extractElapsed = 0;

    this._disableMenuCursor();
    this._hideGameCursor();

    this.chunkEntities = new ChunkEntityManager(this.world, this);
    this.chunkEntities.reset();
    if(!saveData)this._spawnRaiders();
    else this._raidersSpawned=true;

    this._weaponBreathY = 0;
    this.camOffset = { x: 0, z: 0 };
    this._camPxX = 0;
    this._camPxZ = 0;
    this._camLeanPxX = 0;
    this._camLeanPxZ = 0;
    this._lastWalkStep = -1;
    this.kills = saveData?.kills ?? 0;
    this.raiderKills = 0;
    this.playTimeBase = saveData?.playTimeMs ?? 0;
    this.startTime = performance.now();
    this.paused = false;
    this.running = true;

    this.canvas.focus();

    this.el.pauseMenu?.classList.add('hidden');
    this.el.confirmDialog?.classList.add('hidden');
    this.el.hud.classList.remove('hidden');
    document.body.classList.add('game-active');
    if (this.mobile) this.el.mobileControls?.classList.remove('hidden');
    if (this.mobile) document.body.classList.add('mobile-ui');

    this._hideLoadingScreen();
    this.lastTime = performance.now();

    this._nextHudUpdate = 0;
    this._loop(this.lastTime);
  }

  _applySaveState(data) {
    if (data.dayNight) {
      this.dayNight.timeMinutes = data.dayNight.timeMinutes;
      this.dayNight.day = data.dayNight.day;
    }

    for (const f of data.chunkFlags ?? []) {
      const chunk = this.world.getChunk(f.cx, f.cz);
      if (f.spidersSpawned) chunk.spidersSpawned = true;
      if (f.buildingsSpawned) chunk.buildingsSpawned = true;
      if (f.chestsSpawned) chunk.chestsSpawned = true;
    }

    this.buildings.restoreAllFromSave(data.buildings, this.world);

    for (const s of data.robots ?? []) {
      const type = s.type === 'scout' ? 'spider' : s.type ?? 'spider';
      const robot = type === 'raider' ? new Raider(s.x, s.z, null) : new Robot(s.x, s.z, s.wave ?? 1, type);
      if (s.guardPost) robot.guardPost = s.guardPost;
      if (s.weaponKey && (WEAPONS[s.weaponKey] || MELEE_WEAPONS[s.weaponKey])) {
        robot.weaponKey = s.weaponKey;
        robot.ammo = s.ammo ?? WEAPONS[s.weaponKey]?.magSize ?? 0;
      }
      robot.health = s.health;
      robot.maxHealth = s.maxHealth;
      robot.angle = s.angle ?? robot.angle;
      robot.homeCx = s.homeCx;
      robot.homeCz = s.homeCz;
      robot.alive = s.alive !== false;
      robot.emerging = false;
      if (s.homeCx != null && s.homeCz != null) {
        const chunk = this.world.getChunk(s.homeCx, s.homeCz);
        chunk.spidersSpawned = true;
      }
      this.robots.push(robot);
    }
  }

  _finalizeLoadedSave(data) {
    this.world._cachedPlayerSpawn = { x: this.player.x, z: this.player.z };
    for (const b of this.buildings.buildings) {
      if (b.homeCx == null || b.homeCz == null) continue;
      const chunk = this.world.getChunk(b.homeCx, b.homeCz);
      chunk.buildingsSpawned = true;
      if (b.chests?.length || b.chest) chunk.chestsSpawned = true;
    }
    for (const f of data.chunkFlags ?? []) {
      const chunk = this.world.getChunk(f.cx, f.cz);
      if (f.spidersSpawned) chunk.spidersSpawned = true;
      if (f.buildingsSpawned) chunk.buildingsSpawned = true;
      if (f.chestsSpawned) chunk.chestsSpawned = true;
    }
    for (const b of this.buildings.buildings) {
      this.buildings._clearFoliageForBuilding(this.world, b);
    }
    this.world.touchChunksAround(this.player.x, this.player.z, 6);
    const view = this.getViewBoundsWorld();
    this._cachedYsortFoliage = this.world.collectYsortFoliage(
      view.minX,
      view.maxX,
      view.minZ,
      view.maxZ,
    );
  }

  _update(dt, time) {
    if (this.paused) return;
    this._spillLockedInventory();
    if (this.heldThrowable?.key === 'binoculars' && !this._usingBinoculars()) this._lowerBinoculars();

    if (this._isSpawnRevealActive()) {
      this._updateSpawnReveal(dt);
    }


    const panelOpen = this._panelOpen();
    if (this.drivenCar && !this._isSpawnRevealActive()) this._updateDriving(dt, time, !panelOpen);
    const inventoryOpen = panelOpen || Boolean(this._pendingVault) || Boolean(this.drivenCar);
    const healing = this.inventoryUI.pendingHeal?.player === this.player;
    if (this.player?.alive && this.world && time >= this._nextTerrainWarmup) {
      this._nextTerrainWarmup = time + 0.08;
      this.world.touchChunksAround(this.player.x, this.player.z, 5, { budget: 1 });
    }
    this.buildings?.update(this.player, dt);
    this.player.headlampRange = this.dayNight.getNightFactor() > 0.01
      ? Math.min(INTERNAL_W, INTERNAL_H) * 0.58 / PPU : 0;

    if (this.player?.alive && this.world && !this._isSpawnRevealActive()) {
      const view = this.getViewBoundsWorld();
      this._cachedYsortFoliage = this.world.collectYsortFoliage(
        view.minX,
        view.maxX,
        view.minZ,
        view.maxZ,
      );
    } else if (!this._isSpawnRevealActive()) {
      this._cachedYsortFoliage = [];
    }



    if (!inventoryOpen) {
      if (!this._isSpawnRevealActive()) {
        const { moveX: rawMoveX, moveZ: rawMoveZ } = this._getMoveInput();
      let moveX = rawMoveX;
      let moveZ = rawMoveZ;

      const stickMag = Math.hypot(this.touchMove.x, this.touchMove.z);
      const usingStick = stickMag > MOBILE_STICK_DEADZONE;

      const heavyTool = healing || this._usingBinoculars() || this.heldThrowable?.key === 'gas_bottle' || this.heldThrowable?.key === 'barbed_wire';
      const sprintInput = !heavyTool && this._isShiftHeld();
      const wantsMove = moveX !== 0 || moveZ !== 0;
      const playerPrevX = this.player.x;
      const playerPrevZ = this.player.z;

      if (wantsMove) {
      const len = Math.hypot(moveX, moveZ);
        if (len > 0.01) {
          this.player.moveDirX = moveX / len;
          this.player.moveDirZ = moveZ / len;
        }
        let wantsSprint;
        if (this.mobile && usingStick) {
          wantsSprint = !heavyTool && stickMag > 0.9 && isMovingForward(this.player);
        } else {
          wantsSprint = sprintInput && isMovingForward(this.player);
        }
        const walkSpeed = this.player.speed * this.player.getSpeedMult(time);
        const sprintSpeed = walkSpeed * this.player.sprintMult;
        const speed = wantsSprint ? sprintSpeed : walkSpeed;
        const analog = Math.min(1, len);
        moveX = (moveX / len) * speed * dt * analog;
        moveZ = (moveZ / len) * speed * dt * analog;
        const targets = collectCollisionTargets({ player: this.player, robots: this.robots, exclude: this.player });
        const moveShape = this.player.getMoveCollider(PPU);
        const r = moveWithEntityCollision(
          this.world,
          this.player.x,
          this.player.z,
          moveX,
          moveZ,
          moveShape,
          moveShape,
          targets,
          this.player,
        );
      this.player.x = r.x;
      this.player.z = r.z;
        applyApproachPush(
          this.player,
          playerPrevX,
          playerPrevZ,
          this.player.x,
          this.player.z,
          entityPushRadius(this.player, PPU),
          targets,
          0.42,
          this.world,
          PPU,
        );
      }

      if (Math.abs(this.player.knockVX) > 0.08 || Math.abs(this.player.knockVZ) > 0.08) {
        const knockTargets = collectCollisionTargets({ player: this.player, robots: this.robots, exclude: this.player });
        const moveShape = this.player.getMoveCollider(PPU);
        const kr = moveWithEntityCollision(
          this.world,
          this.player.x,
          this.player.z,
          this.player.knockVX * dt,
          this.player.knockVZ * dt,
          moveShape,
          moveShape,
          knockTargets,
          this.player,
        );
        this.player.x = kr.x;
        this.player.z = kr.z;
        const friction = Math.exp(-11 * dt);
        this.player.knockVX *= friction;
        this.player.knockVZ *= friction;
      } else {
        this.player.knockVX = 0;
        this.player.knockVZ = 0;
      }

      const locomotion = updateLocomotion(playerPrevX, playerPrevZ, this.player.x, this.player.z, dt);
      this.player.isMoving = locomotion.moving;
      this.player.moveSpeed = locomotion.speed;

      if (this.player.isMoving) {
        const walkSpeed = this.player.speed * this.player.getSpeedMult(time);
        const sprintSpeed = walkSpeed * this.player.sprintMult;
        this.player.isSprinting = !heavyTool && isSprintAnimSpeed(this.player.moveSpeed, walkSpeed, sprintSpeed);

        const walkRate = this.player.isSprinting ? HUMAN_SPRINT_RATE : HUMAN_WALK_RATE;
        this.player.walkPhase += dt * walkRate;

        const walkStep = Math.floor(this.player.walkPhase);
        if (walkStep > this._lastWalkStep) {
          for (let s = Math.max(this._lastWalkStep + 1, 1); s <= walkStep; s++) {
            if (s % 2 === 0) {
              this.audio.footstep(this.player.isSprinting);
              const weather = this._raidWeather;
              const radius = playerFootstepRadius(this.player.isSprinting)
                * (weather.kind === 'rain' ? 1 - weather.strength * 0.3 : 1);
              for (const enemy of this.robots) hearPlayerNoise(enemy, this.player, radius, time);
            }
          }
          this._lastWalkStep = walkStep;
        }
      } else {
        this.player.isSprinting = false;
        this._lastWalkStep = -1;
      }
      }

      this._updateCameraFollow(dt);
      if (!this._isSpawnRevealActive()) {
        if (!this._usingBinoculars()) this._syncAim(dt);
      }

      if (!this._isSpawnRevealActive() && !healing) {
      const fireEdge = this.mouseDown && !this.prevMouseDown;
      const wantsShoot = this.player.isAutomaticWeapon()
        ? this.mouseDown
        : fireEdge;

      if (this.heldThrowable) {
        if (fireEdge && !this.mobile) {
          this._throwHeldItem();
          // The held button belongs to the throw or placement, even after the gun returns.
          this.mouseDown = false;
        }
      } else if (this.player.usesMeleeCombat()) {
        if (this.player.isUnarmed()) {
          if (fireEdge && this.player.startInstantMeleeSwing(time)) this._handRestAt = time + 1;
        } else if (this.mouseDown) {
          this.player.startMeleeCharge(time);
        } else if (this.prevMouseDown) {
          this.player.releaseMeleeCharge(time);
        }
        this._updateMeleeStrike(time);
      } else if (wantsShoot) {
        if (this.player.canShoot(time)) {
          this._fireGun(time);
        } else if (this.player.wantsAutoReload(time)) {
          this._tryStartReload(time);
        } else if (fireEdge && this.player.weapon?.ammo === 0 && !this.player.weapon.reloading) {
          this.audio.cue('dryFire');
        }
      }
      }

      this.prevMouseDown = this.mouseDown;
    } else {
      this.player.isMoving = false;
      this.player.isSprinting = false;
      this.player.moveSpeed = 0;
      this.player.moveDirX = 0;
      this.player.moveDirZ = 0;
      this._lastWalkStep = -1;
      this.prevMouseDown = this.mouseDown;
    }

    if (inventoryOpen) this._updateCameraFollow(dt);
    if (!this._isSpawnRevealActive()) {
    this.player.updateAdrenaline(time);
    this.player.updateInfection(dt);
    this._updateTreeFades(dt);
    const reloadResult = this.player.updateReload(time);
    if (reloadResult?.finished || reloadResult?.shellLoaded) this.audio.cue('reloadDone');
    if (reloadResult?.ejectCasings > 0) {
      const cfg = WEAPONS[this.player.weaponKey];
      this._emitCasings(reloadResult.ejectCasings, cfg?.casingColor || 'yellow');
    }
    this._updateMidCooldownCasings(time);
    this.player.updateGunKick(dt);

    this.items.update(dt);
    this.chunkEntities.update(this.player, time);
    this._syncCamPixels();
    this.bullets.update(dt, this.world, (b) => this._onBulletHit(b, dt, time), this.player);
    const navStart = performance.now();

    const simView = this.getViewBoundsWorld();
    const simPad = TILE * 10;
    const raiders = this.robots.filter((robot) => robot.type === 'raider' && robot.alive);
    const runningCar = this.drivenCar?.fuel > 0 && this.drivenCar.health > 0 ? this.drivenCar : null;
    for (const robot of [...this.robots]) {
      if (!robot.alive) continue;
      if (!robot.lootRunChest && !robot.lootEscape && !pointInViewBounds(simView, robot.x, robot.z, simPad)) continue;
      this._updateEnemyBurn(robot, time);
      if (!robot.alive) continue;
      const previousX = robot.x;
      const previousZ = robot.z;
      const moved = () => Math.hypot(robot.x - previousX, robot.z - previousZ) > dt * 0.15;
      if (robot.type === 'raider') {
        if (this._updateRaiderLootRun(robot)) continue;
        this._updateRaiderRivalLoot(robot, time);
        const previousStep = Math.floor(robot.walkPhase / 2);
        robot.updateRaider(dt, this.player, this.world, this.robots, this.chests.chests, this.corpses.corpses,
          this.groundDrops, this.bullets.bullets, this.buildings, time,
          (raider, angle, target) => this._raiderAttack(raider, angle, target, time));
        robot.renderMoving = moved();
        if (robot.renderMoving && Math.floor(robot.walkPhase / 2) > previousStep) {
          const distance = Math.hypot(robot.x - this.player.x, robot.z - this.player.z);
          const volume = 0.2 * Math.max(0, 1 - distance / 45);
          if (volume > 0) this.audio.play('footstep', volume, 1.15 + Math.random() * 0.1, this._soundOffset(robot));
        }
        continue;
      }
      const heardEngine = runningCar && isZombieType(robot.type)
        && Math.hypot(robot.x - runningCar.x, robot.z - runningCar.z) <= 30;
      if (heardEngine) robot.pursuedCar = runningCar;
      if (robot.pursuedCar && (robot.pursuedCar !== runningCar
        || Math.hypot(robot.x - robot.pursuedCar.x, robot.z - robot.pursuedCar.z) > 40)) {
        const stoppedCar = robot.pursuedCar;
        if (stoppedCar.driverExited && !robot.emerging) {
          robot.exitedCarPosition = { x: stoppedCar.x, z: stoppedCar.z };
        }
        robot.pursuedCar = null;
        const aggroByHit = robot.aggroByHit;
        clearEnemyCombatState(robot);
        if (!robot.exitedCarPosition) robot.aggroByHit = aggroByHit;
        robot._doorTarget = null;
        robot._doorGoal = null;
        robot._doorMemoryUntil = 0;
        robot._directHuntTarget = null;
      }
      const carTarget = robot.pursuedCar;
      const lure = !carTarget && !robot.exitedCarPosition && !robot.emerging && this.thrownItems.find((item) => item.key === 'flare'
        && item.flight <= 0 && !item.done && Math.hypot(robot.x - item.x, robot.z - item.z) <= TILE * 12);
      if (lure && !(robot.zombieHitPause > 0)) {
        robot.zombieRunning = false;
        if (isZombieType(robot.type)) robot.speed = robot.baseSpeed;
        robot.combatTarget = null;
        robot.searchPhase = 'investigate';
        robot.hasLastKnown = true;
        robot.lastKnownX = lure.x;
        robot.lastKnownZ = lure.z - robot.getMoveCollider().zOff;
        robot.angle = Math.atan2(lure.x - robot.x, lure.z - robot.z);
        const phase = robot.walkPhase;
        robot._chaseMove(dt, this.player, this.world, this.robots, this.buildings, time);
        robot.renderMoving = moved();
        robot._applyLocomotion(previousX, previousZ, dt, robot.renderMoving ? 8 : 0);
        if (robot.renderMoving && Math.floor(robot.walkPhase / 2) > Math.floor(phase / 2)) {
          const offset = this._soundOffset(robot);
          const distance = Math.hypot(offset.x, offset.z);
          if (robot.type === 'scout') this.audio.scoutStomp(distance, offset);
          else this.audio.enemyFootstep(distance, offset, isZombieType(robot.type));
        }
        continue;
      }
      let target = this.player;
      let targetRange = Math.min(24, Math.hypot(robot.x - target.x, robot.z - target.z));
      for (const raider of carTarget ? [] : raiders) {
        const distance = Math.hypot(robot.x - raider.x, robot.z - raider.z);
        if (!raider.alive || distance >= targetRange
          || !hasCombatSight(this.world, robot, raider)) continue;
        target = raider;
        targetRange = distance;
      }
      robot.combatTarget = target;
      robot.update(dt, target, this.world, this.robots, (r) => {
        if (carTarget) return false;
        if (target !== this.player) {
          const damage = isZombieType(r.type) ? r.meleeDamage * 0.8 : r.meleeDamage;
          return this._damageRobot(target, damage, r.x, r.z, null, false);
        }
        if (this.player.takeDamage(r.meleeDamage, time)) {
          if (r.type === 'spitter' && this.player.infectionRemaining <= 0 && Math.random() < 0.35) {
            this.player.infect(5 + Math.floor(Math.random() * 6));
            this.audio.cue('infection');
          }
          this.player.applyMeleeKnockback(r.x, r.z, 2.2 + r.meleeDamage * 0.04);
          this.audio.playerHurt(this._soundOffset(this.player));
          this._damageFlashUntil = time + 0.24;
          this.particles.push(...createBloodSplatter(
            this.player.x,
            this.player.z,
            r.x,
            r.z,
            r.meleeDamage * 0.55,
          ));
          return true;
        }
      }, (r, angle, damage) => this._enemyShoot(r, angle, damage), this.buildings, time,
      carTarget?.obstacle ?? null);
      if (robot.emerging) {
        robot.groundSpewAcc += dt;
        const spewRate = 0.035;
        const intensity = 0.6 + (1 - robot.getEmergeT()) * 1.4;
        while (robot.groundSpewAcc >= spewRate) {
          robot.groundSpewAcc -= spewRate;
          this.particles.push(...createGroundSpew(robot.x, robot.z, intensity));
        }
      } else if (robot.alive && !isZombieType(robot.type)) {
        const ratio = robot.healthRatio;
        const bodySpread = robot.radius * 1.15;
        if (ratio <= 0.5) {
          robot.statusFxAcc += dt;
          const rate = ratio <= 0.25 ? 0.12 : 0.28;
          while (robot.statusFxAcc >= rate) {
            robot.statusFxAcc -= rate;
            this.particles.push(...createRobotSmoke(robot.x, robot.z, bodySpread));
            if (ratio <= 0.25) {
              this.particles.push(...createRobotFire(robot.x, robot.z, bodySpread * 0.95));
            }
          }
        } else {
          robot.statusFxAcc = 0;
        }
      }

      if (isZombieType(robot.type) && !robot.emerging) {
        const awareness = robot.searchPhase === 'chase' ? 'zombieAggro'
          : robot.chasing ? 'zombieAlert' : null;
        if (awareness && awareness !== robot._audioAwareness
          && Math.hypot(robot.x - this.player.x, robot.z - this.player.z) < 44) {
          this.audio.cue(awareness, this._soundOffset(robot));
        }
        robot._audioAwareness = awareness;
      }
      robot.renderMoving = moved();
      if (robot.alive && robot.renderMoving && !robot.emerging
        && !(robot.jump?.active || robot.jump?.charging)
        && robot.shoot?.phase !== 'charging' && robot.shoot?.phase !== 'firing') {
        const step = Math.floor(robot.walkPhase / (robot.type === 'scout' ? 1 : 2));
        if (step !== robot._audioStep) {
          robot._audioStep = step;
          if (step > 0) {
            const dist = Math.hypot(robot.x - this.player.x, robot.z - this.player.z);
            if (robot.type === 'scout') this.audio.scoutStomp(dist, this._soundOffset(robot));
            else this.audio.enemyFootstep(dist, this._soundOffset(robot), isZombieType(robot.type));
          }
        }
      } else {
        robot._audioStep = -1;
      }

      if (robot.type === 'scout' && robot.shoot) {
        const phase = robot.shoot.phase;
        if (phase === 'charging' && robot._prevShootPhase !== 'charging') {
          const dist = Math.hypot(robot.x - this.player.x, robot.z - this.player.z);
          this.audio.scoutChargeStart(dist, this._soundOffset(robot));
        }
        robot._prevShootPhase = phase;
      }
    }
      this._npcFrameMs = performance.now() - navStart;
    } else if (!this._isSpawnRevealActive()) {
      this.chunkEntities.update(this.player, time);
    }
    const breathTarget = getPlayerIdleBreathY(this.player, time);
    this._weaponBreathY += (breathTarget - this._weaponBreathY) * Math.min(1, dt * 18);
    this._updateThrownItems(dt, time);
    this._updatePlacedTools(dt,time);
    this._updateCarDamage(dt, time);
    this._updateRaidConditions(dt, time);
    if (this.raidProfile?.deployed && !this._isSpawnRevealActive() && time >= this._nextRaiderArrivalAt) {
      const activeRaiders = this.robots.filter(robot => robot.alive && robot.type === 'raider').length;
      const arrived = activeRaiders < 8 && this._spawnRaiders({ reinforcement: true });
      this._nextRaiderArrivalAt = time + (arrived ? 65 + Math.random() * 30 : 18);
    }
    updateParticles(this.particles, dt, this.world, {
      onCasingLand: (casing) => this.audio.casingLand(this._soundOffset(casing, casing.z)),
    });
    this.corpses?.update(dt, time, (x, z) => {
      this.particles.push(...createRobotSmoke(x, z - 0.15, 0.22));
    });
  }

  _enemyShoot(robot, angle, damage = 10) {
    if (!robot?.alive || robot.emerging) return;
    const spread = robot.shoot?.bulletSpread ?? 0.28;
    const bullet = this.bullets.spawn(
      robot.x,
      robot.z,
      angle,
      { damage, bulletSpeed: 72, spread },
      false,
      this.world,
    );
    if (bullet) bullet.enemyOwner = robot;
    const offset = this._soundOffset(robot);
    this.audio.enemyShot(Math.hypot(offset.x, offset.z), offset);
  }

  _soundOffset(entity, sourceZ = entityFeetZ(entity)) {
    const shelter = this.buildings?.getEntityBuildingAt(this.player);
    const nearOpening = shelter && (
      [shelter, shelter.rearDoor].some((door) => door?.doorOpen
        && Math.hypot(this.player.x - (door.originX + (door.doorTx + 0.5) * TILE),
          entityFeetZ(this.player) - (door.originZ + (door.doorTz + 0.5) * TILE)) < TILE * 1.35)
      || shelter.walls.some((wall) => wall.window
        && Math.hypot(this.player.x - wall.x, entityFeetZ(this.player) - wall.z) < TILE * 1.35)
    );
    const tileZones=this.world.raidMap&&this.world.isIndoorAt;
    const zoneMismatch=tileZones?this.world.isIndoorAt(this.player.x,entityFeetZ(this.player))!==this.world.isIndoorAt(entity.x,sourceZ):false;
    const mapOpening=tileZones&&this.world.mapDoors.some(door=>door.doorOpen&&Math.hypot(this.player.x-door.x,entityFeetZ(this.player)-door.z)<TILE*1.35);
    return {
      x: entity.x - this.player.x,
      z: entity.z - this.player.z,
      outside: tileZones ? zoneMismatch&&!mapOpening : Boolean(shelter && !nearOpening && this.buildings.getEntityBuildingAt(entity) !== shelter),
      nearOpening: Boolean(nearOpening||mapOpening),
      occluded: !nearOpening && Math.hypot(entity.x - this.player.x, entity.z - this.player.z) >= TILE * 3
        && this.world.segmentBlocked(this.player.x, entityFeetZ(this.player), entity.x, sourceZ,
          0, false, null, { soundTrace: true }),
    };
  }

  _spawnRaiders({ reinforcement = false } = {}) {
    if (!reinforcement) {
      if (this._raidersSpawned) return 0;
      this._raidersSpawned = true;
    }
    const anchors=this.chests.chests.length?[...this.chests.chests]:[{x:this.player.x+36,z:this.player.z,spawnOnly:true}];
    for(let i=anchors.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[anchors[i],anchors[j]]=[anchors[j],anchors[i]];}
    anchors.sort((a, b) => Number(Boolean(b.slots?.some(isPack))) - Number(Boolean(a.slots?.some(isPack))));
    const limit = reinforcement ? 1 : 4 + Math.floor(Math.random() * 3);
    const bounds = this.world.bounds;
    const fallbackCount = reinforcement ? 8 : Math.max(0, limit * 2 - anchors.length);
    for (let i = 0; i < fallbackCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const distance = 65 + Math.random() * 65;
      const x = this.player.x + Math.sin(angle) * distance;
      const z = this.player.z + Math.cos(angle) * distance;
      if (!bounds || (x > bounds.minX && x < bounds.maxX && z > bounds.minZ && z < bounds.maxZ)) {
        anchors.push({ x, z, spawnOnly: true });
      }
    }
    let spawned=0;
    let assignedLootRun = false;
    for(const chest of anchors){
      if(spawned>=limit)break;
      if (reinforcement && Math.hypot(chest.x - this.player.x, chest.z - this.player.z) > 145 + TILE * 7) continue;
      const building=chest.homeBuilding;
      for(let attempt=0;attempt<40;attempt++){
        const angle=Math.random()*Math.PI*2,distance=TILE*(2+Math.random()*5);
        const x=chest.x+Math.sin(angle)*distance,z=chest.z+Math.cos(angle)*distance;
        const bounds=this.world.bounds;
        if(bounds&&(x<bounds.minX+2||x>bounds.maxX-2||z<bounds.minZ+2||z>bounds.maxZ-2))continue;
        const distanceToPlayer = Math.hypot(x - this.player.x, z - this.player.z);
        if (distanceToPlayer < 60 || (reinforcement && (distanceToPlayer > 145 || this.isWorldPointOnScreen(x, z, TILE)))
          || this.robots.some(npc => npc.alive && Math.hypot(npc.x - x, npc.z - z) < 4)) continue;
        const npc=new Raider(x,z,chest.spawnOnly?null:chest);
        const shape=npc.getMoveCollider();
        if(this.world.checkCollisionShape(x,z,{...shape,radius:shape.radius+0.35},false,{buildings:this.buildings}))continue;
        this.raiderSpawnSites.add(building?building.originX+','+building.originZ:'map:'+chest.x+','+chest.z);
        if (!assignedLootRun && !chest.spawnOnly && !chest.opened && this.hatches.length
          && (!reinforcement || !this.robots.some(other => other.alive && (other.lootRunChest || other.lootEscape)))) {
          npc.lootRunChest = chest;
          assignedLootRun = true;
        }
        this.robots.push(npc);spawned++;break;
      }
    }
    return spawned;
  }

  _updateRaiderLootRun(raider) {
    if (raider.lootEscape && Math.hypot(raider.x - raider.lootEscape.x, raider.z - raider.lootEscape.z) < 3) {
      raider.alive = false;
      this.robots.splice(this.robots.indexOf(raider), 1);
      return true;
    }
    const chest = raider.lootRunChest;
    if (!chest) return false;
    if (chest.opened) {
      raider.lootRunChest = null;
      return false;
    }
    if (Math.hypot(raider.x - chest.x, entityFeetZ(raider) - chest.z) > 2.4) return false;
    const eligible = item => item && !isCarKeyItem(item) && !['key', 'keycard'].includes(item.key);
    let index = chest.slots.findIndex(isPack);
    if (index < 0) index = chest.slots.findIndex(eligible);
    raider.lootRunChest = null;
    if (index < 0) return false;
    raider.escapeLoot = chest.slots[index];
    chest.slots[index] = null;
    chest.opened = true;
    raider.lootEscape = this.hatches.reduce((nearest, hatch) =>
      Math.hypot(hatch.x - chest.x, hatch.z - chest.z) < Math.hypot(nearest.x - chest.x, nearest.z - chest.z)
        ? hatch : nearest);
    return false;
  }

  _updateRaiderRivalLoot(raider, time) {
    if (raider.lootEscape || raider.loot.length >= 2 || time < (raider.nextLootScanAt ?? 0)) return;
    raider.nextLootScanAt = time + 0.6;
    raider.rivalLootTarget = null;
    let nearest = 14;
    for (const drop of this.groundDrops.drops) {
      if (!drop.raiderLoot || isCarKeyItem(drop.item)) continue;
      const gap = Math.hypot(drop.x - raider.x, drop.z - entityFeetZ(raider));
      if (gap >= nearest) continue;
      nearest = gap;
      raider.rivalLootTarget = drop;
    }
    const drop = raider.rivalLootTarget;
    if (!drop || nearest > 1.65 || raider.reactionTarget?.alive
      || this.world.segmentBlocked(raider.x, entityFeetZ(raider), drop.x, drop.z, 0.08, false, null, { solidTrace: true })) return;
    raider.loot.push(drop.item);
    this.groundDrops.remove(drop);
    raider.rivalLootTarget = null;
  }

  _updateRaidConditions(dt, time) {
    const weather = this._raidWeather;
    if (!this.raidProfile?.deployed) return;
    if (!weather.next) {
      weather.next = time + 90 + Math.random() * 50;
    }
    if (time >= weather.next) {
      if (weather.kind === 'clear') {
        weather.kind = Math.random() < 0.6 ? 'rain' : 'fog';
        weather.next = time + (weather.kind === 'rain' ? 100 + Math.random() * 60 : 45 + Math.random() * 30);
      } else {
        weather.next = time + 90 + Math.random() * 50;
        weather.clearing = true;
      }
    }
    weather.strength += Math.max(-dt / 5, Math.min(dt / 5,
      (weather.kind === 'clear' || weather.clearing ? 0 : 1) - weather.strength));
    if (weather.clearing && weather.strength <= 0) {
      weather.kind = 'clear';
      weather.clearing = false;
    }
    this._updateRainSplashes(weather, time);
  }

  _updateRainSplashes(weather, time) {
    while (weather.splashes[0]?.until <= time) weather.splashes.shift();
    if (weather.kind !== 'rain' || weather.strength < 0.1 || this._reducedMotion.matches
      || time < weather.nextSplashAt) return;
    weather.nextSplashAt = time + 0.09;
    const view = this.getViewBoundsWorld(0);
    for (let i = 0; i < 5; i++) {
      const x = view.minX + Math.random() * (view.maxX - view.minX);
      const z = view.minZ + Math.random() * (view.maxZ - view.minZ);
      if (this.world.isIndoorAt?.(x, z) || this.world.checkCollision(x, z, 0.1)) continue;
      weather.splashes.push({ x, z, until: time + 0.22 });
    }
  }

  _drawRainSplashes(ctx, time, worldToScreen) {
    const weather = this._raidWeather;
    if (!weather?.splashes.length || this._reducedMotion.matches) return;
    ctx.save();
    ctx.fillStyle = '#b2c7dc';
    for (const splash of weather.splashes) {
      const remaining = Math.min(1, Math.max(0, (splash.until - time) / 0.22));
      const point = worldToScreen(splash.x, splash.z);
      const spread = 1 + (1 - remaining) * 4;
      ctx.globalAlpha = remaining * weather.strength * 0.65;
      ctx.fillRect(point.x - spread, point.y - 1, 2, 1);
      ctx.fillRect(point.x + spread - 2, point.y - 1, 2, 1);
      if (remaining > 0.55) ctx.fillRect(point.x, point.y - 3, 1, 2);
    }
    ctx.restore();
  }

  _drawRaidWeather(ctx, time) {
    const weather = this._raidWeather;
    if (!weather?.strength) return;
    ctx.save();
    if (weather.kind === 'rain') {
      ctx.fillStyle = '#283248';
      ctx.globalAlpha = weather.strength * 0.12;
      ctx.fillRect(0, 0, INTERNAL_W, INTERNAL_H);
      ctx.globalAlpha = weather.strength * 0.25;
      ctx.strokeStyle = '#a1b4c5';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const fall = this._reducedMotion.matches ? 0 : time * 270;
      for (let i = 0; i < 44; i++) {
        const x = ((i * 193 + fall * 0.27) % (INTERNAL_W + 20)) - 10;
        const y = ((i * 137 + fall * (1 + i % 3 * 0.12)) % (INTERNAL_H + 20)) - 10;
        ctx.moveTo(x, y);
        ctx.lineTo(x + 3, y + 11);
      }
      ctx.stroke();
    } else {
      const fog = ctx.createRadialGradient(INTERNAL_W / 2, INTERNAL_H / 2, 20,
        INTERNAL_W / 2, INTERNAL_H / 2, Math.min(INTERNAL_W, INTERNAL_H) * 0.58);
      fog.addColorStop(0, '#a7aec41a');
      fog.addColorStop(1, '#666d86b8');
      ctx.fillStyle = fog;
      ctx.globalAlpha = weather.strength * (this.world.nightRaid ? 0.43 : 0.75);
      ctx.fillRect(0, 0, INTERNAL_W, INTERNAL_H);
    }
    ctx.restore();
  }

  _selectRaidHand(index) {
    this._lowerBinoculars();
    this.heldThrowable = null;
    this._aimAssistTarget = null;
    const player = this.player;
    if (!player || player.activeHandSlot === index) return;
    const previous = player.getHandSlotItem(player.activeHandSlot);
    if (!player.setActiveHandSlot(index)) return;
    const next = player.getHandSlotItem(index);
    if ([previous, next].some(item => item?.kind === 'weapon' || item?.kind === 'melee')) this.audio.weaponSwitch();
  }

  _placeHeldTool(index,key) {
    const item=this.player.itemSlots[index];if(item?.kind!=='material'||item.key!==key)return;
    const target=this._screenToWorld(this.mouse.sx,this.mouse.sy),z=entityFeetZ(this.player);
    const gasRadius = 0.65;
    const distance = Math.hypot(target.x - this.player.x, target.z - z);
    if(distance>TILE*2 || (key === 'gas_bottle' && distance < gasRadius + this.player.radius)
      || this.world.checkCollision(target.x,target.z,key === 'gas_bottle' ? gasRadius : 0.5)
      ||this.world.segmentBlocked(this.player.x,z,target.x,target.z,0.1,false,null,{solidTrace:true})){
      this.heldThrowable={index,key};this.items?.setPickupMsg('Choose clear ground within two tiles.');return;
    }
    this.player.itemSlots[index]=(item.amount??1)>1?{...item,amount:item.amount-1}:null;
    const tool = { key, x: target.x, z: target.z, cooldowns: new WeakMap(), armedAt: performance.now() / 1000 + 0.75 };
    if (key === 'barbed_wire') tool.health = 60;
    if (key === 'gas_bottle') {
      tool.obstacle = { kind: 'circle', x: tool.x, z: tool.z, radius: gasRadius, blocksBullets: false, blocksVision: false };
      this.world.addDynamicObstacle(tool.obstacle);
    }
    this.placedTools.push(tool);
    if(key==='barbed_wire'||key==='mine')this.player.raidStats.trapsPlaced=(this.player.raidStats.trapsPlaced??0)+1;
    this.audio.cue('trapPlace', this._soundOffset(tool, tool.z));
  }

  _startExplosionShake(source, time, strength = 7) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const distance = Math.hypot(source.x - this.player.x, source.z - this.player.z);
    const intensity = strength * Math.max(0, 1 - distance / (TILE * 9));
    if (intensity <= 0 || (time < this._shakeUntil && intensity < this._shakeStrength * (this._shakeUntil - time) / 0.3)) return;
    this._shakeStrength = intensity;
    this._shakeUntil = time + 0.3;
  }

  _updateDamageEffects(time) {
    const reduceMotion = this._reducedMotion.matches;
    const shake = !reduceMotion && this._shakeUntil > time ? this._shakeStrength * (this._shakeUntil - time) / 0.3 : 0;
    const hitAge = time - (this._damageFlashUntil - 0.24);
    const aiming = this.mouseDown || (this.mobile && this._aimInputActive);
    const hitScale = aiming ? 0.85 : 1.5;
    const hitKick = !reduceMotion && hitAge >= 0 && hitAge < 0.14
      ? Math.sin(hitAge / 0.14 * Math.PI * 2) * (1 - hitAge / 0.14) * hitScale : 0;
    this._shakeX = (Math.sin(time * 117) * shake + hitKick) / PPU;
    this._shakeZ = (Math.cos(time * 91) * shake * 0.65 + hitKick * 0.45) / PPU;
    this.el.damageFlash.classList.toggle('active', time < this._damageFlashUntil);
    const fraction = this.player.health / this.player.maxHealth;
    const low = Math.round(Math.max(0, Math.min(1, (0.4 - fraction) / 0.4)) * 20) / 20;
    if (low === this._lowHealthLevel) return;
    this._lowHealthLevel = low;
    this.el.damageFlash.classList.toggle('low-health', low > 0);
    this.el.damageFlash.style.setProperty('--bleeding', String(low * 0.72));
    this.canvas.style.setProperty('--raid-health-filter', low ? `saturate(${1 - low * 0.55})` : 'none');
  }

  _explodeGasBottle(tool,time) {
    if(tool.done)return;tool.done=true;
    if (tool.obstacle) this.world.removeDynamicObstacle(tool.obstacle);
    const blocked=(x,z,nx,nz,ignoreObstacle)=>this.world.segmentBlocked(x,z,nx,nz,0.1,false,null,{solidTrace:true,ignoreObstacle});
    this._startExplosionShake(tool, time);
    this.audio.explosion(this._soundOffset(tool,tool.z));
    this.particles.push(...createExplosion(tool.x,tool.z),...createExplosion(tool.x,tool.z),...createRobotSmoke(tool.x,tool.z,1.5));
    const radius = tool.radius ?? TILE * 2;
    const damage = tool.damage ?? 110;
    this._damagePlayerFromThrowable(tool,radius,damage,time,blocked);
    for(const npc of this.robots)if(npc.alive&&Math.hypot(npc.x-tool.x,npcCollisionZ(npc)-tool.z)<radius&&!blocked(tool.x,tool.z,npc.x,npcCollisionZ(npc)))this._damageRobot(npc,damage,tool.x,tool.z);
    for(const other of this.placedTools)if(!other.done&&other.key==='gas_bottle'&&Math.hypot(other.x-tool.x,other.z-tool.z)<TILE*2&&!blocked(tool.x,tool.z,other.x,other.z,other.obstacle))this._explodeGasBottle(other,time);
  }

  _updatePlacedTools(dt,time) {
    const actors=this.placedTools.some(tool=>['barbed_wire','mine'].includes(tool.key)&&!tool.done)?[this.player,...this.robots]:[];
    for(const actor of actors){
      if(!actor.alive)continue;
      const previous=this._toolPositions.get(actor),z=npcCollisionZ(actor);
      const mine = this.placedTools.find(tool => tool.key === 'mine' && !tool.done && time >= tool.armedAt &&
        (previous ? segmentDistance(tool.x, tool.z, previous.x, previous.z, actor.x, z) : Math.hypot(tool.x - actor.x, tool.z - z)) < TILE * 0.26 &&
        !this.world.segmentBlocked(tool.x, tool.z, actor.x, z, 0.1, false, null, { solidTrace: true }));
      if (mine) this._explodeGasBottle(mine, time);
      if (!actor.alive) continue;
      if(previous&&Math.hypot(actor.x-previous.x,z-previous.z)<TILE*3){
        const wire=this.placedTools.find(tool=>tool.key==='barbed_wire'&&!tool.done&&segmentDistance(tool.x,tool.z,previous.x,previous.z,actor.x,z)<TILE*0.60&&!this.world.segmentBlocked(tool.x,tool.z,actor.x,z,0.1,false,null,{solidTrace:true}));
        if(wire&&Math.hypot(actor.x-previous.x,z-previous.z)>0.015){
          const x=previous.x+(actor.x-previous.x)*0.18,nz=previous.z+(z-previous.z)*0.18;
          if(!this.world.checkCollision(x,nz,actor.radius??0.4)){actor.x=x;actor.z+=nz-z;}
          if(time>=(wire.cooldowns.get(actor)??0)){
            wire.cooldowns.set(actor,time+0.4);
            this.audio.cue('trapHit', this._soundOffset(wire, wire.z));
            wire.health -= 4;
            wire.done = wire.health <= 0;
            if(actor===this.player)this._damagePlayerFromThrowable(wire,TILE,7,time,()=>false);
            else this._damageRobot(actor,7,wire.x,wire.z);
          }
        }
      }
      this._toolPositions.set(actor,{x:actor.x,z:npcCollisionZ(actor)});
    }
    this.placedTools=this.placedTools.filter(tool=>!tool.done);
    if(time<this._radarNextUpdate)return;this._radarNextUpdate=time+0.2;
    this._refreshRadar();
  }

  _refreshRadar() {
    let radar=document.getElementById('pack-radar');
    if(!radar){radar=document.createElement('div');radar.id='pack-radar';const icon=document.createElement('img');icon.alt='Radar';const label=document.createElement('span');radar.append(icon,label);document.getElementById('hud-bottom-left').prepend(radar);}
    const active=!!(this.running&&this.player?.alive);
    const carried=active&&this.player.itemSlots.some((item,i)=>this.player.isItemSlotUnlocked(i)&&item?.kind==='material'&&item.key==='radar');
    radar.hidden=!carried;
    if(!active)radar.classList.remove('lit');
    const signal=carried?nearestPackChest(this.chests?.chests??[],this.player.x,entityFeetZ(this.player)):null;
    for(const item of this.player?.itemSlots??[])if(item?.key==='radar')item.radarOn=!!signal;
    if(!carried)return;

    radar.classList.toggle('lit',!!signal);
    radar.querySelector('img').src=signal?'assets/items/materials/radar_on.png':'assets/items/tools/radar.png';
    radar.querySelector('span').textContent=signal?'PACK '+Math.max(1,Math.ceil(signal.distanceMetres))+'m':'searching for packs...';
  }

  _useAccessItem(index,key) {
    const target=this._screenToWorld(this.mouse.sx,this.mouse.sy);
    const door=this.world.mapDoors?.find(d=>Math.abs(target.x-d.x)<=TILE/2&&Math.abs(target.z-d.z)<=TILE/2&&Math.hypot(d.x-this.player.x,d.z-this.player.z)<=TILE*1.5);
    if(!door?.lockType||door.unlocked){this.heldThrowable={index,key};this.items.setPickupMsg('Click a nearby locked door.');return;}
    this.player._doorCredentialIndex=index;
    try{this._tryToggleNearbyDoor(door);}finally{delete this.player._doorCredentialIndex;}
    if(!door.permanentOpen)this.heldThrowable={index,key};
  }

  _raiseBinoculars(index) {
    this._binocularReturn = null;
    this.heldThrowable = { key: 'binoculars', index, angle: this.player.angle };
    this.player.cancelReload(performance.now() / 1000);
    this.mouseDown = false;
    this.audio.inventoryEquip();
  }

  _lowerBinoculars() {
    if (this.heldThrowable?.key !== 'binoculars') return;
    this._binocularReturn = { ...this.camOffset, progress: 0 };
    this.heldThrowable = null;
    this.mouseDown = false;
    this.prevMouseDown = false;
    this.binocularRange.hidden = true;
  }

  _usingBinoculars() {
    const held = this.heldThrowable;
    return held?.key === 'binoculars' && this.player?.isItemSlotUnlocked(held.index)
      && isBinoculars(this.player.itemSlots[held.index]);
  }

  _throwHeldItem() {
    if (this.heldThrowable?.key === 'binoculars') return;
    const { index, key } = this.heldThrowable;
    this.heldThrowable = null;
    if(['key','keycard'].includes(key)){this._useAccessItem(index,key);return;}
    if(PLACEABLE_TOOLS.includes(key)){this._placeHeldTool(index,key);return;}
    const item = normalizeThrowableItem(this.player.itemSlots[index]);
    if (!item || item.key !== key || !this.player.isItemSlotUnlocked(index)) return;
    const x = this.player.x;
    const z = entityFeetZ(this.player);
    const target = this._screenToWorld(this.mouse.sx, this.mouse.sy);
    const dx = target.x - x;
    const dz = target.z - z;
    const distance = Math.hypot(dx, dz);
    const scale = Math.min(1, TILE * 5 / Math.max(distance, 0.001));
    this.player.itemSlots[index] = item.amount > 1 ? { ...item, amount: item.amount - 1 } : null;
    this.audio.cue('throw');
    this.thrownItems.push({ key, x, z, vx: dx * scale / 0.55, vz: dz * scale / 0.55, age: 0, flight: 0.55, lift: 0, tick: 0 });
  }

  _updateThrownItems(dt, time) {
    const blocked = (x, z, nx, nz) => this.world.segmentBlocked(x, z, nx, nz, 0.1, false, null, { solidTrace: true });
    for (const item of this.thrownItems) {
      item.age += dt;
      if (item.flight > 0) {
        const step = Math.min(dt, item.flight);
        item.flight -= step;
        const nx = item.x + item.vx * step;
        const nz = item.z + item.vz * step;
        if (blocked(item.x, item.z, nx, nz)) {
          if (item.key === 'molotov') {
            let low = 0;
            let high = 1;
            for (let i = 0; i < 5; i++) {
              const mid = (low + high) / 2;
              if (blocked(item.x, item.z, item.x + (nx - item.x) * mid, item.z + (nz - item.z) * mid)) high = mid;
              else low = mid;
            }
            item.x += (nx - item.x) * low;
            item.z += (nz - item.z) * low;
            item.flight = 0;
          }
          else {
            if (blocked(item.x, item.z, nx, item.z)) item.vx *= -0.55;
            else item.x = nx;
            if (blocked(item.x, item.z, item.x, nz)) item.vz *= -0.55;
            else item.z = nz;
          }
        } else {
          item.x = nx;
          item.z = nz;
        }
        item.lift = Math.sin(Math.PI * item.flight / 0.55) * 18;
        if (item.flight <= 0) {
          this.audio.cue(item.key === 'grenade' ? 'throwLand' : 'ignite', this._soundOffset(item, item.z));
          if (item.key === 'molotov') this._startExplosionShake(item, time, 2.5);
        }
      }
      if (item.key === 'grenade' && item.age >= 3) {
        this._startExplosionShake(item, time);
        this.audio.explosion(this._soundOffset(item, item.z));
        this.particles.push(...createExplosion(item.x, item.z), ...createExplosion(item.x, item.z),
          ...createExplosion(item.x, item.z), ...createRobotSmoke(item.x, item.z, 1.6));
        this._damagePlayerFromThrowable(item, TILE * 2, 110, time, blocked);
        for (const npc of [...this.robots]) {
          const z = npcCollisionZ(npc);
          if (npc.alive && Math.hypot(npc.x - item.x, z - item.z) < TILE * 2
            && !blocked(item.x, item.z, npc.x, z)) this._damageRobot(npc, 110, item.x, item.z);
        }
        item.done = true;
      }
      if (item.flight > 0 || item.done || item.key === 'grenade') continue;
      const flare = item.key === 'flare';
      item.done = item.age >= (flare ? 10 : 6);
      if (item.done) continue;
      const radius = TILE * 2;
      item.fxTimer = (item.fxTimer ?? 0) - dt;
      while (item.fxTimer <= 0) {
        item.fxTimer += flare ? 0.045 + Math.random() * 0.025 : 0.009 + Math.random() * 0.009;
        const angle = Math.random() * Math.PI * 2;
        if (flare) {
          this.particles.push(...createRobotHitSparks(item.x, item.z,
            item.x - Math.cos(angle), item.z - Math.sin(angle), 14));
          continue;
        }
        const distance = Math.sqrt(Math.random()) * radius;
        const x = item.x + Math.cos(angle) * distance;
        const z = item.z + Math.sin(angle) * distance;
        if (blocked(item.x, item.z, x, z)) continue;
        for (const flame of createRobotFire(x, z, 0)) {
          flame.vx = 0;
          flame.vz = 0;
          this.particles.push(flame);
        }
      }
      if (!flare) {
        item.tick -= dt;
        if (item.tick > 0) continue;
        item.tick += 0.4;
        this._damagePlayerFromThrowable(item, radius, 8, time, blocked);
        for (const npc of [...this.robots]) {
          const z = npcCollisionZ(npc);
          if (npc.alive && Math.hypot(npc.x - item.x, z - item.z) <= radius
            && !blocked(item.x, item.z, npc.x, z)) this._damageRobot(npc, 8, item.x, item.z);
        }
      }
    }
    this.thrownItems = this.thrownItems.filter((item) => !item.done);
  }

  _damagePlayerFromThrowable(item, radius, damage, time, blocked) {
    const player = this.player;
    const z = npcCollisionZ(player);
    if (!player.alive || Math.hypot(player.x - item.x, z - item.z) > radius
      || blocked(item.x, item.z, player.x, z) || !player.takeDamage(damage, time)) return;
    this.audio.playerHurt(this._soundOffset(player));
    this._damageFlashUntil = time + 0.24;
    this.particles.push(...createBloodSplatter(player.x, player.z, item.x, item.z, damage));
  }

  _raiderAttack(raider, angle, target, time) {
    const melee = MELEE_WEAPONS[raider.weaponKey];
    if (melee) {
      const car = target === this.player ? this.drivenCar : null;
      if (!canMeleeTarget(this.world, raider, target, car?.obstacle)) return 0.25;
      raider.swingStartedAt = time;
      const damage = Math.round(melee.damage * (isZombieType(target.type) ? 0.75 : 0.55));
      this.audio.melee(this._soundOffset(raider));
      if (target.type === 'raider') target.lootRival = raider;
      if (car) this._damageCar(car, damage);
      else if (target !== this.player) this._damageRobot(target, damage, raider.x, raider.z, null, false);
      else if (target.takeDamage(damage, time)) {
        this.audio.playerHurt(this._soundOffset(this.player));
        this._damageFlashUntil = time + 0.24;
        this.particles.push(...createBloodSplatter(target.x, target.z, raider.x, raider.z, damage));
      }
      return 0.85;
    }
    const weapon = WEAPONS[raider.weaponKey];
    raider.shotFlashUntil = time + 0.075;
    this._addMuzzleFlash(raider, angle, time);
    const aim = gunAimTransform(angle, raider._flipX);
    const hold = GUN_HOLD_OFFSET + gunPivotHoldOffset(aim.angle);
    const gunZ = raider.z + Math.cos(angle) * hold;
    this.particles.push(...createBulletCasing(
      raider.x + Math.sin(angle) * hold, gunZ, angle, aim.flipX, weapon.casingColor || 'yellow',
      1, (entityFeetZ(raider) - gunZ) * PPU,
    ));
    const bloom = Math.min(0.24, (raider.shotBloom ?? 0) + (weapon.automatic ? 0.045 : 0.08));
    raider.shotBloom = bloom;
    const zombieTarget = isZombieType(target?.type);
    const spread = zombieTarget ? Math.max(0.07, weapon.spread) + bloom * 0.25 : Math.max(0.26, weapon.spread) + bloom;
    const shot = { ...weapon, damage: weapon.damage * (weapon.automatic ? 0.38 : 0.55), spread };
    for (let i = 0; i < weapon.pellets; i++) {
      const bullet = this.bullets.spawn(raider.x, raider.z, angle, shot, false, this.world);
      if (bullet) {
        bullet.enemyOwner = raider;
        bullet.raiderShotOrigin = { x: raider.x, z: entityFeetZ(raider) };
      }
    }
    const distance = Math.hypot(raider.x - this.player.x, raider.z - this.player.z);
    if (distance < 125) this.audio.enemyShot(distance, this._soundOffset(raider), weapon.sound);
    return weapon.automatic
      ? Math.max(0.13, weapon.fireRate) + Math.random() * 0.07
      : Math.max(0.48, weapon.fireRate) + Math.random() * 0.25;
  }

  _updateEnemyBurn(robot, time) {
    const burn = robot.burn;
    if (!burn) return;
    if (time < burn.until && time >= burn.nextFlame) {
      this.particles.push(...createRobotFire(robot.x, robot.z, robot.radius * 0.65));
      burn.nextFlame = time + 0.08 + Math.random() * 0.15;
    }
    while (robot.alive && burn.ticks > 0 && time >= burn.nextTick) {
      burn.nextTick += 0.5;
      burn.ticks--;
      this._damageRobot(robot, 4, burn.x, burn.z, null, burn.playerCredit);
    }
    if (!burn.ticks && time >= burn.until) robot.burn = null;
  }

  _damageRobot(robot, damage, fromX, fromZ, bullet = null, playerCredit = true) {
    if (!robot.applyHit(damage, fromX, fromZ, this.world, {
      fromBullet: !!bullet,
      alert: this.player.canSeeEnemyOnScreen(robot),
    })) return;
    const isRaider = robot.type === 'raider';
    if (isRaider && bullet?.enemyOwner?.type === 'raider') robot.lootRival = bullet.enemyOwner;
    const soundOffset = this._soundOffset(robot);
    if (isRaider || isZombieType(robot.type)) {
      if (isRaider) this.audio.playerHurt(soundOffset);
      else this.audio.cue('zombieHurt', soundOffset);
      this.particles.push(...createBloodSplatter(robot.x, robot.z, fromX, fromZ, damage));
    } else {
      this.audio.hitEnemy(soundOffset);
      this.particles.push(...createRobotHitSparks(robot.x, robot.z, fromX, fromZ, damage));
    }
    if (bullet) bullet.active = false;
    if (!robot.alive) {
      if (isRaider || isZombieType(robot.type)) this.audio.cue('enemyDeath', soundOffset);
      if (isRaider) {
        if (playerCredit) {
          this.raiderKills++;
          const stats = this.player.raidStats;
          if (stats) {
            stats.extractedRaiderKills = (stats.extractedRaiderKills ?? 0) + 1;
            if (this.world.nightRaid) stats.nightRaiderKills = stats.extractedRaiderKills;
          }
        }
        const weapon = WEAPONS[robot.weaponKey];
        const night = this.world.nightRaid;
        const loot = [
          ...(robot.escapeLoot ? [robot.escapeLoot] : []),
          ...robot.loot,
          ...(Math.random() < (night ? 0.23 : 0.13) ? [{
            kind: weapon ? 'weapon' : 'melee', key: robot.weaponKey, durability: 45 + Math.floor(Math.random() * 31),
            ...(weapon && { ammo: robot.ammo }),
          }] : []),
          ...(robot.bandages>0&&Math.random()<0.28?[{kind:'consumable',key:'bandage',amount:1}]:[]),
          ...(weapon&&Math.random()<0.35?[{kind:'ammo',ammoType:getWeaponAmmoType(robot.weaponKey),amount:Math.min(12,robot.ammo??0)}].filter(item=>item.amount>0):[]),
        ];
        if (night && Math.random() < 0.35 * 0.55) {
          loot.push({ kind: 'material', key: 'military_pack', tier: 2, amount: 1 });
        }
        const suppliesRoll = Math.random();
        if (suppliesRoll >= 0.12 && suppliesRoll < 0.24) loot.push({ kind: 'consumable', key: 'armor_plate', amount: 1 });
        else if (suppliesRoll >= 0.24 && suppliesRoll < 0.38) loot.push({ kind: 'throwable', key: 'molotov', amount: 1 });
        else if (suppliesRoll >= 0.38 && suppliesRoll < 0.7) loot.push({ kind: 'material', key: 'cash', amount: 12 + Math.floor(Math.random() * 29) });
        for (const item of loot) {
          const reward = item === robot.escapeLoot || robot.loot.includes(item) ? item : resolveBlueprint(item, this.world.shopBlueprints);
          const drop = this.groundDrops.dropAt(robot.x, robot.z, reward, null, { preserve: true });
          if (drop) drop.raiderLoot = true;
        }
        const index = this.robots.indexOf(robot);
        if (index >= 0) this.robots.splice(index, 1);
        return true;
      }
      if (playerCredit) {
        this.kills++;
        if (this.world.nightRaid && this.player.raidStats) this.player.raidStats.nightZombieKills = this.kills;
        if (robot.type === 'spitter') {
          const stats = this.player.raidStats;
          stats.extractedSpitterKills = (stats.extractedSpitterKills ?? 0) + 1;
        }
        if (this.raidProfile) {
          const reached = challengeProgress(this.raidProfile, this.kills).find((challenge) =>
            !challenge.claimed && challenge.metric === 'extractedKills' && challenge.progress >= challenge.goal && challengeProgress(this.raidProfile, this.kills - 1).some((entry) => entry.id === challenge.id && entry.progress < entry.goal));
          if (reached) this.showWaveBanner(`${reached.title} · Extract to complete`, 3);
        }
      }
      const time = performance.now() / 1000;
      this.corpses.spawnFromRobot(robot, time);
      const idx = this.robots.indexOf(robot);
      if (idx >= 0) this.robots.splice(idx, 1);
      if (isZombieType(robot.type)) return true;
      this._startExplosionShake(robot, time);
      this.audio.explosion(this._soundOffset(robot));
      this.particles.push(...createExplosion(robot.x, robot.z));
      this.particles.push(...createRobotDeathFx(robot.x, robot.z, robot.radius * 1.1));
      this.particles.push(...createRobotSmoke(robot.x, robot.z, 0.55));
    }
    return true;
  }

  _chestScreenPos(chest) {
    return this._worldToScreen(chest.x, chest.z);
  }

  _chestHighlightBounds(chest) {
    const name = chestSpriteName(chest.variant);
    const image = this.sprites.images[name];
    if (!image?.width || !image.height) return null;
    this._chestBounds ??= new WeakMap();
    let bounds = this._chestBounds.get(image);
    if (!bounds) {
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let left = canvas.width, top = canvas.height, right = 0, bottom = 0;
      for (let y = 0; y < canvas.height; y++) {
        for (let x = 0; x < canvas.width; x++) {
          if (!pixels[(y * canvas.width + x) * 4 + 3]) continue;
          left = Math.min(left, x);
          top = Math.min(top, y);
          right = Math.max(right, x + 1);
          bottom = Math.max(bottom, y + 1);
        }
      }
      if (right <= left || bottom <= top) return null;
      bounds = {
        offsetX: ((left + right) / 2 - CHEST_DRAW_PIVOT.nx) * SPRITE_CHEST,
        offsetY: ((top + bottom) / 2 - CHEST_DRAW_PIVOT.ny) * SPRITE_CHEST,
        halfW: Math.ceil((right - left) * SPRITE_CHEST / 2) + 2,
        halfH: Math.ceil((bottom - top) * SPRITE_CHEST / 2) + 2,
      };
      this._chestBounds.set(image, bounds);
    }
    return bounds;
  }

  _corpseScreenPos(corpse) {
    return this._worldToScreen(corpse.x, corpse.z);
  }

  _getNearbyCorpse() {
    if (!this.corpses?.corpses?.length) return null;
    return this.corpses.getNearby(this.player);
  }

  _getHoveredCorpse() {
    if (!this.corpses?.corpses?.length) return null;
    let best = null;
    let bestD = Infinity;
    for (const corpse of this.corpses.corpses) {
      if (this.corpses.isEmpty(corpse)) continue;
      if (!pointInWallLight(this._wallLight, corpse.x, this.corpses.sortZ(corpse))) continue;
      const s = this._corpseScreenPos(corpse);
      const dx = this.mouse.sx - s.x;
      const dy = this.mouse.sy - s.y;
      const hitR = 18;
      const d = dx * dx + dy * dy;
      if (d > hitR * hitR) continue;
      if (d < bestD) {
        bestD = d;
        best = corpse;
      }
    }
    return best;
  }

  _getLootContainerUnderCursor() {
    const corpse = this._getHoveredCorpse();
    if (corpse && this.corpses.isInInteractRange(this.player, corpse)) return corpse;
    const chest = this._getChestUnderCursor();
    if (chest && this.chests.isInInteractRange(this.player, chest)) return chest;
    return null;
  }

  _getHoveredGroundDrop() {
    if (!this.groundDrops?.drops?.length) return null;
    return this.groundDrops.getHovered(this.mouse, this);
  }

  _getNearbyGroundDrop() {
    if (!this.groundDrops?.drops?.length) return null;
    return this.groundDrops.getNearby(this.player);
  }

  _tryPickupGroundDrop(drop = null) {
    if (!this.running || this._panelOpen()) return false;
    const target = drop
      ?? this._getHoveredGroundDrop()
      ?? (this.mobile ? this._getNearbyGroundDrop() : null);
    return this._collectGroundDrop(target);
  }

  _collectGroundDrop(target) {
    if (!target || !this.groundDrops.drops.includes(target)
      || !this.groundDrops.isInPickupRange(this.player, target)) return false;
    const result = this.player.tryLootItem(target.item);
    if (!result.ok) {
      this.items.setPickupMsg('Inventory full', { error: true, duration: 1.8 });
      return false;
    }
    if (result.remainder) {
      target.item = result.remainder;
      target.label = getItemDisplayName(target.item);
    } else {
      this.groundDrops.remove(target);
    }
    this.audio.inventoryPlace();
    this.inventoryUI?.render();
    return true;
  }

  _tryDropFromInventoryDrag(e, stashedItem) {
    return this.inventoryUI?.tryDropOnGround(e, stashedItem) ?? false;
  }

  _getNearbyDoor() {
    if (!this.buildings?.buildings?.length) return null;
    return this.buildings.getNearbyDoor(this.player);
  }

  _getHoveredDoor() {
    if (!this.buildings?.buildings?.length) return null;
    let best = null;
    let bestD = Infinity;
    const worldToScreen = (wx, wz) => this._worldToScreen(wx, wz);
    for (const building of this.buildings.buildings.flatMap((house) => house.rearDoor ? [house, house.rearDoor] : [house])) {
      const box = getDoorScreenHitBox(building, worldToScreen);
      const dx = this.mouse.sx - box.x;
      const dy = this.mouse.sy - box.y;
      if (Math.abs(dx) > box.halfW || Math.abs(dy) > box.halfH) continue;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = building;
      }
    }
    return best;
  }

  _getInteractWindow(hoverOnly = false) {
    if (!this.player?.alive || this._panelOpen() || this._pendingVault) return null;
    const z = npcCollisionZ(this.player);
    let distance = TILE * 0.95;
    let nearest = null;
    for (const window of this.world?.mapWindows ?? []) {
      if (!window.windowOpen) continue;
      const gap = Math.hypot(window.windowObstacle.x - this.player.x, window.windowObstacle.z - z);
      if (gap > distance) continue;
      if (hoverOnly) {
        const point = this._worldToScreen(window.x, window.z);
        if (Math.abs(point.x - this.mouse.sx) > TILE * PPU * 0.55
          || Math.abs(point.y - this.mouse.sy) > TILE * PPU * 0.55) continue;
      }
      if (!windowVaultLanding(this.world, window, this.player, this.robots)) continue;
      nearest = window;
      distance = gap;
    }
    return nearest;
  }

  _tryVaultWindow(window) {
    if (!window?.windowOpen || this._pendingVault || this.inventoryUI.pendingHeal || this.inventoryUI.pendingChest
      || this._panelOpen() || this._isSpawnRevealActive()) return false;
    const landing = windowVaultLanding(this.world, window, this.player, this.robots);
    if (!landing) return false;
    const { side } = landing;
    const duration = 0.7;
    this._pendingVault = { window, side, duration, remaining: duration };
    this.audio.cue('vaultStart');
    this.mouseDown = false;
    return true;
  }

  _updateWindowVault(dt) {
    const vault = this._pendingVault;
    if (!vault) return;
    const obstacle = vault.window.windowObstacle;
    if (!this.player.alive || this._panelOpen()
      || Math.hypot(this.player.x - obstacle.x, npcCollisionZ(this.player) - obstacle.z) > TILE * 0.95) {
      this._pendingVault = null;
      return;
    }
    if ((vault.remaining -= dt) > 0) return;
    this._pendingVault = null;
    const landing = windowVaultLanding(this.world, vault.window, this.player, this.robots);
    if (!landing || landing.side !== vault.side) return;
    this.player.x = landing.x;
    this.player.z = landing.z;
    this.audio.cue('vaultLand');
    this._toolPositions.delete(this.player);
  }

  _getInteractDoor() {
    if (this.world?.raidMap) {
      let nearest = null;
      let nearestDistance = TILE * 1.2;
      for (const door of this.world.mapDoors) {
        if(door.permanentOpen)continue;
        const distance = Math.hypot(door.x - this.player.x, door.z - this.player.z);
        if (distance > nearestDistance) continue;
        if (!this.mobile) {
          const screen = this._worldToScreen(door.x, door.z);
          if (Math.abs(this.mouse.sx - screen.x) > TILE * PPU / 2
            || Math.abs(this.mouse.sy - screen.y) > TILE * PPU / 2) continue;
        }
        nearest = door;
        nearestDistance = distance;
      }
      return nearest;
    }
    if (!this.buildings?.buildings?.length || !this.player) return null;
    if (this.mobile) return this.buildings.getNearbyDoor(this.player);
    const hovered = this._getHoveredDoor();
    if (!hovered || !this.buildings.isInDoorInteractRange(this.player, hovered)) return null;
    return hovered;
  }

  _tryToggleNearbyDoor(doorOverride = null) {
    if (!this.running || this._panelOpen()) return false;
    const building = doorOverride??this._getInteractDoor();
    if (!building) return false;
    if(building.permanentOpen)return false;
    const wasLocked = building.lockType && !building.unlocked;
    const automatic = wasLocked && this.player._doorCredentialIndex == null;
    if (automatic) this.player._doorCredentialIndex = findDoorCredentialSlot(building, this.player);
    let toggled;
    try {
      const accessError = doorAccessError(building, this.player);
      if (accessError) {
        this.items.setPickupMsg(accessError, { error: true, duration: 2 });
        return true;
      }
      const occupants = [this.player, ...this.robots.filter(robot => robot.alive)];
      toggled = this.world.raidMap
        ? this.world.toggleMapDoor(building, occupants, this.player)
        : this.buildings.toggleDoor(building, this.player, occupants);
    } finally {
      if (automatic) delete this.player._doorCredentialIndex;
    }
    if (toggled && wasLocked && building.unlocked) this.audio.cue('unlock');
    if (toggled && this.world.raidMap) this.audio.doorToggle(building.doorOpen, this._soundOffset(building));
    if (!toggled) {
      this.items.setPickupMsg('Clear the doorway first', { error: true, duration: 1.6 });
      return false;
    }
    return true;
  }

  _nearbyDriveCar() {
    if (!this.player?.alive || this._panelOpen() || this._pendingVault
      || this.inventoryUI.pendingHeal || this.inventoryUI.pendingChest) return null;
    return this.world.driveCars?.find(prop => prop.obstacle && prop.health > 0
      && Math.hypot(prop.x - this.player.x, prop.z - this.player.z) <= 5) ?? null;
  }

  _vehicleTrunkPoint(car) {
    const offset = car.obstacle.halfH + 0.35;
    return { x: car.x + Math.sin(car.angle) * offset, z: car.z + Math.cos(car.angle) * offset };
  }

  _isVehicleTrunkInRange(car, player) {
    if (!player?.alive || this.drivenCar || car.locked || car.exploded || Math.abs(car.speed) > 0.5) return false;
    const point = this._vehicleTrunkPoint(car);
    const dx = player.x - car.x;
    const dz = entityFeetZ(player) - car.z;
    return dx * Math.sin(car.angle) + dz * Math.cos(car.angle) >= car.obstacle.halfH - 0.4
      && Math.hypot(player.x - point.x, entityFeetZ(player) - point.z) <= 2.7;
  }

  _getVehicleTrunkCar(hoverOnly = false) {
    if (this._panelOpen() || this._pendingVault || this.inventoryUI.pendingHeal) return null;
    return this.world.driveCars?.find(car => {
      if (!this._isVehicleTrunkInRange(car, this.player)) return false;
      if (!hoverOnly) return true;
      const point = this._vehicleTrunkPoint(car);
      const screen = this._worldToScreen(point.x, point.z);
      return Math.hypot(screen.x - this.mouse.sx, screen.y - this.mouse.sy) <= 23;
    }) ?? null;
  }

  _tryOpenVehicleTrunk(hoverOnly = false) {
    const car = this._getVehicleTrunkCar(hoverOnly);
    if (!car) return false;
    if (!car.trunk) {
      car.trunk = { vehicle: car, opened: false, slots: Array(4).fill(null), ...this._vehicleTrunkPoint(car) };
      for (let i = 0; i < (car.pickup ? 3 : 2); i++) {
        const loot = rollChestLootSlot(this.world.nightRaid);
        if (loot && !isCarKeyItem(loot)) car.trunk.slots[i] = resolveBlueprint(loot, this.world.shopBlueprints) ?? loot;
      }
      if (!car.trunk.slots.some(Boolean)) car.trunk.slots[0] = { kind: 'material', key: 'cash', amount: 8 };
    }
    Object.assign(car.trunk, this._vehicleTrunkPoint(car));
    this.inventoryUI.openChest(car.trunk);
    return true;
  }

  _carRequiresKeys(car) {
    return car?.locked && this._findCarKeySlot() < 0;
  }

  _findCarKeySlot() {
    return this.player.itemSlots.findIndex((item, index) =>
      isCarKeyItem(item) && this.player.isItemSlotUnlocked(index));
  }

  _toggleDriveCar(allowUnlock = true) {
    if (this._isSpawnRevealActive() || this._panelOpen()) return false;
    const car = this.drivenCar;
    if (car) {
      const shape = this.player.getMoveCollider();
      const sin = Math.sin(car.angle);
      const cos = Math.cos(car.angle);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const side = dx * (car.obstacle.halfW + 2.5);
        const along = dz * (car.obstacle.halfH + 2.5);
        const x = car.x + side * cos + along * sin;
        const z = car.z - side * sin + along * cos - (shape.zOff ?? 0);
        if (this.world.checkCollisionShape(x, z, shape)) continue;
        this.player.x = x;
        this.player.z = z;
        car.braking = false;
        car.reversing = false;
        car.driverExited = true;
        this.drivenCar = null;
        this._clearKeyboardInput();
        this.player.vehicleObstacle = null;
        this.audio.carEngine();
        return true;
      }
      this.items.setPickupMsg('No room to exit here.', { error: true });
      return true;
    }
    const nearby = this._nearbyDriveCar();
    if (!nearby) return false;
    if (nearby.locked) {
      if (!allowUnlock) return false;
      const index = this._findCarKeySlot();
      if (index < 0) {
        this.items.setPickupMsg('Car Keys required.', { error: true });
        return true;
      }
      const key = this.player.itemSlots[index];
      this.player.itemSlots[index] = key.amount > 1 ? { ...key, amount: key.amount - 1 } : null;
      nearby.locked = false;
      this.audio.cue('unlock');
      this.items.setPickupMsg(nearby.pickup ? 'Pickup unlocked.' : 'Car unlocked.');
      return true;
    }
    this._lowerBinoculars();
    this.heldThrowable = null;
    this.player.cancelReload(performance.now() / 1000);
    this.mouseDown = false;
    this.drivenCar = nearby;
    nearby.driverExited = false;
    this._clearKeyboardInput();
    this.player.vehicleObstacle = nearby.obstacle;
    this.player.x = nearby.x;
    this.player.z = nearby.z;
    return true;
  }

  _updateDriving(dt, time, acceptInput = true) {
    const car = this.drivenCar;
    const { moveX, moveZ } = acceptInput ? this._getMoveInput() : { moveX: 0, moveZ: 0 };
    const brakePedal = acceptInput && !this.mobile && this.keys.Space;
    const throttle = !acceptInput || brakePedal ? 0
      : this.mobile ? (this.driveBrakeHeld ? -1 : Number(this.driveGasHeld ?? false)) : -moveZ;
    const maxForwardSpeed = 26;
    const blocked = throttle > 0 && Math.abs(car.speed) < 0.01 && this._zombiesBlockCar(car);
    const engineOn = car.fuel > 0 && car.health > 0;
    const targetSpeed = engineOn && !blocked ? throttle * (throttle < 0 ? 8 : maxForwardSpeed) : 0;
    const braking = brakePedal ? Math.abs(car.speed) > 0 : car.speed * throttle < 0;
    car.braking = car.health > 0 && braking;
    car.reversing = engineOn && throttle < 0 && car.speed <= 0;
    const acceleration = car.pickup ? 15 : 17;
    const rate = braking ? 55 : throttle && engineOn ? acceleration : 9;
    const desiredSpeed = braking ? 0 : targetSpeed;
    car.speed += Math.max(-rate * dt, Math.min(rate * dt, desiredSpeed - car.speed));
    this.audio.carEngine(engineOn ? Math.min(1, Math.abs(car.speed) / maxForwardSpeed * 0.72
      + (braking ? 0 : Math.abs(throttle) * 0.28)) : null, braking ? 0 : Math.abs(throttle));
    if (Math.abs(car.speed) < 0.01) {
      car.speed = 0;
      return;
    }

    const turn = this.mobile
      ? (Math.hypot(moveX, moveZ) > MOBILE_STICK_DEADZONE
        ? this._angleDelta(car.angle, Math.atan2(-moveX, -moveZ) + (car.speed < 0 ? Math.PI : 0))
        : 0)
      : -Math.max(-1, Math.min(1, moveX)) * Math.sign(car.speed);
    const steering = 2.8 * Math.min(1, Math.abs(car.speed) / 8) * (1 - 0.45 * Math.abs(car.speed) / maxForwardSpeed);
    const distance = this._moveCar(car, dt, time, Math.max(-steering * dt, Math.min(steering * dt, turn)));
    car.fuel = Math.max(0, car.fuel - distance * 0.028);
    this.player.x = car.x;
    this.player.z = car.z;
    this.player.angle = car.angle + Math.PI;
  }

  _moveCar(car, dt, time, angleChange = 0) {
    const travel = car.speed * dt;
    const steps = Math.max(1, Math.ceil(Math.abs(travel) / 0.3));
    const obstacle = car.obstacle;
    const stepAngle = angleChange / steps;
    this.world.removeDynamicObstacle(obstacle);
    let distance = 0;
    let scraped = false;
    for (let step = 0; step < steps; step++) {
      let angle = car.angle + stepAngle;
      const dx = -Math.sin(angle) * car.speed * dt / steps;
      const dz = -Math.cos(angle) * car.speed * dt / steps;
      let x = car.x + dx;
      let z = car.z + dz;
      const shape = { kind: 'aabb', halfW: obstacle.halfW, halfH: obstacle.halfH, angle, zOff: 0 };
      if (this.world.checkCollisionShape(x, z, shape)) {
        const slide = this._findCarWallSlide(car, dx, dz, shape);
        const impactSpeed = Math.abs(car.speed) * (slide ? slide.lostFraction : 1);
        if (!scraped && impactSpeed > 4) {
          this._damageCar(car, Math.round((impactSpeed - 4) * 1.8));
          if (car === this.drivenCar) this._startExplosionShake(car, time, Math.min(4, (impactSpeed - 4) * 0.2));
          scraped = true;
        }
        if (!slide || car.health <= 0) {
          car.speed = 0;
          break;
        }
        ({ x, z, angle } = slide);
        car.speed *= 1 - slide.lostFraction * 0.35;
      }
      distance += Math.hypot(x - car.x, z - car.z);
      const frame = driveCarFrame(car.driveSheet, angle);
      Object.assign(obstacle, { x, z, angle });
      Object.assign(car, { x, z, angle, driveFrame: frame, image: frame.image, stackHalfDepth: frame.depth * TILE / 32 });
      this._checkCarImpacts(car, time);
    }
    this.world.addDynamicObstacle(obstacle);
    return distance;
  }

  _findCarWallSlide(car, dx, dz, shape) {
    const axes = Math.abs(dx) >= Math.abs(dz) ? [[dx, 0], [0, dz]] : [[0, dz], [dx, 0]];
    if (shape.angle !== car.angle
      && !this.world.checkCollisionShape(car.x + dx, car.z + dz, { ...shape, angle: car.angle })) {
      return { x: car.x + dx, z: car.z + dz, angle: car.angle, lostFraction: 0 };
    }
    for (const angle of [shape.angle, car.angle]) {
      const testShape = { ...shape, angle };
      for (const [slideX, slideZ] of axes) {
        if (Math.abs(slideX + slideZ) < 0.001) continue;
        const x = car.x + slideX;
        const z = car.z + slideZ;
        if (!this.world.checkCollisionShape(x, z, testShape)) {
          return { x, z, angle, lostFraction: Math.hypot(dx - slideX, dz - slideZ) / Math.hypot(dx, dz) };
        }
      }
    }
    return null;
  }

  _zombiesBlockCar(car) {
    const { halfW, halfH } = car.obstacle;
    const sin = Math.sin(car.angle);
    const cos = Math.cos(car.angle);
    let blockers = 0;
    for (const enemy of this.robots) {
      if (!enemy.alive || enemy.emerging || !isZombieType(enemy.type)) continue;
      const dx = enemy.x - car.x;
      const dz = npcCollisionZ(enemy) - car.z;
      const ahead = -(dx * sin + dz * cos);
      if (ahead < halfH - 0.5 || ahead > halfH + 2.25) continue;
      if (Math.abs(dx * cos - dz * sin) > halfW + 1.25) continue;
      if (++blockers === 3) return true;
    }
    return false;
  }

  _damageCar(car, damage) {
    if (car.health <= 0 || damage <= 0) return false;
    car.health = Math.max(0, car.health - damage);
    const time = performance.now() / 1000;
    if (time >= (car.nextHitSound ?? 0)) {
      const impact = Math.min(damage / 36, 1);
      this.audio.cue('carHit', this._soundOffset(car, car.z), 0.22 + 0.95 * impact ** 2);
      car.nextHitSound = time + 0.09;
    }
    if (car.health === 0) {
      car.blastCountdown = 5;
      car.braking = false;
      car.reversing = false;
      if (this.drivenCar === car) this.audio.carEngine();
    }
    return true;
  }

  _updateCarDamage(dt, time) {
    for (const car of this.world.driveCars ?? []) {
      if (car !== this.drivenCar && car.speed && !car.exploded) {
        this._moveCar(car, dt, time);
        car.speed = Math.sign(car.speed) * Math.max(0, Math.abs(car.speed) - 4.5 * dt);
      }
      if (car.health >= car.maxHealth * 0.25 || car.exploded) continue;
      const hood = { x: car.x - Math.sin(car.angle) * car.obstacle.halfH * 0.7,
        z: car.z - Math.cos(car.angle) * car.obstacle.halfH * 0.7 };
      if (time >= (car.nextSmoke ?? 0)) {
        const hoodHeightPx = 6;
        this.particles.push(...createRobotSmoke(hood.x, hood.z, 0.4, hoodHeightPx));
        if (!car.health) this.particles.push(...createRobotFire(hood.x, hood.z, 0.45, hoodHeightPx));
        car.nextSmoke = time + (car.health ? 0.24 : 0.08);
      }
      if (car.health) continue;
      car.blastCountdown -= dt;
      if (car.blastCountdown > 0) continue;
      car.exploded = true;
      car.explodedAt = time;
      car.speed = 0;
      if (car.trunk) {
        const point = this._vehicleTrunkPoint(car);
        for (const item of car.trunk.slots) {
          if (item) this.groundDrops.dropAt(point.x, point.z, item, null, { preserve: true });
        }
        car.trunk.slots.fill(null);
      }
      const wreckFrame = driveCarFrame(car.wreckSheet, car.angle);
      if (wreckFrame) {
        car.driveFrame = wreckFrame;
        car.image = wreckFrame.image;
        car.stackHalfDepth = wreckFrame.depth * TILE / 32;
      }
      const radius = TILE * 3;
      const blocked = (x, z, nx, nz, ignoreObstacle = car.obstacle) => this.world.segmentBlocked(
        x, z, nx, nz, 0.1, false, null, { solidTrace: true, ignoreObstacle },
      );
      this._startExplosionShake(car, time);
      this.audio.explosion(this._soundOffset(car, car.z));
      for (let i = 0; i < 6; i++) this.particles.push(...createExplosion(car.x, car.z));
      this.particles.push(...createRobotSmoke(car.x, car.z, 1.8));
      this._damagePlayerFromThrowable(car, radius, 150, time, blocked);
      for (const npc of [...this.robots]) {
        const z = npcCollisionZ(npc);
        if (npc.alive && Math.hypot(npc.x - car.x, z - car.z) < radius && !blocked(car.x, car.z, npc.x, z)) {
          this._damageRobot(npc, 150, car.x, car.z);
        }
      }
    }
  }

  _checkCarImpacts(car, time) {
    const speed = Math.abs(car.speed);
    if (speed < 4) return;
    const { halfW: halfWidth, halfH: halfLength } = car.obstacle;
    const sin = Math.sin(car.angle);
    const cos = Math.cos(car.angle);
    for (const enemy of [...this.robots]) {
      if (!enemy.alive || enemy.emerging || time < (car.impactCooldowns.get(enemy) ?? 0)) continue;
      const dx = enemy.x - car.x;
      const dz = npcCollisionZ(enemy) - car.z;
      const across = Math.abs(dx * cos - dz * sin);
      const along = -(dx * sin + dz * cos) * Math.sign(car.speed);
      const radius = Math.min(0.65, enemy.radius);
      if (across > halfWidth + radius || Math.abs(along) > halfLength + radius) continue;
      const direct = along > 0 && across <= halfWidth * 0.65;
      const damage = direct && speed >= 19 ? enemy.health : Math.round(speed * (direct ? 2.8 : 1.15));
      car.impactCooldowns.set(enemy, time + 0.8);
      this._damageRobot(enemy, damage, car.x, car.z);
    }
  }

  serviceCar(index) {
    const player = this.player;
    const item = player.itemSlots[index];
    if (item?.kind !== 'material' || !['fuel', 'car_repair_kit'].includes(item.key)
      || !player.isItemSlotUnlocked(index)) return false;
    const car = this.drivenCar?.health > 0 ? this.drivenCar : this.world.driveCars?.find(
      prop => prop.health > 0 && Math.hypot(prop.x - player.x, prop.z - player.z) <= 5,
    );
    const repair = item.key === 'car_repair_kit';
    const stat = repair ? 'health' : 'fuel';
    const max = repair ? car?.maxHealth : 100;
    if (!car || car[stat] >= max) {
      const message = !car ? 'Move closer to a working car.' : repair ? 'Car is at full health.' : 'Fuel tank is full.';
      this.items.setPickupMsg(message, { error: true });
      return false;
    }
    car[stat] = Math.min(max, car[stat] + (repair ? max * 0.4 : 45));
    player.itemSlots[index] = item.amount > 1 ? { ...item, amount: item.amount - 1 } : null;
    this.audio.cue(repair ? 'repair' : 'containerOpen');
    this.items.setPickupMsg(repair ? 'Car repaired.' : 'Car refueled.');
    return true;
  }

  _tryInteract() {
    if (this._isSpawnRevealActive()) return false;
    if (this.mobile && this._tryOpenVehicleTrunk()) return true;
    if (this._toggleDriveCar()) return true;
    if (this._callHatch()) return true;
    if (this.mobile) {
      const window = this._getInteractWindow();
      if (window && this._tryVaultWindow(window)) return true;
    }
    if (this._tryToggleNearbyDoor()) return true;
    if (this._tryOpenNearbyChest()) return true;
    if (this._tryOpenNearbyCorpse()) return true;
    if (this._tryPickupGroundDrop()) return true;
    return false;
  }

  _getNearbyChest() {
    if (!this.chests?.chests?.length) return null;
    const chest = this.chests.getNearby(this.player);
    if (!chest || !this.chests.isInInteractRange(this.player, chest)) return null;
    return chest;
  }

  _tryOpenNearbyChest() {
    if (!this.running || this._panelOpen()) return false;
    const chest = this._getNearbyChest();
    if (!chest) return false;
    this.inventoryUI.openChest(chest);
    return true;
  }

  _tryOpenNearbyCorpse() {
    if (!this.running || this._panelOpen()) return false;
    const corpse = this._getNearbyCorpse();
    if (!corpse || !this.corpses.isInInteractRange(this.player, corpse)) return false;
    this.inventoryUI.openChest(corpse);
    return true;
  }

  _getChestUnderCursor() {
    const chest = this._getHoveredChest();
    if (!chest) return null;
    if (!this.chests.isInInteractRange(this.player, chest)) return null;
    return chest;
  }

  _getHoveredChest() {
    if (!this.chests?.chests?.length) return null;
    const halfW = Math.round(CHEST_OPAQUE_HALF_W);
    const halfH = Math.round(CHEST_OPAQUE_HALF_H);
    let best = null;
    let bestD = Infinity;
    for (const chest of this.chests.chests) {
      const s = this._chestScreenPos(chest);
      const dx = this.mouse.sx - s.x;
      const dy = this.mouse.sy - s.y;
      if (Math.abs(dx) > halfW + 6 || Math.abs(dy) > halfH + 8) continue;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = chest;
      }
    }
    return best;
  }

  _getInteractHighlight(time) {
    if (!this.running || this._panelOpen() || !this.player) return null;
    const door = this._getInteractDoor();
    const nearbyChest = this._getNearbyChest();
    const hoveredChest = this._getHoveredChest();
    const nearbyCorpse = this._getNearbyCorpse();
    const hoveredCorpse = this._getHoveredCorpse();
    const canDoor = !!door;
    const canChestMobile = this.mobile && nearbyChest && !door;
    const canChestDesktop = !this.mobile && hoveredChest
      && this.chests.isInInteractRange(this.player, hoveredChest);
    const canChest = canChestMobile || canChestDesktop;
    const canCorpseMobile = this.mobile && nearbyCorpse && !door && !canChest;
    const canCorpseDesktop = !this.mobile && hoveredCorpse
      && this.corpses.isInInteractRange(this.player, hoveredCorpse);
    const canCorpse = (canCorpseMobile || canCorpseDesktop) && !canChest;

    if (canDoor) {
      return {
        kind: 'door',
        box: getDoorScreenHitBox(door, (wx, wz) => this._worldToScreen(wx, wz)),
      };
    }
    if (canChest) {
      const chest = canChestDesktop ? hoveredChest : nearbyChest;
      const s = this._chestScreenPos(chest);
      return {
        kind: 'chest',
        box: {
          x: s.x,
          y: s.y,
          halfW: Math.round(CHEST_OPAQUE_HALF_W) + 4,
          halfH: Math.round(CHEST_OPAQUE_HALF_H) + 6,
        },
      };
    }
    if (canCorpse) {
      const corpse = canCorpseDesktop ? hoveredCorpse : nearbyCorpse;
      const s = this._corpseScreenPos(corpse);
      return {
        kind: 'corpse',
        box: { x: s.x, y: s.y, halfW: 16, halfH: 14 },
      };
    }
    const hoveredDrop = this._getHoveredGroundDrop();
    const nearbyDrop = this._getNearbyGroundDrop();
    const canDropMobile = this.mobile && nearbyDrop && !door && !canChest && !canCorpse;
    const canDropDesktop = !this.mobile && hoveredDrop
      && this.groundDrops.isInPickupRange(this.player, hoveredDrop);
    const canPickupDrop = (canDropMobile || canDropDesktop) && !canChest && !canCorpse;
    if (canPickupDrop) {
      const drop = canDropDesktop ? hoveredDrop : nearbyDrop;
      const s = this._worldToScreen(drop.x, drop.z);
      return {
        kind: 'drop',
        box: { x: s.x, y: s.y - 4, halfW: 12, halfH: 10 },
      };
    }
    return null;
  }

  _drawInteractPulse(ctx, box, time) {
    const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 5.5));
    const pad = 2 + pulse * 2;
    const x0 = box.x - box.halfW - pad;
    const y0 = box.y - box.halfH - pad;
    const w = Math.round((box.halfW + pad) * 2);
    const h = Math.round((box.halfH + pad) * 2);
    ctx.save();
    ctx.strokeStyle = `rgba(255, 200, 90, ${0.35 + pulse * 0.45})`;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x0, y0, w, h);
    ctx.strokeStyle = `rgba(255, 220, 120, ${0.2 + pulse * 0.25})`;
    ctx.lineWidth = 1;
    ctx.strokeRect(x0 - 2, y0 - 2, w + 4, h + 4);
    ctx.restore();
  }

  _tryStartReload(time, ammoType) {
    if (this._usingBinoculars() || this.player.isMeleeActive() || this._pendingVault || this.inventoryUI.pendingHeal?.player === this.player) return;
    const result = this.player.startReload(time, ammoType);
    if (!result) return;
    if (result.error) {
      this.audio.cue('error');
      this.items.setPickupMsg(result.error, { error: true });
      return;
    }
    if (result.cancelled) return;
    this.audio.reload();
    if (result.casingReload) {
      const cfg = WEAPONS[this.player.weaponKey];
      this._emitCasings(cfg.casingCount || cfg.magSize || 6, cfg.casingColor || 'yellow');
    }
  }

  _emitCasings(count, color) {
    if (count > 0) this.audio.casingEject();
    const angle = this.player.angle;
    const flip = Math.sin(angle) < 0;
    const aim = gunAimTransform(angle);
    const hold = GUN_HOLD_OFFSET + gunPivotHoldOffset(aim.angle);
    const gunX = this.player.x + Math.sin(angle) * hold;
    const gunZ = this.player.z + Math.cos(angle) * hold;
    const footPx = spriteFeetOffset(CHAR_NATIVE_PX, SPRITE_PLAYER);
    const bounce = getPlayerBounceY(this.player);
    const playerS = this._worldToScreen(this.player.x, this.player.z);
    const gunS = this._worldToScreen(gunX, gunZ);
    const footY = playerS.y + bounce + footPx;
    const gunY = gunS.y + bounce;
    const groundDrop = footY - gunY;
    this.particles.push(
      ...createBulletCasing(gunX, gunZ, angle, flip, color, count, groundDrop),
    );
  }

  _updateMidCooldownCasings(time) {
    if (this.player.isMeleeActive() || this.player.weaponSlot !== 'gun' || !this.player.weaponKey) return;
    const cfg = WEAPONS[this.player.weaponKey];
    if (cfg?.casingMode !== 'mid_cooldown') return;
    if (this.player.weaponKey !== this.player.casingCooldownWeaponKey) return;
    if (this.player.casingMidEmitted) return;
    if (!this.player.hasFireCooldown()) return;
    const t = this.player.getFireCooldownT(time);
    if (t > 0.5) return;
    this.player.casingMidEmitted = true;
    this._emitCasings(1, cfg.casingColor || 'yellow');
  }

  _addMuzzleFlash(actor, angle, time) {
    this._muzzleFlashes.push({
      originX: actor.x,
      originZ: npcCollisionZ(actor),
      x: actor.x + Math.sin(angle) * 2.5,
      z: actor.z + Math.cos(angle) * 2.5,
      angle,
      until: time + 0.07,
    });
  }

  _fireGun(time) {
    const w = this.player.shoot(time);
    if (!this._reducedMotion.matches) {
      const kick = ((w.pellets ?? 1) > 1 ? 2.4 : 1.3) / PPU;
      this._cameraMotion.recoilX = -Math.sin(this.player.angle) * kick;
      this._cameraMotion.recoilZ = -Math.cos(this.player.angle) * kick;
    }
    this._syncCamPixels();
    this._addMuzzleFlash(this.player, this.player.angle, time);
    for (const robot of this.robots) hearPlayerNoise(robot, this.player, 48, time);
    const shot = { ...w, damage: w.damage * this.player.getDamageMult(time) };
    const pellets = w.pellets || 1;
    for (let i = 0; i < pellets; i++) {
      this.bullets.spawn(this.player.x, this.player.z, this.player.angle, shot, true, this.world);
    }
    const recoil = this.player.applyShootRecoil();
    const targets = collectCollisionTargets({ player: this.player, robots: this.robots, exclude: this.player });
    const moveShape = this.player.getMoveCollider(PPU);
    const rk = moveWithEntityCollision(
      this.world,
      this.player.x,
      this.player.z,
      recoil.x,
      recoil.z,
      moveShape,
      moveShape,
      targets,
      this.player,
    );
    this.player.x = rk.x;
    this.player.z = rk.z;
    const cfg = WEAPONS[this.player.weaponKey];
    if (cfg?.casingMode === 'per_shot') {
      this._emitCasings(1, cfg.casingColor || 'yellow');
    }
    if (w.sound === 'm870') this.audio.m870();
    else if (w.sound === 'm24') this.audio.m24();
    else if (w.sound === 'glock') this.audio.glock();
    else if (w.sound === 'uzi') this.audio.uzi();
    else if (w.sound === 'revolver') this.audio.revolver();
    else if (w.sound === 'famas') this.audio.famas();
    else if (w.sound === 'fal') this.audio.fal();
    else this.audio.m16();
    this.player.wearActiveHand(280 / (cfg?.durabilityShots ?? 650));
  }

  _spillLockedInventory() {
    if (this.inventoryUI?.drag?.moved) return;
    const player = this.player;
    for (const item of player.drainLockedInventory()) {
      this.groundDrops.dropAt(player.x, player.z, item, player, { preserve: true });
    }
  }

  _updateMeleeStrike(time) {
    if (!this.player.isMeleeStrikeFrame(time)) return;
    const melee = this.player.getActiveMelee();
    if (!melee) return;
    this.player.melee.hitApplied = true;
    this.audio.melee();
    const chargeMultiplier = this.player.isUnarmed() ? 1 : 0.1 + 1.4 * this.player.melee.swingCharge;
    const dmg = melee.damage * chargeMultiplier * this.player.getDamageMult(time);
    const range = melee.range + this.player.radius;
    const halfArc = melee.arc / 2;
    const aim = this.player.angle;
    let hitAny = false;
    const x = this.player.x;
    const z = entityFeetZ(this.player);
    for (const offset of [-halfArc * 0.7, 0, halfArc * 0.7]) {
      const angle = aim + offset;
      const car = this._carOnStrike(x, z, x + Math.sin(angle) * range, z + Math.cos(angle) * range);
      if (car) {
        hitAny = this._damageCar(car, dmg);
        break;
      }
    }

    for (const robot of [...this.robots]) {
      if (!robot.alive) continue;
      const dx = robot.x - this.player.x;
      const dz = robot.z - this.player.z;
      const dist = Math.hypot(dx, dz);
      if (dist > range + robot.radius) continue;
      if (this.world.segmentBlocked(this.player.x, entityFeetZ(this.player),
        robot.x, npcCollisionZ(robot), 0.16, false)) {
        continue;
      }
      let diff = Math.atan2(dx, dz) - aim;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) > halfArc) continue;
      if (this._damageRobot(robot, dmg, this.player.x, this.player.z)) {
        hitAny = true;
      }
    }
    if (this.player.isMeleeActive()) {
      const z = entityFeetZ(this.player);
      for (const wire of this.placedTools) {
        if (wire.done || wire.key !== 'barbed_wire') continue;
        const dx = wire.x - this.player.x;
        const dz = wire.z - z;
        if (Math.hypot(dx, dz) > range) continue;
        const angle = Math.atan2(dx, dz) - aim;
        if (Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) > halfArc) continue;
        if (this.world.segmentBlocked(this.player.x, z, wire.x, wire.z, 0.16, false, null, { solidTrace: true })) continue;
        wire.health -= dmg;
        wire.done = wire.health <= 0;
        if (!hitAny) this.audio.cue('trapHit', this._soundOffset(wire, wire.z));
        hitAny = true;
      }
      if (hitAny) this.player.wearActiveHand(3);
    }
  }

  _carOnStrike(x, z, nx, nz) {
    let first = null;
    let earliest = 1;
    for (const car of this.world.driveCars ?? []) {
      const hits = (t) => this.world.segmentBlocked(x, z, x + (nx - x) * t, z + (nz - z) * t,
        0.15, false, null, { solidTrace: true, onlyObstacle: car.obstacle });
      if (!hits(earliest)) continue;
      let low = 0;
      let high = earliest;
      for (let i = 0; i < 7; i++) {
        const mid = (low + high) / 2;
        if (hits(mid)) high = mid;
        else low = mid;
      }
      first = car;
      earliest = high;
    }
    const blocked = first && this.world.segmentBlocked(x, z, x + (nx - x) * earliest, z + (nz - z) * earliest,
      0.15, false, null, { solidTrace: true, ignoreObstacle: first.obstacle });
    return blocked ? null : first;
  }

  _onBulletHit(bullet, dt = 1/60, time = performance.now() / 1000) {
    const car = this._carOnStrike(bullet.x, bullet.z, bullet.x + bullet.vx * dt, bullet.z + bullet.vz * dt);
    if (car) {
      bullet.active = false;
      if (this._damageCar(car, bullet.damage)) {
        this.particles.push(...createRobotHitSparks(bullet.x, bullet.z, bullet.x - bullet.vx * dt,
          bullet.z - bullet.vz * dt, bullet.damage));
      }
      return;
    }
    const gasBottleHitRadius = 1.6;
    for (const tool of this.placedTools ?? []) {
      if (tool.done || tool.key !== 'gas_bottle') continue;
      if (segmentDistance(tool.x, tool.z, bullet.x, bullet.z,
        bullet.x + bullet.vx * dt, bullet.z + bullet.vz * dt) > gasBottleHitRadius) continue;
      if (this.world.segmentBlocked(bullet.x, bullet.z, tool.x, tool.z, 0.06, false, null,
        { solidTrace: true, ignoreObstacle: tool.obstacle })) continue;
      bullet.active = false;
      this._explodeGasBottle(tool, time);
      return;
    }
    const origin = bullet.playerShotOrigin
      ?? (bullet.enemyOwner?.type === 'raider' ? bullet.raiderShotOrigin : null);
    const blocked = (target) => origin && this.world.segmentBlocked(
      origin.x, origin.z, target.x, target === this.player ? entityFeetZ(target) : npcCollisionZ(target), 0.06, false, null, { feetTrace: true });
    if (bullet.fromPlayer || bullet.enemyOwner) {
      for (const robot of this.robots) {
        if (!robot.alive || bullet.pierced === robot) continue;
        if (!bullet.fromPlayer && (robot === bullet.enemyOwner
          || (bullet.enemyOwner.type !== 'raider' && robot.type !== 'raider'))) continue;
        const dx = bullet.x - robot.x;
        const hitZ = bullet.playerShotOrigin ? robot.z + (robot.getHitCollider()?.zOff ?? 0) : robot.z;
        const dz = bullet.z - hitZ;
        if (dx * dx + dz * dz < (robot.radius + 0.5) ** 2) {
          if (blocked(robot)) continue;
          const fromX = bullet.x - bullet.vx * 0.02;
          const fromZ = bullet.z - bullet.vz * 0.02;
          const effect = bullet.ammoEffect;
          const firstPierce = effect === 'rifle_ap' && !bullet.pierced;
          if (effect === 'pistol_hollowtip') robot.ammoSlowUntil = time + 2;
          if (effect === 'shotgun_dragonbreath') {
            const burn = robot.burn?.ticks ? robot.burn : { nextTick: time + 0.5, nextFlame: time };
            robot.burn = { ...burn, ticks: 4, until: time + 2, x: fromX, z: fromZ, playerCredit: bullet.fromPlayer };
          }
          const multiplier = effect === 'pistol_hollowtip' || firstPierce ? 1.25 : 1;
          const raiderVsZombie = bullet.enemyOwner?.type === 'raider' && isZombieType(robot.type);
          const damage = bullet.damage * multiplier * (raiderVsZombie ? 1.35 : 1);
          this._damageRobot(robot, damage, fromX, fromZ, bullet, bullet.fromPlayer);
          if (firstPierce) {
            bullet.pierced = robot;
            bullet.active = true;
          }
          if (effect === 'sniper_explosive') {
            this._explodeGasBottle({ x: robot.x, z: npcCollisionZ(robot), radius: TILE, damage: 45 }, time);
          }
          return;
        }
      }
      if (bullet.fromPlayer) return;
    }

    if (!this.player?.alive) return;
      const dx = bullet.x - this.player.x;
      const dz = bullet.z - this.player.z;
    const hitR = this.player.radius + 0.45;
    if (dx * dx + dz * dz >= hitR * hitR) return;
    if (blocked(this.player)) return;
    if (this.player.takeDamage(bullet.damage, time, { perBullet: true })) {
          this.audio.playerHurt(this._soundOffset(this.player));
          this._damageFlashUntil = time + 0.24;
      this.particles.push(...createBloodSplatter(
        this.player.x,
        this.player.z,
        bullet.x - bullet.vx * 0.02,
        bullet.z - bullet.vz * 0.02,
        bullet.damage * 0.55,
      ));
    }
    bullet.active = false;
  }

  _getCursorSprite() {
    if (!this.player) return 'cursor_melee';
    if (this.player.weaponSlot === 'melee' && (this.player.meleeKey || this.player.isMeleeActive())) {
      return 'cursor_melee';
    }
    if (this.player.weaponSlot === 'gun' && this.player.weaponKey) {
      if (this.player.weaponKey === 'm870') return 'cursor_shotgun';
      return 'cursor';
    }
    if (this.player.isUnarmed()) return 'cursor_melee';
    return 'cursor_melee';
  }

  _particleDrawSize(p, halfPlayerPx, lifeFade) {
    const base = p.size ?? 0.2;
    switch (p.kind) {
      case 'dust':
        return base * halfPlayerPx * 0.5 * lifeFade;
      case 'spew':
      case 'fx':
        return base * halfPlayerPx * 0.55 * lifeFade;
      case 'casing':
      case 'blood':
        return base * halfPlayerPx * lifeFade;
      case 'spark':
        return Math.max(2, base * halfPlayerPx * 0.58 * lifeFade);
      case 'scrape':
        return Math.max(3, base * halfPlayerPx * 0.9 * lifeFade);
      case 'smoke':
        return Math.max(3, base * halfPlayerPx * 0.82 * lifeFade);
      case 'fire':
        return Math.max(2, base * halfPlayerPx * 0.72 * lifeFade);
      default:
        return Math.min(base * 2.2, halfPlayerPx * 0.35) * lifeFade;
    }
  }

  _particleAirY(p) {
    let y = 0;
    if (p.useScreenFall) y = p.fall ?? 0;
    else if (p.liftVel !== undefined || p.lift) y = -(p.lift || 0) * PPU;
    return y + (p.screenRise ?? 0);
  }

  _drawFxParticleSprite(ctx, p, sx, sy, alpha, sz) {
    const sprite = p.sprite || getParticleFxSprite(p.kind);
    const scale = Math.max(1, sz / PARTICLE_FX_NATIVE_PX);
    const angle = p.kind === 'spark' ? Math.atan2(p.vx, p.vz) : 0;
    ctx.globalAlpha = alpha;
    this.sprites.draw(ctx, sprite, sx, sy, scale, angle, false, 'center', 0, getParticleFxAnim(p));
    ctx.globalAlpha = 1;
  }

  _drawBulletTrail(ctx, b) {
    const speed = Math.hypot(b.vx, b.vz);
    if (speed < 8) return;
    const trailWorld = Math.min(1.15, speed * 0.011);
    const nx = b.vx / speed;
    const nz = b.vz / speed;
    const spriteZ = b.z - (b.spriteLift ?? 0);
    const tail = this._worldToScreen(b.x - nx * trailWorld, spriteZ - nz * trailWorld);
    const head = this._worldToScreen(b.x, spriteZ);
    const dx = Math.round(head.x - tail.x);
    const dy = Math.round(head.y - tail.y);
    const len = Math.hypot(dx, dy);
    if (len < 3) return;

    const cache = this._bulletTrails ??= new Map();
    const key = `${b.fromPlayer ? 1 : 0}:${dx}:${dy}`;
    let bitmap = cache.get(key);
    const left = Math.min(0, -dx) - 2;
    const top = Math.min(0, -dy) - 2;
    if (bitmap) {
      ctx.drawImage(bitmap, head.x + left, head.y + top);
      return;
    }
    bitmap = document.createElement('canvas');
    bitmap.width = Math.abs(dx) + 5;
    bitmap.height = Math.abs(dy) + 5;
    const trail = bitmap.getContext('2d');
    const steps = Math.max(10, Math.floor(len / 1.4));
    const bright = b.fromPlayer;
    const warm = bright ? ['#6a4a10', '#a87818', '#d8a828', '#ffe878', '#fff8c8'] : ['#5a2010', '#883018', '#c05828', '#f08848', '#ffc898'];

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = Math.round(dx * (t - 1)) - left;
      const py = Math.round(dy * (t - 1)) - top;
      const alpha = 0.12 + t * t * 0.88;
      const palette = warm[Math.min(warm.length - 1, Math.floor(t * warm.length))];
      const sz = t > 0.92 ? 2 : 1;
      trail.globalAlpha = alpha;
      trail.fillStyle = palette;
      trail.fillRect(px, py, sz, sz);
      if (t > 0.2 && t < 0.92 && i % 2 === 0) {
        const bx = Math.round(dx * (t - 1 - 1 / len)) - left;
        const by = Math.round(dy * (t - 1 - 1 / len)) - top;
        trail.globalAlpha = alpha * 0.45;
        trail.fillRect(bx, by, 1, 1);
      }
    }
    cache.set(key, bitmap);
    ctx.drawImage(bitmap, head.x + left, head.y + top);
  }

  _isShotFlashFrame(drawTime, weaponDraw) {
    if (this.player.isMeleeActive() || this.player.isUnarmed() || drawTime >= this.player.shotFlashUntil) return false;
    const cfg = WEAPONS[this.player.weaponKey];
    return !!(cfg?.shotSprite && weaponDraw.sheet === cfg.shotSprite);
  }

  _getGunScreenPose(drawTime) {
    const playerGs = this._entityToScreen(this.player.x, this.player.z);
    const playerBounce = getPlayerBounceY(this.player, drawTime);
    const idleBreath = (this._weaponBreathY ?? 0);
    const weaponDraw = this.player.getWeaponDraw(drawTime);
    const weaponAnim = weaponDraw.frame != null
      ? { frame: weaponDraw.frame }
      : weaponDraw.elapsed != null
        ? { elapsed: weaponDraw.elapsed }
        : null;
    const reloadPose = getReloadPoseBlend(this.player, drawTime);

    if (this.player.isMeleeActive() || this.player.isUnarmed()) {
      const isHand = this.player.isUnarmed();
      let punchExtend = 0;
      let punchLift = 0;
      let punchTilt = 0;
      if (isHand && this.player.isMeleeSwinging(drawTime)) {
        const t = this.player.getMeleeSwingT(drawTime);
        if (t < 0.18) {
          punchExtend = -0.25 * t / 0.18;
          punchLift = -2 * t / 0.18;
          punchTilt = -0.36 * t / 0.18;
        } else if (t < 0.34) {
          const snap = 1 - (1 - (t - 0.18) / 0.16) ** 3;
          punchExtend = -0.25 + 1.15 * snap;
          punchLift = -2 + 3 * snap;
          punchTilt = -0.36 + 0.91 * snap;
        } else {
          const recovery = ((1 - t) / 0.66) ** 2;
          punchExtend = 0.9 * recovery;
          punchLift = recovery;
          punchTilt = 0.55 * recovery;
        }
      }
      const relaxed = isHand && !this.player.isSprinting && !this.player.isMeleeSwinging(drawTime)
        && drawTime >= this._handRestAt;
      const swingPose = isHand ? null : this.player.getMeleeSwingPose(drawTime);
      const drop = swingPose?.drop ?? punchLift;
      const bladeTilt = swingPose?.tilt ?? punchTilt;
      const meleePose = isHand
        ? getHandHoldPose(this.player, punchExtend)
        : getMeleeHoldPose(this.player, swingPose.reach);
      const meleeOffX = ((meleePose.worldX - this.player.x) * PPU);
      const meleeOffY = ((meleePose.worldZ - this.player.z) * PPU);
      const bodyBounce = (getPlayerBounceY(this.player));
      const handBounce = isHand && this.player.isMoving ? -bodyBounce : bodyBounce;
      return {
        isMelee: true,
        isShotFlash: false,
        sx: playerGs.x + (relaxed ? Math.hypot(meleeOffX, meleeOffY) * (meleePose.flipX ? -1 : 1) : meleeOffX),
        sy: playerGs.y + (relaxed ? idleBreath : meleeOffY + drop + handBounce + idleBreath),
        aimAngle: relaxed ? 0 : meleePose.angle,
        aimFlip: meleePose.flipX,
        pivot: 'shoulder',
        tilt: bladeTilt,
        weaponDraw: relaxed ? { sheet: 'hand_rest' } : weaponDraw,
        weaponAnim,
      };
    }

    const gunAim = gunAimTransform(this.player.angle, this.player._flipX ?? false);
    const holdDist = GUN_HOLD_OFFSET + gunPivotHoldOffset(gunAim.angle);
    const holdOffX = (Math.sin(this.player.angle) * holdDist * PPU * 1.12);
    const holdOffY = (Math.cos(this.player.angle) * holdDist * PPU);
    const normalSx = playerGs.x + holdOffX;
    const normalSy = playerGs.y + holdOffY;
    let sx;
    let sy;
    let aimAngle;
    let aimFlip;
    if (reloadPose) {
      const b = reloadPose.blend;
      const normalY = normalSy + playerBounce + idleBreath;
      const centerY = playerGs.y + playerBounce + idleBreath;
      const holdX = getReloadHoldScreenX(playerGs.x, reloadPose.flipX);
      sx = normalSx + ((holdX - normalSx) * b);
      sy = normalY + ((centerY - normalY) * b);
      aimAngle = reloadPose.angle;
      aimFlip = reloadPose.flipX;
    } else {
      sx = normalSx;
      sy = normalSy + playerBounce + idleBreath;
      aimAngle = gunAim.angle - this.player.gunKick;
      aimFlip = gunAim.flipX;
    }

    return {
      isMelee: false,
      isShotFlash: this._isShotFlashFrame(drawTime, weaponDraw),
      sx,
      sy,
      aimAngle,
      aimFlip,
      pivot: 'shoulder',
      tilt: 0,
      weaponDraw,
      weaponAnim,
    };
  }

  _drawWeaponSprite(ctx, pose, clipBounds = null) {
    if (clipBounds) {
      ctx.save();
      ctx.beginPath();
      if (clipBounds.clipXOnly) {
        const leftS = this._worldToScreen(clipBounds.minX, 0);
        const rightS = this._worldToScreen(clipBounds.maxX, 0);
        const left = Math.min(leftS.x, rightS.x);
        const right = Math.max(leftS.x, rightS.x);
        ctx.rect(left, 0, right - left, INTERNAL_H);
      } else {
        const tl = this._worldToScreen(clipBounds.minX, clipBounds.minZ);
        const br = this._worldToScreen(clipBounds.maxX, clipBounds.maxZ);
        const left = Math.min(tl.x, br.x);
        const right = Math.max(tl.x, br.x);
        const top = Math.min(tl.y, br.y) - 10;
        const bottom = Math.max(tl.y, br.y) + 2;
        ctx.rect(left, top, right - left, bottom - top);
      }
      ctx.clip();
    }
    this.sprites.draw(
      ctx,
      pose.weaponDraw.sheet,
      pose.sx,
      pose.sy,
      SPRITE_GUN,
      pose.aimAngle,
      pose.aimFlip,
      pose.pivot,
      pose.tilt,
      pose.weaponAnim,
      true,
    );
    if (clipBounds) ctx.restore();
  }


  _drawParticle(ctx, p) {
    const s = this._worldToScreen(p.x, p.z);
    const groundY = p.groundDrop ?? 0;
    const airY = this._particleAirY(p);
    const halfPlayerPx = CHAR_NATIVE_PX * SPRITE_PLAYER * PARTICLE_SIZE_UNIT;
    const lifeFade = 0.55 + Math.min(1, p.life * 1.4) * 0.45;
    const sz = Math.round(this._particleDrawSize(p, halfPlayerPx, lifeFade));
    const splatW = Math.round(p.splatW ? p.splatW * halfPlayerPx : sz * 1.5);
    const splatH = Math.round(p.splatH ? p.splatH * halfPlayerPx : sz * 0.4);
    let alpha = Math.min(1, p.life * 2.2);
    if (p.kind === 'blood') alpha = Math.min(1, alpha * 0.85);
    if (p.kind === 'smoke') alpha = Math.min(0.72, 0.25 + alpha * 0.55);
    if (p.kind === 'fire') alpha = Math.min(0.95, alpha * 1.1);
    if (p.kind === 'spark') alpha = Math.min(1, alpha * 1.35);
    if (p.kind === 'scrape') alpha = Math.min(1, alpha * 1.05);
    ctx.fillStyle = p.color;
    ctx.globalAlpha = alpha;

    if (p.kind === 'casing') {
      const sprite = p.casingSprite || 'casing';
      ctx.globalAlpha = alpha;
      this.sprites.draw(
        ctx,
        sprite,
        s.x,
        s.y + airY,
        SPRITE_CASING,
        p.spin || 0,
        false,
        p.grounded ? 'handle' : 'center',
      );
      ctx.globalAlpha = 1;
    } else if (p.kind === 'blood' && p.grounded && p.splatW) {
      ctx.fillRect(s.x - splatW, s.y + groundY - splatH * 0.5, splatW * 2, splatH);
    } else if (p.kind === 'blood') {
      ctx.fillRect(s.x - sz / 2, s.y - sz / 2 + airY, sz, sz * 0.85);
    } else if (p.kind === 'spark' || p.kind === 'smoke' || p.kind === 'fire') {
      this._drawFxParticleSprite(ctx, p, s.x, s.y + airY, alpha, sz);
    } else if (p.kind === 'scrape' && p.grounded && p.splatW) {
      ctx.fillRect(s.x - splatW, s.y + groundY - splatH * 0.5, splatW * 2, splatH);
    } else if (p.kind === 'scrape') {
      ctx.fillRect(s.x - sz / 2, s.y - sz * 0.35 + airY, sz, Math.max(2, sz * 0.55));
    } else if (p.kind === 'dust' || p.kind === 'spew' || p.kind === 'fx') {
      ctx.fillRect(s.x - sz / 2, s.y - sz * 0.35 + airY, sz, sz * 0.55);
    } else {
      ctx.fillRect(s.x - sz / 2, s.y - sz / 2 + airY, sz, sz);
    }
    ctx.globalAlpha = 1;
  }

  _drawContactShadows(ctx, shadows, camera, tilePx, gridOrigin, overlapBakedShadows) {
    const pixelScale = tilePx / 16;
    const layer = this._characterShadowLayer ??= document.createElement('canvas');
    const step = Math.max(1, tilePx >> 4);
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const { x, feetY, rx, ry } of shadows) {
      const width = Math.max(3 * step, rx) + step;
      const height = Math.max(2 * step, ry) + step;
      left = Math.min(left, x - width);
      top = Math.min(top, feetY - height);
      right = Math.max(right, x + width);
      bottom = Math.max(bottom, feetY + height);
    }
    if (right <= 0 || bottom <= 0 || left >= INTERNAL_W || top >= INTERNAL_H) return;
    const align = (value, origin) => origin + Math.floor((value - origin) / pixelScale) * pixelScale;
    const x = align(Math.max(0, left), camera.x);
    const y = align(Math.max(0, top), camera.y);
    const scale = this.renderScale;
    const width = Math.ceil((Math.min(INTERNAL_W, right) - x) * scale);
    const height = Math.ceil((Math.min(INTERNAL_H, bottom) - y) * scale);
    if (layer.width < width) layer.width = Math.ceil(width / 64) * 64;
    if (layer.height < height) layer.height = Math.ceil(height / 64) * 64;
    const mask = layer.getContext('2d');
    mask.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
    mask.clearRect(x, y, width / scale, height / scale);
    mask.imageSmoothingEnabled = false;
    mask.globalCompositeOperation = 'source-over';
    for (const shadow of shadows) {
      drawPixelEllipseShadow(mask, shadow.x, shadow.feetY, shadow.rx, shadow.ry, tilePx, gridOrigin, true);
    }
    mask.globalCompositeOperation = 'destination-out';
    const bounds = {
      minX: (x - camera.x) / PPU,
      maxX: (x + width / scale - camera.x) / PPU,
      minZ: (y - camera.y) / PPU,
      maxZ: (y + height / scale - camera.y) / PPU,
    };
    if (overlapBakedShadows) {
      this.world.eraseBakedShadowOverlap?.(mask, bounds, (wx, wz) => ({
        x: camera.x + wx * PPU, y: camera.y + wz * PPU,
      }), pixelScale);
    }
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.drawImage(layer, 0, 0, width, height, x, y, width / scale, height / scale);
    ctx.restore();
  }


  _draw(now = performance.now()) {
    if (!this.running || !this.player) return;
    if (this.paused) {
      this._hideGameCursor();
      return;
    }

    this._npcDrawMs = 0;
    this._npcDrawCount = 0;
    let ctx = this.ctx;
    const nightFactor = this.dayNight.getNightFactor();
    const night = nightFactor > 0.01;
    const drawContactShadows = (this._shadowSetting ??= document.getElementById('raid-shadows-enabled'))?.checked ?? true;
    const drawShadows = !night && drawContactShadows;
    const drawTime = now / 1000;
    this._syncCamPixels();
    ctx.resetTransform();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(this.renderScale, 0, 0, this.renderScale, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = night ? '#000' : '#2a3a32';
    ctx.fillRect(0, 0, INTERNAL_W, INTERNAL_H);

    const cam = this._camera();
    const camT = this._camTranslate();
    const view = this.getViewBoundsWorld();
    const viewHalfW = (view.maxX - view.minX) * 0.5;
    const viewHalfH = (view.maxZ - view.minZ) * 0.5;
    const tilePx = TILE * PPU;
    const viewMinX = view.minX;
    const viewMaxX = view.maxX;
    const viewMinZ = view.minZ;
    const viewMaxZ = view.maxZ;
    const spritePad = VIEW_SPRITE_PAD;
    const insideBuilding = this.buildings?.insideBuilding;
    const inView = (x, z, pad = spritePad) => pointInViewBounds(view, x, z, pad);
    const visibleBuildings = this.buildings?.collectInView(viewMinX, viewMaxX, viewMinZ, viewMaxZ) ?? [];
    const worldToScreen = (wx, wz) => this._worldToScreen(wx, wz);

    const point = night ? this._entityToScreen(this.player.x, this.player.z) : null;
    const lamp = point && {
      x: point.x,
      y: point.y - 7,
      haloY: point.y,
      haloRadius: Math.ceil(CHAR_NATIVE_PX * SPRITE_PLAYER * 1.08),
      angle: this.player.angle,
      radius: Math.round(Math.min(INTERNAL_W, INTERNAL_H) * 0.58),
    };
    this.world.drawGroundLayer(
      ctx, camT.x, camT.y, viewHalfW, viewHalfH, PPU, this.sprites, cam.x, cam.z, !drawShadows,
    );

    for (const building of visibleBuildings) {
      drawBuildingFloors(ctx, building, worldToScreen, tilePx, this.sprites);
    }
    this._drawRainSplashes(ctx, drawTime, worldToScreen);

    for (const hatch of this.hatches ?? []) {
      if (!inView(hatch.x, hatch.z, EXTRACT_RADIUS)) continue;
      const point = worldToScreen(hatch.x, hatch.z);
      this.sprites.drawPropSprite(ctx, hatch.state === 'open' ? 'hatch_open' : 'hatch_closed',
        point.x, point.y, 2 * tilePx, { anchor: 'center' });
    }

    const playerSortZ = this._playerSortZ();
    const playerX = this.player.x;
    const playerZ = this.player.z;
    const floorPixel = TILE / BUILDING_ART_PX;
    const dynamicShadows = DYNAMIC_SHADOWS && drawShadows;
    let lightView, lightKey, shadowMask, drawShadowMask;
    if (dynamicShadows) {
      lightView = {
        minX: Math.floor(viewMinX / TILE) * TILE,
        maxX: Math.ceil(viewMaxX / TILE) * TILE,
        minZ: Math.floor(viewMinZ / TILE) * TILE,
        maxZ: Math.ceil(viewMaxZ / TILE) * TILE,
      };
      const map = this.world.raidMap ? this.world : null;
      const colliderZ = playerZ + this.player.getMoveCollider(PPU).zOff;
      // Authored casters only change when a door toggles. Reuse the exact inputs while idle.
      const inputKey = map
        ? [map.mapLightRevision, dynamicShadows, playerX, colliderZ, lightView.minX, lightView.maxX, lightView.minZ, lightView.maxZ].join(',')
        : null;
      let lighting = this._authoredLighting;
      if (!inputKey || lighting?.world !== map || lighting.inputKey !== inputKey) {
        const occluders = [];
        {
          const walls = map ? [{ obstacles: map.mapWallObstacles,
            doorEdgeObstacles: map.mapDoors.filter((door) => door.collision && !door.doorOpen).map((door) => door.obstacle),
          }] : visibleBuildings;
          const decor = map ? [{ decor: map.mapDecorCasters }] : visibleBuildings;
          const foliage = map ? map.mapTreeCasters : this._cachedYsortFoliage;
          occluders.push(...collectWallOccluders(walls, lightView),
            ...collectPropOccluders(decor, foliage, lightView, playerX, playerZ));
        }
        const lightOrigin = occluders.length ? resolveWallLightOrigin(
          playerX, colliderZ,
          playerX, colliderZ, occluders,
        ) : null;
        const lightKey = lightOrigin ? JSON.stringify([lightOrigin, lightView, occluders, dynamicShadows]) : null;
        lighting = { world: map, inputKey, occluders, lightOrigin, lightKey };
        this._authoredLighting = inputKey ? lighting : null;
      }
      const { occluders, lightOrigin } = lighting;
      lightKey = lighting.lightKey;
      if (lightKey !== this._wallLightKey || this._wallLightWorld !== this.world) {
        this._wallLightWorld = this.world;
        this._wallLightKey = lightKey;
        this._shadowCasters = new Map(occluders.filter((box) => box.source).map((box) => [box.source, box]));
        this._wallLightWithoutCaster = new Map();
        this._visibilityPolygon = lightOrigin
          ? computeWallVisibility(lightOrigin.x, lightOrigin.z, lightView, occluders, dynamicShadows ? this._wallLightWithoutCaster : null)
          : null;
        this._wallShadowKey = null;
      }
      this._wallLight = dynamicShadows ? this._visibilityPolygon : null;
      if (this._wallLight && this._wallShadowKey !== lightKey) {
        this._wallShadowCanvas ??= document.createElement('canvas');
        rasterizeWallShadow(this._wallShadowCanvas, this._wallLight, lightView, floorPixel);
        this._wallShadowKey = lightKey;
      }
      shadowMask = this._wallLight ? this._wallShadowCanvas : null;
      const shadowOrigin = worldToScreen(lightView.minX, lightView.minZ);
      drawShadowMask = (context, mask = shadowMask, lift = 0) => {
        context.save();
        context.imageSmoothingEnabled = false;
        context.globalAlpha = 0.25;
        context.drawImage(mask, shadowOrigin.x, shadowOrigin.y - lift,
          mask.width * floorPixel * PPU, mask.height * floorPixel * PPU);
        context.restore();
      };
      if (shadowMask) {
        ctx.save();
        drawShadowMask(ctx);
        ctx.restore();
      }
    } else {
      this._wallLight = null;
    }
    for (const item of this.thrownItems ?? []) {
      if ((item.key === 'molotov' && item.flight <= 0) || !pointInWallLight(this._wallLight, item.x, item.z)) continue;
      const point = worldToScreen(item.x, item.z);
      this.sprites.drawGroundItem(ctx, `small_${item.key}`, point.x, point.y, 18, -item.lift, null,
        item.flight > 0 ? item.age / 0.55 * Math.PI * 4 : 0);
    }
    const bakedShade = (x, z) => drawShadows && BAKED_SHADOWS && this.world.isInBakedShadow?.(x, z);
    const lit = (x, z) => pointInWallLight(this._wallLight, x, z);
    const lightPath = this._wallLight && makeWallLightPath(this._wallLight, worldToScreen);
    const drawList = this._drawListScratch;
    drawList.length = 0;
    const shadowBounds = (x, z, size) => {
      const p = worldToScreen(x, z);
      return { minX: p.x - size, minY: p.y - size, maxX: p.x + size, maxY: p.y + size };
    };
    const shadowGridOrigin = worldToScreen(0, 0);
    const characterShadows = [];
    const addCharacterShadow = (point, nativeSize, spriteScale, rx = CHARACTER_SHADOW_RX, ry = CHARACTER_SHADOW_RY) => {
      if (!drawContactShadows) return;
      const feetY = point.y + spriteFeetOffset(nativeSize, spriteScale);
      characterShadows.push({ x: point.x, feetY, rx, ry });
    };
    const roofDraws = [];
    const lightCover = [];
    const fires = [];
    if (lamp) {
      for (const item of this.thrownItems ?? []) {
        if (item.key === 'molotov' && item.flight <= 0 && !item.done && inView(item.x, item.z, TILE * 3)) {
          fires.push({ x: item.x, z: item.z, radius: TILE * PPU * 2.4, strength: 0.84 });
        }
      }
      for (const actor of [this.player, ...this.robots]) {
        if (!actor.alive || !(actor.burn?.until > drawTime) || !inView(actor.x, actor.z, TILE * 2)) continue;
        fires.push({ x: actor.x, z: npcCollisionZ(actor), radius: 34, strength: 0.72, lift: 8 });
      }
      for (const wreck of this.world.driveCars ?? []) {
        if (wreck.health !== 0 || wreck.exploded || !inView(wreck.x, wreck.z, TILE * 3)) continue;
        const front = wreck.obstacle.halfH * 0.7;
        fires.push({
          x: wreck.x - Math.sin(wreck.angle) * front,
          z: wreck.z - Math.cos(wreck.angle) * front,
          radius: 32, strength: 0.76, lift: 6,
        });
      }
      const car = this.drivenCar;
      if (car?.braking || car?.reversing) {
        const scale = tilePx / 16;
        const rear = 14 * scale / PPU;
        const angle = car.driveFrame.heading;
        fires.push({
          x: car.x + Math.sin(angle) * rear,
          z: car.z + Math.cos(angle) * rear,
          radius: 9 * scale,
          lift: 3 * scale,
          strength: 0.85,
          tint: car.braking ? '255, 24, 24' : '235, 239, 255',
        });
      }
    }
    const hasLocalLights = fires.length || this._muzzleFlashes.some(flash => flash.until > drawTime);
    const edgeGrassDraws = [];

    const roofTime = now;
    const room = this.world.indoorRoomAt?.(playerX, entityFeetZ(this.player));
    const roofOnly = this.world.roofOnlyAt?.(playerX, entityFeetZ(this.player));
    if (this._roofFade?.world !== this.world) {
      this._roofFade = { world: this.world, hidden: new Map(), time: roofTime, shade: 0 };
      if (room !== undefined) this._roofFade.hidden.set(room, 1);
      if (roofOnly !== undefined) this._roofFade.hidden.set(roofOnly, 1);
    }
    const roof = this._roofFade;
    const roofStep = Math.min(50, roofTime - roof.time) / 260;
    if (room !== undefined && !roof.hidden.has(room)) roof.hidden.set(room, 0);
    if (roofOnly !== undefined && !roof.hidden.has(roofOnly)) roof.hidden.set(roofOnly, 0);
    for (const [id, amount] of roof.hidden) {
      const active = id === room || id === roofOnly;
      const next = active ? Math.min(1, amount + roofStep) : Math.max(0, amount - roofStep);
      if (next === 0 && !active) roof.hidden.delete(id);
      else roof.hidden.set(id, next);
    }
    roof.shade = room === undefined ? Math.max(0, roof.shade - roofStep) : Math.min(1, roof.shade + roofStep);
    roof.time = roofTime;
    const alignTileEdge = value => Math.round(value * this.renderScale) / this.renderScale;
    const gridPoint = (x, z) => {
      const point = worldToScreen(x, z);
      return { x: alignTileEdge(point.x), y: alignTileEdge(point.y) };
    };
    if (room !== undefined) roof.protectedRoom = room;
    const protectedRoom = roof.protectedRoom;
    const shadeRoomAt = (x, z) => {
      const cell = z * this.world.raidMap.width + x;
      if (!this.world.indoorShadeCells.has(cell)) return undefined;
      return this.world.roofRoomAt((x + 0.5) * TILE, (z + 0.5) * TILE);
    };
    const roomPath = roof.shade > 0 ? new Path2D() : null;
    if (roomPath) {
      const minX = Math.max(0, Math.floor(viewMinX / TILE));
      const maxX = Math.min(this.world.raidMap.width, Math.ceil(viewMaxX / TILE));
      const minZ = Math.max(0, Math.floor(viewMinZ / TILE));
      const maxZ = Math.min(this.world.raidMap.height, Math.ceil(viewMaxZ / TILE));
      const indoor = (x, z) => shadeRoomAt(x, z) === protectedRoom;
      for (let z = minZ; z < maxZ; z++) {
        for (let x = minX; x < maxX;) {
          if (!indoor(x, z)) { x++; continue; }
          const start = x++;
          while (x < maxX && indoor(x, z)) x++;
          const a = gridPoint(start * TILE, z * TILE);
          const b = gridPoint(x * TILE, (z + 1) * TILE);
          roomPath.rect(a.x, a.y, b.x - a.x, b.y - a.y);
        }
      }
    }
    const visibleProps = this.world.mapPropsInView?.(view, TILE * 4) ?? [];
    const shadeSpriteAcrossRoom = (x, bottomZ, draw) => {
      if (!roomPath || shadeRoomAt(Math.floor(x / TILE), Math.floor(bottomZ / TILE)) === protectedRoom) return;
      ctx.save();
      ctx.clip(roomPath);
      ctx.globalAlpha *= roof.shade;
      ctx.bakedSpriteShade = 'room';
      draw();
      ctx.bakedSpriteShade = false;
      ctx.restore();
    };
    const brightParticles = [];
    const carGrassMasks = [];
    const drawCarEntries = [];
    for (const car of this.world.driveCars ?? []) {
      if (!inView(car.x, car.z, TILE * 3)) continue;
      const point = worldToScreen(car.x, car.z);
      const scale = tilePx / 16;
      if (drawContactShadows) {
        const shadow = car.driveFrame.shadow;
        ctx.save();
        ctx.globalAlpha = 0.3;
        ctx.drawImage(shadow, point.x - car.image.width * scale / 2,
          point.y - car.stackHalfDepth * PPU, shadow.width * scale, shadow.height * scale);
        ctx.restore();
      }
      const left = point.x - car.image.width * scale / 2;
      const lift = car.exploded ? driveCarBlastLift(drawTime - car.explodedAt) : 0;
      const top = point.y + car.stackHalfDepth * PPU - car.image.height * scale - lift;
      carGrassMasks.push({ image: car.image, left, top, width: car.image.width * scale, height: car.image.height * scale });
      const heading = car.driveFrame.heading;
      const sin = Math.sin(heading);
      const cos = Math.cos(heading);
      const carShade = bakedShade(car.x, car.z);
      const bitmap = car.image;
      drawCarEntries.push(() => {
        const halfWidth = bitmap.width * scale / (2 * PPU);
        const edgeA = driveCarSortZ(car, car.x - halfWidth);
        const edgeB = driveCarSortZ(car, car.x + halfWidth);
        const minDepth = Math.min(edgeA, edgeB);
        const maxDepth = Math.max(edgeA, edgeB);
        const needsSlices = minDepth !== maxDepth && (carGrassMasks.length > 1
          || drawList.some(entry => entry.z >= minDepth && entry.z <= maxDepth));
        const sliceWidth = needsSlices ? 1 : bitmap.width;
        // Each visible column sorts at its own ground depth on diagonals.
        for (let column = 0; column < car.image.width; column += sliceWidth) {
          const worldX = car.x + (column + sliceWidth / 2 - car.image.width / 2) * scale / PPU;
          const entry = { z: driveCarSortZ(car, worldX), sortBias: SORT_ENTITY, bakedShade: carShade,
            car, firstColumn: column, lastColumn: column + sliceWidth };
          entry.draw = () => {
            const first = entry.firstColumn;
            const width = entry.lastColumn - first;
            const x0 = left + first * scale;
            const x1 = x0 + width * scale;
            ctx.drawImage(bitmap, first, 0, width, bitmap.height, x0, top, width * scale, bitmap.height * scale);
            if (!night || (!car.braking && !car.reversing)) return;
            for (const side of [-5, 5]) {
              const x = point.x + (sin * 14 + cos * side) * scale;
              const y = point.y + (cos * 14 - sin * side - 3) * scale;
              const start = Math.max(x0, x - scale);
              const end = Math.min(x1, x + scale);
              if (start >= end) continue;
              ctx.fillStyle = car.braking ? '#ff2929' : '#cbd6ff';
              ctx.fillRect(start, y - scale, end - start, 2 * scale);
              ctx.fillStyle = car.braking ? '#ff9990' : '#fffdf0';
              const highlight = Math.max(start, x);
              if (highlight < end) ctx.fillRect(highlight, y - scale, end - highlight, scale);
            }
          };
          drawList.push(entry);
        }
      });
    }
    const drawBehindCars = (x, y, width, height, draw) => {
      const masks = carGrassMasks.filter(mask =>
        x < mask.left + mask.width && x + width > mask.left
        && y < mask.top + mask.height && y + height > mask.top);
      if (!masks.length) {
        draw(ctx);
        return;
      }
      const scale = this.renderScale;
      const w = Math.ceil(width * scale);
      const h = Math.ceil(height * scale);
      const layer = this._carFoliageLayer ??= document.createElement('canvas');
      if (layer.width < w) layer.width = w;
      if (layer.height < h) layer.height = h;
      const target = layer.getContext('2d');
      target.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
      target.clearRect(x, y, w / scale, h / scale);
      target.imageSmoothingEnabled = false;
      target.bakedSpriteShade = ctx.bakedSpriteShade;
      draw(target);
      target.bakedSpriteShade = false;
      target.globalCompositeOperation = 'destination-out';
      for (const mask of masks) target.drawImage(mask.image, mask.left, mask.top, mask.width, mask.height);
      target.globalCompositeOperation = 'source-over';
      ctx.drawImage(layer, 0, 0, w, h, x, y, w / scale, h / scale);
    };
    for (const prop of visibleProps) {
      if (prop.driveSheet) continue;
      if (!inView(prop.x, prop.z, TILE * (prop.tree ? 4 : 2))) continue;
      const p = worldToScreen(prop.x, prop.z);
      const nativeScale = tilePx / 16;
      const scale = prop.wall ? tilePx / Math.max(prop.image.width, prop.image.height) : nativeScale;
      const width = prop.layout ? prop.layout.width * nativeScale : prop.image.width * scale;
      const height = prop.layout ? prop.layout.height * nativeScale : prop.image.height * scale;
      const left = prop.layout ? p.x - tilePx / 2 + prop.layout.x * nativeScale : p.x - width / 2;
      const top = prop.layout ? p.y - tilePx / 2 + prop.layout.y * nativeScale : p.y + tilePx / 2 - height;
      if (isRoofAsset(prop.asset)) {
        const opacity = 1 - Math.max(roof.hidden.get(prop.room) ?? 0, ...prop.roofOnly.map(marker => roof.hidden.get(marker) ?? 0));
        if (opacity > 0) {
          const { x, y } = prop.roofCell;
          const a = gridPoint(x * TILE, y * TILE);
          const b = gridPoint((x + 1) * TILE, (y + 1) * TILE);
          if (hasLocalLights) lightCover.push({ left: a.x, top: a.y, width: b.x - a.x, height: b.y - a.y });
          roofDraws.push(() => {
            ctx.globalAlpha = opacity;
            ctx.drawImage(prop.image, a.x, a.y, b.x - a.x, b.y - a.y);
          });
        }
        continue;
      }
      if (hasLocalLights && (prop.wall || (prop.doorOpen === false && prop.closedArt))) {
        lightCover.push({ left, top, width, height });
      }
      if (isMapOverlay(prop.asset)) {
        const x = p.x - prop.image.width / 2 * nativeScale;
        const y = top;
        const draw = () => drawBehindCars(x, y, width, height, target => target.drawImage(prop.image, x, y, width, height));
        if (isEdgeGrass(prop.asset)) edgeGrassDraws.push({ image: prop.image, x, y, width, height });
        else drawList.push({ z: prop.z + TILE / 2, sortBias: SORT_WALL_FRONT + 0.05 + prop.plane * 0.01, draw });
        continue;
      }
      const doorMat = /\/doors\/mat_/i.test(prop.asset);
      const lowFoliage = /\/fol+iage_(?:bush|grass_tall)[^/]*\.png$/i.test(prop.asset);
      const z = prop.ySort === false ? -Infinity : prop.z + (prop.stackHalfDepth ?? TILE / 2);
      drawList.push({
        z,
        sortBias: (doorMat ? SORT_ENTITY - 1 : SORT_WALL_FRONT) + prop.plane * 0.01,
        receivesShadow: !prop.wall,
        shadowSource: prop,
        bakedShade: !prop.wall && bakedShade(prop.x, prop.z + TILE / 2),
        shadowLift: !prop.wall && (prop.obstacle || /fol+iage/i.test(prop.asset)) ? Math.round(height / 2) : 0,
        shadowSplit: top + height / 2,
        shadowBounds: { minX: left, minY: top, maxX: left + width, maxY: top + height },
        draw: () => {
          const image = this.sprites.getBakedShadeBitmap(ctx, prop.image);
          if (prop.wall) {
            const x = alignTileEdge(left), y = alignTileEdge(top);
            ctx.drawImage(image, x, y, alignTileEdge(left + width) - x, alignTileEdge(top + height) - y);
          } else {
            const fade = this._treeFadeAlpha.get(prop)?.alpha ?? 1;
            const previousAlpha = ctx.globalAlpha;
            if (fade < 1) ctx.globalAlpha *= fade;
            const drawImage = (bitmap) => {
              const draw = target => target.drawImage(bitmap, left, top, width, height);
              if (lowFoliage) drawBehindCars(left, top, width, height, draw);
              else draw(ctx);
            };
            drawImage(image);
            if (prop.ySort) {
              const bottomZ = prop.z + (top + height - p.y) / PPU;
              shadeSpriteAcrossRoom(prop.x, bottomZ, () => {
                drawImage(this.sprites.getBakedShadeBitmap(ctx, prop.image));
              });
            }
            if (fade < 1) ctx.globalAlpha = previousAlpha;
          }
          if (prop.corner) {
            const edge = prop.corner;
            const x = left + edge.x * nativeScale;
            const edgeX = alignTileEdge(x), edgeY = alignTileEdge(top);
            ctx.drawImage(edge.image, edgeX, edgeY,
              alignTileEdge(x + edge.width * nativeScale) - edgeX,
              alignTileEdge(top + edge.height * nativeScale) - edgeY);
          }
        },
      });
    }
    for (const building of visibleBuildings) {
      this.buildings?._ensureBuildingDecorSprites(building, this.sprites);
      for (const piece of building.decor ?? []) {
        if (!inView(piece.x, piece.z, TILE * 2)) continue;
        this.sprites.ensureSprite(piece.sprite);
        drawList.push({
          z: piece.sortZ,
          sortBias: piece.sortBias ?? SORT_ENTITY,
          receivesShadow: true,
          shadowSource: piece,
          shadowBounds: shadowMask ? shadowBounds(piece.x, piece.z, tilePx * 2) : null,
          draw: () => drawDecorPiece(ctx, this.sprites, piece, tilePx, worldToScreen),
        });
      }
    }
    const ysortFoliage = this._cachedYsortFoliage;
    for (const f of ysortFoliage) {
      if (!inView(f.x, f.z, spritePad)) continue;
      const sortZ = f.sortZ ?? (f.z + (f.sortZBias ?? 0));
      drawList.push({
        z: sortZ,
        sortBias: SORT_WALL_BACK,
        receivesShadow: true,
        shadowSource: f,
        shadowBounds: shadowMask ? shadowBounds(f.x, f.z, tilePx * (f.drawSize ?? 1) + 2) : null,
        draw: () => {
          const s = this._worldToScreen(f.x, f.z);
          const size = tilePx * (f.drawSize ?? 1);
          const tint = f.tintKey ? unpackTintGradient(f.tintKey) : null;
          const fadeAlpha = this._treeFadeAlpha.get(f)?.alpha ?? 1;
          const prevAlpha = ctx.globalAlpha;
          if (fadeAlpha < 1) ctx.globalAlpha = prevAlpha * fadeAlpha;
          this.sprites.ensureSprite(f.sprite);
          if (isTreeFoliage(f.kind)) {
            this.sprites.drawPropSprite(ctx, f.sprite, s.x, s.y, size, {
              anchor: 'bottom-center',
            });
          } else {
            const drawX = s.x - size * 0.5;
            const drawY = s.y - size;
            const draw = target => this.sprites.drawTile(target, f.sprite, drawX, drawY, size, tint, f.flipX ?? false);
            if (f.kind === 'bush' || f.kind === 'bush2' || f.kind === 'grass_tall' || f.kind === 'grass_tall2') {
              drawBehindCars(drawX, drawY, size, size, draw);
            }
            else draw(ctx);
          }
          if (fadeAlpha < 1) ctx.globalAlpha = prevAlpha;
        },
      });
    }
    for (const corpse of this.corpses?.corpses ?? []) {
      if (!inView(corpse.x, corpse.z, TILE * 2) || !lit(corpse.x, this.corpses.sortZ(corpse))) continue;
      const corpseScale = CORPSE_DRAW_SCALE * (getEnemyDrawScale(corpse.type) / getEnemyDrawScale('spider'));
      const fall = Math.min(1, Math.max(0, (drawTime - corpse.spawnTime) / 0.12));
      // SpriteBank mirrors the rotation when flipX is set.
      const angle = -Math.PI / 4 * (1 - fall * fall);
      const s = this._corpseScreenPos(corpse);
      if (drawContactShadows) characterShadows.push({ x: s.x, feetY: s.y + 3, rx: corpse.type === 'scout' ? 12 : CHARACTER_SHADOW_RX, ry: corpse.type === 'scout' ? 4 : CHARACTER_SHADOW_RY });
      drawList.push({ z: -Infinity, sortBias: SORT_ENTITY, bakedShade: bakedShade(corpse.x, corpse.z), draw: () => {
        this.sprites.draw(
          ctx,
          corpse.type === 'spider' ? `zombie_dead${corpse.variant ?? 1}` : corpseSpriteName(corpse.type),
          s.x,
          s.y,
          corpseScale,
          angle,
          corpse.flipX ?? false,
          'center',
        );
      }});
    }
    for (const building of visibleBuildings) {
      const playerInside = insideBuilding === building;
      const bOriginX = building.originX;
      const bOriginZ = building.originZ;
      for (const wall of building.walls) {
        const wallWx = bOriginX + (wall.tx + 0.5) * TILE;
        const wallWz = bOriginZ + (wall.tz + 0.5) * TILE;
        if (!inView(wallWx, wallWz)) continue;
        if (wallDrawsInFront(wall, playerSortZ, playerInside, playerX, playerZ, building)) continue;
        drawList.push({
          z: wallBackDrawZ(wall, playerSortZ, playerInside, playerX, playerZ, building),
          sortBias: SORT_WALL_BACK,
          draw: () => drawBuildingWall(ctx, wall, building, worldToScreen, tilePx, this.sprites),
        });
      }
      for (const door of building.rearDoor ? [building, building.rearDoor] : [building]) {
        if (doorDrawsInFront(door, playerSortZ, playerInside, playerX, playerZ)) continue;
        const doorWx = bOriginX + ((door.doorTx ?? Math.floor(door.w / 2)) + 0.5) * TILE;
        const doorWz = bOriginZ + ((door.doorTz ?? door.h - 1) + 0.5) * TILE;
        if (inView(doorWx, doorWz)) {
          drawList.push({
            z: doorBackDrawZ(door, playerSortZ, playerInside, playerX, playerZ),
            sortBias: SORT_WALL_BACK,
            draw: () => drawBuildingDoor(ctx, door, worldToScreen, tilePx, this.sprites),
          });
        }
      }
    }
    for (const chest of this.chests.chests) {
      if (!inView(chest.x, chest.z, TILE * 2)) continue;
      const chestScreen = this._chestScreenPos(chest);
      drawList.push({ z: chest.ySort === false ? -Infinity : chest.z + 0.02, sortBias: SORT_ENTITY + (chest.plane ?? 0) * 0.01, receivesShadow: true, bakedShade: bakedShade(chest.x, chest.z),
        shadowLift: chest.spriteHeight ? Math.round(chest.spriteHeight * SPRITE_CHEST / 2) : 0,
        shadowSplit: chestScreen.y + ((chest.spriteHeight ?? 0) / 2 - CHEST_DRAW_PIVOT.ny) * SPRITE_CHEST,
        shadowBounds: shadowMask ? shadowBounds(chest.x, chest.z, tilePx * 2) : null, draw: () => {
        const s = this._chestScreenPos(chest);
        const drawChest = () => this.sprites.draw(
          ctx,
          chestSpriteName(chest.variant),
          s.x,
          s.y,
          SPRITE_CHEST,
          0,
          false,
          CHEST_DRAW_PIVOT,
        );
        drawChest();
        if (chest.ySort !== false) {
          const bottomZ = chest.z + ((chest.spriteHeight ?? 16) - CHEST_DRAW_PIVOT.ny) * SPRITE_CHEST / PPU;
          shadeSpriteAcrossRoom(chest.x, bottomZ, drawChest);
        }
        if (!chest.opened) {
          const pulse = Math.max(0, Math.sin(drawTime * 1.9 + chest.x * 0.21)) ** 5;
          if (pulse > 0.04) {
            const x = s.x + 3;
            const y = s.y - 7;
            ctx.fillStyle = `rgba(249, 231, 173, ${pulse * 0.3})`;
            ctx.fillRect(x - 2, y, 5, 1);
            ctx.fillRect(x, y - 2, 1, 5);
          }
        }
      }});
    }
    for(const tool of this.placedTools??[]){
      if(tool.done||!inView(tool.x,tool.z,TILE)||!lit(tool.x,tool.z))continue;
      const point = worldToScreen(tool.x, tool.z);
      const wire = tool.key === 'barbed_wire';
      const gas = tool.key === 'gas_bottle';
      if (drawContactShadows) {
        characterShadows.push({ x: point.x, feetY: point.y - 2, rx: wire ? 13 : gas ? 7 : 6, ry: 3 });
      }
      drawList.push({z:tool.z,sortBias:SORT_ENTITY,bakedShade:bakedShade(tool.x,tool.z),draw:()=>{
        const sprite = wire ? 'placed_barbed_wire' : tool.key === 'gas_bottle' ? 'placed_gas_bottle' : tool.key;
        const size = wire ? 28 : 22;
        drawBehindCars(point.x - size / 2, point.y - size, size, size, target =>
          this.sprites.drawGroundItem(target, sprite, point.x, point.y, size, 0, null),
        );
      }});
    }
    const dropDrawTime = performance.now() / 1000;
    for (const drop of this.groundDrops?.drops ?? []) {
      if (!inView(drop.x, drop.z, TILE * 2) || !lit(drop.x, drop.z)) continue;
      const bob = Math.sin(dropDrawTime * 2.4 + drop.bobPhase) * 1.1;
      const { x, y } = worldToScreen(drop.x, drop.z);
      if (drawContactShadows) {
        characterShadows.push({ x, feetY: y + 2, rx: 5, ry: 2 });
      }
      drawList.push({ z: drop.sortZ, sortBias: SORT_ENTITY, bakedShade: bakedShade(drop.x, drop.z), draw: () => {
        const size = GROUND_DROP_DISPLAY_PX;
        drawBehindCars(x - size / 2, y - size + bob, size, size, target =>
          this.sprites.drawGroundItem(target, drop.sprite, x, y, size, bob, GROUND_DROP_RES_PX),
        );
      }});
    }
    for (const robot of this.robots) {
      if (!robot.alive && !robot.emerging) continue;
      if (!inView(robot.x, robot.z, spritePad) || !lit(robot.x, npcCollisionZ(robot))) continue;
      if (robot.type === 'raider') {
        const z = this._feetSortZ(robot.x, robot.z, CHAR_NATIVE_PX, SPRITE_PLAYER);
        const point = this._entityToScreen(robot.x, robot.z);
        const flip = resolveFlipX(robot.angle, robot._flipX ?? false);
        addCharacterShadow(point, CHAR_NATIVE_PX, SPRITE_PLAYER);
        drawList.push({ z, sortBias: SORT_ENTITY, npc: true, bakedShade: bakedShade(robot.x, npcCollisionZ(robot)), draw: () => {
          const sheet = getPlayerSheet(robot, robot.renderMoving);
          const anim = getPlayerAnim(robot, dropDrawTime, robot.renderMoving);
          const bounce = getWalkBounceY(robot.walkPhase, robot.renderMoving, robot.isSprinting ? 2.2 : 1.3);
          const drawY = point.y + bounce;
          this.sprites.draw(ctx, sheet, point.x, drawY, SPRITE_PLAYER, 0, flip, 'center', 0, anim, true);
          const overlayBase = sheet.replace(/^raider_(idle|walk|run)[1-3]$/, 'player_$1');
          if (robot.backpackSprite) this.sprites.draw(ctx, overlayBase + '_' + robot.backpackSprite, point.x, drawY, SPRITE_PLAYER, 0, flip, 'center', 0, anim, true);
          if (robot.vestSprite) this.sprites.draw(ctx, overlayBase + '_' + robot.vestSprite, point.x, drawY, SPRITE_PLAYER, 0, flip, 'center', 0, anim, true);
          if (robot.isBandaging) {
            this.sprites.drawGroundItem(ctx, 'small_bandage', point.x + (flip ? -10 : 10),
              drawY + 8, 15, 0, null, 0, flip);
            return;
          }
          const gun = WEAPONS[robot.weaponKey];
          if (gun) {
            const aim = gunAimTransform(robot.angle, flip);
            const reach = (GUN_HOLD_OFFSET + gunPivotHoldOffset(aim.angle)) * PPU;
            const elapsed = gun.reloadTime - robot.reloadLeft;
            const blend = robot.reloadLeft > 0 ? Math.min(1, elapsed / 0.18, robot.reloadLeft / 0.18) : 0;
            const sx = point.x + Math.sin(robot.angle) * reach * 1.12 * (1 - blend) + getReloadHoldScreenX(point.x, aim.flipX) * blend - point.x * blend;
            const sy = drawY + Math.cos(robot.angle) * reach * (1 - blend);
            const shot = dropDrawTime < (robot.shotFlashUntil ?? 0);
            const sheet = shot && gun.shotSprite ? gun.shotSprite : robot.reloadLeft > 0 ? gun.sprite + '_reload' : gun.sprite;
            this.sprites.draw(ctx, sheet, sx, sy,
              1.1 * CHARACTER_SIZE_RATIO, aim.angle * (1 - blend) - Math.PI * 0.35 * blend, aim.flipX, 'shoulder',
              0, robot.reloadLeft > 0 ? { elapsed } : null, true);
          } else {
            const melee = MELEE_WEAPONS[robot.weaponKey];
            const elapsed = dropDrawTime - (robot.swingStartedAt ?? -Infinity);
            const swing = elapsed >= 0 && elapsed < 0.42 ? Math.sin(Math.PI * elapsed / 0.42) : 0;
            const pose = getMeleeHoldPose(robot, 0.14 * swing);
            const hold = this._entityToScreen(pose.worldX, pose.worldZ);
            this.sprites.draw(ctx, melee.sprite, hold.x, hold.y + bounce + 8 * swing * CHARACTER_SIZE_RATIO, 1.1 * CHARACTER_SIZE_RATIO,
              pose.angle, pose.flipX, 'shoulder', melee.swingAngle * swing, null, true);
          }
        }});
        continue;
      }
      const enemyNativePx = getEnemyNativePx(robot.type);
      const enemyDrawScale = getEnemyDrawScale(robot.type);
      const robotSortZ = this._feetSortZ(robot.x, robot.z, enemyNativePx, enemyDrawScale);
      if (!robot.emerging) {
        const scout = robot.type === 'scout';
        addCharacterShadow(this._entityToScreen(robot.x, robot.z), enemyNativePx, enemyDrawScale,
          scout ? 12 : CHARACTER_SHADOW_RX, scout ? 4 : CHARACTER_SHADOW_RY);
      }
      drawList.push({ z: robotSortZ, sortBias: SORT_ENTITY, npc: true, bakedShade: bakedShade(robot.x, npcCollisionZ(robot)), draw: () => {
        const emerge = robot.getEmergeT();
        const shake = robot.getEmergeShake();
        const s = this._entityToScreen(robot.x, robot.z);
        const bury = (1 - emerge) * 32;
        const scale = enemyDrawScale * (0.15 + emerge * 0.85);
        const chargeShake = robot.jump?.charging
          ? Math.sin(drawTime * 28) * 2.5 * (1 - (robot.jump.chargeLeft ?? 0) / 0.5)
          : 0;
        const drawX = s.x + shake.x + chargeShake;
        const shootPhase = robot.shoot?.phase ?? null;
        const isScout = robot.type === 'scout';
        const robotMoving = robot.renderMoving && !robot.emerging
          && shootPhase !== 'charging' && shootPhase !== 'firing';
        const canWalkBounce = robotMoving
          && !robot.jump?.active && !robot.jump?.charging;
        const walkBounce = getWalkBounceY(
          robot.walkPhase,
          canWalkBounce,
          isScout ? 2.2 : 1.8,
        );
        const walkBouncePx = walkBounce;
        const jumpBob = robot.jump?.active ? -(robot.bob || 0) * 16 : 0;
        const chargeBob = robot.jump?.charging ? (robot.bob || 0) * 14 : 0;
        const emergeBob = robot.emerging ? (robot.bob || 0) * 3 : 0;
        const anchorY = s.y - bury + shake.y + emergeBob + jumpBob + chargeBob;
        const drawY = anchorY + walkBouncePx;
        if (robot.emerging) {
          const hole = 1 - emerge;
          ctx.fillStyle = `rgba(18, 14, 10, ${0.55 * hole})`;
        ctx.beginPath();
          ctx.ellipse(s.x, s.y + 9, 8 + hole * 6, 3 + hole * 3, 0, 0, Math.PI * 2);
        ctx.fill();
        }
        const bodySheet = robotMoving && robot.zombieRunning ? `${robot.type}_run` : getEnemyBodySheet(robot.type, robotMoving, shootPhase);
        const bodyAnim = getEnemyBodyAnim(
          robot.type,
          robotMoving,
          shootPhase,
          drawTime,
          robot.shoot?.animStart,
        );
        ctx.globalAlpha = (0.3 + emerge * 0.7);
        this.sprites.draw(
          ctx,
          bodySheet,
          drawX,
          drawY,
          scale,
          0,
          robot._flipX ?? false,
          'center',
          0,
          bodyAnim,
          true,
        );
        if (robot.name) {
          drawPixelText(ctx, robot.name, drawX, drawY - 34, 1, 'center');
        }
        ctx.globalAlpha = 1;
      }});
    }
    const playerSheet = getPlayerSheet(this.player);
    const playerFlip = getPlayerFlipX(this.player);
    const playerBounce = (getPlayerBounceY(this.player, drawTime));
    const idleBreath = (this._weaponBreathY ?? 0);
    const playerAnim = getPlayerAnim(this.player, drawTime);
    if (!this.drivenCar) addCharacterShadow(this._entityToScreen(playerX, playerZ), CHAR_NATIVE_PX, SPRITE_PLAYER);
    if (characterShadows.length) {
      this._drawContactShadows(ctx, characterShadows, camT, tilePx, shadowGridOrigin, drawShadows && BAKED_SHADOWS);
    }
    const playerShade = bakedShade(playerX, playerZ + this.player.getMoveCollider(PPU).zOff);
    if (!this.drivenCar) drawList.push({ z: playerSortZ, sortBias: SORT_ENTITY, bakedShade: playerShade, draw: () => {
      const s = this._entityToScreen(this.player.x, this.player.z);
      this.sprites.draw(ctx, playerSheet, s.x, s.y + playerBounce, SPRITE_PLAYER, 0, playerFlip, 'center', 0, playerAnim, true);
      const [vest, backpack] = this.player.equipmentSlots;
      if (backpack) this.sprites.draw(ctx, playerSheet + (backpack.key === 'backpack_1' ? '_backpack1' : '_' + backpack.key), s.x, s.y + playerBounce, SPRITE_PLAYER, 0, playerFlip, 'center', 0, playerAnim, true);
      if (vest) this.sprites.draw(ctx, playerSheet + '_' + vest.key, s.x, s.y + playerBounce, SPRITE_PLAYER, 0, playerFlip, 'center', 0, playerAnim, true);
    }});
    const gunClip = insideBuilding ? buildingGunClipBounds(insideBuilding)
      : this.world.getGunClipBounds?.(playerX, playerSortZ, playerSortZ + Math.cos(this.player.angle) * TILE);
    const drawPlayerHand = (target) => {
      const accessItem=this.player.getHandSlotItem(this.player.activeHandSlot);
      const healing = this.inventoryUI.pendingHeal;
      const healKey = healing?.player === this.player ? healing.key : null;
      if (healKey || this.heldThrowable || isAccessItem(accessItem)) {
        const point = this._entityToScreen(this.player.x, this.player.z);
        const key = healKey ?? this.heldThrowable?.key ?? accessItem.key;
        const sprite = key === 'binoculars' ? key : `small_${key}`;
        this.sprites.drawGroundItem(target, sprite, point.x + (playerFlip ? -12 : 12),
          point.y + playerBounce + 8, 15, 0, null, 0, playerFlip);
      } else {
        this._drawWeaponSprite(target, this._getGunScreenPose(drawTime), gunClip);
      }
    };
    if (!this.drivenCar) drawList.push({ z: playerSortZ, sortBias: SORT_GUN, bakedShade: playerShade, draw: () => drawPlayerHand(ctx) });
    for (const building of visibleBuildings) {
      const playerInside = insideBuilding === building;
      const bOriginX = building.originX;
      const bOriginZ = building.originZ;
      for (const wall of building.walls) {
        const wallWx = bOriginX + (wall.tx + 0.5) * TILE;
        const wallWz = bOriginZ + (wall.tz + 0.5) * TILE;
        if (!inView(wallWx, wallWz)) continue;
        if (!wallDrawsInFront(wall, playerSortZ, playerInside, playerX, playerZ, building)) continue;
        drawList.push({
          z: wallFrontDrawZ(wall, playerSortZ, playerInside, playerX, playerZ, building),
          sortBias: SORT_WALL_FRONT,
          draw: () => drawBuildingWall(ctx, wall, building, worldToScreen, tilePx, this.sprites),
        });
      }
      for (const door of building.rearDoor ? [building, building.rearDoor] : [building]) {
        if (!doorDrawsInFront(door, playerSortZ, playerInside, playerX, playerZ)) continue;
        const doorWx = door.originX + ((door.doorTx ?? Math.floor(door.w / 2)) + 0.5) * TILE;
        const doorWz = door.originZ + ((door.doorTz ?? door.h - 1) + 0.5) * TILE;
        if (inView(doorWx, doorWz)) {
          drawList.push({
            z: doorFrontDrawZ(door, playerSortZ, playerInside, playerX, playerZ),
            sortBias: SORT_WALL_FRONT,
            draw: () => drawBuildingDoor(ctx, door, worldToScreen, tilePx, this.sprites),
          });
        }
      }
    }
    for (const p of this.particles) {
      if (!inView(p.x, p.z, TILE) || !lit(p.x, p.z)) continue;
      if (p.kind === 'fire') {
        brightParticles.push({ z: p.z - 0.05, p });
        continue;
      }
      let sortZ = p.z;
      if (p.kind === 'spark' || p.kind === 'scrape') {
        sortZ = this._inFrontOfEnemySortZ(p.x, p.z);
      } else if (p.kind === 'blood') {
        sortZ = p.z - 0.2;
      } else {
        sortZ = p.z - 0.05;
      }
      drawList.push({
        z: sortZ,
        sortBias: SORT_ENTITY,
        lightOnly: true,
        draw: () => {
          this._drawParticle(ctx, p);
        },
      });
    }
    for (const b of this.bullets.bullets) {
      if (!b.active) continue;
      if (!inView(b.x, b.z, TILE * 2) || !lit(b.x, b.z)) continue;
      const bulletZ = bulletDrawSortZ(b.x, b.z, visibleBuildings);
      drawList.push({
        z: bulletZ,
        sortBias: SORT_ENTITY,
        lightOnly: true,
        draw: () => {
          this._drawBulletTrail(ctx, b);
          const s = this._worldToScreen(b.x, b.z - (b.spriteLift ?? 0));
          const bScale = b.fromPlayer ? SPRITE_BULLET : 1;
          const bAngle = velToSpriteAngle(b.vx, b.vz);
          this.sprites.draw(ctx, 'bullet', s.x, s.y, bScale, bAngle);
        },
      });
    }
    for (const addCar of drawCarEntries) addCar();
    drawList.sort((a, b) => (a.z - b.z) || ((a.sortBias ?? 0) - (b.sortBias ?? 0)));
    // Adjacent columns can share a draw call until another sprite separates them in depth.
    let write = 0;
    for (const entry of drawList) {
      const previous = drawList[write - 1];
      if (entry.car && previous?.car === entry.car
        && (previous.lastColumn === entry.firstColumn || entry.lastColumn === previous.firstColumn)) {
        previous.firstColumn = Math.min(previous.firstColumn, entry.firstColumn);
        previous.lastColumn = Math.max(previous.lastColumn, entry.lastColumn);
      } else {
        drawList[write++] = entry;
      }
    }
    drawList.length = write;
    // Group consecutive props while keeping their depth relative to walls and entities.
    const sceneContext = ctx;
    const casterBySource = this._shadowCasters;
    for (let i = 0; i < drawList.length; i++) {
      const entry = drawList[i];
      const npcDrawStart = entry.npc ? performance.now() : 0;
      if (shadowMask && entry.receivesShadow) {
        const caster = casterBySource.get(entry.shadowSource);
        let mask = shadowMask;
        if (caster) {
          this._propShadowMasks ??= new WeakMap();
          let cached = this._propShadowMasks.get(entry.shadowSource);
          if (cached?.lightKey !== lightKey) {
            const light = this._wallLightWithoutCaster.get(entry.shadowSource);
            const canvas = cached?.canvas ?? document.createElement('canvas');
            if (light) rasterizeWallShadow(canvas, light, lightView, floorPixel);
            cached = { lightKey, canvas, hasShadow: Boolean(light) };
            this._propShadowMasks.set(entry.shadowSource, cached);
          }
          mask = cached.hasShadow ? cached.canvas : null;
        }
        const first = i;
        const bounds = { ...entry.shadowBounds };
        while (!caster && !entry.shadowLift && drawList[i + 1]?.receivesShadow && !drawList[i + 1].shadowLift
          && !casterBySource.has(drawList[i + 1].shadowSource)) {
          const next = drawList[++i].shadowBounds;
          bounds.minX = Math.min(bounds.minX, next.minX);
          bounds.minY = Math.min(bounds.minY, next.minY);
          bounds.maxX = Math.max(bounds.maxX, next.maxX);
          bounds.maxY = Math.max(bounds.maxY, next.maxY);
        }
        const x = Math.max(0, Math.floor(bounds.minX));
        const y = Math.max(0, Math.floor(bounds.minY));
        const width = Math.min(INTERNAL_W, Math.ceil(bounds.maxX)) - x;
        const height = Math.min(INTERNAL_H, Math.ceil(bounds.maxY)) - y;
        if (width <= 0 || height <= 0) continue;
        if (!mask) {
          for (let j = first; j <= i; j++) drawList[j].draw();
          continue;
        }
        if (!this._propShadowLayer) this._propShadowLayer = document.createElement('canvas');
        const layer = this._propShadowLayer;
        const scale = this.renderScale;
        if (layer.width < width * scale) layer.width = Math.min(this.canvas.width, Math.ceil(width * scale / 64) * 64);
        if (layer.height < height * scale) layer.height = Math.min(this.canvas.height, Math.ceil(height * scale / 64) * 64);
        ctx = layer.getContext('2d');
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        ctx.imageSmoothingEnabled = false;
        ctx.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
        ctx.clearRect(x, y, width, height);
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, width, height);
        ctx.clip();
        for (let j = first; j <= i; j++) drawList[j].draw();
        ctx.globalCompositeOperation = 'source-atop';
        if (entry.shadowLift) {
          const split = Math.max(y, Math.min(y + height, entry.shadowSplit));
          ctx.save();
          ctx.beginPath();
          ctx.rect(x, y, width, split - y);
          ctx.clip();
          drawShadowMask(ctx, mask, entry.shadowLift);
          ctx.restore();
          ctx.beginPath();
          ctx.rect(x, split, width, y + height - split);
          ctx.clip();
        }
        drawShadowMask(ctx, mask);
        ctx.restore();
        ctx = sceneContext;
        ctx.save();
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(layer, 0, 0, width * scale, height * scale, x, y, width, height);
        ctx.restore();
      } else if (lightPath && entry.lightOnly) {
        ctx.save();
        ctx.clip(lightPath);
        entry.draw();
        while (drawList[i + 1]?.lightOnly && !drawList[i + 1].receivesShadow) drawList[++i].draw();
        ctx.restore();
      } else if (entry.bakedShade) {
        ctx.bakedSpriteShade = true;
        entry.draw();
        ctx.bakedSpriteShade = false;
      } else {
        entry.draw();
      }
      if (entry.npc) {
        this._npcDrawMs += performance.now() - npcDrawStart;
        this._npcDrawCount++;
      }
    }

    if (roofDraws.length) {
      ctx.save();
      for (const drawRoof of roofDraws) drawRoof();
      ctx.restore();
    }
    if (edgeGrassDraws.length) {
      const layer = this._edgeGrassLayer ??= document.createElement('canvas');
      const scale = this.renderScale;
      let left = INTERNAL_W, top = INTERNAL_H, right = 0, bottom = 0;
      for (const entry of edgeGrassDraws) {
        left = Math.min(left, entry.x);
        top = Math.min(top, entry.y);
        right = Math.max(right, entry.x + entry.width);
        bottom = Math.max(bottom, entry.y + entry.height);
      }
      const x = Math.max(0, Math.floor(left * scale));
      const y = Math.max(0, Math.floor(top * scale));
      const width = Math.min(ctx.canvas.width, Math.ceil(right * scale)) - x;
      const height = Math.min(ctx.canvas.height, Math.ceil(bottom * scale)) - y;
      if (width > 0 && height > 0) {
        if (layer.width < width) layer.width = Math.ceil(width / 64) * 64;
        if (layer.height < height) layer.height = Math.ceil(height / 64) * 64;
        const grass = layer.getContext('2d');
        grass.setTransform(scale, 0, 0, scale, -x, -y);
        grass.clearRect(x / scale, y / scale, width / scale, height / scale);
        grass.imageSmoothingEnabled = false;
        for (const entry of edgeGrassDraws) grass.drawImage(entry.image, entry.x, entry.y, entry.width, entry.height);
        grass.globalCompositeOperation = 'destination-out';
        for (const car of carGrassMasks) {
          grass.drawImage(car.image, car.left, car.top, car.width, car.height);
        }
        if (!this.drivenCar) {
          const player = this._entityToScreen(playerX, playerZ);
          this.sprites.draw(grass, playerSheet, player.x, player.y + playerBounce, SPRITE_PLAYER, 0, playerFlip, 'center', 0, playerAnim, true);
          drawPlayerHand(grass);
        }
        grass.globalCompositeOperation = 'source-over';
        ctx.drawImage(layer, 0, 0, width, height, x / scale, y / scale, width / scale, height / scale);
      }
    }
    if (roomPath) {
      const outside = new Path2D();
      outside.rect(0, 0, INTERNAL_W, INTERNAL_H);
      outside.addPath(roomPath);
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, ' + roof.shade * 0.36 + ')';
      ctx.fill(outside, 'evenodd');
      ctx.restore();
    }
    const flashes = [];
    this._muzzleFlashes = this._muzzleFlashes.filter(flash => flash.until > drawTime);
    if (hasLocalLights) {
      const walls = this.world.raidMap ? [{
        obstacles: this.world.mapWallObstacles,
        doorEdgeObstacles: this.world.mapDoors.filter(door => door.collision && !door.doorOpen).map(door => door.obstacle),
      }] : visibleBuildings;
      const makeLightClip = (originX, originZ, x, y, radius) => {
        const range = radius / PPU + TILE;
        const lightView = {
          minX: originX - range, maxX: originX + range,
          minZ: originZ - range, maxZ: originZ + range,
        };
        const blockers = collectWallOccluders(walls, lightView);
        const visible = computeWallVisibility(originX, originZ, lightView, blockers);
        const visibilityPath = visible && makeWallLightPath(visible, worldToScreen);
        const covers = lightCover.filter(box => x + radius > box.left && x - radius < box.left + box.width
          && y + radius > box.top && y - radius < box.top + box.height).map(box => {
          const path = new Path2D();
          path.rect(0, 0, INTERNAL_W, INTERNAL_H);
          path.rect(box.left, box.top, box.width, box.height);
          return path;
        });
        return target => {
          if (visibilityPath) target.clip(visibilityPath);
          for (const path of covers) target.clip(path, 'evenodd');
        };
      };
      for (const flash of this._muzzleFlashes) {
        if (!inView(flash.x, flash.z, TILE * 2)) continue;
        const position = this._entityToScreen(flash.x, flash.z);
        const x = position.x, y = position.y - 5;
        const clip = makeLightClip(flash.originX, flash.originZ, x, y, 37);
        flashes.push({ x, y, angle: flash.angle, strength: (flash.until - drawTime) / 0.07, clip });
      }
      for (const fire of fires) {
        const position = worldToScreen(fire.x, fire.z);
        const x = position.x, y = position.y - (fire.lift ?? 0);
        fire.clip = makeLightClip(fire.x, fire.z, x, y, fire.radius);
        if (!fire.tint) {
          fire.strength *= 0.92 + 0.05 * Math.sin(drawTime * 29 + fire.x) + 0.03 * Math.sin(drawTime * 48 + fire.z);
        }
        fire.x = x;
        fire.y = y;
      }
    }
    const showBinocularMask = this._binocularMaskOpacity > 0 && !this._panelOpen() && !this.paused;
    if (lamp) applyNightOverlay(ctx, INTERNAL_W, INTERNAL_H, nightFactor, lamp, flashes, fires);
    if (flashes.length) {
      ctx.save();
      for (const flash of flashes) {
        ctx.save();
        flash.clip(ctx);
        ctx.translate(flash.x, flash.y);
        ctx.rotate(Math.PI / 2 - flash.angle);
        ctx.globalAlpha = flash.strength;
        ctx.fillStyle = '#ff9f3c';
        ctx.fillRect(0, -2, 4, 5);
        ctx.fillRect(4, -1, 5, 3);
        ctx.fillRect(9, 0, 2, 1);
        ctx.fillStyle = '#fff1be';
        ctx.fillRect(0, -1, 6, 2);
        ctx.restore();
      }
      ctx.restore();
    }
    const bounds = this.world.bounds ?? getWorldBoundsWorld();
    const near = worldToScreen(bounds.minX, bounds.minZ);
    const far = worldToScreen(bounds.maxX, bounds.maxZ);
    const fogWidth = TILE * PPU * MAP_FOG_TILES;
    for (const [edge, direction, limit, horizontal] of [
      [near.x, 1, INTERNAL_W, true], [far.x, -1, INTERNAL_W, true],
      [near.y, 1, INTERNAL_H, false], [far.y, -1, INTERNAL_H, false],
    ]) {
      const inner = edge + direction * fogWidth;
      if (direction > 0 ? inner <= 0 : inner >= limit) continue;
      const gradient = horizontal ? ctx.createLinearGradient(edge, 0, inner, 0)
        : ctx.createLinearGradient(0, edge, 0, inner);
      gradient.addColorStop(0, night ? '#000' : '#353d39');
      gradient.addColorStop(1, night ? 'rgba(0, 0, 0, 0)' : 'rgba(53, 61, 57, 0)');
      ctx.fillStyle = gradient;
      const start = direction > 0 ? 0 : Math.max(0, inner);
      const size = direction > 0 ? Math.min(limit, inner) : limit - start;
      if (horizontal) ctx.fillRect(start, 0, size, INTERNAL_H);
      else ctx.fillRect(0, start, INTERNAL_W, size);
    }

    if (brightParticles.length) {
      brightParticles.sort((a, b) => a.z - b.z);
      ctx.save();
      if (lightPath) ctx.clip(lightPath);
      for (const { p } of brightParticles) this._drawParticle(ctx, p);
      ctx.restore();
    }

    const vignetteRadius = Math.hypot(this._visibleHalfWidth, this._visibleHalfHeight);
    if (vignetteRadius > 0) {
      if (this._vignetteRadius !== vignetteRadius || this._vignetteNight !== night) {
        const x = INTERNAL_W / 2;
        const y = INTERNAL_H / 2;
        const gradient = ctx.createRadialGradient(x, y, vignetteRadius * 0.42, x, y, vignetteRadius);
        const tint = night ? '0, 0, 0' : '12, 16, 14';
        gradient.addColorStop(0, 'rgba(' + tint + ', 0)');
        gradient.addColorStop(0.65, 'rgba(' + tint + ', ' + (night ? 0.23 : 0.09) + ')');
        gradient.addColorStop(1, 'rgba(' + tint + ', ' + (night ? 0.72 : 0.28) + ')');
        this._vignette = gradient;
        this._vignetteRadius = vignetteRadius;
        this._vignetteNight = night;
      }
      ctx.fillStyle = this._vignette;
      ctx.fillRect(0, 0, INTERNAL_W, INTERNAL_H);
    }

    this._drawRaidWeather(ctx, drawTime);
    if (showBinocularMask) {
      const opacity = this._binocularMaskOpacity;
      ctx.save();
      ctx.globalAlpha = opacity * opacity * (3 - 2 * opacity);
      this._drawBinocularMask(ctx);
      ctx.restore();
    }

    for (const hatch of this.hatches ?? []) {
      const extracting = hatch === this.nearestHatch && this._extractElapsed > 0;
      if ((!extracting && hatch.state !== 'calling') || !inView(hatch.x, hatch.z, EXTRACT_RADIUS)) continue;
      const point = worldToScreen(hatch.x, hatch.z);
      const seconds = extracting ? EXTRACT_SECONDS - this._extractElapsed : hatch.remaining;
      const barY = point.y - tilePx - 6;
      drawPixelText(ctx, `${Math.max(1, Math.ceil(seconds))}s`, point.x, barY - 20, 2, 'center', { outlineColor: [0, 0, 0] });
      if (extracting) this._drawProgressBar(ctx, point.x, barY, this._extractElapsed / EXTRACT_SECONDS, '#85d79c', 34, 3);
    }

    this._drawPlayerCooldown(ctx, drawTime);

    if (this._interactHighlight && !this.paused && !this._panelOpen()) {
      const { x, z, halfW, halfH, offsetX = 0, offsetY = 0, drop } = this._interactHighlight;
      const bob = drop ? Math.sin(dropDrawTime * 2.4 + drop.bobPhase) * 1.1 : 0;
      const point = this._worldToScreen(x, z);
      const step = tilePx / 16;
      const left = point.x + offsetX - halfW;
      const top = point.y + offsetY + bob - halfH;
      const right = left + halfW * 2;
      const bottom = top + halfH * 2;
      const sprite = this.sprites.images.interaction_corners;
      if (sprite) {
        const size = step * 3;
        const corners = [[left, top], [right - size, top], [left, bottom - size], [right - size, bottom - size]];
        ctx.imageSmoothingEnabled = false;
        for (const [index, [cx, cy]] of corners.entries()) {
          ctx.drawImage(sprite, index * 3, 0, 3, 3, cx, cy, size, size);
        }
      }
    }
    if (this.debugCollision) {
      drawCollisionDebug(
        ctx,
        this.world,
        worldToScreen,
        viewMinX,
        viewMaxX,
        viewMinZ,
        viewMaxZ,
        this,
      );
    }

    this._syncGameCursor();
  }

  _drawBinocularMask(ctx) {
    const radius = Math.min(this._visibleHalfHeight * 0.79, this._visibleHalfWidth * 0.57);
    if (radius <= 0) return;
    if (this._binocularMask?.radius !== radius) {
      const canvas = document.createElement('canvas');
      canvas.width = INTERNAL_W;
      canvas.height = INTERNAL_H;
      const mask = canvas.getContext('2d');
      const pixels = mask.createImageData(INTERNAL_W, INTERNAL_H);
      const offset = radius * 0.62;
      const feather = Math.max(3, radius * 0.07);
      for (let y = 0; y < INTERNAL_H; y++) {
        const dy = y + 0.5 - INTERNAL_H / 2;
        for (let x = 0; x < INTERNAL_W; x++) {
          const dx = Math.abs(x + 0.5 - INTERNAL_W / 2) - offset;
          const distance = Math.hypot(dx, dy) - radius;
          const edge = Math.max(0, Math.min(1, (distance + feather) / (2 * feather)));
          const index = (y * INTERNAL_W + x) * 4;
          pixels.data[index + 3] = Math.round(255 * edge * edge * (3 - 2 * edge));
        }
      }
      mask.putImageData(pixels, 0, 0);
      this._binocularMask = { radius, canvas };
    }
    ctx.drawImage(this._binocularMask.canvas, 0, 0);
    const cursor = this.sprites.images.cursor_melee;
    if (cursor) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(cursor, Math.round((INTERNAL_W - cursor.width) / 2),
        Math.round((INTERNAL_H - cursor.height) / 2));
    }
  }

  _drawPlayerCooldown(ctx, time) {
    const healing = this.inventoryUI.pendingHeal;
    const opening = this.inventoryUI.pendingChest;
    const action = this._pendingVault ?? (healing?.player === this.player ? healing : opening?.player === this.player ? opening : null);
    if (action) {
      const point = this._worldToScreen(this.player.x, this.player.z);
      this._drawProgressBar(ctx, point.x, point.y + 11, 1 - action.remaining / action.duration, '#c88828');
      return;
    }
    if (!this.player || this.player.isMeleeActive() || this.player.isUnarmed()) return;
    const gun = this.player.getWeapon();
    if (!gun) return;
    const reloading = gun.reloading;
    const reloadP = this.player.getReloadProgress(time);
    const fireT = this.player.getFireCooldownT(time);
    const showFire = this.player.hasFireCooldown() && fireT > 0.02;
    const showReload = reloading;
    if (!showFire && !showReload) return;

    const point = this._worldToScreen(this.player.x, this.player.z);
    this._drawProgressBar(ctx, point.x, point.y + 11, showReload ? reloadP : fireT, showReload ? '#b83828' : '#c88828');
  }

  _drawProgressBar(ctx, x, y, progress, color, width = 14, height = 2) {
    const left = x - width / 2;
    const top = y;
    ctx.fillStyle = '#2a2820';
    ctx.fillRect(left, top, width, height);

    const fillWidth = Math.round(width * Math.max(0, Math.min(1, progress)));
    ctx.fillStyle = color;
    if (fillWidth > 0) ctx.fillRect(left, top, fillWidth, height);
  }

  _setQuickSlotIcon(id, item, fallbackLabel, showAmount = false) {
    const btn = document.getElementById(id);
    if (!btn) return;
    const src = item && getItemIconSrc(item);
    if (!src) {
      this._setPixelText(btn, fallbackLabel, PIXEL_TEXT_SCALE_SM);
      return;
    }
    let icon = this._quickSlotIcons.get(btn);
    if (icon?.src !== src || btn.firstChild !== icon.img) {
      const img = document.createElement('img');
      img.className = 'mb-btn-icon';
      img.alt = '';
      img.draggable = false;
      img.decoding = 'async';
      img.src = this.sprites.getIconUrl(src) || src;
      btn.replaceChildren(img);
      icon = { src, img };
      this._quickSlotIcons.set(btn, icon);
    }
    if (!showAmount) return;
    const amount = item.amount ?? 1;
    if (icon.amount === amount) return;
    icon.count?.remove();
    icon.count = null;
    icon.amount = amount;
    if (amount <= 1) return;
    icon.count = createPixelTextImg(String(amount), PIXEL_TEXT_SCALE_SM,
      { shadow: false, outlineColor: [0, 0, 0] });
    icon.count.classList.add('inv-stack-count');
    icon.count.alt = String(amount);
    btn.append(icon.count);
  }

  _syncMobileFireIcon(player) {
    const button = document.getElementById('mb-fire');
    const firing = !!player?.getWeapon();
    const mode = firing ? 'fire' : 'melee';
    if (button.dataset.mode === mode) return;
    button.dataset.mode = mode;
    button.querySelector('img').src = 'assets/ui/actions/' + mode + '.png';
    button.setAttribute('aria-label', firing ? 'Fire' : 'Melee attack');
  }

  _quickUseItem() {
    if (!this.running || !this.player?.alive || this.paused || this._panelOpen()
      || this._isSpawnRevealActive() || this._pendingVault
      || this.inventoryUI.pendingHeal || this.inventoryUI.pendingChest) return;
    if (this.heldThrowable) {
      this._lowerBinoculars();
      this.heldThrowable = null;
      this._syncQuickBar();
      return;
    }
    this.inventoryUI.quickUse();
    this._syncQuickBar();
  }

  _syncQuickBar() {
    const p = this.player;
    const held = this.heldThrowable;
    const heldItem = held && p.itemSlots[held.index];
    const holdingQuickItem = Boolean(heldItem && heldItem.key === held.key);
    this.binocularRange.hidden = !this._usingBinoculars() || this.paused || this._panelOpen();
    const quickItem = holdingQuickItem ? heldItem : p.itemSlots[this.inventoryUI.findQuickUseSlot()];
    if (!this.mobile) {
      this._setQuickSlotIcon('desktop-hand-0', p.getHandSlotItem(0), '');
      this._setQuickSlotIcon('desktop-hand-1', p.getHandSlotItem(1), '');
      this._setQuickSlotIcon('desktop-quick-use', quickItem, '', true);
      document.getElementById('desktop-quick-use').classList.toggle('active', holdingQuickItem);
      document.getElementById('desktop-hand-0').classList.toggle('active', !holdingQuickItem && p.activeHandSlot === 0);
      document.getElementById('desktop-hand-1').classList.toggle('active', !holdingQuickItem && p.activeHandSlot === 1);
      return;
    }
    this._syncMobileFireIcon(p);
    document.getElementById('mb-reload').hidden = !p?.getWeapon() || Boolean(this.heldThrowable || this.drivenCar);
    this._setQuickSlotIcon('mb-hand-0', p?.getHandSlotItem(0), '1');
    this._setQuickSlotIcon('mb-hand-1', p?.getHandSlotItem(1), '2');
    const quick = document.getElementById('mb-quick-use');
    quick.hidden = !quickItem;
    quick.classList.toggle('mb-active', holdingQuickItem);
    if (quickItem) {
      this._setQuickSlotIcon('mb-quick-use', quickItem, '', true);
      quick.title = 'Use ' + getItemDisplayName({ ...quickItem, amount: 1 });
    }
    document.getElementById('mb-hand-0')?.classList.toggle('mb-active', !holdingQuickItem && p.activeHandSlot === 0);
    document.getElementById('mb-hand-1')?.classList.toggle('mb-active', !holdingQuickItem && p.activeHandSlot === 1);
  }

  _drawAmmoHudIcon(ammoType) {
    const canvas = this.el.ammoIcon;
    if (!canvas) return;
    const srcPx = 16;
    const scale = 2;
    const outPx = srcPx * scale;
    if (canvas.width !== outPx) {
      canvas.width = outPx;
      canvas.height = outPx;
    }
    if (!ammoType) {
      canvas.classList.add('hidden');
      return;
    }
    canvas.classList.remove('hidden');
    const spriteName = AMMO_TYPES[ammoType]?.sprite ?? 'pistol_ammo';
    const img = this.sprites?.images[spriteName];
    if (!img) return;
    if (this._lastAmmoHudImage === img) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, outPx, outPx);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, srcPx, srcPx, 0, 0, outPx, outPx);
    this._lastAmmoHudImage = img;
  }

  _updateHUD() {
    const w = this.player.getDisplayWeapon();
    const time = performance.now() / 1000;
    const reloading = !this.player.isMeleeActive() && this.player.getWeapon()?.reloading;
    const charging = this.player.melee.chargeStartedAt !== null;
    const progress = charging ? this.player.getMeleeChargeProgress(time) : this.player.getReloadProgress(time);
    if (charging || reloading) {
      this.el.reloadIndicator.style.setProperty('--fill-frame', `${Math.min(7, Math.floor(progress * 8)) * 100 / 7}%`);
      this._setPixelText(document.getElementById('reload-label'), charging ? 'Charging' : 'Reloading', PIXEL_TEXT_SCALE);
    }
    const hpPct = (this.player.health / this.player.maxHealth) * 100;
    const infected = this.player.infectionRemaining > 0;
    this.el.healthBar.classList.toggle('infected', infected);
    this.el.healthBar.style.width = `${hpPct}%`;
    this.el.armorWrap.classList.toggle('hidden', this.player.armor <= 0);
    this.el.armorBar.style.width = `${2 * this.player.armor}%`;
    this._setPixelText(this.el.armorText, String(Math.ceil(this.player.armor)), PIXEL_TEXT_SCALE_SM);
    setElementPixelText(
      this.el.healthText,
      String(Math.ceil(this.player.health)) + (this.player.shield > 0 ? ` (+${Math.ceil(this.player.shield)})` : ''),
      PIXEL_TEXT_SCALE,
      { fillColor: infected ? '#a4ed53' : undefined },
    );
    this.el.weaponName.classList.toggle('hidden', Boolean(this.drivenCar));
    if (!this.drivenCar) {
      const accessItem = this.player.getHandSlotItem(this.player.activeHandSlot);
      this._setPixelText(this.el.weaponName, isAccessItem(accessItem)
        ? getItemDisplayName({ ...accessItem, amount: 1 }) : w?.name ?? 'Hand', PIXEL_TEXT_SCALE);
    }
    this.el.ammoDisplay.classList.toggle('hidden',
      Boolean(this.drivenCar) || this.player.isMeleeActive() || this.player.isUnarmed());
    if (this.player.isMeleeActive() || this.player.isUnarmed()) {
      this._setPixelText(this.el.ammoCurrent, '-', PIXEL_TEXT_SCALE);
      this._setPixelText(this.el.ammoReserve, '-', PIXEL_TEXT_SCALE);
      this.el.ammoCurrent.classList.remove('ammo-low');
      this.el.reloadIndicator.classList.toggle('hidden', !charging);
      this._drawAmmoHudIcon(null);
    } else {
      const gun = this.player.getWeapon();
      if (!gun) {
        this._setPixelText(this.el.ammoCurrent, '-', PIXEL_TEXT_SCALE);
        setElementPixelText(this.el.ammoReserve, '0', PIXEL_TEXT_SCALE, { fillColor: '#a3a3a3' });
        this.el.ammoCurrent.classList.remove('ammo-low');
        this.el.reloadIndicator.classList.add('hidden');
        this._drawAmmoHudIcon(null);
      } else {
        const reserve = this.player.getReserveAmmo();
        this._setPixelText(this.el.ammoCurrent, `${gun.ammo}/${gun.magSize}`, PIXEL_TEXT_SCALE);
        setElementPixelText(this.el.ammoReserve, String(reserve), PIXEL_TEXT_SCALE, { fillColor: '#a3a3a3' });
        this.el.ammoCurrent.classList.toggle('ammo-low', gun.ammo === 0);
        this.el.reloadIndicator.classList.toggle('hidden', !gun.reloading);
        this._drawAmmoHudIcon(this.player.getCurrentAmmoType());
      }
    }

    if (this.el.zoneLabel) {
      this._setPixelText(this.el.zoneLabel, '', PIXEL_TEXT_SCALE);
    }

    if (this.items.pickupMsg) {
      this._setPixelText(this.el.pickupStatus, this.items.pickupMsg, PIXEL_TEXT_SCALE);
      if (this._pickupNotice !== this.items.pickupMsg) {
        this._pickupNotice = this.items.pickupMsg;
        this.el.pickupStatus.animate([{ opacity: 0, translate: '0 5px' }, { opacity: 1, translate: '0 0', offset: 0.15 },
          { opacity: 1, translate: '0 -4px', offset: 0.75 }, { opacity: 0, translate: '0 -14px' }],
        { duration: 1000 * this.items.pickupMsgTimer, easing: 'ease-out', fill: 'forwards' });
      }
      this.el.pickupStatus.classList.add('active');
      this.el.pickupStatus.classList.toggle('error', this.items.pickupMsgError);
    } else {
      this._pickupNotice = null;
      this._setPixelText(this.el.pickupStatus, '');
      this.el.pickupStatus.classList.remove('active', 'error');
    }

    const power = this.player.getActivePowerUpLabel(time);
    this._setPixelText(this.el.powerupStatus, power || '', PIXEL_TEXT_SCALE);
    this.el.powerupStatus.classList.toggle('active', !!power);
    this._syncQuickBar();

    const hoveredChest = this.mobile ? null : this._getHoveredChest();
    const nearbyChest = this.mobile ? this._getNearbyChest() : null;
    const hoveredCorpse = this.mobile ? null : this._getHoveredCorpse();
    const nearbyCorpse = this.mobile ? this._getNearbyCorpse() : null;
    const interactDoor = this._getInteractDoor();
    const canOpenChestDesktop = !this.inventoryUI.open
      && !this.mobile
      && hoveredChest
      && this.chests.isInInteractRange(this.player, hoveredChest);
    const canOpenChestMobile = !this.inventoryUI.open && this.mobile && nearbyChest && !interactDoor;
    const canOpenChest = canOpenChestDesktop || canOpenChestMobile;
    const canOpenCorpseDesktop = !this.inventoryUI.open
      && !this.mobile
      && hoveredCorpse
      && this.corpses.isInInteractRange(this.player, hoveredCorpse);
    const canOpenCorpseMobile = !this.inventoryUI.open && this.mobile && nearbyCorpse && !interactDoor && !canOpenChest;
    const canOpenCorpse = canOpenCorpseDesktop || canOpenCorpseMobile;
    const hoveredDrop = this.mobile ? null : this._getHoveredGroundDrop();
    const nearbyDrop = this.mobile ? this._getNearbyGroundDrop() : null;
    const canPickupDropDesktop = !this.inventoryUI.open
      && !this.mobile
      && hoveredDrop
      && this.groundDrops.isInPickupRange(this.player, hoveredDrop);
    const canPickupDropMobile = !this.inventoryUI.open && this.mobile && nearbyDrop && !interactDoor && !canOpenChest && !canOpenCorpse;
    const canPickupDrop = canPickupDropDesktop || canPickupDropMobile;
    const canToggleDoor = !this.inventoryUI.open && interactDoor;
    const pickupDrop = canPickupDrop ? (hoveredDrop ?? nearbyDrop) : null;
    const canCallHatch = this._canCallHatch();
    const lockedLabel = interactDoor?.lockType && !interactDoor.unlocked
      ? (interactDoor.lockType === 'key' ? 'Locked (Key)' : 'Locked (Keycard ' + ['', 'I', 'II', 'III'][interactDoor.lockTier ?? 1] + ')')
      : null;
    const doorCredentialSlot = canToggleDoor && lockedLabel ? findDoorCredentialSlot(interactDoor, this.player) : -1;
    const doorCredential = canToggleDoor && lockedLabel
      ? this.player.itemSlots[doorCredentialSlot] ?? { kind: 'material', key: interactDoor.lockType, tier: interactDoor.lockTier ?? 1 }
      : null;
    const window = this._getInteractWindow(!this.mobile);
    const mbInteract = document.getElementById('mb-interact');
    this.el.mobileControls?.classList.toggle('is-driving', Boolean(this.drivenCar));
    const nearbyCar = this.drivenCar ? null : this._nearbyDriveCar();
    const fuelCar = this.drivenCar ?? nearbyCar;
    const fuelHud = this._fuelHud ??= document.getElementById('car-fuel');
    fuelHud.hidden = !fuelCar;
    const condition = this._carHealthHud ??= document.getElementById('car-condition');
    condition.hidden = !fuelCar;
    if (fuelCar) {
      const fuel = Math.ceil(fuelCar.fuel);
      fuelHud.querySelector('.car-meter-track').setAttribute('aria-valuenow', fuel);
      fuelHud.querySelector('.car-meter-fill').style.width = fuel + '%';
      this._setPixelText(fuelHud.querySelector('span'), fuel + '%', PIXEL_TEXT_SCALE_SM);
      const health = fuelCar.health / fuelCar.maxHealth * 100;
      const healthTrack = condition.querySelector('.car-meter-track');
      healthTrack.setAttribute('aria-valuenow', Math.ceil(health));
      condition.querySelector('.car-meter-fill').style.width = `${health}%`;
      this._setPixelText(condition.querySelector('span'), `${Math.ceil(health)}%`, PIXEL_TEXT_SCALE_SM);
    }
    const keysRequired = this._carRequiresKeys(nearbyCar);
    const vehicleName = fuelCar?.pickup ? 'pickup' : 'car';
    const trunkCar = this._getVehicleTrunkCar(!this.mobile);
    const carAction = this.drivenCar ? 'Exit ' + vehicleName
      : trunkCar ? null
      : nearbyCar ? (nearbyCar.locked ? 'Unlock ' : 'Drive ') + vehicleName : null;
    const carCredential = nearbyCar?.locked ? { kind: 'material', key: 'car_keys' } : null;
    const mobileAction = trunkCar ? ['pick_up', 'Open trunk']
      : carAction ? ['open_door', keysRequired ? 'Car Keys required' : carAction, carCredential]
      : canCallHatch ? ['pick_up', 'Call extract']
      : window ? ['jump_through_window', 'Climb through window']
      : doorCredential ? ['open_door', doorCredentialSlot < 0
        ? getItemDisplayName(doorCredential) + ' required' : 'Use ' + getItemDisplayName(doorCredential), doorCredential]
      : canToggleDoor ? ['open_door', interactDoor.doorOpen ? 'Close door' : 'Open door']
      : canOpenChestMobile || canOpenCorpseMobile || canPickupDropMobile ? ['pick_up', 'Loot'] : null;
    const mobileActionIcon = this.mobile && mobileAction
      ? (mobileAction[2] ? getItemIconSrc(mobileAction[2]) : 'assets/ui/actions/' + mobileAction[0] + '.png')
      : '';
    const highlight = this.paused || this._panelOpen() || this._isSpawnRevealActive() ? null
      : canCallHatch ? this.nearestHatch
      : window || (canToggleDoor ? interactDoor : null)
        || (canOpenChest ? hoveredChest ?? nearbyChest : null)
        || (canOpenCorpse ? hoveredCorpse ?? nearbyCorpse : null) || pickupDrop;
    const doorPosition = highlight === interactDoor && interactDoor && !this.world.raidMap
      ? getDoorWorldPos(interactDoor) : null;
    const prop = doorPosition ?? highlight;
    const chestBounds = canOpenChest && highlight === (hoveredChest ?? nearbyChest)
      ? this._chestHighlightBounds(highlight) : null;
    this._interactHighlight = prop
      ? { x: prop.x, z: prop.z, halfW: 18, halfH: 16, ...chestBounds,
        ...(highlight === pickupDrop ? {
          drop: pickupDrop, halfW: GROUND_DROP_DISPLAY_PX / 2 + 2,
          halfH: GROUND_DROP_DISPLAY_PX / 2 + 2, offsetY: -GROUND_DROP_DISPLAY_PX / 2,
        } : {}) } : null;
    if (this.mobile) {
      mbInteract.hidden = !mobileAction || this._isSpawnRevealActive();
      mbInteract.classList.toggle('mb-nearby', !!mobileAction);
      mbInteract.classList.toggle('mb-credential', Boolean(mobileAction?.[2]));
      if (mobileAction) {
        const [, label] = mobileAction;
        const img = mbInteract.querySelector('img');
        if (img.getAttribute('src') !== mobileActionIcon) img.src = mobileActionIcon;
        if (mbInteract.title !== label) mbInteract.title = label;
      }
    }

    const credential = carAction ? carCredential : trunkCar || canCallHatch || (this.mobile && window) ? null : doorCredential;
    const missingCredential = credential && (carAction ? keysRequired : doorCredentialSlot < 0);
    const mobileCredentialUse = this.mobile && credential && !missingCredential;
    const itemFirst = missingCredential || mobileCredentialUse;
    const showPrompt = !this.paused && !this._panelOpen() && !this._isSpawnRevealActive()
      && (trunkCar || carAction || canCallHatch || window || canToggleDoor || canOpenChest || canOpenCorpse || canPickupDrop);
    this._mobileCredentialPrompt = showPrompt && mobileCredentialUse
      ? carAction ? { action: 'vehicle', target: nearbyCar } : { action: 'door', target: interactDoor }
      : null;
    const prompt = this.el.interactPrompt;
    prompt.classList.toggle('hidden', !showPrompt);
    if (showPrompt) {
      const doorVerb = interactDoor?.doorOpen ? 'close' : 'open';
      const credentialSrc = credential ? getItemIconSrc(credential) : '';
      const promptIconSrc = mobileActionIcon || credentialSrc;
      const text = trunkCar ? 'to open trunk' : missingCredential ? 'required' : mobileCredentialUse ? 'use' : credential ? 'to use' : carAction ? 'to ' + carAction.toLowerCase() : canCallHatch ? 'to call extract' : window ? 'to jump through window' : canToggleDoor
        ? (lockedLabel ?? ('to ' + doorVerb + ' door'))
        : canOpenCorpse ? 'to loot' : pickupDrop ? pickupDrop.label : 'to open';
      const action = missingCredential ? 'credential-required' : mobileCredentialUse ? 'credential-use'
        : this.mobile ? 'nearby' : trunkCar || credential ? 'right_click'
        : carAction || canCallHatch ? 'e' : window ? 'space' : 'right_click';
      if (prompt.dataset.text !== text || prompt.dataset.action !== action || prompt.dataset.icon !== promptIconSrc) {
        const icon = document.createElement('span');
        icon.className = 'raid-action-prompt-icon';
        icon.setAttribute('aria-hidden', 'true');
        const label = document.createElement('span');
        setElementPixelText(label, text, this.mobile ? PIXEL_TEXT_SCALE_SM : PIXEL_TEXT_SCALE);
        prompt.replaceChildren(...(this.mobile || itemFirst ? [label] : [icon, label]));
        if (promptIconSrc) {
          const itemIcon = document.createElement('img');
          itemIcon.className = 'interact-prompt-image';
          itemIcon.src = promptIconSrc;
          itemIcon.alt = '';
          if (this.mobile || itemFirst) prompt.prepend(itemIcon);
          else prompt.append(itemIcon);
        }
        prompt.dataset.text = text;
        prompt.dataset.action = action;
        prompt.dataset.icon = promptIconSrc;
        const labelText = missingCredential ? getItemDisplayName(credential) + ' required' : text;
        prompt.setAttribute('aria-label', (action === 'e' ? 'E ' : action === 'space' ? 'Space ' : action === 'right_click' ? 'Right click ' : '') + labelText
          + (credential && !missingCredential ? ' ' + getItemDisplayName(credential) : ''));
      }
      const car = fuelCar;
      const subject = trunkCar ? this._vehicleTrunkPoint(trunkCar) : car ?? (this.mobile ? prop : null);
      const point = subject && this._worldToScreen(subject.x, subject.z);
      const anchor = point && this._internalScreenToClient(point.x, point.y + (trunkCar ? 0 : car?.stackHalfDepth ?? TILE / 2) * PPU);
      prompt.style.left = (anchor?.x ?? this.mouse.clientX) + 'px';
      prompt.style.top = (anchor ? anchor.y + 8 : this.mouse.clientY - 72) + 'px';
      prompt.style.bottom = 'auto';
      prompt.style.transform = anchor ? 'translateX(-50%)' : 'translate(-50%, -100%)';
    } else {
      this.el.interactPrompt.style.left = '';
      this.el.interactPrompt.style.top = '';
      this.el.interactPrompt.style.bottom = '';
      this.el.interactPrompt.style.transform = '';
    }
  }

  _checkGameOver() {
    if (!this.player.alive) this._endGame();
  }

  _endGame() {
    this.audio.lose();
    this._finishRaid(false);
  }

  _scheduleFrame() {
    if (this._frameRequest !== null) return;
    this._frameRequest = requestAnimationFrame((now) => {
      this._frameRequest = null;
      try {
        this._loop(now);
      } catch (error) {
        console.error('Raid frame failed:', error);
        if (this.running) {
          this._showPauseMenu();
          this.showWaveBanner('Raid interrupted', 4);
        } else {
          document.getElementById('raid-results').classList.add('hidden');
          this._showRaidBase(this.raidProfile, 'Could not display the raid result.');
        }
      }
    });
  }

  _loop(now) {
    if (!this.running || this.paused) return;
    const frameMs = Math.max(0, now - this.lastTime);
    const updateStart = performance.now();
    this._npcFrameMs = 0;
    const dt = Math.min(frameMs / 1000, 0.05);
    this.lastTime = now;
    const time = now / 1000;

    this._frameDt = dt;
    const vest = this.player.equipmentSlots[0];
    const backpack = this.player.equipmentSlots[1];
    const health = this.player.health;
    this._update(dt, time);
    this.inventoryUI.updatePendingUses(dt);
    this._updateWindowVault(dt);
    if (this.player.health < health) this._damageFlashUntil = time + 0.24;
    this._updateDamageEffects(time);
    if (vest !== this.player.equipmentSlots[0] || backpack !== this.player.equipmentSlots[1]) {
      this._spillLockedInventory();
      if (this.inventoryUI?.isOpen()) this.inventoryUI.render();
    }
    this._checkGameOver();
    if (this.running) this._updateExtraction(dt);
    if (!this.running || this.paused) return;
    if (now >= this.nextRaidCheckpointAt) {
      this._saveRaidCheckpoint();
      this.nextRaidCheckpointAt = now + 3000;
    }
    const renderStart = performance.now();
    this._draw(now);
    const renderEnd = performance.now();
    if (now >= (this._nextHudUpdate ?? 0)) {
      this._updateHUD();
      this._nextHudUpdate = now + 16;
    }
    const perf = this._perf ??= { frames: 0, total: 0, peak: 0, npcAi: 0, npcDraw: 0, drawTotal: 0, cpuTotal: 0, updated: now };
    perf.drawTotal += renderEnd - renderStart;
    perf.cpuTotal += renderStart - updateStart + performance.now() - renderEnd;
    if (frameMs > 0) {
      perf.frames++;
      perf.total += frameMs;
      perf.peak = Math.max(perf.peak, frameMs);
    }
    perf.npcAi += this._npcFrameMs;
    perf.npcDraw += this._npcDrawMs;
    if (now - perf.updated >= 500 && perf.total > 0) {
      const perfElement = this._perfElement ??= document.getElementById('raid-performance');
      const debugSetting = this._perfSetting ??= document.getElementById('raid-debug-enabled');
      perfElement.style.display = debugSetting?.checked === false ? 'none' : '';
      perfElement.textContent =
        `${Math.round(1000 * perf.frames / perf.total)} FPS · max ${perf.peak.toFixed(0)} ms\n`
        + `CPU ${(perf.cpuTotal / perf.frames).toFixed(1)} + draw ${(perf.drawTotal / perf.frames).toFixed(1)} ms avg\n`
        + `NPC AI ${(perf.npcAi / perf.frames).toFixed(2)} ms · ${this._npcDrawCount} drawn ${(perf.npcDraw / perf.frames).toFixed(2)} ms`;
      Object.assign(perf, { frames: 0, total: 0, peak: 0, npcAi: 0, npcDraw: 0, drawTotal: 0, cpuTotal: 0, updated: now });
    }
    this._scheduleFrame();
  }
}

try {
  window.game = new Game();
} catch (error) {
  console.error('Game startup failed:', error);
  document.getElementById('startup-error').classList.remove('hidden');
}
