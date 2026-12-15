const WIDTH = 40;
const DEPTH = 18;

export const PARKED_CAR_SHEET = 'assets/buildings/stacks/parked_car.png';
export const PARKED_CAR_BRUSHES = [PARKED_CAR_SHEET,
  ...[90, 180, 270].map(degrees => PARKED_CAR_SHEET + '#' + degrees)];

const bitmapBySheet = new WeakMap();
const ROTATION_MATRICES = [[1, 0, 0, 1], [0, 1, -1, 0], [-1, 0, 0, -1], [0, -1, 1, 0]];

export function parkedCarDepth(asset) {
  return parkedCarQuarterTurns(asset) % 2 ? WIDTH : DEPTH;
}

function parkedCarQuarterTurns(asset) {
  return Math.max(0, PARKED_CAR_BRUSHES.indexOf(asset));
}

export function parkedCarLayout(asset, image) {
  const depth = parkedCarDepth(asset);
  return { x: 8 - image.width / 2, y: 8 + depth / 2 - image.height,
    width: image.width, height: image.height };
}

/** Rotate the horizontal slices before stacking so height stays vertical. */
export function parkedCarBitmap(sheet, asset = PARKED_CAR_SHEET) {
  if (!sheet || sheet.width !== WIDTH || sheet.height < DEPTH || sheet.height % DEPTH !== 0) return null;
  let variants = bitmapBySheet.get(sheet);
  if (!variants) {
    variants = new Map();
    bitmapBySheet.set(sheet, variants);
  }
  const turns = parkedCarQuarterTurns(asset);
  if (variants.has(turns)) return variants.get(turns);
  const layers = sheet.height / DEPTH;
  const depth = parkedCarDepth(asset);
  const canvas = document.createElement('canvas');
  canvas.width = turns % 2 ? DEPTH : WIDTH;
  canvas.height = depth + layers - 1;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (let layer = 0; layer < layers; layer++) {
    ctx.setTransform(...ROTATION_MATRICES[turns], canvas.width / 2, depth / 2 + layers - 1 - layer);
    ctx.drawImage(sheet, 0, layer * DEPTH, WIDTH, DEPTH, -WIDTH / 2, -DEPTH / 2, WIDTH, DEPTH);
  }
  variants.set(turns, canvas);
  return canvas;
}
