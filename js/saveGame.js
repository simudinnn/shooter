import { getWorldSeed } from './worldGen.js';
export const SAVE_KEY = 'robot-ruins-save-v1';
export const SAVE_VERSION = 1;

export function hasSavedGame() {
  try {
    return !!localStorage.getItem(SAVE_KEY);
  } catch {
    return false;
  }
}

export function deleteSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
}

export function readSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || data.v !== SAVE_VERSION) return null;
    return data;
  } catch {
    return null;
  }
}

export function writeSave(data) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...data, v: SAVE_VERSION, savedAt: Date.now() }));
    return true;
  } catch (err) {
    console.error('Save failed:', err);
    return false;
  }
}

export function parseProfileBackup(text) {
  if (text.length > 2_000_000) throw new Error('Save file is too large.');
  const saved = JSON.parse(text);
  if (saved?.v !== SAVE_VERSION) throw new Error('Unsupported save version.');
  const profile = saved.profile;
  const validSlots = slots => Array.isArray(slots) && slots.length <= 2048 && slots.every(item =>
    item === null || (item && typeof item === 'object'
      && ['material', 'ammo', 'bandage', 'consumable', 'equipment', 'melee', 'weapon', 'throwable'].includes(item.kind)
      && (item.kind === 'ammo' ? typeof item.ammoType === 'string' : item.kind === 'bandage' || typeof item.key === 'string')
      && (item.amount == null || (Number.isSafeInteger(item.amount) && item.amount > 0
        && (item.key === 'cash' || item.amount <= 10000)))));
  if (!profile || profile.deployed || !Number.isSafeInteger(profile.xp) || profile.xp < 0 || profile.xp > 1e9
    || !validSlots(profile.stash) || !validSlots(profile.kit?.itemSlots)
    || !validSlots(profile.kit?.handSlots) || !validSlots(profile.kit?.equipmentSlots)) {
    throw new Error('This file does not contain a valid safe-zone save.');
  }
  return profile;
}

function cloneSlots(slots) {
  return slots.map((s) => (s ? { ...s } : null));
}

export function captureBuildings(buildings) {
  return (buildings?.buildings ?? []).map((b) => ({
    originX: b.originX,
    originZ: b.originZ,
    w: b.w,
    h: b.h,
    cells: [...b.cells],
    doorTx: b.doorTx,
    doorTz: b.doorTz ?? b.h - 1,
    doorOpen: !!b.doorOpen,
    rearDoorTx: b.rearDoor?.doorTx,
    rearDoorOpen: b.rearDoor?.doorOpen,
    shape: b.shape ?? 'rect',
    style: { ...b.style },
    homeCx: b.homeCx,
    homeCz: b.homeCz,
    townId: b.townId ?? null,
    townAnchorId: b.townAnchorId ?? null,
    townAnchorTx: b.townAnchorTx ?? null,
    townAnchorTz: b.townAnchorTz ?? null,
    buildingRole: b.buildingRole ?? null,
    chestTiles: (b.chestTiles ?? (b.chestTile ? [b.chestTile] : [])).map((t) => ({ ...t })),
    chests: (b.chests ?? (b.chest ? [b.chest] : [])).map((c) => ({
      x: c.x,
      z: c.z,
      variant: c.variant,
      slots: cloneSlots(c.slots),
      opened: !!c.opened,
    })),
    chest: b.chests?.[0] ?? b.chest
      ? {
          x: (b.chests?.[0] ?? b.chest).x,
          z: (b.chests?.[0] ?? b.chest).z,
          variant: (b.chests?.[0] ?? b.chest).variant,
          slots: cloneSlots((b.chests?.[0] ?? b.chest).slots),
          opened: !!(b.chests?.[0] ?? b.chest).opened,
        }
      : null,
  }));
}

export function captureGameState(game) {
  const { player, world, dayNight, buildings, chests, robots } = game;

  const buildingSaves = captureBuildings(buildings);

  const robotSaves = (robots ?? [])
    .filter((r) => r.alive || r.emerging)
    .map((r) => ({
      type: r.type ?? 'spider',
      guardPost: r.guardPost,
      weaponKey: r.weaponKey,
      ammo: r.ammo,
      x: r.x,
      z: r.z,
      angle: r.angle,
      health: r.health,
      maxHealth: r.maxHealth,
      wave: r.spawnWave ?? 1,
      homeCx: r.homeCx,
      homeCz: r.homeCz,
      alive: !!r.alive,
    }));

  const chunkFlags = [];
  for (const chunk of world?.chunks?.values() ?? []) {
    if (!chunk.spidersSpawned && !chunk.buildingsSpawned && !chunk.chestsSpawned) continue;
    chunkFlags.push({
      cx: chunk.cx,
      cz: chunk.cz,
      spidersSpawned: !!chunk.spidersSpawned,
      buildingsSpawned: !!chunk.buildingsSpawned,
      chestsSpawned: !!chunk.chestsSpawned,
    });
  }

  return {
    v: SAVE_VERSION,
    worldSeed: getWorldSeed(),
    kills: game.kills ?? 0,
    groundDrops: game.groundDrops?.drops.map(({ x, z, item, preserve }) => ({ x, z, item: { ...item }, preserve })) ?? [],
    playTimeMs: (game.playTimeBase ?? 0) + (performance.now() - (game.startTime ?? performance.now())),
    dayNight: {
      timeMinutes: dayNight?.timeMinutes ?? 0,
      day: dayNight?.day ?? 1,
    },
    player: { ...capturePlayerState(player), raidStats: { ...player.raidStats } },
    buildings: buildingSaves,
    robots: robotSaves,
    chunkFlags,
  };
}

export function capturePlayerState(player) {
  return {
  x: player.x,
  z: player.z,
  angle: player.angle,
  health: player.health,
  infectionRemaining: player.infectionRemaining,
  infectionTick: player.infectionTick,
  maxHealth: player.maxHealth,
  shield: player.shield ?? 0,
  armor: player.armor ?? 0,
  alive: !!player.alive,
  weaponKey: player.weaponKey,
  weaponSlot: player.weaponSlot,
  meleeKey: player.meleeKey,
  weaponAmmo: player.weapon?.ammo ?? 0,
  handSlots: player.handSlots.map((_, index) => player.getHandSlotItem(index)),
  activeHandSlot: player.activeHandSlot ?? 0,
  itemSlots: cloneSlots(player.itemSlots),
    safePocket: player.safePocket ? structuredClone(player.safePocket) : null,
  equipmentSlots: cloneSlots(player.equipmentSlots),
  learnedBlueprints: [...(player.learnedBlueprints ?? [])],
  powerUps: {
    speed: { until: player.powerUps?.speed?.until ?? 0 },
    damage: {
      mult: player.powerUps?.damage?.mult ?? 1.5,
      until: player.powerUps?.damage?.until ?? 0,
    },
  },
  };
}
