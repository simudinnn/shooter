export { buildAuthoredLookup, renderLookup } from '../js/characterLookup.js';

/** Build one lookup texture for a vertical strip of equally sized character frames. */
export function buildWalkLookup(source, size = 20) {
  const { width, height, data } = source;
  if (width !== size || height < size || height % size) {
    throw new Error('Use a vertical strip of 20 × 20 frames.');
  }
  const frameArea = size * size;
  const mapping = new Int32Array(width * height).fill(-1);
  const regions = [
    { name: 'Glava', start: 0, rows: 5 },
    { name: 'Trup', start: 5, rows: 8 },
    { name: 'Noge', start: 13, rows: size - 13 },
  ];
  for (const region of regions) {
    region.groups = new Map();
    region.extras = 0;
  }
  const links = [];
  for (let frame = 0; frame < height / size; frame++) {
    const base = frame * frameArea;
    let top = 0;
    while (top < size && !Array.from({ length: size }, (_, x) => data[(base + top * size + x) * 4 + 3]).some(Boolean)) top++;
    const used = new Set();
    for (let local = 0; local < frameArea; local++) {
      const index = base + local;
      const offset = index * 4;
      if (!data[offset + 3]) continue;
      const y = Math.floor(local / size) - top;
      const x = local % size;
      const region = y < 5 ? regions[0] : y < 13 ? regions[1] : regions[2];
      const rgba = data.slice(offset, offset + 4);
      const color = rgba.join(',');
      const candidates = region.groups.get(color) ?? [];
      let match;
      let distance = Infinity;
      for (const candidate of candidates) {
        if (used.has(candidate)) continue;
        const score = (x - candidate.x) ** 2 + (y - candidate.y) ** 2;
        if (score < distance) {
          match = candidate;
          distance = score;
        }
      }
      if (!match) {
        const cell = frame === 0 ? (y - region.start) * size + x : region.rows * size + region.extras++;
        match = { cell, x, y, rgba };
        candidates.push(match);
        region.groups.set(color, candidates);
      }
      used.add(match);
      links.push({ index, region, match });
    }
  }
  let textureHeight = 0;
  const parts = regions.map(region => {
    region.top = textureHeight;
    const rows = region.rows + Math.ceil(region.extras / size);
    textureHeight += rows + 1;
    return { name: region.name, top: region.top, rows };
  });
  textureHeight--;
  const texture = new Uint8ClampedArray(size * textureHeight * 4);
  for (const { index, region, match } of links) {
    const texel = region.top * size + match.cell;
    mapping[index] = texel;
    texture.set(match.rgba, texel * 4);
  }
  return { mapping, texture, textureHeight, parts };
}
