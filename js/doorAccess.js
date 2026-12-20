export const isAccessItem = item => item?.kind === 'material' && ['key','keycard'].includes(item.key);

function matchesDoorCredential(door, item) {
  return isAccessItem(item) && item.key === door.lockType
    && (item.key !== 'keycard' || (item.tier ?? 1) >= (door.lockTier ?? 1));
}

export function findDoorCredentialSlot(door, actor) {
  let best = -1;
  for (const [index, item] of actor.itemSlots.entries()) {
    if (!matchesDoorCredential(door, item) || !actor.isItemSlotUnlocked(index)) continue;
    if (best < 0 || (item.tier ?? 1) < (actor.itemSlots[best].tier ?? 1)) best = index;
  }
  return best;
}

export function doorAccessError(door, actor) {
  if (!door.lockType || door.unlocked) return '';
  const item=actor?.itemSlots?.[actor?._doorCredentialIndex];
  if (matchesDoorCredential(door, item)) return '';
  return door.lockType === 'key' ? 'Key required.' : 'Tier ' + (door.lockTier ?? 1) + ' keycard required.';
}
