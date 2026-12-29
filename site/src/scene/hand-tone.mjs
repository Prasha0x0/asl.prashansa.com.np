// Display-space RGB, in the same 0–255 range as the photograph.
export function handTone(red, green, blue) {
  const light = (.2126 * red + .7152 * green + .0722 * blue) / 255;
  const mid = 29 + 212 * light;
  const warmth = 8 + 8 * (1 - Math.abs(2 * light - 1));
  return [mid + warmth, mid, mid - .76 * warmth];
}
