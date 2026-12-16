/** In-game day length: 1 real second = 1 game minute (full day in 24 minutes). */
export const MINUTES_PER_DAY = 24 * 60;
const START_MINUTES = 12 * 60;

/** Dawn fade — sun rises 04:00 → 06:00. */
const DAWN_START_H = 4;
const DAWN_END_H = 6;
/** Dusk fade — darkens 19:00 → 21:00. */
const DUSK_START_H = 19;
const DUSK_END_H = 21;

export class DayNightCycle {
  constructor() {
    this.timeMinutes = START_MINUTES;
    this.day = 1;
  }

  reset() {
    this.timeMinutes = START_MINUTES;
    this.day = 1;
  }

  startRaid(mode = 'day') {
    this.timeMinutes = mode === 'night' ? 23 * 60 : START_MINUTES;
    this.day = 1;
  }

  update(dt) {
    const prev = this.timeMinutes;
    this.timeMinutes = (this.timeMinutes + dt) % MINUTES_PER_DAY;
    if (this.timeMinutes < 0) this.timeMinutes += MINUTES_PER_DAY;
    if (this.timeMinutes < prev) this.day += 1;
  }

  getHours() {
    return Math.floor(this.timeMinutes / 60) % 24;
  }

  getMinutes() {
    return Math.floor(this.timeMinutes % 60);
  }

  formatClock() {
    const h = this.getHours();
    const m = this.getMinutes();
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  formatDay() {
    return `Day ${this.day}`;
  }

  /** 0 = full daylight, 1 = deepest night. */
  getNightFactor() {
    const h = this.timeMinutes / 60;
    if (h >= DAWN_START_H && h < DAWN_END_H) {
      return 1 - (h - DAWN_START_H) / (DAWN_END_H - DAWN_START_H);
    }
    if (h >= DAWN_END_H && h < DUSK_START_H) return 0;
    if (h >= DUSK_START_H && h < DUSK_END_H) {
      return (h - DUSK_START_H) / (DUSK_END_H - DUSK_START_H);
    }
    return 1;
  }
}

let nightLayer;
let headlampMask;
let muzzleFlashMask;
const smoothstep = t => {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
};

function createBeamMask(soft = true) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const pixels = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - size / 2) / (size / 2);
      const dy = (y + 0.5 - size / 2) / (size / 2);
      const distance = Math.hypot(dx, dy);
      const angle = Math.abs(Math.atan2(dy, dx));
      const edge = smoothstep(soft ? (0.68 - angle) / 0.59 : (0.57 - angle) / 0.30);
      const falloff = soft ? smoothstep((1 - distance) / 0.93) : Math.max(0, 1 - distance) ** 0.65;
      const beam = falloff * edge;
      pixels.data.set([255, 190, 110, Math.round(255 * beam)], (y * size + x) * 4);
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}

/** Darken the world, then let the equipped headlamp reveal the area ahead. */
export function applyNightOverlay(ctx, w, h, nightFactor, lamp = null, flashes = [], fires = []) {
  if (nightFactor <= 0.01) return;
  nightLayer ??= document.createElement('canvas');
  if (nightLayer.width !== w || nightLayer.height !== h) {
    nightLayer.width = w;
    nightLayer.height = h;
  }
  const shade = nightLayer.getContext('2d');
  shade.clearRect(0, 0, w, h);
  shade.fillStyle = `rgba(5, 9, 20, ${nightFactor * 0.93})`;
  shade.fillRect(0, 0, w, h);
  if (lamp) {
    headlampMask ??= createBeamMask();
    shade.save();
    shade.globalCompositeOperation = 'destination-out';
    shade.imageSmoothingEnabled = true;
    const halo = shade.createRadialGradient(lamp.x, lamp.haloY, 0,
      lamp.x, lamp.haloY, lamp.haloRadius);
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const strength = 0.76 * ((1 - t) ** 2 * (1 + 2 * t)) ** 1.35;
      halo.addColorStop(t, 'rgba(0, 0, 0, ' + strength + ')');
    }
    shade.fillStyle = halo;
    shade.fillRect(lamp.x - lamp.haloRadius, lamp.haloY - lamp.haloRadius, lamp.haloRadius * 2, lamp.haloRadius * 2);
    shade.translate(lamp.x, lamp.y);
    shade.rotate(Math.PI / 2 - lamp.angle);
    const radius = lamp.radius;
    shade.drawImage(headlampMask, -radius, -radius, radius * 2, radius * 2);
    shade.restore();
  }
  if (flashes.length) {
    shade.save();
    shade.globalCompositeOperation = 'destination-out';
    muzzleFlashMask ??= createBeamMask(false);
    for (const { x, y, angle, strength, clip } of flashes) {
      const radius = 37;
      shade.save();
      clip(shade);
      shade.translate(x, y);
      shade.rotate(Math.PI / 2 - angle);
      shade.globalAlpha = strength;
      shade.drawImage(muzzleFlashMask, -radius, -radius, radius * 2, radius * 2);
      shade.restore();
    }
    shade.restore();
  }
  if (fires.length) {
    shade.save();
    shade.globalCompositeOperation = 'destination-out';
    for (const fire of fires) drawFireLight(shade, fire, false);
    shade.restore();
  }
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(nightLayer, 0, 0);
  ctx.globalCompositeOperation = 'screen';
  if (lamp) {
    ctx.save();
    ctx.globalAlpha = 0.13 * nightFactor;
    ctx.translate(lamp.x, lamp.y);
    ctx.rotate(Math.PI / 2 - lamp.angle);
    const r = lamp.radius;
    ctx.drawImage(headlampMask, -r, -r, r * 2, r * 2);
    ctx.restore();
  }
  for (const fire of fires) drawFireLight(ctx, fire, true);
  ctx.restore();
}

function drawFireLight(ctx, { x, y, radius, strength, clip, tint = '255, 112, 28' }, color) {
  ctx.save();
  clip(ctx);
  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
  const rgb = color ? tint : '0, 0, 0';
  const alpha = strength * (color ? 0.48 : 1);
  glow.addColorStop(0, 'rgba(' + rgb + ', ' + alpha + ')');
  glow.addColorStop(0.42, 'rgba(' + rgb + ', ' + alpha * 0.56 + ')');
  glow.addColorStop(1, 'rgba(' + rgb + ', 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  ctx.restore();
}
