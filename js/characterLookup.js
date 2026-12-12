export function renderLookup(mapping, texture, output) {
  output.fill(0);
  for (let i = 0; i < mapping.length; i++) {
    const source = mapping[i] * 4;
    if (source < 0) continue;
    const target = i * 4;
    for (let channel = 0; channel < 4; channel++) output[target + channel] = texture[source + channel];
  }
}

/** Treat each opaque RGB value in the authored UV strip as a palette marker. */
export function buildAuthoredLookup(idle, uv, size = 20) {
  if (idle.width !== size || idle.height !== size || uv.width !== size || uv.height < size || uv.height % size) {
    throw new Error('UV i idle spriteovi moraju koristiti frameove od 20 × 20 px.');
  }
  const colorAt = offset => (uv.data[offset] << 16) | (uv.data[offset + 1] << 8) | uv.data[offset + 2];
  const colors = new Map();
  const aliases = new Map();
  const frameArea = size * size;
  for (let i = 0; i < frameArea; i++) {
    if (!uv.data[i * 4 + 3]) continue;
    const color = colorAt(i * 4);
    if (!colors.has(color)) colors.set(color, []);
    colors.get(color).push(i);
  }
  for (const cells of colors.values()) {
    cells.sort((a, b) => idle.data[b * 4 + 3] - idle.data[a * 4 + 3]);
    for (const cell of cells) aliases.set(cell, cells);
  }
  const mapping = new Int32Array(uv.width * uv.height).fill(-1);
  let missing = 0;
  let linked = 0;
  for (let i = 0; i < mapping.length; i++) {
    if (!uv.data[i * 4 + 3]) continue;
    const cells = colors.get(colorAt(i * 4));
    if (!cells) {
      missing++;
      continue;
    }
    linked++;
    mapping[i] = i < frameArea ? i : cells[0];
  }
  return {
    mapping, texture: idle.data.slice(), textureHeight: size, aliases, missing, linked,
    parts: [{ name: 'Glava', top: 0 }, { name: 'Trup', top: 5 }, { name: 'Noge', top: 13 }],
  };
}
