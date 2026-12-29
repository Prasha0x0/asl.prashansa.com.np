// Draw at a fixed resolution so the same plate can be framed at any viewport size.
const paper = '#f4e7d5', muted = '#cbbdaf';

function plate() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 800;
  return canvas.getContext('2d');
}

function caption(ctx, text, x, y, color = muted, size = 32) {
  ctx.fillStyle = color;
  ctx.font = size + 'px monospace';
  ctx.fillText(text, x, y);
}

export function inputPlate(image) {
  const ctx = plate();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, 72, 72, 656, 656);
  ctx.strokeStyle = muted;
  ctx.lineWidth = 2;
  for (const x of [72, 728]) for (const y of [72, 728]) {
    ctx.beginPath();
    ctx.moveTo(x, y + (y < 400 ? 24 : -24));
    ctx.lineTo(x, y);
    ctx.lineTo(x + (x < 400 ? 24 : -24), y);
    ctx.stroke();
  }
  caption(ctx, 'MODEL INPUT', 72, 53);
  caption(ctx, '128 × 128', 535, 771);
  return ctx.canvas;
}

export function pooledPlate(values) {
  const ctx = plate();
  caption(ctx, 'GLOBAL AVERAGE', 65, 62, paper, 30);
  const peak = Math.max(...values);
  values.forEach((v, i) => {
    const f = Math.sqrt(v / peak);
    const x = 67 + i % 16 * 42, y = 184 + Math.floor(i / 16) * 48;
    ctx.fillStyle = 'rgb(' + [43 + f * 201, 38 + f * 185, 36 + f * 163].join(',') + ')';
    ctx.fillRect(x, y, 37, 43);
  });
  caption(ctx, '128 CHANNEL MEANS', 65, 630);
  return ctx.canvas;
}
