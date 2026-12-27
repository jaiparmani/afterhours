// Downsample each time bucket to its peak. Retain only this small envelope.
export function envelope(samples, count = 1200) {
  const peaks = new Float32Array(count);
  const stride = samples.length / count;
  let max = 0;
  for (let i = 0; i < count; i++) {
    let value = 0;
    const end = Math.floor((i + 1) * stride);
    for (let n = Math.floor(i * stride); n < end; n++)
      value = Math.max(value, Math.abs(samples[n]));
    peaks[i] = value;
    max = Math.max(max, value);
  }
  if (max) for (let i = 0; i < count; i++) peaks[i] /= max;
  return peaks;
}
export function setLoop(previous, time) {
  if (previous.length !== 1) return previous.length ? [] : [time];
  const [a] = previous;
  if (Math.abs(a - time) < 0.5) return previous;
  return [Math.min(a, time), Math.max(a, time)];
}
export function addMark(list, time) {
  if (list.some((x) => Math.abs(x - time) < 0.5)) return list;
  return [...list, time].sort((a, b) => a - b);
}
