import { buildAuthoredLookup, buildWalkLookup, renderLookup } from './walk-lookup.js';

const byId = id => document.getElementById(id);
const textureCanvas = byId('texture');
const textureContext = textureCanvas.getContext('2d');
const preview = byId('preview');
const previewContext = preview.getContext('2d');
const strip = document.createElement('canvas');
const stripContext = strip.getContext('2d', { willReadFrequently: true });
const size = 20;
const history = [];
let mapping, texture, frames, paintStroke;
let aliases = new Map();
const clips = [
  { key: 'idle', fps: 3 },
  { key: 'walk', fps: 10 },
  { key: 'run', fps: 14 },
];
let clip = clips[1];
let frame = 0;
let playing = true;
let lastStep = 0;

function updateArt() {
  textureContext.putImageData(texture, 0, 0);
  textureContext.fillStyle = '#9373bf66';
  for (const cell of aliases.keys()) {
    if (!texture.data[cell * 4 + 3]) textureContext.fillRect(cell % size, Math.floor(cell / size), 1, 1);
  }
  renderLookup(mapping, texture.data, frames.data);
  stripContext.putImageData(frames, 0, 0);
  drawPreview();
}

function drawPreview() {
  previewContext.clearRect(0, 0, size, size);
  if (!frames) return;
  previewContext.save();
  if (byId('flip').checked) {
    previewContext.translate(size, 0);
    previewContext.scale(-1, 1);
  }
  previewContext.drawImage(strip, 0, (clip.start + frame) * size, size, size, 0, 0, size, size);
  previewContext.restore();
  byId('frame').value = frame;
}

function readImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('PNG se nije mogao učitati · ' + (url.startsWith('blob:') ? 'odabrana datoteka' : url)));
    image.src = url;
  });
}

async function loadWalk(url = null) {
  const authored = url === null;
  const images = await Promise.all(clips.map(entry => readImage(authored
    ? '../assets/player/uv/' + entry.key + '.png'
    : entry.key === 'walk' ? url : '../assets/player/' + entry.key + '.png')));
  const idle = authored ? await readImage('../assets/player/lookup1.png') : null;
  if (images.some(img => img.width !== size || img.height < size || img.height > 240 || img.height % size)) {
    throw new Error('Animacije trebaju imati vertikalne frameove od 20 × 20 px, najviše 12 po animaciji.');
  }
  strip.width = size;
  strip.height = images.reduce((total, img) => total + img.height, 0);
  let y = 0;
  for (const [index, img] of images.entries()) {
    clips[index].start = y / size;
    clips[index].count = img.height / size;
    stripContext.drawImage(img, 0, y);
    y += img.height;
  }
  frames = stripContext.getImageData(0, 0, strip.width, strip.height);
  let lookup;
  if (authored) {
    const canvas = document.createElement('canvas');
    canvas.width = idle.width;
    canvas.height = idle.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(idle, 0, 0);
    lookup = buildAuthoredLookup(ctx.getImageData(0, 0, canvas.width, canvas.height), frames, size);
  } else lookup = buildWalkLookup(frames, size);
  aliases = lookup.aliases ?? new Map();
  mapping = lookup.mapping;
  textureCanvas.width = size;
  textureCanvas.height = lookup.textureHeight;
  texture = new ImageData(lookup.texture, size, lookup.textureHeight);
  history.length = 0;
  byId('undo').disabled = true;
  const labels = lookup.parts.map(part => {
    const label = document.createElement('span');
    label.textContent = part.name;
    label.style.top = (part.top / lookup.textureHeight * 100) + '%';
    return label;
  });
  byId('parts').replaceChildren(...labels);
  byId('frame').max = clip.count - 1;
  frame = 0;
  updateArt();
  byId('status').textContent = authored
    ? 'Ručno crtani UV · ' + lookup.linked + ' povezanih piksela · ' + lookup.missing + ' bez para'
    : 'Automatski lookup ' + size + ' × ' + texture.height + ' px · ' + (frames.height / size) + ' frameova';
}

function storeUndo() {
  history.push(texture.data.slice());
  if (history.length > 32) history.shift();
  byId('undo').disabled = false;
}

function texturePoint(event) {
  const bounds = textureCanvas.getBoundingClientRect();
  return {
    x: Math.floor((event.clientX - bounds.left) * size / bounds.width),
    y: Math.floor((event.clientY - bounds.top) * texture.height / bounds.height),
  };
}

function texel(x, y) {
  if (x < 0 || x >= size || y < 0 || y >= texture.height) return -1;
  const offset = (y * size + x) * 4;
  return texture.data[offset + 3] || aliases.has(offset / 4) ? offset : -1;
}

function paint(point) {
  const offset = texel(point.x, point.y);
  if (offset < 0) return;
  for (const cell of aliases.get(offset / 4) ?? [offset / 4]) {
    texture.data.set([...paintStroke.color, 255], cell * 4);
  }
}

textureCanvas.addEventListener('pointerdown', event => {
  if (!texture || event.button !== 0 || paintStroke) return;
  const point = texturePoint(event);
  const offset = texel(point.x, point.y);
  const color = byId('color');
  if (byId('sample').getAttribute('aria-pressed') === 'true') {
    if (offset >= 0 && texture.data[offset + 3]) {
      color.value = '#' + Array.from(texture.data.slice(offset, offset + 3), n => n.toString(16).padStart(2, '0')).join('');
      byId('sample').setAttribute('aria-pressed', 'false');
    }
    return;
  }
  storeUndo();
  paintStroke = { id: event.pointerId, point, color: [1, 3, 5].map(i => parseInt(color.value.slice(i, i + 2), 16)) };
  textureCanvas.setPointerCapture(event.pointerId);
  paint(point);
  updateArt();
});

textureCanvas.addEventListener('pointermove', event => {
  if (paintStroke?.id !== event.pointerId) return;
  const end = texturePoint(event);
  const start = paintStroke.point;
  const dx = end.x - start.x, dy = end.y - start.y;
  const steps = Math.max(1, Math.abs(dx), Math.abs(dy));
  for (let n = 1; n <= steps; n++) paint({
    x: Math.round(start.x + dx * n / steps),
    y: Math.round(start.y + dy * n / steps),
  });
  paintStroke.point = end;
  updateArt();
});

for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  textureCanvas.addEventListener(event, e => {
    if (paintStroke?.id === e.pointerId) paintStroke = null;
  });
}
byId('sample').onclick = () => {
  const button = byId('sample');
  button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
};
byId('undo').onclick = () => {
  if (!history.length) return;
  texture.data.set(history.pop());
  byId('undo').disabled = !history.length;
  updateArt();
};
function setPlaying(value) {
  playing = value;
  byId('play').textContent = playing ? 'Pauza' : 'Pokreni';
}
byId('play').onclick = () => setPlaying(!playing);
byId('frame').oninput = () => {
  setPlaying(false);
  frame = Number(byId('frame').value);
  drawPreview();
};
byId('flip').onchange = drawPreview;
byId('animation').onchange = event => {
  clip = clips.find(entry => entry.key === event.target.value);
  frame = 0;
  byId('frame').max = (clip.count ?? 1) - 1;
  drawPreview();
};

function bindPngInput(id, useImage) {
  byId(id).onchange = async event => {
    const file = event.target.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    try {
      await useImage(url);
    } catch (error) {
      byId('status').textContent = error.message;
    } finally {
      URL.revokeObjectURL(url);
      event.target.value = '';
    }
  };
}
bindPngInput('source', loadWalk);
bindPngInput('load-texture', async url => {
  const img = await readImage(url);
  if (!texture || img.width !== size || img.height !== texture.height) {
    throw new Error('Lookup PNG mora imati iste dimenzije kao trenutni lookup.');
  }
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  storeUndo();
  texture.data.set(ctx.getImageData(0, 0, img.width, img.height).data);
  updateArt();
});

function download(canvas, filename) {
  const anchor = document.createElement('a');
  anchor.download = filename;
  anchor.href = canvas.toDataURL('image/png');
  anchor.click();
}
byId('save-texture').onclick = () => {
  if (!texture) return;
  const canvas = document.createElement('canvas');
  canvas.width = texture.width;
  canvas.height = texture.height;
  canvas.getContext('2d').putImageData(texture, 0, 0);
  download(canvas, 'walk-lookup.png');
};
function clipCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = clip.count * size;
  return canvas;
}
byId('save-walk').onclick = () => {
  if (!frames) return;
  const canvas = clipCanvas();
  canvas.getContext('2d').drawImage(strip, 0, clip.start * size, size, canvas.height, 0, 0, size, canvas.height);
  download(canvas, clip.key + '-recolored.png');
};
byId('save-map').onclick = () => {
  if (!mapping) return;
  const canvas = clipCanvas();
  const ctx = canvas.getContext('2d');
  const uv = ctx.createImageData(canvas.width, canvas.height);
  const start = clip.start * size * size;
  mapping.subarray(start, start + canvas.width * canvas.height).forEach((value, i) => {
    if (value < 0) return;
    const row = Math.floor(value / size);
    uv.data.set([value % size, row & 255, row >> 8, 255], i * 4);
  });
  ctx.putImageData(uv, 0, 0);
  download(canvas, clip.key + '-uv.png');
};

function tick(time) {
  if (playing && frames && time - lastStep >= 1000 / clip.fps) {
    frame = (frame + 1) % clip.count;
    lastStep = time;
    drawPreview();
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
function loadAuthored() {
  loadWalk().catch(error => { byId('status').textContent = error.message; });
}
byId('load-authored').onclick = loadAuthored;
loadAuthored();
