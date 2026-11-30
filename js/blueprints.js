import { SPECIAL_AMMO_BOXES } from './ammo.js';
import economy from './economy-data.js';

export const blueprintOnlyWeapon = key => !['glock', 'revolver'].includes(key);

export const DISPLAY_ONLY_GUNS = {
  ak47: { name: 'AK-47', price: 830 },
  sig: { name: 'SIG', price: 350 },
  mp5: { name: 'MP5', price: 480 },
  kar98: { name: 'Kar98', price: 700 },

  ar15: { name: 'AR-15', price: 760 },
};

export const BLUEPRINT_SUPPLIES = {
  ...Object.fromEntries(Object.values(SPECIAL_AMMO_BOXES).map(ammo => [ammo.box, { kind: 'material', name: ammo.name + ' Ammo Box' }])),
  grenade: { kind: 'throwable', name: 'Grenade' },
  molotov: { kind: 'throwable', name: 'Molotov' },
  barbed_wire: { kind: 'material', name: 'Barbed Wire' },
};

export function blueprintUnlockId(key) {
  return (BLUEPRINT_SUPPLIES[key]?.kind ?? 'weapon') + ':' + key;
}

const blueprintKeys = [...new Set([...Object.keys(DISPLAY_ONLY_GUNS), ...Object.keys(BLUEPRINT_SUPPLIES), ...economy.shop
  .filter(offer => offer.item.kind === 'weapon' && blueprintOnlyWeapon(offer.item.key))
  .map(offer => offer.item.key)])];

export function isBlueprint(item) {
  return item?.kind === 'material' && (item.key === 'blueprint' || item.key === 'blueprint_old');
}

export function resolveBlueprint(item, studied = []) {
  if (!isBlueprint(item)) return item;
  const blueprintWeapon = blueprintKeys.includes(item.blueprintWeapon) || item.blueprintWeapon === 'revolver'
    ? item.blueprintWeapon : blueprintKeys[Math.floor(Math.random() * blueprintKeys.length)];
  const key = item.key === 'blueprint_old' || studied.includes(blueprintUnlockId(blueprintWeapon))
    ? 'blueprint_old' : 'blueprint';
  return { ...item, key, blueprintWeapon };
}
