// Onset autocorrelation and a sparse pitch-class spectrum, not a genre or mood classifier.
export function analyze(x, rate) {
  const step = Math.round(rate / 100),
    env = [],
    onsets = [];
  let square = 0,
    prev = 0,
    peak = 0,
    change = 0;
  for (let i = 0; i + step <= x.length; i += step) {
    let power = 0;
    for (let j = i; j < i + step; j++) {
      power += x[j] * x[j];
      change += Math.abs(x[j] - (x[j - 1] || 0));
    }
    square += power;
    let v = Math.sqrt(power / step);
    peak = Math.max(peak, v);
    env.push(v);
    onsets.push(Math.max(0, v - prev));
    prev = v;
  }
  if (!peak || !env.length) return {};
  let best = 0.16,
    bpm = null;
  for (let lag = 33; lag <= 100; lag++) {
    let a = 0,
      b = 0,
      c = 0;
    for (let j = lag; j < onsets.length; j++) {
      let v = onsets[j],
        u = onsets[j - lag];
      a += v * u;
      b += u * u;
      c += v * v;
    }
    const score = a / (Math.sqrt(b * c) || 1);
    if (score > best) {
      best = score;
      bpm = Math.round(6000 / lag);
    }
  }
  const chroma = Array(12).fill(0);
  for (let m = 40; m < 84; m++) {
    const k = 2 * Math.cos((2 * Math.PI * 440 * 2 ** ((m - 69) / 12)) / rate);
    for (
      let p = 0;
      p + 2048 < x.length;
      p += Math.max(2048, Math.floor(x.length / 36))
    ) {
      let a = 0,
        b = 0;
      for (let j = p; j < p + 2048; j++) {
        let s = x[j] + k * a - b;
        b = a;
        a = s;
      }
      chroma[m % 12] += Math.sqrt(Math.max(0, a * a + b * b - k * a * b));
    }
  }
  let root = null,
    score = 0;
  for (let n = 0; n < 12; n++) {
    const fit =
      chroma[n] +
      0.7 * chroma[(n + 7) % 12] +
      0.6 * Math.max(chroma[(n + 3) % 12], chroma[(n + 4) % 12]);
    if (fit > score) {
      root = n;
      score = fit;
    }
  }
  const key =
    root == null
      ? null
      : "C C♯ D D♯ E F F♯ G G♯ A B♭ B".split(" ")[root] +
        (chroma[(root + 3) % 12] > chroma[(root + 4) % 12] ? "m" : "");
  const trim = env.findIndex((v) => v > peak * 0.04) / 100;
  const tail =
    (env.length - 1 - env.findLastIndex((v) => v > peak * 0.04)) / 100;
  return {
    bpm,
    key,
    root,
    rmsDb: 10 * Math.log10(square / (env.length * step)),
    energy: Math.min(1, Math.sqrt(square / x.length) / 0.28),
    brightness: Math.min(1, (change / x.length) * 10),
    trim,
    tail,
    pulse: Array.from({ length: Math.min(500, env.length) }, (_, i) =>
      Math.round(
        (100 * env[Math.floor((i * env.length) / Math.min(500, env.length))]) /
          peak,
      ),
    ),
  };
}
export function distance(a, b) {
  if (!a || !b) return 10;
  const d = Math.abs(a.root - b.root);
  return (
    (a.bpm && b.bpm ? Math.abs(a.bpm - b.bpm) / 40 : 1) +
    Math.abs(a.energy - b.energy) +
    (d === 5 || d === 7 ? 0.12 : Math.min(d, 12 - d) / 6)
  );
}
export function flow(tracks, feat, goal) {
  const pool = tracks.filter(
    (t) => feat(t)?.energy != null && (!goal || feat(t).bpm),
  );
  const out = [];
  while (pool.length && out.length < 40) {
    const last = feat(out.at(-1));
    const cost = (t) =>
      (last ? distance(last, feat(t)) : 0) +
      (goal ? Math.abs(feat(t).bpm - goal) / 12 : 0);
    pool.sort((a, b) => cost(a) - cost(b));
    out.push(pool.shift());
  }
  return out;
}
