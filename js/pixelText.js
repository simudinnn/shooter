const ATLAS_SRC = 'assets/fonts/ascii.png';
const CELL = 8;
const COLS = 16;
const SPACE_ADVANCE_PX = 4;
const TRAIL_PAD_PX = 1;

/** Default on-screen scale for atlas text (8px cell height × scale). */
export const PIXEL_TEXT_SCALE = 3;
export const PIXEL_TEXT_SCALE_SM = 2;
export const PIXEL_TEXT_SCALE_XS = 2;
const TEXT_SHADOW_OFFSET = 1;
const TEXT_SHADOW_ALPHA = ('ontouchstart' in window || navigator.maxTouchPoints > 0) ? 0.72 : 0.5;
const LINE_GAP_PX = 1;

let atlas = null;
let shadowAtlas = null;
let atlasPromise = null;
/** @type {Map<number, number> | null} */
let advances = null;
const renderedLabels = new WeakMap();
const worldTextBitmaps=new Map();

function isInk(r, g, b, a) {
  if (a < 32) return false;
  return (r + g + b) / 3 > 64;
}

function initAdvances(img) {
  const probe = document.createElement('canvas');
  probe.width = CELL;
  probe.height = CELL;
  const g = probe.getContext('2d', { willReadFrequently: true });
  if (!g) return;
  const table = new Map();
  for (let code = 0; code < 256; code++) {
    if (code === 32) {
      table.set(code, SPACE_ADVANCE_PX);
      continue;
    }
    const col = code % COLS;
    const row = Math.floor(code / COLS);
    g.clearRect(0, 0, CELL, CELL);
    g.drawImage(img, col * CELL, row * CELL, CELL, CELL, 0, 0, CELL, CELL);
    const data = g.getImageData(0, 0, CELL, CELL).data;
    let maxX = -1;
    for (let y = 0; y < CELL; y++) {
      for (let x = 0; x < CELL; x++) {
        const i = (y * CELL + x) * 4;
        if (isInk(data[i], data[i + 1], data[i + 2], data[i + 3])) maxX = Math.max(maxX, x);
      }
    }
    if (maxX < 0) table.set(code, 4);
    else table.set(code, maxX + 1 + TRAIL_PAD_PX);
  }
  advances = table;
}

function loadAtlas() {
  if (atlas) return Promise.resolve(atlas);
  if (!atlasPromise) {
    atlasPromise = new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'sync';
      img.onload = () => {
        atlas = img;
        shadowAtlas = document.createElement('canvas');
        shadowAtlas.width = img.naturalWidth;
        shadowAtlas.height = img.naturalHeight;
        const shadowCtx = shadowAtlas.getContext('2d');
        shadowCtx.drawImage(img, 0, 0);
        shadowCtx.globalCompositeOperation = 'source-in';
        shadowCtx.fillStyle = '#100b0a';
        shadowCtx.fillRect(0, 0, shadowAtlas.width, shadowAtlas.height);
        initAdvances(img);
        resolve(atlas);
      };
      img.onerror = reject;
      img.src = ATLAS_SRC;
    });
  }
  return atlasPromise;
}

function charAdvance(ch, scale) {
  const code = ch.charCodeAt(0) & 255;
  const base = advances?.get(code) ?? (code === 32 ? SPACE_ADVANCE_PX : CELL);
  return base * scale;
}

function drawGlyphRun(ctx, text, scale, img, offsetX, offsetY, { shadow = false, outline = false } = {}) {
  const sheet = shadow || outline ? shadowAtlas : img;
  if (!sheet) return;
  const alpha = ctx.globalAlpha;
  if (shadow) ctx.globalAlpha = alpha * TEXT_SHADOW_ALPHA;
  let x = offsetX;
  const height = CELL * scale;
  for (const ch of text) {
    if (ch !== ' ') {
      const code = ch.charCodeAt(0) & 255;
      const sx = (code % COLS) * CELL;
      const sy = Math.floor(code / COLS) * CELL;
      ctx.drawImage(sheet, sx, sy, CELL, CELL, x, offsetY, CELL * scale, height);
    }
    x += charAdvance(ch, scale);
  }
  if (shadow) ctx.globalAlpha = alpha;
}

/** Add a real, one-pixel border derived from each glyph's own colour. */
export function outlineTextPixels(pixels,width,height,colour=null){
 const result=new Uint8ClampedArray(pixels);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const index=(y*width+x)*4;if(pixels[index+3])continue;
  let best=-1;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
   const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=width||ny>=height)continue;
   const at=(ny*width+nx)*4;if(pixels[at+3]>96&&(best<0||pixels[at+3]>pixels[best+3]))best=at;
  }
  if(best>=0){for(let c=0;c<3;c++)result[index+c]=colour?colour[c]:Math.round(pixels[best+c]*.23);result[index+3]=pixels[best+3];}
 }
 return result;
}
function outlineCanvas(canvas,colour){const context=canvas.getContext('2d', { willReadFrequently: true });const data=context.getImageData(0,0,canvas.width,canvas.height);data.data.set(outlineTextPixels(data.data,canvas.width,canvas.height,colour));context.putImageData(data,0,0);return canvas;}

/** @param {string} text */
export function measurePixelText(text, scale = PIXEL_TEXT_SCALE) {
  let width = 0;
  for (const ch of text) width += charAdvance(ch, scale);
  const pad = 1 + TEXT_SHADOW_OFFSET * scale;
  return { width: Math.max(1, width + pad), height: CELL * scale + pad };
}

function wrapPixelLines(text, maxWidth, scale) {
  const words = String(text).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (measurePixelText(next, scale).width <= maxWidth) {
      current = next;
      continue;
    }
    if (current) lines.push(current);
    if (measurePixelText(word, scale).width > maxWidth) {
      let chunk = '';
      for (const ch of word) {
        const probe = chunk + ch;
        if (measurePixelText(probe, scale).width > maxWidth && chunk) {
          lines.push(chunk);
          chunk = ch;
        } else {
          chunk = probe;
        }
      }
      current = chunk;
    } else {
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/** @param {string} text */
function finishText(canvas, scale, options) {
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (/^#[0-9a-f]{6}$/i.test(options.fillColor ?? '')) {
    const tint = [1, 3, 5].map(index => parseInt(options.fillColor.slice(index, index + 2), 16));
    const glyphs = context.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < glyphs.data.length; i += 4) {
      if (!glyphs.data[i + 3]) continue;
      const brightness = (glyphs.data[i] * 0.2126 + glyphs.data[i + 1] * 0.7152 + glyphs.data[i + 2] * 0.0722) / 255;
      for (let channel = 0; channel < 3; channel++) glyphs.data[i + channel] = tint[channel] * brightness;
    }
    context.putImageData(glyphs, 0, 0);
  }
  if (options.shadow === false) return options.outlineColor ? outlineCanvas(canvas, options.outlineColor) : canvas;
  const result = document.createElement('canvas');
  result.width = canvas.width;
  result.height = canvas.height;
  const shadow = result.getContext('2d');
  const offset = TEXT_SHADOW_OFFSET * scale;
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    if (!pixels.data[i + 3]) continue;
    for (let channel = 0; channel < 3; channel++) pixels.data[i + channel] *= 0.18;
  }
  shadow.putImageData(pixels, offset, offset);
  shadow.drawImage(canvas, 0, 0);
  return options.outlineColor ? outlineCanvas(result, options.outlineColor) : result;
}

export function renderWrappedPixelTextCanvas(text, maxWidth, scale = PIXEL_TEXT_SCALE, img = atlas, options = {}) {
  const lines = wrapPixelLines(text, maxWidth, scale);
  if (!lines.length) return renderPixelTextCanvas('', scale, img);
  const lineHeight = CELL * scale + LINE_GAP_PX * scale;
  const shadowPad = TEXT_SHADOW_OFFSET * scale;
  let width = 0;
  for (const line of lines) {
    width = Math.max(width, measurePixelText(line, scale).width);
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, (lines.length - 1) * lineHeight + CELL * scale + shadowPad + 1);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || !img) return canvas;
  ctx.imageSmoothingEnabled = false;
  lines.forEach((line, i) => {
    const y = i * lineHeight;
    const left = options.align === 'center' ? Math.floor((width - measurePixelText(line, scale).width) / 2) : 0;
    drawGlyphRun(ctx, line, scale, img, left + 1, y + 1);
  });
  return finishText(canvas, scale, options);
}

/** Replace element contents with wrapped atlas text. */
export function setElementWrappedPixelText(el, text, maxWidth, scale = PIXEL_TEXT_SCALE, options = {}) {
  if (!el) return;
  el.textContent = '';
  el.style.color = 'transparent';
  el.style.fontSize = '0';
  el.style.lineHeight = '0';
  if (!text) return;
  const img = document.createElement('img');
  img.className = 'inv-pixel-text-img';
  img.alt = '';
  img.draggable = false;
  img.decoding = 'sync';
  const apply = () => {
    img.src = renderWrappedPixelTextCanvas(text, maxWidth, scale, atlas, options).toDataURL('image/png');
    img.style.maxWidth = '100%';
    img.style.height = 'auto';
  };
  if (atlas && advances) apply();
  else loadAtlas().then(apply).catch(() => {});
  el.appendChild(img);
}

/** @param {string} text */
export function renderPixelTextCanvas(text, scale = PIXEL_TEXT_SCALE, img = atlas, options = {}) {
  const { width, height } = measurePixelText(text, scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || !img) return canvas;
  ctx.imageSmoothingEnabled = false;
  drawGlyphRun(ctx, text, scale, img, 1, 1);
  return finishText(canvas, scale, options);
}

/** @param {string} text */
export function createPixelTextImg(text, scale = PIXEL_TEXT_SCALE, options = {}) {
  const img = document.createElement('img');
  img.className = 'inv-pixel-text-img';
  img.alt = '';
  img.draggable = false;
  img.decoding = 'sync';
  const apply = () => {
    img.src = renderPixelTextCanvas(text, scale, atlas, options).toDataURL('image/png');
  };
  if (atlas && advances) apply();
  else loadAtlas().then(apply).catch(() => {});
  return img;
}

/** Replace element contents with colored atlas text. */
export function setElementPixelText(el, text, scale = PIXEL_TEXT_SCALE, options = {}) {
  if (!el) return;
  const previous = renderedLabels.get(el);
  if (previous?.text === text && previous.scale === scale && previous.fillColor === options.fillColor && previous.atlas === atlas
    && el.firstChild === previous.node && el.lastChild === previous.node) return;
  el.textContent = '';
  el.style.color = 'transparent';
  el.style.fontSize = '0';
  el.style.lineHeight = '0';
  if (text) el.appendChild(createPixelTextImg(text, scale, options));
  renderedLabels.set(el, { text, scale, fillColor: options.fillColor, atlas, node: el.firstChild });
}

/** Draw atlas text on a 2D canvas (world/HUD). */
export function drawPixelText(ctx, text, x, y, scale = PIXEL_TEXT_SCALE, align = 'left', options = {}) {
  if (!ctx || !text || !atlas) return;
  const { width } = measurePixelText(text, scale);
  let penX = x;
  if (align === 'center') penX = x - width * 0.5;
  else if (align === 'right') penX = x - width;
  const shadowOff = TEXT_SHADOW_OFFSET * scale;
  ctx.imageSmoothingEnabled = false;
  const key=scale+':'+JSON.stringify(options)+':'+text;let bitmap=worldTextBitmaps.get(key);
  if(!bitmap){bitmap=renderPixelTextCanvas(text,scale,atlas,options);if(worldTextBitmaps.size>=256)worldTextBitmaps.delete(worldTextBitmaps.keys().next().value);worldTextBitmaps.set(key,bitmap);}
  ctx.drawImage(bitmap,penX,y);
}

export function preloadPixelTextAtlas() {
  return loadAtlas();
}

preloadPixelTextAtlas();

/** Native canvas labels use the same half-pixel outline as atlas labels. */
export function drawOutlinedCanvasText(ctx,text,x,y,maxWidth){const args=[text,x,y];if(maxWidth!==undefined)args.push(maxWidth);ctx.fillText(...args);}
