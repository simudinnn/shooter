const DEPTH = 18;

export const PARKED_CAR_SHEET = 'assets/buildings/stacks/parked_car.png';
export const DRIVE_CAR_SHEET = 'assets/buildings/stacks/car.png';
export const DRIVE_CAR_COLOR_SHEET = 'assets/buildings/stacks/car_color.png';
export const DRIVE_CAR_WRECK_SHEET = 'assets/buildings/stacks/car_explode.png';
export const PICKUP_SHEET = 'assets/buildings/stacks/pickup.png';
export const PICKUP_COLOR_SHEET = 'assets/buildings/stacks/pickup_color.png';
export const PICKUP_WRECK_SHEET = 'assets/buildings/stacks/pickup_explode.png';
export const PARKED_CAR_BRUSHES = [PARKED_CAR_SHEET,
  ...[90, 180, 270].map(degrees => PARKED_CAR_SHEET + '#' + degrees)];

const bitmapBySheet = new WeakMap();
const ROTATION_MATRICES = [[1, 0, 0, 1], [0, 1, -1, 0], [-1, 0, 0, -1], [0, -1, 1, 0]];

export function parkedCarDepth(asset, sheet) {
  return parkedCarQuarterTurns(asset) % 2 ? sheet.width : DEPTH;
}

function parkedCarQuarterTurns(asset) {
  return Math.max(0, PARKED_CAR_BRUSHES.indexOf(asset));
}

export function parkedCarLayout(image, depth) {
  return { x: 8 - image.width / 2, y: 8 + depth / 2 - image.height,
    width: image.width, height: image.height };
}

/** Rotate the horizontal slices before stacking so height stays vertical. */
export function parkedCarBitmap(sheet, asset = PARKED_CAR_SHEET) {
  if (!sheet || sheet.width <= 0 || sheet.height < DEPTH || sheet.height % DEPTH !== 0) return null;
  let variants = bitmapBySheet.get(sheet);
  if (!variants) {
    variants = new Map();
    bitmapBySheet.set(sheet, variants);
  }
  const turns = parkedCarQuarterTurns(asset);
  if (variants.has(turns)) return variants.get(turns);
  const layers = sheet.height / DEPTH;
  const width = sheet.width;
  const depth = parkedCarDepth(asset, sheet);
  const canvas = document.createElement('canvas');
  canvas.width = turns % 2 ? DEPTH : width;
  canvas.height = depth + layers - 1;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (let layer = 0; layer < layers; layer++) {
    ctx.setTransform(...ROTATION_MATRICES[turns], canvas.width / 2, depth / 2 + layers - 1 - layer);
    ctx.drawImage(sheet, 0, layer * DEPTH, width, DEPTH, -width / 2, -DEPTH / 2, width, DEPTH);
  }
  variants.set(turns, canvas);
  return canvas;
}

export const DRIVE_CAR_BRUSHES = [DRIVE_CAR_SHEET,
  ...[90, 180, 270].map(degrees => DRIVE_CAR_SHEET + '#' + degrees)];
export const PICKUP_BRUSHES = [PICKUP_SHEET,
  ...[90, 180, 270].map(degrees => PICKUP_SHEET + '#' + degrees)];

export function driveCarBrushAngle(asset) {
  return Math.max(0, DRIVE_CAR_BRUSHES.indexOf(asset), PICKUP_BRUSHES.indexOf(asset)) * Math.PI / 2;
}

export const DRIVE_DEPTH = 31;
export const DRIVE_WIDTH = 16;
const DRIVE_ANGLES = 64;
const driveCache = new WeakMap();
const paintCache = new WeakMap();
const CAR_PAINTS = [
  [134, 154, 116], [168, 76, 63], [86, 128, 164], [207, 165, 88],
  [164, 170, 172], [138, 108, 146], [76, 143, 137], [183, 118, 71],
];

export function paintDriveCarSheet(base, mask) {
  if (!isDriveCarSheet(base) || !isDriveCarSheet(mask)
    || base.width !== mask.width || base.height !== mask.height) return base;
  let variants = paintCache.get(base);
  if (!variants || variants.mask !== mask) {
    variants = { mask, sheets: new Map() };
    paintCache.set(base, variants);
  }
  const index = Math.floor(Math.random() * CAR_PAINTS.length);
  if (variants.sheets.has(index)) return variants.sheets.get(index);
  const sheet = document.createElement('canvas');
  sheet.width = base.width;
  sheet.height = base.height;
  const ctx = sheet.getContext('2d');
  ctx.drawImage(mask, 0, 0);
  const overlay = ctx.getImageData(0, 0, sheet.width, sheet.height);
  const [red, green, blue] = CAR_PAINTS[index];
  for (let i = 0; i < overlay.data.length; i += 4) {
    if (overlay.data[i + 3] === 0) continue;
    const shade = overlay.data[i] / 255;
    overlay.data[i] = red * shade;
    overlay.data[i + 1] = green * shade;
    overlay.data[i + 2] = blue * shade;
  }
  ctx.putImageData(overlay, 0, 0);
  ctx.globalCompositeOperation = 'destination-over';
  ctx.drawImage(base, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  variants.sheets.set(index, sheet);
  return sheet;
}

export function driveCarBlastLift(elapsed) {
  const progress = elapsed / 0.42;
  return progress > 0 && progress < 1 ? 17 * 4 * progress * (1 - progress) : 0;
}

export function isDriveCarSheet(sheet) {
  return Boolean(sheet && [DRIVE_DEPTH, 33].includes(sheet.width)
    && sheet.height >= DRIVE_WIDTH && sheet.height % DRIVE_WIDTH === 0);
}

/** Midpoint of the car footprint at the actor's screen column. */
export function driveCarSortZ(car, actorX) {
  const { halfW, halfH } = car.obstacle;
  const angle = car.driveFrame.heading;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  if (Math.abs(sin * cos) < 1e-6) return car.z;
  const reach = halfW * Math.abs(cos) + halfH * Math.abs(sin);
  const dx = Math.max(-reach, Math.min(reach, actorX - car.x));
  const a = (dx * cos - halfW) / sin;
  const b = (dx * cos + halfW) / sin;
  const c = (-dx * sin - halfH) / cos;
  const d = (-dx * sin + halfH) / cos;
  const near = Math.max(Math.min(a, b), Math.min(c, d));
  const far = Math.min(Math.max(a, b), Math.max(c, d));
  return car.z + (near + far) / 2;
}

export function driveCarFrame(sheet, angle) {
  if (!isDriveCarSheet(sheet)) return null;
  const turn = ((Math.round(angle / (2 * Math.PI) * DRIVE_ANGLES) % DRIVE_ANGLES) + DRIVE_ANGLES) % DRIVE_ANGLES;
  let frames = driveCache.get(sheet);
  if (!frames) driveCache.set(sheet, frames = new Map());
  if (frames.has(turn)) return frames.get(turn);
  const heading = turn * 2 * Math.PI / DRIVE_ANGLES;
  const cos = Math.abs(Math.cos(heading));
  const sin = Math.abs(Math.sin(heading));
  const length = sheet.width;
  const width = Math.ceil(DRIVE_WIDTH * cos + length * sin - 1e-8);
  const depth = Math.ceil(DRIVE_WIDTH * sin + length * cos - 1e-8);
  const layers = sheet.height / DRIVE_WIDTH;
  // The new sheet points right. The driving coordinate system starts facing up.
  const spriteAngle = -heading - Math.PI / 2;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = depth + layers - 1;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const shadow = document.createElement('canvas');
  shadow.width = width + Math.ceil(layers / 2);
  shadow.height = depth + Math.ceil(layers / 2);
  const shade = shadow.getContext('2d');
  shade.imageSmoothingEnabled = false;
  for (let layer = 0; layer < layers; layer++) {
    ctx.setTransform(1, 0, 0, 1, width / 2, depth / 2 + layers - 1 - layer);
    ctx.rotate(spriteAngle);
    ctx.drawImage(sheet, 0, layer * DRIVE_WIDTH, length, DRIVE_WIDTH,
      -length / 2, -DRIVE_WIDTH / 2, length, DRIVE_WIDTH);
    if (layer % 2 !== 0) continue;
    const offset = layer / 2 + 1;
    shade.setTransform(1, 0, 0, 1, width / 2 + offset, depth / 2 + offset);
    shade.rotate(spriteAngle);
    shade.drawImage(sheet, 0, layer * DRIVE_WIDTH, length, DRIVE_WIDTH,
      -length / 2, -DRIVE_WIDTH / 2, length, DRIVE_WIDTH);
  }
  shade.resetTransform();
  shade.globalCompositeOperation = 'source-in';
  shade.fillStyle = '#090b11';
  shade.fillRect(0, 0, shadow.width, shadow.height);
  const frame = { image: canvas, shadow, heading, depth };
  frames.set(turn, frame);
  return frame;
}
