export const duration = 24;
export const blockStarts = [10.75, 13.25, 14.5, 15.75];

export const chapters = [
  [0, 'A', 'I start with the curl of the thumb.'],
  [2.65, 'S', 'The thumb crosses the closed fingers.'],
  [5.3, 'L', 'The thumb and index finger open into an L.'],
  [8, 'Input', 'The hand settles into the square the model reads.'],
  [blockStarts[0], 'Features', 'Each filter responds to a different detail of this hand.'],
  [17, 'Scores', 'One average from each channel goes into the classifier.'],
  [19.2, 'Answer', 'Of the 36 possible answers, L has the highest probability.'],
  [21, 'Return', 'The scores give way to the curl of the thumb again.'],
];

export function ramp(time, start, end) {
  const x = Math.min(1, Math.max(0, (time - start) / (end - start)));
  return x * x * (3 - 2 * x);
}

export function frame(seconds) {
  const remainder = Number.isFinite(seconds) ? seconds % duration : 0;
  const t = remainder < 0 ? remainder + duration : Math.abs(remainder);
  return {
    t,
    chapter: chapters.findLastIndex(([start]) => t >= start),
    as: ramp(t, 2.65, 3.85),
    sl: ramp(t, 5.3, 6.8),
    flatten: ramp(t, 8, 9.9),
    input: ramp(t, 8.65, 10),
    block: blockStarts.map(start => ramp(t, start, start + .48)),
    pool: ramp(t, 16.95, 17.58),
    recall: ramp(t, 17.85, 18.38),
    lettering: ramp(t, 18.38, 19.65),
    answer: ramp(t, 19.25, 19.75),
    gather: ramp(t, 21.2, 23.5),
    drift: t < 2 ? 1 - ramp(t, 0, 1.7) : ramp(t, 23.5, 24),
  };
}
