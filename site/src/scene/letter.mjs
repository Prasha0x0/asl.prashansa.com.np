// Sample the face of the display letter. Match horizontal strips of the hand
// to strips of type so neighbouring points take similar paths into the stem.
export function letterPositions(letter, pose) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.font = '450 248px Newsreader';
  ctx.fillText(letter, 8, 211);
  const mask = ctx.getImageData(0, 0, size, size).data;
  const pixels = [];
  for (let i = 0; i < size * size; i++) {
    if (mask[i * 4 + 3] > 127) pixels.push(i);
  }
  const count = pose.count;
  const order = Array.from({length: count}, (_, i) => i).sort((a,b) => pose.getY(b) - pose.getY(a));
  const target = new Float32Array(count * 3);
  const band = Math.ceil(count / 64);
  for (let start = 0; start < count; start += band) {
    const members = order.slice(start, start + band).sort((a,b) => pose.getX(a) - pose.getX(b));
    const samples = members.map((_,j) => pixels[Math.floor((start+j+.5) * pixels.length / count)])
      .sort((a,b) => (a % size) - (b % size));
    members.forEach((index, j) => {
      const pixel = samples[j];
      target[3 * index] = (pixel % size - 8) / size * .9 - .42;
      target[3 * index + 1] = (124 - Math.floor(pixel / size)) / size * .9;
    });
  }
  return target;
}
