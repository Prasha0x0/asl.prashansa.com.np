// Coordinates are in the unmirrored source frame. The box expands before squaring.
export function landmarkCrop(points, width, height, enlargement = 1.2, pad = 0.2) {
  if (points.length !== 21) throw new RangeError('Expected 21 hand landmarks');
  const xs = points.map(p => p.x * width), ys = points.map(p => p.y * height);
  const left = Math.min(...xs), right = Math.max(...xs);
  const top = Math.min(...ys), bottom = Math.max(...ys);
  const cx = (left + right) / 2, cy = (top + bottom) / 2;
  const half = Math.max(right - left, bottom - top) * enlargement * (1 + pad) / 2;
  return [Math.trunc(Math.max(0, cx - half)), Math.trunc(Math.max(0, cy - half)),
    Math.trunc(Math.min(width, cx + half)), Math.trunc(Math.min(height, cy + half))];
}
