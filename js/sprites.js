import { buildAuthoredLookup, renderLookup } from './characterLookup.js';
import { SPECIAL_AMMO } from './ammo.js';
import { DISPLAY_ONLY_GUNS } from './blueprints.js';
import { drawOutlinedCanvasText } from './pixelText.js';
import { customEnemies, customWeapons } from './customContent.js';
import { EQUIPMENT_ITEM_KEYS, equipmentSpritePath } from './equipment.js';
/**
 * Sprite loader — assets/{player,enemies,weapons,world,items,ui}/
 */

import { MATERIAL_KEYS, materialSpritePath } from './materials.js';

const MATERIAL_ASSET_PATHS = Object.fromEntries(
  MATERIAL_KEYS.map((key) => [key, materialSpritePath(key)]),
);

const DEAD_ENEMY_TYPES = ['spider', 'scout'];
const DEAD_ENEMY_ASSET_PATHS = Object.fromEntries(
  DEAD_ENEMY_TYPES.map(type => [`${type}_dead`, 'assets/enemies/zombies/walker/zombie_dead1.png']),
);

const CHARACTER_CLIPS = ['idle', 'walk', 'run'];
export const RAIDER_SPRITE_VARIANTS = [1, 2, 3];
const CHARACTER_LOOKUPS = [
  { path: 'lookup1', sheet: state => 'player_' + state },
  ...RAIDER_SPRITE_VARIANTS.map(variant => ({
    path: 'lookup' + (variant + 1),
    sheet: state => 'raider_' + state + variant,
  })),
  ...['backpack1', 'backpack2', 'backpack3', 'vest', 'hunting_vest', 'police_vest', 'military_vest']
    .map(gear => ({ path: gear, sheet: state => 'player_' + state + '_' + gear })),
];

const GUN_SPRITES = ['glock', 'm16', 'm870', 'm24', 'uzi', 'revolver', 'famas', 'fal'];
/** Pump / bolt guns use a dedicated mid-fire cycle strip. */
const GUN_CYCLE_SPRITES = ['m870', 'm24'];
const MELEE_SPRITES = ['knife', 'fire_axe', 'wooden_bat', 'crowbar', 'metal_bat', 'nailed_bat', 'machete', 'axe', 'shovel', 'broom'];
const UNARMED_SPRITES = ['hand', 'hand_rest'];
/** 16×16 inventory / GUI icons — weapon only, no hands (assets/items/weapons/{name}.png). */
export const ITEM_WEAPON_SPRITES = [...GUN_SPRITES, ...MELEE_SPRITES];

const WEAPON_ASSET_PATHS = (() => {
  const paths = {};
  for (const base of GUN_SPRITES) {
    paths[base] = `assets/weapons/${base}.png`;
    paths[`${base}_shot`] = `assets/weapons/${base}_shot.png`;
    paths[`${base}_reload`] = `assets/weapons/${base}_reload.png`;
  }
  for (const base of GUN_CYCLE_SPRITES) {
    paths[`${base}_cycle`] = `assets/weapons/${base}_cycle.png`;
  }
  for (const base of MELEE_SPRITES) {
    paths[base] = `assets/weapons/${base}.png`;
  }
  for (const base of UNARMED_SPRITES) {
    paths[base] = `assets/weapons/${base}.png`;
  }
  return paths;
})();

const ITEM_WEAPON_ASSET_PATHS = Object.fromEntries(
  ITEM_WEAPON_SPRITES.map((base) => [`item_${base}`, `assets/items/weapons/${base}.png`]),
);

const WORLD_FLOOR_SPRITES = ['floor_grass', 'floor_dirt', 'floor_road', 'floor_path'];

const WORLD_FOLIAGE_SPRITES = [
  'foliage_grass', 'foliage_grass2', 'foliage_grass3', 'foliage_grass4',
  'foliage_grass_tall', 'foliage_grass_tall2', 'foliage_pebble', 'foliage_pebble2', 'foliage_rock',
  'foliage_bush', 'foliage_bush2', 'foliage_tree', 'foliage_tree2', 'foliage_tree3',
];

const WORLD_ASSET_PATHS = Object.fromEntries([
  ['hatch_closed', 'assets/buildings/misc/hatch_closed.png'],
  ['hatch_open', 'assets/buildings/misc/hatch_open.png'],
  ...WORLD_FLOOR_SPRITES.map((n) => [n, `assets/buildings/floor/${n==='floor_grass'?'base_grass':n.replace(/^floor_/,'')}.png`]),
  ...WORLD_FOLIAGE_SPRITES.map((n) => [n, `assets/buildings/foliage/${n}.png`]),
]);

const BUILDING_ASSET_PATHS = Object.fromEntries([
  ['chest_crate', 'assets/buildings/chests/crate.png'],
  ['chest_millitary', 'assets/buildings/chests/millitary.png'],
  ['chest_military', 'assets/buildings/chests/millitary.png'],
  ['chest_wood', 'assets/buildings/chests/wood.png'],
  ['chest_metal', 'assets/buildings/chests/metal.png'],
  ['chest_rust', 'assets/buildings/chests/rust.png'],
  ['chest_moss', 'assets/buildings/chests/moss.png'],
  ['bld_floor_wood', 'assets/buildings/floor/wood.png'],
  ['bld_floor_wood_alt', 'assets/buildings/floor/wood_alt.png'],
  ['bld_floor_parket', 'assets/buildings/floor/parket.png'],
  ['bld_floor_parket_alt', 'assets/buildings/floor/parket_alt.png'],
  ['bld_floor_tiles', 'assets/buildings/floor/tiles.png'],
  ['bld_floor_tiles_alt', 'assets/buildings/floor/tiles_alt.png'],
  ['bld_wall_wood', 'assets/buildings/walls/wood.png'],
  ['bld_wall_brick', 'assets/buildings/walls/brick.png'],
  ['bld_wall_gray', 'assets/buildings/walls/gray.png'],
  ['bld_wall_blue', 'assets/buildings/walls/blue.png'],
  ['bld_window_blue', 'assets/buildings/windows/blue.png'],
  ['bld_window_brick', 'assets/buildings/windows/brick.png'],
  ['bld_window_gray', 'assets/buildings/windows/gray.png'],
  ['bld_window_white_wood', 'assets/buildings/windows/white_wood.png'],
  ['bld_window_wood', 'assets/buildings/windows/wood.png'],
  ['bld_wall_white_wood', 'assets/buildings/walls/white_wood.png'],
  ['bld_wall_ew', 'assets/buildings/walls/wall_ew.png'],
  ['bld_roof_brown', 'assets/buildings/roof/brown.png'],
  ['bld_roof_brown_edge', 'assets/buildings/roof/brown_edge.png'],
  ['bld_roof_red', 'assets/buildings/roof/red.png'],
  ['bld_roof_red_edge', 'assets/buildings/roof/red_edge.png'],
  ['bld_roof_blue', 'assets/buildings/roof/blue.png'],
  ['bld_roof_blue_edge', 'assets/buildings/roof/blue_edge.png'],
  ['bld_door_mat_wood', 'assets/buildings/doors/mat_wood.png'],
  ['bld_door_closed_wood', 'assets/buildings/doors/closed_wood.png'],
  ['bld_door_open_wood', 'assets/buildings/doors/open_wood.png'],
  ['bld_barrel_blue', 'assets/buildings/misc/barrel_blue.png'],
  ['bld_barrel_green', 'assets/buildings/misc/barrel_green.png'],
  ['bld_barrel_red', 'assets/buildings/misc/barrel_red.png'],
  ['bld_table', 'assets/buildings/misc/table.png'],
  ['bld_fridge', 'assets/buildings/misc/fridge.png'],
]);

const CORE_ASSETS = {
  spitter: 'assets/enemies/zombies/spitter/spitter.png',
  spitter_walk: 'assets/enemies/zombies/spitter/spitter_walk.png',
  spitter_run: 'assets/enemies/zombies/spitter/spitter_run.png',
  spitter_dead: 'assets/enemies/zombies/spitter/spitter_dead1.png',
  spider: 'assets/enemies/zombies/walker/zombie.png',
  spider_walk: 'assets/enemies/zombies/walker/zombie_walk.png',
  spider_run: 'assets/enemies/zombies/walker/zombie_run.png',
  zombie_dead1: 'assets/enemies/zombies/walker/zombie_dead1.png',
  zombie_dead2: 'assets/enemies/zombies/walker/zombie_dead2.png',
  zombie_dead3: 'assets/enemies/zombies/walker/zombie_dead3.png',
  ...MATERIAL_ASSET_PATHS,
  ...Object.fromEntries(Object.values(SPECIAL_AMMO).map(({sprite}) => [sprite, weaponItemSpritePath(sprite)])),
  ...Object.fromEntries(Object.keys(DISPLAY_ONLY_GUNS).map(key => ['item_' + key, weaponItemSpritePath(key)])),
  keycard1: materialSpritePath('keycard1'),
  keycard2: materialSpritePath('keycard2'),
  keycard3: materialSpritePath('keycard3'),
  archive_pack1: materialSpritePath('archive_pack1'),
  archive_pack2: materialSpritePath('archive_pack2'),
  archive_pack3: materialSpritePath('archive_pack3'),
  equipment_pack1: materialSpritePath('equipment_pack1'),
  equipment_pack2: materialSpritePath('equipment_pack2'),
  equipment_pack3: materialSpritePath('equipment_pack3'),
  industrial_pack1: materialSpritePath('industrial_pack1'),
  industrial_pack2: materialSpritePath('industrial_pack2'),
  industrial_pack3: materialSpritePath('industrial_pack3'),
  military_pack1: materialSpritePath('military_pack1'),
  military_pack2: materialSpritePath('military_pack2'),
  military_pack3: materialSpritePath('military_pack3'),
  radar_on:'assets/items/materials/radar_on.png',
  ...DEAD_ENEMY_ASSET_PATHS,
  ...WORLD_ASSET_PATHS,
  ...BUILDING_ASSET_PATHS,
  placed_gas_bottle: 'assets/buildings/misc/gas_bottle.png',
  placed_barbed_wire: 'assets/buildings/misc/barbed_wire.png',
  small_grenade: 'assets/items/small/grenade.png',
  small_flare: 'assets/items/small/flare.png',
  small_molotov: 'assets/items/small/molotov.png',
  small_mine: 'assets/items/small/mine.png',
  filling_circle: 'assets/ui/filling_circle.png',
  small_key: 'assets/items/small/key.png',
  small_keycard: 'assets/items/small/keycard.png',
  small_gas_bottle: 'assets/items/small/gas_bottle.png',
  small_barbed_wire: 'assets/items/small/barbed_wire.png',
  small_apple: 'assets/items/small/apple.png',
  small_bandage: 'assets/items/small/bandage.png',
  small_medkit: 'assets/items/small/medkit.png',
  small_vaccine: 'assets/items/small/adrenaline.png',
  small_armor_plate: 'assets/items/small/armor.png',
  grenade: 'assets/items/weapons/grenade.png',
  flare: 'assets/items/weapons/flare.png',
  molotov: 'assets/items/weapons/molotov.png',
  ammo: 'assets/items/weapons/pistol_ammo.png',
  pistol_ammo: 'assets/items/weapons/pistol_ammo.png',
  rifle_ammo: 'assets/items/weapons/rifle_ammo.png',
  shotgun_ammo: 'assets/items/weapons/shotgun_ammo.png',
  sniper_ammo: 'assets/items/weapons/sniper_ammo.png',
  bandage: 'assets/items/consumable/bandage.png',
  apple: 'assets/items/consumable/apple.png',
  medkit: 'assets/items/consumable/medkit.png',
  armor_plate: 'assets/items/consumable/armor_plate.png',
  vaccine: 'assets/items/consumable/vaccine.png',
  inv_lock: 'assets/items/misc/lock.png',
  bullet: 'assets/items/weapons/bullet.png',
  casing: 'assets/items/particles/casing.png',
  casing_red: 'assets/items/particles/casing_red.png',
  particle_spark: 'assets/items/particles/particle_spark.png',
  particle_smoke: 'assets/items/particles/particle_smoke.png',
  particle_fire: 'assets/items/particles/particle_fire.png',
  cursor: 'assets/ui/cursor.png',
  cursor_melee: 'assets/ui/cursor_melee.png',
  interaction_corners: 'assets/ui/interaction_corners.png',
  cursor_shotgun: 'assets/ui/cursor_shotgun.png',
  inv_cursor: 'assets/ui/inv_cursor.png',
  enemy_aggro: 'assets/ui/enemy_aggro.png',
  enemy_search: 'assets/ui/enemy_search.png',
};

/**
 * Flipbook animation settings — edit speeds here.
 * Sheets stack frames vertically (default): frame count = image height ÷ frameH.
 * If height is not divisible by frameH, strips are auto-detected from image width
 * (e.g. 16×160 = ten 16px-tall frames).
 *
 * fps — frames per second for time/elapsed playback (reload, cycle, idle loop).
 * frames — optional override if auto-detect is wrong.
 * frameW / frameH — pixel size of one frame (defaults: 24, or image width for thin strips).
 * duration — optional seconds to play a one-shot (overrides frames/fps).
 */
export const SPRITE_ANIM = {
  frameW: 24,
  frameH: 24,
  defaultFps: 8,
  sheets: {
    player_idle: { fps: 3, loop: true },
    player_walk: { fps: 10, loop: true },
    player_run: { fps: 14, loop: true },
    spitter_walk: { fps: 10, loop: true },
    spitter_run: { fps: 12, loop: true },
    spider_walk: { fps: 10, loop: true },
    spider_run: { fps: 12, loop: true },
    scout_walk: { fps: 6, loop: true, frameW: 32, frameH: 32 },
    scout_charge: { fps: 10, loop: false, frameW: 32, frameH: 32 },
    glock_reload: { fps: 10, loop: false, frameW: 24, frameH: 24 },
    m16_reload: { fps: 10, loop: false, frameW: 24, frameH: 24 },
    m870_reload: { fps: 10, loop: false, frameW: 24, frameH: 24 },
    m870_cycle: { fps: 10, loop: false, frameW: 24, frameH: 24 },
    m24_reload: { fps: 10, loop: false, frameW: 24, frameH: 24 },
    m24_cycle: { fps: 10, loop: false, frameW: 24, frameH: 24 },
    uzi_reload: { fps: 9, loop: false, frameW: 24, frameH: 24 },
    revolver_reload: { fps: 10, loop: false, frameW: 24, frameH: 24 },
    famas_reload: { fps: 10, loop: false, frameW: 24, frameH: 24 },
    fal_reload: { fps: 10, loop: false, frameW: 24, frameH: 24 },
    particle_smoke: { fps: 4, loop: false, frameW: 15, frameH: 15 },
    particle_spark: { fps: 5, loop: false, frameW: 15, frameH: 15 },
    particle_fire: { fps: 2, loop: false, frameW: 15, frameH: 15 },
    casing: { frameW: 4, frameH: 4, frames: 1 },
    casing_red: { frameW: 4, frameH: 4, frames: 1 },
    cursor: { frameW: 15, frameH: 15, frames: 1 },
    cursor_melee: { frameW: 15, frameH: 15, frames: 1 },
    cursor_shotgun: { frameW: 15, frameH: 15, frames: 1 },
    inv_cursor: { frameW: 16, frameH: 16, frames: 1 },
    enemy_aggro: { frameW: 16, frameH: 16, frames: 1 },
    enemy_search: { frameW: 16, frameH: 16, frames: 1 },
    ...Object.fromEntries(
      ITEM_WEAPON_SPRITES.map((base) => [`item_${base}`, { frameW: 16, frameH: 16, frames: 1 }]),
    ),
  },
};

/** Populated when sprites load — used for play duration before draw. */
export const loadedSheetMeta = {};

export const ASSET_PATHS = {
  ...Object.fromEntries(EQUIPMENT_ITEM_KEYS.map((key) => [`equip_${key}`, equipmentSpritePath(key)])),
  ...WEAPON_ASSET_PATHS,
  ...ITEM_WEAPON_ASSET_PATHS,
  ...CORE_ASSETS,
};

for (const [key, enemy] of Object.entries(customEnemies)) {
  ASSET_PATHS[key] = enemy.idle;
  ASSET_PATHS[`${key}_walk`] = enemy.walk;
  ASSET_PATHS[`${key}_dead`] = enemy.dead;
}
for (const [key, weapon] of Object.entries(customWeapons)) {
  ASSET_PATHS[key] = weapon.sprite;
  ASSET_PATHS[`${key}_shot`] = weapon.shot;
  ASSET_PATHS[`item_${key}`] = weapon.icon;
}

export const FLOOR_VARIANTS = ['floor', 'floor2', 'floor3', 'floor4'];
export const CRATE_VARIANTS = ['crate', 'crate2', 'crate3', 'crate4'];
export const ITEM_NATIVE_PX = 16;
export const CASING_NATIVE_PX = 4;
export const CHAR_NATIVE_PX = 20;
/** Character artwork was reduced from 24px to 20px; held art remains 24px. */
export const CHARACTER_SIZE_RATIO = CHAR_NATIVE_PX / 24;
export const SCOUT_NATIVE_PX = 32;
export const ENEMY_DRAW_SCALE = {
  spider: 1.53,
  spitter: 1.53,
  /** Match spider on-screen size: 24px art × 1.45 ≈ 32px art × this scale (slightly smaller). */
  scout: 1.6
};

export function getEnemyNativePx(type) {
  return customEnemies[type]?.frameSize ?? (type === 'scout' ? SCOUT_NATIVE_PX : CHAR_NATIVE_PX);
}

export function getEnemyDrawScale(type) {
  return customEnemies[type] ? CHAR_NATIVE_PX * 1.53 / customEnemies[type].frameSize : (ENEMY_DRAW_SCALE[type] ?? 1.53);
}
export const WEAPON_NATIVE_PX = 24;
export const PARTICLE_FX_NATIVE_PX = 15;
export const CURSOR_NATIVE_PX = 15;

export function getParticleFxSprite(kind) {
  if (kind === 'smoke') return 'particle_smoke';
  if (kind === 'fire') return 'particle_fire';
  return 'particle_spark';
}

/** Flipbook elapsed time from particle age (see withFxAnim in particles.js). */
export function getParticleFxAnim(p) {
  const max = p.lifeMax ?? p.life;
  return { elapsed: Math.max(0, max - p.life) + (p.animOffset ?? 0) };
}

export function spriteFeetOffset(nativePx, scale) {
  return nativePx * scale * 0.5;
}

export function weaponHoldSpritePath(sprite) {
  return `assets/weapons/${sprite}.png`;
}

/** 16×16 item icon for inventory / GUI / back-carry (no hands). */
export function weaponItemSpritePath(sprite) {
  return customWeapons[sprite]?.icon ?? `assets/items/weapons/${sprite}.png`;
}

/** SpriteBank key for a weapon item icon. */
export function weaponItemSpriteKey(sprite) {
  return `item_${sprite}`;
}

/** @deprecated use weaponHoldSpritePath for in-hand sprites */
export function weaponSpritePath(sprite) {
  return weaponHoldSpritePath(sprite);
}

const FALLBACK_SIZE = 16;
const CHAR_SIZE = 24;

const WALK_LEGS = [
  [{ x: 6, y: 11, w: 5, h: 8 }, { x: 14, y: 11, w: 5, h: 8 }],
  [{ x: 5, y: 12, w: 5, h: 6 }, { x: 15, y: 9, w: 5, h: 9 }],
  [{ x: 8, y: 11, w: 5, h: 8 }, { x: 12, y: 11, w: 5, h: 8 }],
  [{ x: 15, y: 9, w: 5, h: 9 }, { x: 5, y: 12, w: 5, h: 6 }],
];

const RUN_LEGS = [
  [{ x: 4, y: 13, w: 5, h: 5 }, { x: 16, y: 8, w: 5, h: 10 }],
  [{ x: 6, y: 11, w: 5, h: 8 }, { x: 14, y: 11, w: 5, h: 8 }],
  [{ x: 16, y: 8, w: 5, h: 10 }, { x: 4, y: 13, w: 5, h: 5 }],
  [{ x: 8, y: 10, w: 5, h: 7 }, { x: 12, y: 12, w: 5, h: 7 }],
];

const PLAYER_ANIM_RE = /^player_(walk|run)_(\d+)$/;

function getAnimSpec(name) {
  if (name.startsWith('custom_enemies_')) {
    const enemy = customEnemies[name.replace(/_(walk|dead)$/, '')];
    if (enemy) {
      const moving = name.endsWith('_walk');
      return { frameW: enemy.frameSize, frameH: enemy.frameSize, axis: enemy.axis, fps: enemy.fps, loop: moving,
        ...(moving ? {} : { frames: 1 }) };
    }
  }
  const raiderState = /^raider_(idle|walk|run)[1-3]$/.exec(name)?.[1];
  const playerState = /^player_(idle|walk|run)(?:_(?:backpack[1-3]|(?:(?:hunting|military|police)_)?vest))?$/.exec(name)?.[1];
  const state = playerState ?? raiderState;
  const spec = SPRITE_ANIM.sheets[state ? `player_${state}` : name] || {};
  if (state || /^(?:spider|spitter)(?:_walk|_run|_dead)?$/.test(name) || /^zombie_dead[1-3]$/.test(name)) {
    return { ...spec, frameW: CHAR_NATIVE_PX, frameH: CHAR_NATIVE_PX };
  }
  return spec;
}

function defaultFrameSize(name) {
  if (name.startsWith('item_')) return ITEM_NATIVE_PX;
  if (name === 'casing' || name === 'casing_red') return CASING_NATIVE_PX;
  if (name.startsWith('particle_')) return 15;
  if (name.startsWith('scout')) return SCOUT_NATIVE_PX;
  if (name.startsWith('player_') || name.startsWith('spider')) return CHAR_SIZE;
  if (GUN_SPRITES.some((b) => name === b || name.startsWith(`${b}_`))
    || MELEE_SPRITES.includes(name)
    || UNARMED_SPRITES.includes(name)) {
    return WEAPON_NATIVE_PX;
  }
  return SPRITE_ANIM.frameH;
}

/** 0-based frame index (4th frame on the revolver reload strip). */
export const REVOLVER_RELOAD_CASING_EJECT_FRAME = 3;

/** Current flipbook frame for a one-shot reload sheet from elapsed seconds. */
export function getReloadAnimFrame(sprite, elapsed) {
  const sheetName = `${sprite}_reload`;
  const meta = loadedSheetMeta[sheetName];
  const fps = meta?.fps ?? getAnimSpec(sheetName).fps ?? SPRITE_ANIM.defaultFps;
  const frameCount = meta?.frameCount ?? 12;
  const idx = Math.floor(Math.max(0, elapsed) * fps);
  return Math.min(idx, frameCount - 1);
}

/** Per-shell reload loop frames (1-based frame numbers from art sheets). */
export const INCREMENTAL_RELOAD_LOOP = {
  m870: { loop: [9, 10, 11, 12], shellSec: 0.5 },
  m24: { loop: [8, 9, 10], shellSec: 0.45 },
};

export function isIncrementalReloadSprite(sprite) {
  return sprite in INCREMENTAL_RELOAD_LOOP;
}

export function getIncrementalReloadSpec(sprite) {
  const cfg = INCREMENTAL_RELOAD_LOOP[sprite];
  if (!cfg) return null;
  const sheetName = `${sprite}_reload`;
  const meta = loadedSheetMeta[sheetName];
  const fps = meta?.fps ?? getAnimSpec(sheetName).fps ?? SPRITE_ANIM.defaultFps;
  const frameCount = meta?.frameCount ?? 12;
  const loop = cfg.loop.map((f) => Math.min(frameCount - 1, Math.max(0, f)));
  const loopStart = loop[0];
  const loopEnd = loop[loop.length - 1];
  return {
    loop,
    shellSec: cfg.shellSec,
    fps,
    frameCount,
    introEnd: Math.min(loopStart - 1, frameCount - 1),
    outroStart: Math.min(loopEnd + 1, frameCount - 1),
    outroEnd: frameCount - 1,
    hasIntro: loopStart > 0,
    hasOutro: loopEnd + 1 < frameCount,
  };
}

/** Resolve reload strip frame for incremental weapons. */
export function getIncrementalReloadFrame(sprite, inc, time) {
  if (!inc) return 0;
  const spec = getIncrementalReloadSpec(sprite);
  if (!spec) return 0;

  if (inc.phase === 'intro') {
    if (!spec.hasIntro) return 0;
    const introFrames = spec.introEnd + 1;
    const introDur = introFrames / spec.fps;
    const t = introDur > 0 ? Math.min(1, (time - inc.phaseStart) / introDur) : 1;
    return Math.min(spec.introEnd, Math.floor(t * introFrames));
  }

  if (inc.phase === 'loop') {
    const shellT = Math.max(0, Math.min(0.999, (time - inc.shellStart) / spec.shellSec));
    const idx = Math.min(spec.loop.length - 1, Math.floor(shellT * spec.loop.length));
    return spec.loop[idx];
  }

  if (inc.phase === 'outro') {
    if (!spec.hasOutro) return spec.loop[spec.loop.length - 1];
    const outroFrames = spec.outroEnd - spec.outroStart + 1;
    const outroDur = outroFrames / spec.fps;
    const t = outroDur > 0 ? Math.min(1, (time - inc.phaseStart) / outroDur) : 1;
    return spec.outroStart + Math.min(outroFrames - 1, Math.floor(t * outroFrames));
  }

  return 0;
}

/** Seconds to play a one-shot sheet (reload / cycle). */
export function getSheetPlayDuration(name) {
  const spec = getAnimSpec(name);
  if (spec.duration != null) return spec.duration;
  const loaded = loadedSheetMeta[name];
  const frames = loaded?.frameCount ?? spec.frames ?? 1;
  const fps = spec.fps ?? loaded?.fps ?? SPRITE_ANIM.defaultFps;
  return frames / fps;
}

function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function drawPlayerFrame(g, leftLeg, rightLeg) {
  px(g, 8, 3, 9, 8, '#4a8090');
  px(g, 9, 1, 6, 3, '#d4a878');
  px(g, leftLeg.x, leftLeg.y, leftLeg.w, leftLeg.h, '#2a5060');
  px(g, rightLeg.x, rightLeg.y, rightLeg.w, rightLeg.h, '#2a5060');
  px(g, 9, 11, 6, 6, '#3a6070');
}

function drawSpiderFrame(g, leftLeg, rightLeg, leftArm, rightArm) {
  px(g, 8, 3, 9, 8, '#5a6068');
  px(g, 9, 1, 6, 3, '#707880');
  px(g, 8, 5, 3, 3, '#c03030');
  px(g, 14, 5, 3, 3, '#c03030');
  px(g, leftLeg.x, leftLeg.y, leftLeg.w, leftLeg.h, '#404850');
  px(g, rightLeg.x, rightLeg.y, rightLeg.w, rightLeg.h, '#404850');
  px(g, leftArm.x, leftArm.y, leftArm.w, leftArm.h, '#505860');
  px(g, rightArm.x, rightArm.y, rightArm.w, rightArm.h, '#505860');
}

function buildPlayerFallback(kind, frame) {
  const c = makeCanvas(CHAR_SIZE, CHAR_SIZE);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  let legs = WALK_LEGS[0];
  if (kind === 'walk') legs = WALK_LEGS[(frame - 1) % 4];
  else if (kind === 'run') legs = RUN_LEGS[(frame - 1) % 4];
  drawPlayerFrame(g, legs[0], legs[1]);
  px(g, CHAR_SIZE - 6, 1, 5, 5, '#e09030');
  return c;
}

function buildPlayerStripFallback(kind) {
  const frames = 4;
  const c = makeCanvas(CHAR_SIZE, CHAR_SIZE * frames);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  for (let i = 0; i < frames; i++) {
    const frame = buildPlayerFallback(kind, i + 1);
    g.drawImage(frame, 0, i * CHAR_SIZE);
  }
  return c;
}

function buildSpiderWalkStripFallback() {
  const frames = [
    [
      { x: 5, y: 12, w: 5, h: 6 }, { x: 15, y: 9, w: 5, h: 9 },
      { x: 3, y: 9, w: 3, h: 5 }, { x: 18, y: 6, w: 3, h: 8 },
    ],
    [
      { x: 8, y: 11, w: 5, h: 8 }, { x: 12, y: 11, w: 5, h: 8 },
      { x: 5, y: 8, w: 3, h: 6 }, { x: 17, y: 8, w: 3, h: 6 },
    ],
    [
      { x: 15, y: 9, w: 5, h: 9 }, { x: 5, y: 12, w: 5, h: 6 },
      { x: 18, y: 6, w: 3, h: 8 }, { x: 3, y: 9, w: 3, h: 5 },
    ],
    [
      { x: 8, y: 10, w: 5, h: 7 }, { x: 12, y: 12, w: 5, h: 7 },
      { x: 6, y: 7, w: 3, h: 7 }, { x: 16, y: 9, w: 3, h: 6 },
    ],
  ];
  const c = makeCanvas(CHAR_SIZE, CHAR_SIZE * frames.length);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  for (let i = 0; i < frames.length; i++) {
    const fc = makeCanvas(CHAR_SIZE, CHAR_SIZE);
    const fg = fc.getContext('2d');
    fg.imageSmoothingEnabled = false;
    const f = frames[i];
    drawSpiderFrame(fg, f[0], f[1], f[2], f[3]);
    g.drawImage(fc, 0, i * CHAR_SIZE);
  }
  return c;
}

function drawDeadEnemyFrame(g, type) {
  const body = type === 'scout' ? '#4a5058' : '#3a4a50';
  const dark = type === 'scout' ? '#2a3038' : '#243038';
  px(g, 4, 15, 16, 4, '#1a1814');
  px(g, 6, 11, 12, 5, body);
  px(g, 7, 9, 10, 3, dark);
  px(g, 5, 13, 3, 2, '#181410');
  px(g, 16, 12, 3, 2, '#181410');
}

function buildCharFallback(name) {
  if (name === 'player_idle') return buildPlayerFallback('idle', 1);
  if (name === 'player_walk') return buildPlayerStripFallback('walk');
  if (name === 'player_run') return buildPlayerStripFallback('run');
  if (name === 'spider_walk') return buildSpiderWalkStripFallback();

  const deadMatch = name.match(/^(spider|scout)_dead$/);
  if (deadMatch) {
    const c = makeCanvas(CHAR_SIZE, CHAR_SIZE);
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    drawDeadEnemyFrame(g, deadMatch[1]);
    return c;
  }

  const animMatch = name.match(PLAYER_ANIM_RE);
  if (animMatch) {
    return buildPlayerFallback(animMatch[1], Number(animMatch[2]));
  }

  const c = makeCanvas(CHAR_SIZE, CHAR_SIZE);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;

  switch (name) {
    case 'spider':
      drawSpiderFrame(g,
        { x: 6, y: 11, w: 5, h: 8 }, { x: 14, y: 11, w: 5, h: 8 },
        { x: 5, y: 8, w: 3, h: 6 }, { x: 17, y: 8, w: 3, h: 6 });
      break;
    case 'spider_walk1':
      drawSpiderFrame(g,
        { x: 5, y: 12, w: 5, h: 6 }, { x: 15, y: 9, w: 5, h: 9 },
        { x: 3, y: 9, w: 3, h: 5 }, { x: 18, y: 6, w: 3, h: 8 });
      break;
    case 'spider_walk2':
      drawSpiderFrame(g,
        { x: 8, y: 11, w: 5, h: 8 }, { x: 12, y: 11, w: 5, h: 8 },
        { x: 5, y: 8, w: 3, h: 6 }, { x: 17, y: 8, w: 3, h: 6 });
      break;
    case 'spider_walk3':
      drawSpiderFrame(g,
        { x: 15, y: 9, w: 5, h: 9 }, { x: 5, y: 12, w: 5, h: 6 },
        { x: 18, y: 6, w: 3, h: 8 }, { x: 3, y: 9, w: 3, h: 5 });
      break;
    case 'spider_walk4':
      drawSpiderFrame(g,
        { x: 8, y: 10, w: 5, h: 7 }, { x: 12, y: 12, w: 5, h: 7 },
        { x: 6, y: 7, w: 3, h: 7 }, { x: 16, y: 9, w: 3, h: 6 });
      break;
    default:
      px(g, 0, 0, CHAR_SIZE, CHAR_SIZE, '#ff00ff');
  }
  return c;
}

function addMuzzleFlash(g, o) {
  px(g, 9 + o, 1 + o, 2, 2, '#ffe060');
  px(g, 8 + o, 2 + o, 4, 2, '#ff9030');
  px(g, 10 + o, 0 + o, 2, 2, '#ffffff');
}

function drawGunArt(g, base, o) {
  switch (base) {
    case 'glock':
      px(g, 4 + o, 6 + o, 8, 3, '#606870');
      px(g, 9 + o, 5 + o, 4, 4, '#4a3828');
      px(g, 3 + o, 8 + o, 3, 4, '#5a4030');
      break;
    case 'm16':
    case 'famas':
      px(g, 2 + o, 6 + o, 12, 3, '#707880');
      px(g, 10 + o, 5 + o, 4, 2, '#3a4048');
      px(g, 1 + o, 7 + o, 4, 5, '#5a4030');
      if (base === 'famas') px(g, 3 + o, 5 + o, 10, 2, '#4a6850');
      break;
    case 'fal':
      px(g, 1 + o, 6 + o, 13, 3, '#686868');
      px(g, 11 + o, 5 + o, 4, 2, '#3a4048');
      px(g, 1 + o, 7 + o, 5, 5, '#6a4830');
      break;
    case 'm870':
      px(g, 1 + o, 6 + o, 13, 4, '#6a5038');
      px(g, 3 + o, 5 + o, 10, 2, '#3a3028');
      px(g, 11 + o, 6 + o, 3, 2, '#909098');
      break;
    case 'm24':
      px(g, 0 + o, 6 + o, 15, 2, '#3a4048');
      px(g, 4 + o, 4 + o, 6, 3, '#2a3038');
      px(g, 12 + o, 5 + o, 3, 2, '#f0a030');
      break;
    case 'uzi':
      px(g, 4 + o, 7 + o, 8, 4, '#505860');
      px(g, 6 + o, 5 + o, 5, 3, '#3a4048');
      px(g, 5 + o, 10 + o, 4, 3, '#5a4030');
      break;
    case 'revolver':
      px(g, 5 + o, 6 + o, 7, 3, '#606870');
      px(g, 8 + o, 5 + o, 5, 5, '#4a3828');
      px(g, 6 + o, 9 + o, 4, 4, '#5a4030');
      break;
    default:
      px(g, 2 + o, 6 + o, 12, 3, '#707880');
      px(g, 1 + o, 7 + o, 4, 5, '#5a4030');
  }
}

function buildWeaponAnimStripFallback(name) {
  const reloadMatch = name.match(/^(.+)_reload$/);
  const cycleMatch = name.match(/^(.+)_cycle$/);
  const base = reloadMatch?.[1] || cycleMatch?.[1] || 'm16';
  const inc = reloadMatch && INCREMENTAL_RELOAD_LOOP[base];
  const frames = inc ? Math.max(14, inc.loop[inc.loop.length - 1] + 2) : 3;
  const c = makeCanvas(CHAR_SIZE, CHAR_SIZE * frames);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const o = 4;
  for (let i = 0; i < frames; i++) {
    const fc = makeCanvas(CHAR_SIZE, CHAR_SIZE);
    const fg = fc.getContext('2d');
    fg.imageSmoothingEnabled = false;
    drawGunArt(fg, base, o);
    if (reloadMatch) {
      px(fg, 8 + o, 10 + o + i, 3, 4 - i, '#d4b030');
      px(fg, 1 + o, 10 + o, 4, 3 + i, '#5a4030');
    }
    if (cycleMatch) {
      const pump = i === 1 ? 2 : i === 2 ? 0 : 1;
      px(fg, 1 + o, 4 + o + pump, 5, 3, '#8a6848');
    }
    g.drawImage(fc, 0, i * CHAR_SIZE);
  }
  return c;
}

function buildWeaponItemFallback(sprite) {
  const c = makeCanvas(ITEM_NATIVE_PX, ITEM_NATIVE_PX);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const o = 1;
  if (GUN_SPRITES.includes(sprite)) {
    drawGunArt(g, sprite, o);
  } else if (MELEE_SPRITES.includes(sprite)) {
    switch (sprite) {
      case 'knife':
        px(g, 7 + o, 2 + o, 2, 9, '#c0c4cc');
        px(g, 6 + o, 9 + o, 4, 3, '#5a4030');
        px(g, 7 + o, 1 + o, 2, 2, '#e8ecf0');
        break;
      case 'fire_axe':
        px(g, 4 + o, 1 + o, 8, 5, '#a03028');
        px(g, 5 + o, 0 + o, 6, 2, '#c84838');
        px(g, 7 + o, 6 + o, 2, 9, '#5a4030');
        break;
      case 'wooden_bat':
        px(g, 7 + o, 0 + o, 3, 13, '#8a6840');
        px(g, 6 + o, 1 + o, 5, 11, '#6a5030');
        px(g, 8 + o, 12 + o, 2, 2, '#4a3828');
        break;
      case 'crowbar':
        px(g, 7 + o, 0 + o, 2, 12, '#707880');
        px(g, 5 + o, 0 + o, 4, 3, '#9098a0');
        px(g, 6 + o, 11 + o, 4, 2, '#606870');
        break;
      default:
        px(g, 0, 0, ITEM_NATIVE_PX, ITEM_NATIVE_PX, '#ff00ff');
    }
  } else {
    px(g, 0, 0, ITEM_NATIVE_PX, ITEM_NATIVE_PX, '#ff00ff');
  }
  return c;
}

function buildWeaponFallback(name) {
  if (name.endsWith('_reload') || name.endsWith('_cycle')) {
    return buildWeaponAnimStripFallback(name);
  }
  const c = makeCanvas(CHAR_SIZE, CHAR_SIZE);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const o = 4;
  const isShot = name.endsWith('_shot');
  const base = isShot ? name.slice(0, -5) : name;
  drawGunArt(g, base, o);
  if (isShot) addMuzzleFlash(g, o);
  return c;
}

function buildMeleeFallback(name) {
  const c = makeCanvas(CHAR_SIZE, CHAR_SIZE);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const o = 4;

  switch (name) {
    case 'knife':
      px(g, 8 + o, 4 + o, 2, 9, '#c0c4cc');
      px(g, 7 + o, 11 + o, 4, 3, '#5a4030');
      px(g, 8 + o, 3 + o, 2, 2, '#e8ecf0');
      break;
    case 'fire_axe':
      px(g, 6 + o, 3 + o, 8, 5, '#a03028');
      px(g, 7 + o, 2 + o, 6, 2, '#c84838');
      px(g, 9 + o, 8 + o, 2, 10, '#5a4030');
      break;
    case 'wooden_bat':
      px(g, 9 + o, 2 + o, 3, 14, '#8a6840');
      px(g, 8 + o, 3 + o, 5, 12, '#6a5030');
      px(g, 10 + o, 15 + o, 2, 3, '#4a3828');
      break;
    case 'crowbar':
      px(g, 9 + o, 2 + o, 2, 13, '#707880');
      px(g, 7 + o, 2 + o, 4, 3, '#9098a0');
      px(g, 8 + o, 14 + o, 4, 2, '#606870');
      break;
    case 'hand':
      px(g, 8 + o, 6 + o, 5, 6, '#c8a888');
      px(g, 9 + o, 4 + o, 3, 3, '#d8b898');
      px(g, 10 + o, 3 + o, 2, 2, '#e0c4a8');
      px(g, 7 + o, 10 + o, 2, 3, '#b09070');
      break;
    default:
      px(g, 0, 0, CHAR_SIZE, CHAR_SIZE, '#ff00ff');
  }
  return c;
}

function buildParticleFxFallback(name) {
  const s = 8;
  const c = makeCanvas(s, s);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  if (name === 'particle_spark') {
    px(g, 3, 0, 2, 8, '#fff8c0');
    px(g, 0, 3, 8, 2, '#ffe880');
    px(g, 3, 3, 2, 2, '#ffffff');
    px(g, 1, 1, 2, 2, '#68d8ff');
    px(g, 5, 5, 2, 2, '#fff4a0');
  } else if (name === 'particle_smoke') {
    px(g, 1, 2, 6, 5, '#686870');
    px(g, 2, 1, 4, 6, '#787880');
    px(g, 2, 3, 4, 3, '#505860');
    px(g, 0, 3, 2, 3, '#606870');
    px(g, 6, 3, 2, 3, '#606870');
  } else if (name === 'particle_fire') {
    px(g, 3, 0, 2, 2, '#ffe060');
    px(g, 2, 2, 4, 3, '#ffc030');
    px(g, 3, 2, 2, 2, '#fff8a0');
    px(g, 2, 4, 4, 2, '#ff9040');
    px(g, 3, 5, 2, 3, '#ff6020');
    px(g, 1, 5, 2, 2, '#ff3018');
    px(g, 5, 5, 2, 2, '#ff3018');
  }
  return c;
}

function buildFoliageTreeFallback(name) {
  const c = makeCanvas(24, 24);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const trunk = name === 'foliage_tree3' ? '#4a3020' : '#5a3828';
  const leafA = name === 'foliage_tree2' ? '#4a8a40' : '#3a7a34';
  const leafB = name === 'foliage_tree3' ? '#2a5a28' : '#5aaa48';
  px(g, 10, 14, 4, 10, trunk);
  px(g, 4, 4, 16, 12, leafA);
  px(g, 6, 2, 12, 8, leafB);
  px(g, 8, 6, 8, 6, leafA);
  return c;
}

function buildBuildingPropFallback(name) {
  const c = makeCanvas(16, 32);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  if (name === 'bld_fridge') {
    px(g, 2, 0, 12, 32, '#d8dce0');
    px(g, 3, 1, 10, 14, '#eef2f6');
    px(g, 3, 17, 10, 14, '#eef2f6');
    px(g, 11, 6, 2, 4, '#303030');
    px(g, 11, 22, 2, 4, '#303030');
    px(g, 2, 15, 12, 2, '#a8acb0');
    return c;
  }
  if (name === 'bld_table') {
    px(g, 1, 8, 14, 4, '#8a5a30');
    px(g, 2, 9, 12, 2, '#b87840');
    px(g, 3, 12, 2, 8, '#5a3818');
    px(g, 11, 12, 2, 8, '#5a3818');
    return c;
  }
  if (name.startsWith('bld_barrel')) {
    px(g, 3, 2, 10, 12, '#4a6a9a');
    px(g, 4, 3, 8, 10, '#5a7aaa');
    px(g, 3, 6, 10, 2, '#304060');
    return c;
  }
  px(g, 2, 2, 12, 12, '#7a7a80');
  return c;
}

function buildFallback(name) {
  if (name.startsWith('item_')) {
    return buildWeaponItemFallback(name.slice(5));
  }
  if (name === 'foliage_tree' || name === 'foliage_tree2' || name === 'foliage_tree3') {
    return buildFoliageTreeFallback(name);
  }
  if (name.startsWith('bld_')) return buildBuildingPropFallback(name);
  if (name.startsWith('floor_') || name.startsWith('foliage_')) return null;
  if (name.startsWith('player_') || name.startsWith('spider') || name.startsWith('scout')) {
    return buildCharFallback(name);
  }
  if (name.startsWith('particle_')) {
    return buildParticleFxFallback(name);
  }
  if (GUN_SPRITES.some((b) => name === b || name.startsWith(`${b}_`))
    || MELEE_SPRITES.includes(name)) {
    return buildWeaponFallback(name);
  }
  if (MELEE_SPRITES.includes(name) || UNARMED_SPRITES.includes(name)) {
    return buildMeleeFallback(name);
  }

  const c = makeCanvas(FALLBACK_SIZE, FALLBACK_SIZE);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;

  switch (name) {
    case 'wall':
      px(g, 0, 0, 16, 16, '#8a8580');
      px(g, 1, 1, 14, 2, '#f0a030');
      px(g, 2, 4, 12, 10, '#6a6560');
      break;
    case 'floor':
      px(g, 0, 0, 16, 16, '#4a6a52');
      px(g, 0, 0, 7, 7, '#3a5a42');
      px(g, 9, 9, 7, 7, '#5a7a62');
      break;
    case 'floor2':
      px(g, 0, 0, 16, 16, '#456248');
      px(g, 2, 2, 6, 6, '#3a5540');
      px(g, 10, 8, 6, 6, '#567a58');
      break;
    case 'floor3':
      px(g, 0, 0, 16, 16, '#526a50');
      px(g, 8, 0, 8, 8, '#425a40');
      px(g, 0, 8, 8, 8, '#627a60');
      break;
    case 'floor4':
      px(g, 0, 0, 16, 16, '#3e5a46');
      px(g, 4, 4, 8, 8, '#4d6b52');
      px(g, 0, 0, 4, 16, '#354f3c');
      break;
    case 'ammo':
      px(g, 3, 4, 10, 9, '#3a8a44');
      px(g, 5, 6, 6, 4, '#ffee44');
      break;
    case 'bandage':
      px(g, 2, 2, 12, 12, '#f0ece8');
      px(g, 6, 4, 4, 8, '#ff3030');
      px(g, 4, 6, 8, 4, '#ff3030');
      break;
    case 'bullet':
      px(g, 7, 4, 2, 8, '#ffe040');
      break;
    case 'casing':
      px(g, 4, 6, 8, 4, '#d4b030');
      px(g, 5, 5, 6, 1, '#e8cc50');
      px(g, 4, 10, 8, 1, '#a08018');
      px(g, 11, 7, 1, 2, '#806010');
      break;
    case 'casing_red':
      px(g, 4, 6, 8, 4, '#c83828');
      px(g, 5, 5, 6, 1, '#e85040');
      px(g, 4, 10, 8, 1, '#8a2018');
      px(g, 11, 7, 1, 2, '#601010');
      break;
    case 'crate':
      px(g, 2, 4, 12, 10, '#9a7048');
      px(g, 3, 5, 10, 2, '#7a5038');
      break;
    case 'crate2':
      px(g, 2, 4, 12, 10, '#8a6040');
      px(g, 3, 5, 10, 2, '#6a4828');
      px(g, 5, 7, 6, 4, '#a07850');
      break;
    case 'crate3':
      px(g, 1, 3, 14, 11, '#7a5838');
      px(g, 2, 4, 12, 2, '#5a4028');
      px(g, 4, 8, 8, 4, '#9a7858');
      break;
    case 'crate4':
      px(g, 3, 5, 10, 9, '#6a5030');
      px(g, 4, 6, 8, 3, '#4a3820');
      px(g, 2, 3, 3, 3, '#8a6848');
      break;
    case 'cursor':
      px(g, 7, 2, 2, 12, '#f0a030');
      px(g, 2, 7, 12, 2, '#f0a030');
      px(g, 6, 6, 4, 4, '#ffe880');
      break;
    case 'cursor_melee':
      px(g, 7, 1, 2, 14, '#e85050');
      px(g, 3, 7, 10, 2, '#e85050');
      px(g, 6, 6, 4, 4, '#ff9090');
      px(g, 2, 2, 3, 3, '#c03030');
      px(g, 11, 2, 3, 3, '#c03030');
      px(g, 2, 11, 3, 3, '#c03030');
      px(g, 11, 11, 3, 3, '#c03030');
      break;
    case 'cursor_shotgun':
      px(g, 7, 1, 2, 14, '#f0a030');
      px(g, 1, 7, 14, 2, '#f0a030');
      px(g, 5, 5, 6, 6, '#ffe880');
      px(g, 3, 3, 2, 2, '#c88828');
      px(g, 11, 3, 2, 2, '#c88828');
      px(g, 3, 11, 2, 2, '#c88828');
      px(g, 11, 11, 2, 2, '#c88828');
      break;
    case 'enemy_aggro':
      px(g, 7, 2, 2, 10, '#e04040');
      px(g, 5, 4, 6, 6, '#e04040');
      px(g, 6, 12, 4, 2, '#e04040');
      break;
    case 'enemy_search':
      px(g, 3, 4, 10, 8, '#c88828');
      px(g, 5, 6, 6, 4, '#f0d060');
      px(g, 7, 2, 2, 3, '#c88828');
      break;
    default:
      px(g, 0, 0, 16, 16, '#ff00ff');
  }
  return c;
}

/** Deadzone around north/south facings — avoids rapid flipX toggling (degrees from ±Z). */
export const FLIP_DEADZONE_DEG = 12;
export const FLIP_X_DEADZONE = Math.sin((FLIP_DEADZONE_DEG * Math.PI) / 180);

export function resolveFlipX(angle, prevFlip = false) {
  const s = Math.sin(angle);
  if (s > FLIP_X_DEADZONE) return false;
  if (s < -FLIP_X_DEADZONE) return true;
  return prevFlip;
}

export function isLookingRight(angle) {
  return Math.sin(angle) > FLIP_X_DEADZONE;
}

export function getFlipXFromAngle(angle, prevFlip = false) {
  return resolveFlipX(angle, prevFlip);
}

export function getPlayerFlipX(player) {
  return resolveFlipX(player.angle, player._flipX ?? false);
}

function getMoveSide(moveDirX) {
  if (moveDirX < -0.12) return 'l';
  if (moveDirX > 0.12) return 'r';
  return null;
}

export function isMovingForward(player) {
  const moveSide = getMoveSide(player.moveDirX ?? 0);
  if (!moveSide) return true;
  const lookRight = isLookingRight(player.angle);
  return (lookRight && moveSide === 'r') || (!lookRight && moveSide === 'l');
}

/** Melee / hand sprites use a fixed horizontal draw angle; flipX handles left vs right. */
export const ENEMY_STATUS_ICON_SCALE = 2;
export const MELEE_SIDE_HOLD_DIST = 0.72 * CHARACTER_SIZE_RATIO;
const MELEE_SPRITE_ANGLE = Math.PI / 2;

export function getMeleeHoldPose(player, lunge = 0) {
  const flipX = getPlayerFlipX(player);
  const sideAngle = flipX ? -Math.PI / 2 : Math.PI / 2;
  const dist = MELEE_SIDE_HOLD_DIST + lunge;
  return {
    angle: MELEE_SPRITE_ANGLE,
    flipX,
    worldX: player.x + Math.sin(sideAngle) * dist,
    worldZ: player.z + Math.cos(sideAngle) * dist,
  };
}

/** Unarmed fist — fixed horizontal art; position shifts forward with body facing. */
export const HAND_HOLD_DIST = 0.49 * CHARACTER_SIZE_RATIO;

export function getHandHoldPose(player, punchExtend = 0) {
  const flipX = getPlayerFlipX(player);
  const dist = HAND_HOLD_DIST + punchExtend;
  return {
    angle: MELEE_SPRITE_ANGLE,
    flipX,
    worldX: player.x + Math.sin(player.angle) * dist,
    worldZ: player.z + Math.cos(player.angle) * dist,
  };
}

export function getPlayerSheet(player, moving = player.isMoving) {
  const state = !moving ? 'idle' : player.isSprinting ? 'run' : 'walk';
  return player.spriteVariant ? `raider_${state}${player.spriteVariant}` : `player_${state}`;
}

/** Animation state for flipbook player sheets. */
export function getPlayerAnim(player, time = 0, moving = player.isMoving) {
  if (!moving) return { time };
  return {
    phase: player.walkPhase,
    reverse: !isMovingForward(player),
  };
}

/** Vertical screen offset (negative = up) — snappy step: quick lift, harsh landing. */
export function getWalkBounceY(walkPhase, moving, amp = 1.8) {
  if (!moving) return 0;
  const t = (walkPhase % 2) / 2;
  if (t < 0.22) {
    return -Math.pow(t / 0.22, 0.55) * amp;
  }
  const u = (t - 0.22) / 0.78;
  return -amp + amp * Math.pow(u, 2.8);
}

export function getPlayerBounceY(player) {
  if (!player.isMoving) return 0;
  return -(player.isSprinting ? 1.25 : 0.65) * (1 - Math.cos(player.walkPhase * Math.PI));
}

/** Subtle idle bob for held weapon — syncs with standing/breathing (screen px, negative = up). */
export const IDLE_BREATH_AMP = 1.1;
export const IDLE_BREATH_HZ = 0.42;

export function getPlayerIdleBreathY(player, time = 0) {
  if (player.isMoving || player.isMeleeAnimating?.(time)) return 0;
  const phase = time * Math.PI * 2 * IDLE_BREATH_HZ;
  // Cosine — zero velocity at inhale/exhale peaks (smoother than raw sine steps).
  return -Math.cos(phase) * IDLE_BREATH_AMP;
}

/** Reload pose — barrel raised while magging. */
export const RELOAD_AIM_ANGLE = -Math.PI / 4;
export const RELOAD_AIM_RAISE_SEC = 0.22;
export const RELOAD_AIM_LOWER_SEC = 0.12;
/** Screen pixels in front of player center while reloading (follows facing). */
export const RELOAD_HOLD_FORWARD_PX = 11 * CHARACTER_SIZE_RATIO;

function easeOutCubic(t) {
  const p = Math.max(0, Math.min(1, t));
  return 1 - (1 - p) ** 3;
}

/** Reload hold anchor — slightly in front of the player sprite. */
export function getReloadHoldScreenX(playerCenterX, flipX) {
  return playerCenterX + (flipX ? -RELOAD_HOLD_FORWARD_PX : RELOAD_HOLD_FORWARD_PX);
}

/** Gun tilts up/down; flipX uses the same deadzone as the player body. */
export function gunAimTransform(worldAngle, prevFlip = false) {
  const flipX = resolveFlipX(worldAngle, prevFlip);
  const angle = Math.asin(Math.max(-1, Math.min(1, Math.cos(worldAngle))));
  return { angle, flipX };
}

/** Vertical aim shifts hold point — up = forward, down = back (world units). */
export const GUN_PIVOT_TILT_SHIFT = CHARACTER_SIZE_RATIO;

export function gunPivotHoldOffset(aimAngle) {
  const t = aimAngle / (Math.PI / 2);
  return -t * GUN_PIVOT_TILT_SHIFT;
}

function reloadTiltAtFull() {
  return RELOAD_AIM_ANGLE;
}

/**
 * Reload pose blend — animates gun to player center + fixed tilt, then back.
 * blend: 0 = normal hold offset, 1 = centered reload pose.
 */
export function getReloadPoseBlend(player, time = 0) {
  if (player.isMeleeActive()) return null;
  const ra = player.reloadAim;
  if (!ra) return null;
  const aim = gunAimTransform(player.angle, player._flipX ?? false);
  const reloadTilt = reloadTiltAtFull();

  if (player.weapon?.reloading) {
    const t = easeOutCubic(Math.min(1, (time - player.weapon.reloadStart) / RELOAD_AIM_RAISE_SEC));
    return {
      blend: t,
      angle: ra.fromAngle + (reloadTilt - ra.fromAngle) * t,
      flipX: aim.flipX,
    };
  }

  if (ra.phase === 'lower') {
    const t = easeOutCubic(Math.min(1, (time - ra.lowerStart) / RELOAD_AIM_LOWER_SEC));
    if (t >= 1) ra.phase = 'idle';
    return {
      blend: 1 - t,
      angle: reloadTilt + (aim.angle - reloadTilt) * t,
      flipX: aim.flipX,
    };
  }

  return null;
}

/** @deprecated use getReloadPoseBlend */
export function getHeldWeaponAim(player, time = 0) {
  const aim = gunAimTransform(player.angle, player._flipX ?? false);
  const pose = getReloadPoseBlend(player, time);
  if (pose) return { angle: pose.angle, flipX: pose.flipX };
  return aim;
}

export function getFloorVariant(tx, tz) {
  const n = Math.sin(tx * 12.9898 + tz * 78.233) * 43758.5453;
  const n2 = Math.sin(tx * 39.346 + tz * 11.135) * 15731.743;
  const h = (n - Math.floor(n) + n2 - Math.floor(n2)) * 0.5;
  if (h < 0.58) return 'floor';
  if (h < 0.76) return 'floor2';
  if (h < 0.88) return 'floor3';
  return 'floor4';
}

export function getCrateVariant(x, z) {
  const h = (Math.round(x * 10) * 83492791) ^ (Math.round(z * 10) * 19349669);
  return CRATE_VARIANTS[Math.abs(h) % CRATE_VARIANTS.length];
}

export function getWalkSheet(base, moving) {
  if (!moving) return base;
  return `${base}_walk`;
}

/** Enemy body sheet — scout uses charge strip while winding up / firing. */
export function getEnemyBodySheet(type, moving, shootPhase = null) {
  if (type === 'scout') {
    if (shootPhase === 'charging' || shootPhase === 'firing') return 'scout_charge';
    return getWalkSheet('scout', moving);
  }
  return getWalkSheet(type, moving);
}

/** Flipbook timing for enemy body sheets — scout walk uses elapsed walkPhase at sheet fps. */
export function getEnemyBodyAnim(type, moving, shootPhase, time = 0, chargeAnimStart = null) {
  if (type === 'scout' && (shootPhase === 'charging' || shootPhase === 'firing')) {
    const elapsed = chargeAnimStart != null ? Math.max(0, time - chargeAnimStart) : 0;
    return { elapsed };
  }
  return getWalkAnim(moving, time);
}

/** Time-based flipbook anim for walk sheets (respects SPRITE_ANIM fps). */
export function getWalkAnim(moving, time = 0, phase = null) {
  if (!moving) return null;
  if (phase != null) return { phase };
  return { time };
}

/** @deprecated use getWalkSheet + getWalkAnim */
export function getWalkSprite(base, phase, moving) {
  return getWalkSheet(base, moving);
}

/** Bullet sprite points toward +Z at rotation 0; flip 180 if art faces the other way. */
export function velToSpriteAngle(vx, vz) {
  if (Math.abs(vx) < 1e-6 && Math.abs(vz) < 1e-6) return 0;
  return Math.atan2(vx, vz) + Math.PI;
}

export class SpriteBank {
  constructor() {
    this.images = {};
    this._pathImages = {};
    this._iconDataUrlCache = new Map();
    this.flipbooks = {};
    this.ready = false;
    this._preloadPromise = null;
    this._tileBitmapCache = new Map();
    this._tileBitmapOrder = [];
    this._tileBitmapMax = 384;
    /** 10×10 nearest-neighbor downscales of 16×16 item icons for world drops. */
    this._groundItemBitmaps = new Map();
  }

  getImageByPath(path) {
    return this._pathImages[path] ?? null;
  }

  getIconUrl(path) {
    if (this._iconDataUrlCache.has(path)) return this._iconDataUrlCache.get(path);
    const img = this._pathImages[path];
    if (!img) return null;
    if (img.src) return img.naturalWidth ? img.src : null;
    const url = img.toDataURL('image/png');
    this._iconDataUrlCache.set(path, url);
    return url;
  }

  _loadPathOnly(path) {
    if (this._pathImages[path]) return Promise.resolve();
    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      const finish = () => {
        this._pathImages[path] = img;
        if (img.decode) img.decode().then(resolve).catch(resolve);
        else resolve();
      };
      img.onload = finish;
      img.onerror = () => resolve();
      img.src = path;
    });
  }

  async ensurePaths(paths) {
    const list = paths instanceof Set ? [...paths] : paths;
    const missing = list.filter((p) => !this._pathImages[p]);
    if (missing.length) await Promise.all(missing.map((p) => this._loadPathOnly(p)));
  }

  preloadAll() {
    if (!this._preloadPromise) {
      this._preloadPromise = this.loadAll();
    }
    return this._preloadPromise;
  }

  async loadAll() {
    if (this.ready) return;
    const entries = Object.entries(ASSET_PATHS);
    await Promise.all([
      this._loadCharacterLookups(),
      ...entries.map(([name, path]) => this._loadOne(name, path)),
    ]);
    this._groundItemBitmaps.clear();
    this.ready = true;
  }

  async _loadCharacterLookups() {
    const readPixels = async (path) => {
      const url = 'assets/player/' + path + '.png';
      await this._loadPathOnly(url);
      const image = this._pathImages[url];
      if (!image?.width || !image.height) throw new Error('Missing character sprite · ' + url);
      const canvas = makeCanvas(image.width, image.height);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(image, 0, 0);
      return ctx.getImageData(0, 0, canvas.width, canvas.height);
    };
    const clips = await Promise.all(CHARACTER_CLIPS.map(state => readPixels('uv/' + state)));
    const size = clips[0].width;
    const height = clips.reduce((total, clip) => total + clip.height, 0);
    const uv = new ImageData(size, height);
    let offset = 0;
    for (const clip of clips) {
      if (clip.width !== size || clip.height % size) throw new Error('Invalid character UV clip');
      uv.data.set(clip.data, offset);
      offset += clip.data.length;
    }
    await Promise.all(CHARACTER_LOOKUPS.map(async ({ path, sheet }) => {
      const palette = await readPixels(path);
      const { mapping, texture } = buildAuthoredLookup(palette, uv, size);
      let start = 0;
      for (const [index, clip] of clips.entries()) {
        const name = sheet(CHARACTER_CLIPS[index]);
        const canvas = makeCanvas(size, clip.height);
        const ctx = canvas.getContext('2d');
        const image = ctx.createImageData(size, clip.height);
        const count = size * clip.height;
        renderLookup(mapping.subarray(start, start + count), texture, image.data);
        ctx.putImageData(image, 0, 0);
        this.images[name] = canvas;
        this._parseFlipbook(name, canvas);
        start += count;
      }
    }));
  }

  _parseFlipbook(name, img) {
    const spec = getAnimSpec(name);
    let frameW = spec.frameW ?? SPRITE_ANIM.frameW ?? defaultFrameSize(name);
    let frameH = spec.frameH ?? SPRITE_ANIM.frameH ?? defaultFrameSize(name);
    const axis = spec.axis ?? 'y';
    const w = img.width || frameW;
    const h = img.height || frameH;
    let frameCount = spec.frames ?? 1;

    if (!spec.frames) {
      if (axis === 'y' && frameH > 0 && h > frameH && h % frameH === 0) {
        frameCount = h / frameH;
      } else if (axis === 'x' && frameW > 0 && w > frameW && w % frameW === 0) {
        frameCount = w / frameW;
      } else if (h > w && w > 0 && h % w === 0) {
        frameW = w;
        frameH = w;
        frameCount = h / w;
      } else if (w > h && h > 0 && w % h === 0) {
        frameW = h;
        frameH = h;
        frameCount = w / h;
      } else if (w === h && w > frameW) {
        frameW = w;
        frameH = h;
        frameCount = 1;
      }
    }

    const meta = {
      frameW,
      frameH,
      frameCount,
      axis,
      fps: spec.fps ?? SPRITE_ANIM.defaultFps,
      loop: spec.loop !== false,
    };
    this.flipbooks[name] = meta;
    loadedSheetMeta[name] = meta;
  }

  _resolveFrame(fb, anim) {
    if (!fb || fb.frameCount <= 1) return 0;
    if (!anim) return 0;

    if (anim.frame != null) {
      return Math.max(0, Math.min(fb.frameCount - 1, anim.frame | 0));
    }
    if (anim.elapsed != null) {
      let idx = Math.floor(Math.max(0, anim.elapsed) * fb.fps);
      idx = Math.min(idx, fb.frameCount - 1);
      if (anim.reverse) idx = fb.frameCount - 1 - idx;
      return idx;
    }
    if (anim.progress != null) {
      const p = Math.max(0, Math.min(1, anim.progress));
      return Math.max(0, Math.min(fb.frameCount - 1, Math.floor(p * fb.frameCount)));
    }
    if (anim.phase != null) {
      let p = Math.floor(anim.phase) % fb.frameCount;
      if (anim.reverse) p = fb.frameCount - 1 - p;
      return p;
    }
    if (anim.time != null) {
      const idx = Math.floor(anim.time * fb.fps);
      return fb.loop ? idx % fb.frameCount : Math.min(idx, fb.frameCount - 1);
    }
    return 0;
  }

  _loadOne(name, path) {
    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      const finish = () => {
        this.images[name] = img;
        this._pathImages[path] = img;
        this._parseFlipbook(name, img);
        resolve();
      };
      img.onload = () => {
        if (img.decode) img.decode().then(finish).catch(finish);
        else finish();
      };
      img.onerror = () => {
        const fallback = buildFallback(name);
        if (fallback) {
          this.images[name] = fallback;
          this._pathImages[path] = fallback;
          this._parseFlipbook(name, fallback);
        }
        resolve();
      };
      img.src = path;
    });
  }

  getBakedShadeBitmap(ctx, image) {
    if (!ctx.bakedSpriteShade) return image;
    const roomShade = ctx.bakedSpriteShade === 'room';
    const cache = roomShade ? (this._roomShadeBitmaps ??= new WeakMap()) : (this._bakedShadeBitmaps ??= new WeakMap());
    let shaded = cache.get(image);
    if (!shaded) {
      shaded = document.createElement('canvas');
      shaded.width = image.width;
      shaded.height = image.height;
      const g = shaded.getContext('2d');
      g.drawImage(image, 0, 0);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = roomShade ? 'rgba(0, 0, 0, 0.36)' : 'rgba(0, 0, 0, 0.23)';
      g.fillRect(0, 0, shaded.width, shaded.height);
      cache.set(image, shaded);
    }
    return shaded;
  }

  draw(ctx, name, sx, sy, scale = 2, angle = 0, flipX = false, pivot = 'center', chopTilt = 0, anim = null, subpixel = true) {
    const img = this.images[name] ?? this._getImage(name);
    if (!img) return;
    const fb = this.flipbooks[name];
    const frameIdx = this._resolveFrame(fb, anim);
    const fw = (fb?.frameW ?? img.width) || FALLBACK_SIZE;
    const fh = (fb?.frameH ?? img.height) || FALLBACK_SIZE;
    let srcX = 0;
    let srcY = 0;
    if (fb && fb.frameCount > 1) {
      if (fb.axis === 'x') srcX = frameIdx * fw;
      else srcY = frameIdx * fh;
    }
    let pivotX;
    let pivotY;
    if (typeof pivot === 'object' && pivot.nx != null && pivot.ny != null) {
      pivotX = pivot.nx;
      pivotY = pivot.ny;
    } else if (pivot === 'shoulder') {
      pivotX = fw * 0.5;
      pivotY = fh * 0.78;
    } else if (pivot === 'handle') {
      pivotX = fw * 0.5;
      pivotY = fh;
    } else {
      pivotX = fw * 0.5;
      pivotY = fh * 0.5;
    }
    if (flipX) pivotX = fw - pivotX;
    const dw = (fw * scale);
    const dh = (fh * scale);
    const ox = (pivotX * scale);
    const oy = (pivotY * scale);
    if (!angle && !chopTilt && !flipX && !ctx.imageSmoothingEnabled) {
      ctx.drawImage(this.getBakedShadeBitmap(ctx, img), srcX, srcY, fw, fh, sx - ox, sy - oy, dw, dh);
      return;
    }
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(subpixel ? sx : (sx), subpixel ? sy : (sy));
    if (flipX) ctx.scale(-1, 1);
    if (angle) ctx.rotate(angle);
    if (chopTilt) ctx.rotate(chopTilt);
    ctx.drawImage(this.getBakedShadeBitmap(ctx, img), srcX, srcY, fw, fh, -ox, -oy, dw, dh);
    ctx.restore();
  }

  _getGroundItemBitmap(spriteName, resPx = 10) {
    const key = `${spriteName}@${resPx}`;
    const cached = this._groundItemBitmaps.get(key);
    if (cached) return cached;

    const img = this.images[spriteName] ?? this._getImage(spriteName);
    if (!img) return null;

    const srcW = img.width || 16;
    const srcH = img.height || 16;
    const c = document.createElement('canvas');
    const scale = resPx / Math.max(srcW, srcH);
    const iconWidth = srcW * scale;
    const iconHeight = srcH * scale;
    const iconX = (resPx - iconWidth) / 2;
    const iconY = resPx - iconHeight;
    c.width = resPx + 1;
    c.height = resPx + 1;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(img, 0, 0, srcW, srcH, iconX + 0.5, iconY + 0.5, iconWidth, iconHeight);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = 'rgba(0, 0, 0, 0.24)';
    g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'source-over';
    g.drawImage(img, 0, 0, srcW, srcH, iconX, iconY, iconWidth, iconHeight);
    this._groundItemBitmaps.set(key, c);
    return c;
  }

  /**
   * World pickup — 16×16 icon → resPx×resPx bitmap (nearest-neighbor), then integer-upscaled
   * to displayPx so on-screen pixels stay chunky (e.g. 10→20 = 2× block size).
   */
  drawGroundItem(ctx, spriteName, sx, sy, displayPx = 20, bobY = 0, resPx = 10, angle = 0, flipX = false) {
    const bitmap = resPx == null ? this.images[spriteName] ?? this._getImage(spriteName)
      : this._getGroundItemBitmap(spriteName, resPx);
    if (!bitmap) return;
    const size = resPx ?? Math.max(bitmap.width, bitmap.height);
    const dw = resPx == null ? displayPx * bitmap.width / size : displayPx;
    const dh = resPx == null ? displayPx * bitmap.height / size : displayPx;
    const drawX = sx - dw * 0.5;
    const drawY = sy - dh + bobY;
    ctx.imageSmoothingEnabled = false;
    const image = this.getBakedShadeBitmap(ctx, bitmap);
    const width = displayPx * bitmap.width / size;
    const height = displayPx * bitmap.height / size;
    if (angle || flipX) {
      ctx.save();
      ctx.translate(sx, drawY + dh / 2);
      if (angle) ctx.rotate(angle);
      if (flipX) ctx.scale(-1, 1);
      ctx.drawImage(image, -dw / 2, -dh / 2, width, height);
      ctx.restore();
    } else {
      ctx.drawImage(image, drawX, drawY, width, height);
    }
  }

  drawGroundItemLabel(ctx, label, sx, sy, bobY = 0, itemDisplayPx = 20) {
    if (!label) return;
    const text = label.length > 18 ? `${label.slice(0, 17)}…` : label;
    const labelY = sy - itemDisplayPx - 3 + bobY;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.font = '8px GamePixel, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = 'rgba(8, 8, 12, 0.72)';
    drawOutlinedCanvasText(ctx,text, (sx) + 1, labelY + 1);
    ctx.fillStyle = '#e8e4dc';
    drawOutlinedCanvasText(ctx,text, (sx), labelY);
    ctx.restore();
  }

  _getImage(name) {
    const existing = this.images[name];
    if (existing) {
      const w = existing.naturalWidth || existing.width || 0;
      const h = existing.naturalHeight || existing.height || 0;
      if (w > 0 && h > 0) return existing;
    }
    const fallback = buildFallback(name);
    if (!fallback) return null;
    this.images[name] = fallback;
    if (name.startsWith('floor_') || name.startsWith('foliage_') || name.startsWith('scout')) this._parseFlipbook(name, fallback);
    return fallback;
  }

  /** Load art or synthesize a procedural fallback so props always draw. */
  ensureSprite(name) {
    const img = this._getImage(name);
    if (!img) return false;
    const w = img.naturalWidth || img.width || 0;
    const h = img.naturalHeight || img.height || 0;
    return w > 0 && h > 0;
  }

  _tintKey(tint) {
    if (!tint) return 0;
    if (tint.a && tint.b) {
      const ka = ((tint.a.r >> 4) << 8) | ((tint.a.g >> 4) << 4) | (tint.a.b >> 4);
      const kb = ((tint.b.r >> 4) << 8) | ((tint.b.g >> 4) << 4) | (tint.b.b >> 4);
      if (ka === kb) return ka;
      return (ka << 12) | kb;
    }
    return ((tint.r >> 4) << 8) | ((tint.g >> 4) << 4) | (tint.b >> 4);
  }

  _applyTintToTile(nc, img, srcSize, tint) {
    const a = tint.a || tint;
    const b = tint.b || tint;
    const c = tint.c || a;
    const flat = a.r === b.r && a.g === b.g && a.b === b.b
      && c.r === a.r && c.g === a.g && c.b === a.b;
    if (flat) {
      nc.fillStyle = `rgb(${a.r},${a.g},${a.b})`;
      nc.fillRect(0, 0, srcSize, srcSize);
      nc.globalCompositeOperation = 'destination-in';
      nc.drawImage(img, 0, 0, srcSize, srcSize);
      nc.globalCompositeOperation = 'multiply';
      nc.drawImage(img, 0, 0, srcSize, srcSize);
      return;
    }
    const grad = nc.createLinearGradient(0, 0, srcSize, 0);
    const stops = 5;
    for (let i = 0; i <= stops; i++) {
      const t = i / stops;
      const u = t * t * (3 - 2 * t);
      const r = Math.round(a.r + (b.r - a.r) * u);
      const g = Math.round(a.g + (b.g - a.g) * u);
      const bl = Math.round(a.b + (b.b - a.b) * u);
      grad.addColorStop(t, `rgb(${r},${g},${bl})`);
    }
    nc.fillStyle = grad;
    nc.fillRect(0, 0, srcSize, srcSize);
    nc.globalCompositeOperation = 'destination-in';
    nc.drawImage(img, 0, 0, srcSize, srcSize);
    nc.globalCompositeOperation = 'multiply';
    nc.drawImage(img, 0, 0, srcSize, srcSize);
  }

  _cacheTileBitmap(key, canvas) {
    if (!this._tileBitmapCache.has(key)) {
      this._tileBitmapOrder.push(key);
      if (this._tileBitmapOrder.length > this._tileBitmapMax) {
        const old = this._tileBitmapOrder.shift();
        this._tileBitmapCache.delete(old);
      }
    }
    this._tileBitmapCache.set(key, canvas);
    return canvas;
  }

  hasSprite(name) {
    const img = this.images[name];
    if (!img) return false;
    const w = img.naturalWidth || img.width || 0;
    const h = img.naturalHeight || img.height || 0;
    return w > 0 && h > 0;
  }

  hasTileSprite(name) {
    return this.hasSprite(name);
  }

  /** Draw a tall/wide prop anchored at bottom-center (trees, furniture). */
  drawPropSprite(ctx, name, screenX, screenY, drawHeight, opts = {}) {
    if (!this.ensureSprite(name)) return false;
    const img = this.images[name];
    const nw = img.naturalWidth || img.width || 0;
    const nh = img.naturalHeight || img.height || 0;
    if (!nw || !nh) return false;
    const drawH = (drawHeight);
    const drawW = (drawH * (nw / nh));
    const anchor = opts.anchor ?? 'bottom-center';
    let x = screenX;
    let y = screenY;
    if (anchor === 'bottom-center') {
      x -= drawW * 0.5;
      y -= drawH;
    } else if (anchor === 'center') {
      x -= drawW * 0.5;
      y -= drawH * 0.5;
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, x, y, drawW, drawH);
    return true;
  }

  getTileBitmap(name, px, tint) {
    const img = this.images[name];
    if (!img) return null;

    const imageSize=img.naturalWidth||img.width||16;
    const srcSize=name==='floor_grass'?Math.min(16,imageSize):imageSize;
    const outPx = Math.round(px);
    const scale = Math.max(1, Math.round(outPx / srcSize));
    const bakedPx = srcSize * scale;
    const tintKey = this._tintKey(tint);
    const key = `${name}:${outPx}:${tintKey}`;
    const hit = this._tileBitmapCache.get(key);
    if (hit) return hit;

    const native = document.createElement('canvas');
    native.width = srcSize;
    native.height = srcSize;
    const nc = native.getContext('2d');
    nc.imageSmoothingEnabled = false;
    if(name==='floor_grass')nc.drawImage(img,(imageSize-srcSize)/2,((img.naturalHeight||img.height||16)-srcSize)/2,srcSize,srcSize,0,0,srcSize,srcSize);
    else nc.drawImage(img, 0, 0, srcSize, srcSize);
    if (tint) {
      this._applyTintToTile(nc, img, srcSize, tint);
    }

    const canvas = document.createElement('canvas');
    canvas.width = outPx;
    canvas.height = outPx;
    const c = canvas.getContext('2d');
    c.imageSmoothingEnabled = false;
    if (bakedPx === outPx) {
      c.drawImage(native, 0, 0, outPx, outPx);
    } else {
      c.drawImage(native, 0, 0, bakedPx, bakedPx, 0, 0, outPx, outPx);
    }
    return this._cacheTileBitmap(key, canvas);
  }

  stampTile(ctx, name, sx, sy, tilePx, tint = null, alpha = 1) {
    const px = Math.round(tilePx);
    const bmp = this.getTileBitmap(name, px, tint);
    if (!bmp) return;
    const x = (sx);
    const y = (sy);
    const prev = ctx.globalAlpha;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha;
    ctx.drawImage(bmp, x, y, px, px);
    ctx.globalAlpha = prev;
  }

  drawTile(ctx, name, sx, sy, tilePx, tint = null, flipX = false) {
    const px = Math.round(tilePx);
    const bmp = this.getTileBitmap(name, px, tint);
    if (!bmp) return;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = false;
    const drawX = (sx);
    const drawY = (sy);
    if (flipX) {
      ctx.save();
      ctx.translate(drawX + px, drawY);
      ctx.scale(-1, 1);
      ctx.drawImage(bmp, 0, 0, px, px);
      ctx.restore();
      return;
    }
    ctx.drawImage(bmp, drawX, drawY, px, px);
  }
}
