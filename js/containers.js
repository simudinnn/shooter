import { AMMO_BOX_AMOUNTS, SPECIAL_AMMO_BOXES } from './ammo.js';
import { resolveBlueprint } from './blueprints.js';
export const isTieredItem=item=>isPack(item)||(item?.kind==='material'&&item.key==='keycard');
export const isPack=item=>item?.kind==='material'&&item.key?.endsWith('_pack');
export const isContainer=item=>isPack(item)||(item?.kind==='material'&&(['pistol_box','rifle_box','shotgun_box','sniper_box'].includes(item.key)||Object.hasOwn(SPECIAL_AMMO_BOXES,item.key)));
export const packTier=item=>Math.max(1,Math.min(3,Math.floor(item?.tier??1)));
export function rollPackTier(){const roll=Math.random();return roll<0.7?1:roll<0.95?2:3;}
const pick=values=>values[Math.floor(Math.random()*values.length)];
const material = (key, amount = 1) => ({ kind: 'material', key, amount });
const consumable = (key, amount = 1) => ({ kind: 'consumable', key, amount });
const rollCash = (min, max) => material('cash', min + Math.floor(Math.random() * (max - min + 1)));
const MILITARY_AMMO = Object.keys(AMMO_BOX_AMOUNTS);
const EQUIPMENT_BY_TIER = [
  ['backpack_1', 'vest', 'hunting_vest'],
  ['backpack2', 'hunting_vest', 'police_vest'],
  ['backpack3', 'military_vest', 'police_vest'],
];
const ARCHIVE_BY_TIER = [
  ['phone', 'phone', 'jewlery'],
  ['jewlery', 'laptop', 'jewlery'],
  ['jewlery', 'laptop', 'laptop'],
];
const INDUSTRIAL_BY_TIER = [
  ['electrical_comp', 'electrical_trans', 'fuel'],
  ['electrical_trans', 'electrical_trans', 'generator'],
  ['electrical_trans', 'generator', 'military_comp'],
];

export function containerLoot(item) {
  if (!isContainer(item)) return [];
  if (!isPack(item)) {
    const special = SPECIAL_AMMO_BOXES[item.key];
    if (special) return [{ kind: 'ammo', ammoType: special.type, amount: special.amount }];
    const ammoType = item.key.replace('_box', '');
    return [{ kind: 'ammo', ammoType, amount: AMMO_BOX_AMOUNTS[item.key] }];
  }

  const tier = packTier(item);
  const roll = Math.random();
  let rewards;
  switch (item.key) {
    case 'equipment_pack':
      rewards = [
        { kind: 'equipment', key: pick(EQUIPMENT_BY_TIER[tier - 1]), durability: 78 + Math.floor(Math.random() * 23) },
        pick([consumable('bandage', tier + 1), consumable('medkit', tier === 3 ? 2 : 1), rollCash(15 * tier, 30 * tier)]),
      ];
      break;
    case 'military_pack':
      rewards = [
        pick([material('military_comp'), consumable('armor_plate'), rollCash(20 * tier, 40 * tier)]),
        material(pick(tier === 3 ? Object.keys(SPECIAL_AMMO_BOXES) : MILITARY_AMMO.slice(tier === 1 ? 0 : 1)), tier === 3 ? 2 : 1),
      ];
      break;
    case 'archive_pack':
      rewards = [
        material(pick(ARCHIVE_BY_TIER[tier - 1]), tier === 1 ? 2 : 1),
        pick([rollCash(20 * tier, 45 * tier), material('book', tier), material('key')]),
      ];
      break;
    case 'industrial_pack':
      rewards = [
        material(pick(INDUSTRIAL_BY_TIER[tier - 1])),
        pick([rollCash(15 * tier, 45 * tier), material('battery', tier), material('gas_bottle')]),
      ];
      break;
    default:
      rewards = [material('phone'), material('cash', 25 * tier)];
  }

  // A jackpot takes the bonus slot, so the pack still delivers its main loot.
  if (roll < [0, 0.002, 0.005, 0.01][tier]) {
    rewards.push(material('blueprint'));
  } else if (roll < [0, 0.012, 0.035, 0.07][tier]) {
    const guns = tier === 3 ? ['m16', 'famas', 'fal', 'm24'] : ['glock', 'revolver', 'uzi', 'm870'];
    rewards.push({ kind: 'weapon', key: pick(guns), ammo: 0, durability: 75 + Math.floor(Math.random() * 26) });
  } else if (tier > 1 && roll < [0, 0, 0.65, 0.85][tier]) {
    const bonus = {
      equipment_pack: tier === 3 ? material('radar') : { kind: 'consumable', key: 'armor_plate', amount: 1 },
      military_pack: { ...material('keycard'), tier: tier - 1 },
      archive_pack: tier === 3 ? { ...material('keycard'), tier: 3 } : material('phone'),
      industrial_pack: material('radar'),
    };
    rewards.push(bonus[item.key] ?? material('cash', 30));
  }
  return rewards.map(reward => resolveBlueprint(reward));
}
export function openContainer(player, index, storePackOverflow = null) {
  const item = player.itemSlots[index];
  if (!isContainer(item)) return false;
  const previous = structuredClone(player.itemSlots);
  const loot = containerLoot(item).map(reward => resolveBlueprint(reward, player.shopBlueprints));
  player.itemSlots[index] = (item.amount ?? 1) > 1 ? { ...item, amount: item.amount - 1 } : null;
  const overflow = [];
  for (const reward of loot) {
    const { ok, remainder } = player.tryStoreItem(reward);
    if (!ok || remainder) overflow.push(remainder ?? reward);
  }
  if (overflow.length && (!isPack(item) || !storePackOverflow?.(overflow))) {
    player.itemSlots = previous;
    return false;
  }
  if (isPack(item) && player.raidStats) player.raidStats.packsOpened = (player.raidStats.packsOpened ?? 0) + 1;
  return loot;
}
