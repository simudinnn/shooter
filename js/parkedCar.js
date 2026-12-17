const DEPTH = 18;

export const PARKED_CAR_SHEET = 'assets/buildings/stacks/parked_car.png';
export const DRIVE_CAR_SHEET = 'assets/buildings/stacks/car.png';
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

export function driveCarBrushAngle(asset) {
  return Math.max(0, DRIVE_CAR_BRUSHES.indexOf(asset)) * Math.PI / 2;
}

export const DRIVE_DEPTH = 31;
export const DRIVE_WIDTH = 16;
const DRIVE_LAYERS = 10;
const DRIVE_ANGLES = 64;
const driveCache = new WeakMap();
const wreckCache = new WeakMap();

export function driveCarWreckBitmap(image) {
  let wreck = wreckCache.get(image);
  if (wreck) return wreck;
  wreck = document.createElement('canvas');
  wreck.width = image.width;
  wreck.height = image.height;
  const ctx = wreck.getContext('2d');
  ctx.filter = 'brightness(0.45) saturate(0.25)';
  ctx.drawImage(image, 0, 0);
  wreckCache.set(image, wreck);
  return wreck;
}

export function isDriveCarSheet(sheet) {
  return sheet?.width === DRIVE_DEPTH && sheet.height === DRIVE_WIDTH * DRIVE_LAYERS;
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
  const width = Math.ceil(DRIVE_WIDTH * cos + DRIVE_DEPTH * sin - 1e-8);
  const depth = Math.ceil(DRIVE_WIDTH * sin + DRIVE_DEPTH * cos - 1e-8);
  const layers = DRIVE_LAYERS;
  // The new sheet points right. The driving coordinate system starts facing up.
  const spriteAngle = -heading - Math.PI / 2;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = depth + layers - 1;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const shadow = document.createElement('canvas');
  shadow.width = width + layers;
  shadow.height = depth + layers;
  const shade = shadow.getContext('2d');
  shade.imageSmoothingEnabled = false;
  for (let layer = 0; layer < layers; layer++) {
    ctx.setTransform(1, 0, 0, 1, width / 2, depth / 2 + layers - 1 - layer);
    ctx.rotate(spriteAngle);
    ctx.drawImage(sheet, 0, layer * DRIVE_WIDTH, DRIVE_DEPTH, DRIVE_WIDTH,
      -DRIVE_DEPTH / 2, -DRIVE_WIDTH / 2, DRIVE_DEPTH, DRIVE_WIDTH);
    const offset = layer + 1;
    shade.setTransform(1, 0, 0, 1, width / 2 + offset, depth / 2 + offset);
    shade.rotate(spriteAngle);
    shade.drawImage(sheet, 0, layer * DRIVE_WIDTH, DRIVE_DEPTH, DRIVE_WIDTH,
      -DRIVE_DEPTH / 2, -DRIVE_WIDTH / 2, DRIVE_DEPTH, DRIVE_WIDTH);
  }
  shade.resetTransform();
  shade.globalCompositeOperation = 'source-in';
  shade.fillStyle = '#090b11';
  shade.fillRect(0, 0, shadow.width, shadow.height);
  const frame = { image: canvas, shadow, heading, depth };
  frames.set(turn, frame);
  return frame;
}
