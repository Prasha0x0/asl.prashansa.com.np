// Draw at a fixed resolution so the same plate can be framed at any viewport size.
const paper = '#f4e7d5', muted = '#cbbdaf';
export const accent = '#ff6645';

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

export function pooledPlate(values, ctx = plate(), progress = 0, probability = 0, winner = 0) {
  ctx.clearRect(0,0,800,800);
  ctx.globalAlpha = 1 - progress;
  caption(ctx, 'GLOBAL AVERAGE', 65, 62, paper, 30);
  ctx.globalAlpha = 1;
  const peak = Math.max(...values);
  values.forEach((v, i) => {
    const f = Math.sqrt(v / peak);
    const x = 67 + i % 16 * 42, y = 184 + Math.floor(i / 16) * 48;
    ctx.fillStyle = 'rgb(' + [43 + f * 201, 38 + f * 185, 36 + f * 163].join(',') + ')';
    const destinationX = 72 + winner * 656 / 36;
    const step = 358 * probability / values.length;
    const destinationY = 600 - (i + 1) * step;
    ctx.fillRect(x + (destinationX - x) * progress, y + (destinationY - y) * progress,
      37 + (13 - 37) * progress, 43 + (step - 43) * progress);
  });
  ctx.globalAlpha = 1-progress;
  caption(ctx, '128 CHANNEL MEANS', 65, 630);
  ctx.globalAlpha = 1;
  return ctx.canvas;
}

export function scoresPlate(data, highlight) {
  const ctx = plate();
  caption(ctx, 'CLASS PROBABILITIES', 65, 114, paper, 30);
  const best = data.probabilities.indexOf(Math.max(...data.probabilities));
  const left = 72, width = 656, base = 600;
  ctx.fillStyle = paper;
  ctx.fillRect(left, base, width, 3);
  for (const [i, p] of data.probabilities.entries()) {
    const x = left + i * width / 36;
    ctx.fillStyle = highlight && i === best ? accent : muted;
    ctx.fillRect(x, base - 358 * p, 16, 358 * p);
    ctx.fillStyle = muted;
    ctx.fillRect(x, base + 8, 2, 11);
  }
  for (const i of [0, 10, best, 35]) {
    caption(ctx, data.classes[i].toUpperCase(), left + i * width / 36, base + 46,
      highlight && i === best ? accent : muted, 32);
  }
  if (highlight) {
    ctx.font = '245px Georgia, serif';
    ctx.fillStyle = accent;
    ctx.fillText(data.classes[best].toUpperCase(), 76, 411);
    caption(ctx, (data.probabilities[best] * 100).toFixed(1) + '%', 84, 470, accent, 48);
    caption(ctx, 'Training example', 84, 519, paper, 31);
    const runners = data.probabilities.map((p,i)=>({p,i})).sort((a,b)=>b.p-a.p).slice(1,3);
    runners.forEach(({p,i},row)=>caption(ctx, data.classes[i].toUpperCase()+'   '+(p*100).toFixed(3)+'%', 80, 700+row*42, muted, 32));
  }
  return ctx.canvas;
}
