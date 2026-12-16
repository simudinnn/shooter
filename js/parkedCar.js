const DEPTH = 18;

export const PARKED_CAR_SHEET = 'assets/buildings/stacks/parked_car.png';
export const DRIVE_CAR_SHEET = 'assets/buildings/stacks/car2.png';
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

export const DRIVE_DEPTH = 25;
const DRIVE_ANGLES = 32;
const driveCache = new WeakMap();

export function driveCarFrame(sheet, angle) {
  const turn = ((Math.round(angle / (2 * Math.PI) * DRIVE_ANGLES) % DRIVE_ANGLES) + DRIVE_ANGLES) % DRIVE_ANGLES;
  let frames = driveCache.get(sheet);
  if (!frames) driveCache.set(sheet, frames = new Map());
  if (frames.has(turn)) return frames.get(turn);
  const heading = turn * 2 * Math.PI / DRIVE_ANGLES;
  const cos = Math.abs(Math.cos(heading));
  const sin = Math.abs(Math.sin(heading));
  const width = Math.ceil(sheet.width * cos + DRIVE_DEPTH * sin - 1e-8);
  const depth = Math.ceil(sheet.width * sin + DRIVE_DEPTH * cos - 1e-8);
  const layers = sheet.height / DRIVE_DEPTH;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = depth + layers - 1;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (let layer = 0; layer < layers; layer++) {
    ctx.setTransform(1, 0, 0, 1, width / 2, depth / 2 + layers - 1 - layer);
    ctx.rotate(-heading);
    ctx.drawImage(sheet, 0, layer * DRIVE_DEPTH, sheet.width, DRIVE_DEPTH,
      -sheet.width / 2, -DRIVE_DEPTH / 2, sheet.width, DRIVE_DEPTH);
  }
  const frame = { image: canvas, depth };
  frames.set(turn, frame);
  return frame;
}
