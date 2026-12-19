import { AMMO_BOX_AMOUNTS, SPECIAL_AMMO_BOXES } from './ammo.js';
import { isBlueprint, resolveBlueprint, DISPLAY_ONLY_GUNS, BLUEPRINT_SUPPLIES } from './blueprints.js';
import { isPack, isTieredItem, packTier, rollPackTier } from './containers.js';
import { content, contentKey, customWeapons } from './customContent.js';
import { WEAPONS, MELEE_WEAPONS } from './player.js';
import { weaponItemSpritePath } from './sprites.js';
import {
  AMMO_TYPES,
  AMMO_TYPE_KEYS,
  ammoSpritePath,
  getAmmoDisplayName,
  normalizeAmmoItem,
} from './ammo.js';
import {
  MATERIAL_KEYS,
  BASIC_MATERIAL_KEYS,
  getMaterialDisplayName,
  materialSpritePath,
  normalizeMaterialItem,
} from './materials.js';
import {
  consumableSpritePath,
  getConsumableDescription,
  getConsumableDisplayName,
  normalizeConsumableItem,
} from './consumables.js';
import {
  equipmentSpritePath,
  getEquipmentDescription,
  getEquipmentDisplayName,
  itemDurability,
  normalizeEquipmentItem,
} from './equipment.js';
import {
  getThrowableDescription,
  getThrowableDisplayName,
  normalizeThrowableItem,
  throwableSpritePath,
} from './throwables.js';

export const CHEST_SLOT_COUNT = 4;
export const CHEST_COLS = 4;
export const CHEST_ROWS = 2;

export const CHEST_VARIANTS = ['chest_wood', 'chest_metal', 'chest_rust', 'chest_moss'];

/** Crafting materials that chests can roll. */
export const CHEST_MATERIAL_KEYS = MATERIAL_KEYS.filter((key) => !key.endsWith('_kit') || key === 'car_repair_kit');

const CHEST_LOOT_KEYS = CHEST_MATERIAL_KEYS;

export const LOOT_EMPTY_WEIGHT = 1600;

const RARITY_WEIGHT = {
  common: 35,
  uncommon: 14,
  rare: 4,
  epic: 1,
};

const VALUABLE_LOOT_MULTIPLIERS = {
  book: 1.35,
  key: 2.5,
  keycard: 1.5,
  phone: 3.4,
  jewlery: 6,
  laptop: 8,
  electrical_comp: 2.1,
  electrical_trans: 1.5,
  military_comp: 1.9,
};

function materialLootWeight(entry) {
  const base = RARITY_WEIGHT[entry.rarity] ?? 1;
  const { key } = entry;
  if (key === 'blueprint' || key === 'cash') return base;
  if (key.endsWith('_pack')) return base * 0.45;
  return base * (VALUABLE_LOOT_MULTIPLIERS[key] ?? (BASIC_MATERIAL_KEYS.includes(key) ? 0.3 : 0.75));
}

/** Min/max stack per slot and rarity tier for weighted rolls. */
const LOOT_ENTRIES = [
  { key: 'battery', rarity: 'uncommon', min: 1, max: 1 },
  { key: 'book', rarity: 'common', min: 1, max: 1 },
  { key: 'keycard', rarity: 'rare', min: 1, max: 1 },
  { key: 'key', rarity: 'epic', min: 1, max: 1 },
  { key: 'laptop', rarity: 'epic', min: 1, max: 1 },
  { key: 'phone', rarity: 'uncommon', min: 1, max: 1 },
  { key: 'barbed_wire', rarity: 'uncommon', min: 1, max: 1 },
  { key: 'gas_bottle', rarity: 'uncommon', min: 1, max: 1 },
  { key: 'generator', rarity: 'rare', min: 1, max: 1 },
  { key: 'radar', rarity: 'rare', min: 1, max: 1 },
  { key: 'binoculars', rarity: 'rare', min: 1, max: 1 },
  { key: 'jewlery', rarity: 'rare', min: 1, max: 1 },
  {
    "key": "blueprint",
    "rarity": "epic",
    "min": 1,
    "max": 1
  },
  {
    "key": "fuel",
    "rarity": "uncommon",
    "min": 1,
    "max": 1
  },
  {
    "key": "military_comp",
    "rarity": "epic",
    "min": 1,
    "max": 1
  },
  {
    "key": "electrical_trans",
    "rarity": "rare",
    "min": 1,
    "max": 1
  },
  {
    "key": "electrical_comp",
    "rarity": "uncommon",
    "min": 1,
    "max": 1
  },
  {
    "key": "repair_kit",
    "rarity": "rare",
    "min": 1,
    "max": 1
  },
  {
    "key": "sewing_kit",
    "rarity": "rare",
    "min": 1,
    "max": 1
  },
  {
    "key": "splint_kit",
    "rarity": "rare",
    "min": 1,
    "max": 1
  },
  {
    "key": "car_repair_kit",
    "rarity": "rare",
    "min": 1,
    "max": 1
  },
  {
    "key": "equipment_pack",
    "rarity": "rare",
    "min": 1,
    "max": 1
  },
  {
    "key": "military_pack",
    "rarity": "rare",
    "min": 1,
    "max": 1
  },
  {
    "key": "archive_pack",
    "rarity": "rare",
    "min": 1,
    "max": 1
  },
  {
    "key": "industrial_pack",
    "rarity": "rare",
    "min": 1,
    "max": 1
  },
  {
    "key": "pistol_box",
    "rarity": "rare",
    "min": 1,
    "max": 1
  },
  {
    "key": "rifle_box",
    "rarity": "rare",
    "min": 1,
    "max": 1
  },
  {
    "key": "shotgun_box",
    "rarity": "rare",
    "min": 1,
    "max": 1
  },
  {
    "key": "sniper_box",
    "rarity": "rare",
    "min": 1,
    "max": 1
  },
  {
    "key": "cash",
    "rarity": "epic",
    "min": 1,
    "max": 8
  }
];

const LOOT_ENTRY_BY_KEY = Object.fromEntries(LOOT_ENTRIES.map((e) => [e.key, e]));

const GUN_KEYS = Object.keys(WEAPONS).filter((key) => !customWeapons[key]);
const MELEE_KEYS = Object.keys(MELEE_WEAPONS).filter(key => key !== 'metal_bat');

/** Chest gear category weights (compete with materials + empty). */
const CHEST_GEAR_WEIGHT = {
  ammo: 17,
  bandage: 16,
  melee: 1.5,
  weapon: 0.75,
};

const EQUIPMENT_LOOT_WEIGHTS = {
  backpack_1: 2, backpack2: 0.7, backpack3: 0.04,
  vest: 1.5, hunting_vest: 1, police_vest: 0.16, military_vest: 0.05,
};

function rollMaterialAmount(entry) {
  return entry.min + Math.floor(Math.random() * (entry.max - entry.min + 1));
}

function rollChestAmmoItem() {
  const ammoType = AMMO_TYPE_KEYS[Math.floor(Math.random() * AMMO_TYPE_KEYS.length)];
  const amount = 5 + Math.floor(Math.random() * 8);
  return normalizeAmmoItem({ kind: 'ammo', ammoType, amount });
}

function rollChestBandageItem() {
  const pool = ['bandage', 'bandage', 'apple', 'apple', 'medkit', 'vaccine'];
  const key = pool[Math.floor(Math.random() * pool.length)];
  return { kind: 'consumable', key, amount: key === 'bandage' ? 1 + Math.floor(Math.random() * 2) : 1 };
}

function rollChestMeleeItem() {
  const key = MELEE_KEYS[Math.floor(Math.random() * MELEE_KEYS.length)];
  return { kind: 'melee', key };
}

function rollChestWeaponItem() {
  const pool = Math.random() < 0.05 ? GUN_KEYS : GUN_KEYS.filter(key => ['glock', 'revolver', 'uzi', 'm870'].includes(key));
  const key = pool[Math.floor(Math.random() * pool.length)];
  const cfg = WEAPONS[key];
  return { kind: 'weapon', key, ammo: cfg?.magSize ?? 0 };
}

function buildChestLootOptions() {
  const options = [];
  for (const key of CHEST_LOOT_KEYS) {
    const entry = LOOT_ENTRY_BY_KEY[key];
    if (!entry) continue;
    options.push({
      weight: materialLootWeight(entry),
      roll: () => resolveBlueprint({ kind: 'material', key: entry.key, amount: rollMaterialAmount(entry), ...((entry.key.endsWith('_pack')||entry.key==='keycard')?{tier:rollPackTier()}:{}) }),
    });
  }
  options.push({ weight: CHEST_GEAR_WEIGHT.ammo, roll: rollChestAmmoItem });
  options.push({ weight: CHEST_GEAR_WEIGHT.bandage, roll: rollChestBandageItem });
  options.push({ weight: CHEST_GEAR_WEIGHT.melee, roll: rollChestMeleeItem });
  options.push({ weight: CHEST_GEAR_WEIGHT.weapon, roll: rollChestWeaponItem });
  for (const [key, weight] of Object.entries(EQUIPMENT_LOOT_WEIGHTS)) {
    options.push({ weight: weight * 0.75, roll: () => ({ kind: 'equipment', key }) });
  }
  for (const entry of content.loot) {
    const key = contentKey(entry.group, entry.target);
    options.push({
      weight: entry.weight,
      roll: () => entry.group === 'weapons'
        ? { kind: 'weapon', key, ammo: WEAPONS[key].magSize }
        : { kind: 'material', key, amount: entry.amount },
    });
  }
  return options;
}

let _chestLootOptions = null;

function getChestLootOptions() {
  if (!_chestLootOptions) _chestLootOptions = buildChestLootOptions();
  return _chestLootOptions;
}

/** One chest slot — empty, material, ammo, bandage, melee, or gun. */
export function rollChestLootSlot(night = false) {
  const options = getChestLootOptions();
  const emptyWeight = night ? LOOT_EMPTY_WEIGHT * 0.68 : LOOT_EMPTY_WEIGHT;
  let total = emptyWeight;
  for (const opt of options) total += opt.weight;

  let roll = Math.random() * total;
  roll -= emptyWeight;
  if (roll <= 0) return null;

  for (const opt of options) {
    roll -= opt.weight;
    if (roll <= 0) return opt.roll();
  }
  return options[options.length - 1].roll();
}

/**
 * One slot roll for corpse pools — empty competes with each allowed material by rarity.
 * Returns null for an empty slot.
 */
export function rollWeightedLootSlot(allowedKeys) {
  const pool = allowedKeys
    .filter((key) => CHEST_MATERIAL_KEYS.includes(key))
    .map((key) => LOOT_ENTRY_BY_KEY[key])
    .filter(Boolean);
  if (!pool.length) return null;

  let total = LOOT_EMPTY_WEIGHT;
  for (const entry of pool) {
    total += materialLootWeight(entry);
  }

  let roll = Math.random() * total;
  roll -= LOOT_EMPTY_WEIGHT;
  if (roll <= 0) return null;

  for (const entry of pool) {
    roll -= materialLootWeight(entry);
    if (roll <= 0) {
      return { kind: 'material', key: entry.key, amount: rollMaterialAmount(entry) };
    }
  }

  const fallback = pool[pool.length - 1];
  return { kind: 'material', key: fallback.key, amount: rollMaterialAmount(fallback) };
}

/** @deprecated alias */
export function rollWeightedMaterial(allowedKeys) {
  return rollWeightedLootSlot(allowedKeys);
}

export function rollChestVariant() {
  return CHEST_VARIANTS[Math.floor(Math.random() * CHEST_VARIANTS.length)];
}

/** Roll loot for one chest — uses Math.random so each deploy differs. */
export function rollChestLoot(variant = 'chest_wood', night = false) {
  const slots = Array(CHEST_SLOT_COUNT).fill(null);
  for (let i = 0; i < CHEST_SLOT_COUNT; i++) {
    slots[i] = rollChestLootSlot(night);
  }
  if (variant==='chest_crate') {
    const valuables = ['electrical_comp', 'phone', 'electrical_trans', 'fuel', 'laptop'];
    const valuable = () => {
      const roll = Math.random();
      const key = roll < 0.08 ? 'industrial_pack'
        : roll < 0.15 ? 'keycard' : valuables[Math.floor(Math.random() * valuables.length)];
      return { kind: 'material', key, amount: 1 };
    };
    slots[0]=Math.random()<0.06?resolveBlueprint({kind:'material',key:'blueprint',amount:1}):valuable();slots[1]=rollChestBandageItem();slots[2]=Math.random()<0.5?rollChestAmmoItem():valuable();
  }
  if (['chest_military','chest_millitary'].includes(variant)) {
    const key=['m16','famas','fal','m24'][Math.floor(Math.random()*4)];
    const rareRoll = Math.random();
    slots[0] = rareRoll < (night ? 0.10 : 0.05)
      ? { kind: 'weapon', key, ammo: WEAPONS[key].magSize, durability: 70 + Math.floor(Math.random() * 21) }
      : rareRoll < (night ? 0.42 : 0.29)
        ? resolveBlueprint({ kind: 'material', key: 'blueprint', amount: 1 })
        : { kind: 'material', key: 'military_comp', amount: 1 };
    slots[1]={kind:'ammo',ammoType:WEAPONS[key].ammoType??(key==='m24'?'sniper':'rifle'),amount:30};
    if (Math.random() < (night ? 0.16 : 0.08)) {
      const keys = Object.keys(SPECIAL_AMMO_BOXES);
      slots[1] = { kind: 'material', key: keys[Math.floor(Math.random() * keys.length)], amount: 1 };
    }
    if (Math.random() < (night ? 0.38 : 0.22)) {
      slots[2] = { kind: 'material', key: 'military_pack', tier: rollPackTier(), amount: 1 };
    }
    slots[3]=Math.random()<0.5?{kind:'consumable',key:'medkit',amount:1}:{kind:'material',key:Math.random()<0.15?'keycard':'electrical_comp',amount:1};
  }
  if (night && Math.random() < 0.32) {
    const index = slots.findIndex(slot => !slot);
    if (index >= 0) {
      const keys = ['laptop', 'jewlery', 'electrical_trans'];
      const roll = Math.random();
      const key = roll < 0.08 ? 'industrial_pack'
        : roll < 0.19 ? 'keycard' : keys[Math.floor(Math.random() * keys.length)];
      slots[index] = { kind: 'material', key, amount: 1,
        ...(['industrial_pack', 'keycard'].includes(key) ? { tier: 2 } : {}) };
    }
  }
  return slots;
}

export function rollRandomChestItem() {
  return rollChestLootSlot();
}

export function getItemDisplayName(item) {
  if (!item) return '';
  if (item.kind === 'weapon') return WEAPONS[item.key]?.name ?? DISPLAY_ONLY_GUNS[item.key]?.name ?? item.key;
  if (item.kind === 'melee') return MELEE_WEAPONS[item.key]?.name ?? item.key;
  if (item.kind === 'ammo') {
    const normalized = normalizeAmmoItem(item);
    return getAmmoDisplayName(normalized.ammoType, normalized.amount);
  }
  if (item.kind === 'bandage') {
    const normalized = normalizeConsumableItem(item);
    return getConsumableDisplayName(normalized.key, normalized.amount);
  }
  if (item.kind === 'consumable') {
    const normalized = normalizeConsumableItem(item);
    return getConsumableDisplayName(normalized.key, normalized.amount);
  }
  if (item.kind === 'equipment') {
    const normalized = normalizeEquipmentItem(item);
    return getEquipmentDisplayName(normalized.key);
  }
  if (item.kind === 'throwable') {
    const normalized = normalizeThrowableItem(item);
    const n = normalized.amount ?? 1;
    const name = getThrowableDisplayName(normalized.key);
    return n > 1 ? `${name} x${n}` : name;
  }
  if (item.kind === 'material') {
    const normalized = normalizeMaterialItem(item);
    if (isBlueprint(item) && (WEAPONS[item.blueprintWeapon] || DISPLAY_ONLY_GUNS[item.blueprintWeapon] || BLUEPRINT_SUPPLIES[item.blueprintWeapon])) {
      const name = (WEAPONS[item.blueprintWeapon] ?? DISPLAY_ONLY_GUNS[item.blueprintWeapon] ?? BLUEPRINT_SUPPLIES[item.blueprintWeapon]).name + ' Blueprint';
      return (item.key === 'blueprint_old' ? 'Studied ' : '') + name + (normalized.amount > 1 ? ' x' + normalized.amount : '');
    }
    return (isTieredItem(normalized)?'Tier '+packTier(normalized)+' ':'')+getMaterialDisplayName(normalized.key, normalized.amount);
  }
  return '';
}

export function getItemDescription(item) {
  if (!item) return '';
  if (item.kind === 'weapon') {
    const w = WEAPONS[item.key];
    if (!w) return DISPLAY_ONLY_GUNS[item.key] ? 'Can be stored or sold. Cannot be equipped yet.' : '';
    const mode = w.automatic ? 'Automatic' : 'Semi-auto';
    return `${mode}, ${w.damage} damage. Durability ${Math.ceil(itemDurability(item))}%.`;
  }
  if (item.kind === 'melee') {
    const m = MELEE_WEAPONS[item.key];
    if (!m) return item.key;
    return `Melee weapon, ${m.damage ?? '?'} damage. Durability ${Math.ceil(itemDurability(item))}%.`;
  }
  if (item.kind === 'ammo') {
    const normalized = normalizeAmmoItem(item);
    if (!normalized) return '';
    const effects = {
      pistol_hollowtip: 'Deals 25% more damage and slows enemies on hit.',
      rifle_ap: 'Deals 25% more damage on the first hit, then can hit one more enemy for normal damage.',
      shotgun_dragonbreath: 'Ignites enemies for 2 seconds.',
      sniper_explosive: 'Explodes on impact with an enemy.',
    };
    const effect = effects[normalized.ammoType];
    return 'Used to reload compatible weapons.' + (effect ? ' ' + effect : '');
  }
  if (item.kind === 'bandage' || item.kind === 'consumable') {
    const normalized = normalizeConsumableItem(item);
    if (!normalized) return '';
    return getConsumableDescription(normalized.key);
  }
  if (item.kind === 'equipment') {
    const normalized = normalizeEquipmentItem(item);
    if (!normalized) return item.key;
    return `${getEquipmentDescription(normalized.key)} Durability ${Math.ceil(itemDurability(normalized))}%.`;
  }
  if (item.kind === 'throwable') {
    const normalized = normalizeThrowableItem(item);
    if (!normalized) return '';
    return getThrowableDescription(normalized.key);
  }
  if (item.kind === 'material') {
    const tools={mine:'Place on clear ground. Explodes when stepped on after arming.',barbed_wire:'Place on the ground. Slows and damages anyone crossing it. Wears out with use or can be destroyed with melee hits.',gas_bottle:'Place on the ground. Explodes when shot.',radar:'Carry to detect packs inside chests within 30 metres.',binoculars:'Optics for scouting distant areas.',generator:'Portable generator. Its purpose is not assigned yet.',keycard:'Access card for tier '+packTier(item)+' security doors.',key:'Key for wooden doors.',laptop:'Valuable electronics to sell to the trader.',phone:'Valuable electronics to sell to the trader.'};
    if(tools[item.key])return tools[item.key];
    if (isPack(item)) return 'Contains random loot.';
    const specialAmmo = SPECIAL_AMMO_BOXES[item.key];
    if (specialAmmo) return 'Open for ' + specialAmmo.amount + ' rounds. ' + getItemDescription({ kind: 'ammo', ammoType: specialAmmo.type });
    if (AMMO_BOX_AMOUNTS[item.key]) return 'Open for ' + AMMO_BOX_AMOUNTS[item.key] + ' rounds.';
    if (item.key.endsWith('_box')) return 'Sealed ammunition box. Open for ammunition.';
    if (item.key === 'blueprint') return 'Study at base to permanently unlock this item in the shop.';
    if (item.key === 'blueprint_old') return 'Already studied blueprint. Valuable to traders.';
    if (item.key === 'repair_kit') return 'Repairs firearms and melee weapons.';
    if (item.key === 'sewing_kit') return 'Repairs clothing and backpacks.';
    if (item.key === 'car_repair_kit') return 'Restores 40% of a nearby car’s maximum health.';
    if (item.key === 'car_keys') return 'Unlocks one vehicle for this raid. Consumed on use.';
    if (item.key === 'fuel') return 'Fuel for vehicles.';
    return 'Valuable. Sell in the safe zone.';
  }
  if (item.kind === 'throwable') {
    return 'Throwable item.';
  }
  return '';
}



export function getItemIconSrc(item) {
  if (!item) return '';
  if (item.kind === 'weapon') return weaponItemSpritePath(WEAPONS[item.key]?.sprite ?? item.key);
  if (item.kind === 'melee') return weaponItemSpritePath(MELEE_WEAPONS[item.key]?.itemSprite ?? MELEE_WEAPONS[item.key]?.sprite ?? item.key);
  if (item.kind === 'ammo') {
    const normalized = normalizeAmmoItem(item);
    return ammoSpritePath(normalized.ammoType);
  }
  if (item.kind === 'bandage' || item.kind === 'consumable') {
    const normalized = normalizeConsumableItem(item);
    return consumableSpritePath(normalized?.key ?? 'bandage');
  }
  if (item.kind === 'equipment') {
    const normalized = normalizeEquipmentItem(item);
    return equipmentSpritePath(normalized?.key ?? item.key);
  }
  if (item.kind === 'throwable') {
    const normalized = normalizeThrowableItem(item);
    return throwableSpritePath(normalized?.key ?? item.key);
  }
  if (isTieredItem(item)) return materialSpritePath(item.key + packTier(item));
  if (item.kind === 'material') return item.key==='radar'&&item.radarOn?'assets/items/materials/radar_on.png':materialSpritePath(item.key);
  return '';
}

/** Sprite-bank key for drawing a dropped item in the world. */
export function getItemSpriteName(item) {
  if (!item) return null;
  if (item.kind === 'weapon') {
    const sprite = WEAPONS[item.key]?.sprite ?? item.key;
    return `item_${sprite}`;
  }
  if (item.kind === 'melee') {
    const sprite = MELEE_WEAPONS[item.key]?.itemSprite ?? MELEE_WEAPONS[item.key]?.sprite ?? item.key;
    return `item_${sprite}`;
  }
  if (item.kind === 'ammo') {
    const normalized = normalizeAmmoItem(item);
    return AMMO_TYPES[normalized.ammoType]?.sprite ?? 'pistol_ammo';
  }
  if (item.kind === 'bandage' || item.kind === 'consumable') {
    const normalized = normalizeConsumableItem(item);
    return normalized?.key ?? 'bandage';
  }
  if (item.kind === 'equipment') {
    const normalized = normalizeEquipmentItem(item);
    return normalized ? `equip_${normalized.key}` : null;
  }
  if (item.kind === 'throwable') {
    const normalized = normalizeThrowableItem(item);
    return normalized?.key ?? null;
  }
  if (isTieredItem(item)) return item.key + packTier(item);
  if (item.kind === 'material') return item.key==='radar'&&item.radarOn?'radar_on':item.key;
  return null;
}

export function chestSpriteName(variant) {
  return [...CHEST_VARIANTS,'chest_crate','chest_military','chest_millitary'].includes(variant) ? variant : CHEST_VARIANTS[0];
}



const DISPLAY_RARE_ITEMS = new Set([
  'fire_axe', 'metal_bat', 'machete', 'grenade', 'mine', 'vaccine',
  'radar', 'binoculars', 'generator', 'key', 'electrical_trans', 'car_repair_kit',
]);
const DISPLAY_UNCOMMON_ITEMS = new Set([
  'knife', 'crowbar', 'nailed_bat', 'axe', 'shovel', 'molotov', 'flare',
  'barbed_wire', 'gas_bottle', 'medkit', 'armor_plate', 'battery', 'phone',
  'fuel', 'electrical_comp', 'repair_kit', 'sewing_kit',
]);

export function itemTextRarity(item) {
  if (!item) return 'common';
  const key = item.key;
  if (SPECIAL_AMMO_BOXES[key] || Object.values(SPECIAL_AMMO_BOXES).some(ammo => ammo.type === item.ammoType) || ['fal', 'm24', 'military_vest', 'backpack3', 'blueprint'].includes(key)
    || DISPLAY_RARE_ITEMS.has(key) || (isTieredItem(item) && packTier(item) === 3)) return 'rare';
  if (['m16', 'famas', 'police_vest', 'backpack2', 'laptop', 'jewlery', 'military_comp', 'blueprint_old'].includes(key)
    || DISPLAY_UNCOMMON_ITEMS.has(key) || (isTieredItem(item) && packTier(item) === 2)) return 'uncommon';
  return 'common';
}
export const ITEM_TEXT_COLORS = { common: '#ffb10b', uncommon: '#9e2ef4', rare: '#d92121' };
