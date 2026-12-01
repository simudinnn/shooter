export const THROWABLE_STACK_MAX = 16;
export const THROWABLE_KEYS = ['grenade', 'molotov', 'flare'];

const DISPLAY_NAMES = {
  grenade: 'Grenade',
  molotov: 'Molotov',
  flare: 'Flare',
};

const DESCRIPTIONS = {
  grenade: 'Explodes three seconds after throwing.',
  molotov: 'Breaks on impact and ignites the area.',
  flare: 'Attracts zombies after landing.',
};

export function throwableSpritePath(key) {
  return `assets/items/weapons/${key}.png`;
}

export function getThrowableDisplayName(key) {
  return DISPLAY_NAMES[key] ?? key;
}

export function getThrowableDescription(key) {
  return DESCRIPTIONS[key] ?? 'Throwable item.';
}

/** @param {object | null | undefined} item */
export function normalizeThrowableItem(item) {
  if (!item || item.kind !== 'throwable' || !THROWABLE_KEYS.includes(item.key)) return null;
  return { kind: 'throwable', key: item.key, amount: Math.max(1, Math.floor(item.amount ?? 1)) };
}

export function mergeThrowableStacks(left, right) {
  if (left?.kind !== 'throwable' || right?.kind !== 'throwable' || left.key !== right.key) return null;
  const amount = (left.amount ?? 1) + (right.amount ?? 1);
  return {
    merged: { ...left, amount: Math.min(amount, THROWABLE_STACK_MAX) },
    overflow: amount > THROWABLE_STACK_MAX ? { ...right, amount: amount - THROWABLE_STACK_MAX } : null,
  };
}

export function isThrowableItem(item) {
  return !!normalizeThrowableItem(item);
}
