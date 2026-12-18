import { TILE } from './worldGen.js';
import { getItemSpriteName, getItemDisplayName } from './loot.js';
import { normalizeAmmoItem } from './ammo.js';
import { normalizeMaterialItem } from './materials.js';

export const GROUND_DROP_INTERACT_DIST = 2.4;
/** Logical pixel resolution of the downsampled ground-item bitmap (16→10 nearest-neighbor). */
export const GROUND_DROP_RES_PX = 10;
/** On-screen size of the downsampled bitmap in logical pixels. */
export const GROUND_DROP_DISPLAY_PX = 16;
export const GROUND_DROP_MIN_SEP = 0.62;
export const GROUND_DROP_MAX = 64;

function cloneItem(item) {
  if (!item) return null;
  if (item.kind === 'ammo') return normalizeAmmoItem({ ...item });
  if (item.kind === 'material') return normalizeMaterialItem({ ...item });
  if (item.kind === 'bandage') return { kind: 'bandage', amount: item.amount ?? 1 };
  return { ...item };
}

export class GroundDropManager {
  constructor(world) {
    this.world = world;
    this.drops = [];
  }

  _isDropPointClear(x, z) {
    if (this.world.checkCollision(x, z, 0.22)) return false;
    for (const drop of this.drops) {
      if (Math.hypot(drop.x - x, drop.z - z) < GROUND_DROP_MIN_SEP) return false;
    }
    return true;
  }

  /** Find a clear spot near the requested world point (spiral from player). */
  _resolveDropPoint(px, pz, player) {
    const maxFromPlayer = 2.6;
    let x = px;
    let z = pz;
    if (player) {
      const dx = x - player.x;
      const dz = z - player.z;
      const d = Math.hypot(dx, dz) || 1;
      if (d > maxFromPlayer) {
        x = player.x + (dx / d) * maxFromPlayer;
        z = player.z + (dz / d) * maxFromPlayer;
      }
    }
    const tests = [
      { x, z },
      { x: player?.x ?? x, z: player?.z ?? z },
    ];
    for (let ring = 0; ring < 6; ring++) {
      const r = 0.35 + ring * 0.28;
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        tests.push({
          x: (player?.x ?? x) + Math.sin(ang) * r,
          z: (player?.z ?? z) + Math.cos(ang) * r,
        });
      }
    }
    for (const t of tests) {
      if (this._isDropPointClear(t.x, t.z)) {
        return { x: t.x, z: t.z };
      }
    }
    return { x: player?.x ?? x, z: player?.z ?? z };
  }

  dropAt(x, z, item, player, { preserve = false, exact = false } = {}) {
    const cloned = cloneItem(item);
    if (!cloned) return null;
    const pos = exact ? { x, z } : this._resolveDropPoint(x, z, player);
    const drop = {
      x: pos.x,
      z: pos.z,
      item: cloned,
      sprite: getItemSpriteName(cloned),
      label: getItemDisplayName(cloned),
      sortZ: pos.z + TILE * 0.12,
      bobPhase: Math.random() * Math.PI * 2,
      preserve,
    };
    this.drops.push(drop);
    if (!preserve) {
      const expendable = this.drops.filter((entry) => !entry.preserve);
      if (expendable.length > GROUND_DROP_MAX) this.remove(expendable[0]);
    }
    return drop;
  }

  remove(drop) {
    const i = this.drops.indexOf(drop);
    if (i >= 0) this.drops.splice(i, 1);
  }

  getNearby(player, maxDist = GROUND_DROP_INTERACT_DIST) {
    let best = null;
    let bestD = maxDist + player.radius;
    for (const drop of this.drops) {
      const d = Math.hypot(player.x - drop.x, player.z - drop.z);
      if (d < bestD && !this._isUnderCar(drop)) {
        bestD = d;
        best = drop;
      }
    }
    return best;
  }

  isInPickupRange(player, drop) {
    return Math.hypot(player.x - drop.x, player.z - drop.z) <= GROUND_DROP_INTERACT_DIST + player.radius
      && !this._isUnderCar(drop);
  }

  _isUnderCar(drop) {
    return (this.world.driveCars ?? []).some(({ obstacle }) => {
      const dx = drop.x - obstacle.x;
      const dz = drop.z - obstacle.z;
      const cos = Math.cos(obstacle.angle ?? 0);
      const sin = Math.sin(obstacle.angle ?? 0);
      return Math.abs(dx * cos - dz * sin) <= obstacle.halfW
        && Math.abs(dx * sin + dz * cos) <= obstacle.halfH;
    });
  }

  createLootSlots(player, columns) {
    const nearby = this.drops.filter((drop) => this.isInPickupRange(player, drop));
    const slots = Array(Math.ceil(nearby.length / columns) * columns).fill(null);
    for (let i = 0; i < slots.length; i++) {
      let drop = nearby[i];
      Object.defineProperty(slots, i, {
        enumerable: true,
        get: () => this.drops.includes(drop) && !this._isUnderCar(drop) ? drop.item : null,
        set: (item) => {
          if (!item) {
            this.remove(drop);
          } else if (drop) {
            drop.item = cloneItem(item);
            drop.sprite = getItemSpriteName(drop.item);
            drop.label = getItemDisplayName(drop.item);
            if (!this.drops.includes(drop)) this.drops.push(drop);
          } else {
            drop = this.dropAt(player.x, player.z, item, player, { preserve: true });
          }
        },
      });
    }
    return slots;
  }

  getHovered(mouse, game) {
    if (!this.drops.length) return null;
    let best = null;
    let bestD = Infinity;
    const hitR = GROUND_DROP_DISPLAY_PX * 0.85 + 4;
    for (const drop of this.drops) {
      const s = game._worldToScreen(drop.x, drop.z);
      const dx = mouse.sx - s.x;
      const dy = mouse.sy - s.y;
      const d = dx * dx + dy * dy;
      if (d > hitR * hitR) continue;
      if (d < bestD && !this._isUnderCar(drop)) {
        bestD = d;
        best = drop;
      }
    }
    return best;
  }

  stackAmount(item) {
    if (item?.kind === 'ammo') return item.amount ?? 0;
    if (item?.kind === 'bandage' || item?.kind === 'material') return item.amount ?? 1;
    return 0;
  }
}
