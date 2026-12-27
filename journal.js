import { get, save } from "./storage.js";
import { analyze } from "./sound.mjs";
export function journal(audio, toast) {
  const events = get("plays-v1", []),
    features = new Map(get("sounds-v1", []));
  let row,
    t,
    baseline,
    last,
    dirty = false,
    busy = false;
  const feature = (x) => features.get(x?.id);
  function flush() {
    if (!dirty) return;
    try {
      save("plays-v1", events);
      dirty = false;
    } catch {
      toast("Music DNA storage full. Export history before clearing.");
    }
  }
  function sample() {
    if (baseline == null || !t) return;
    const now = performance.now(),
      dt = audio.currentTime - baseline,
      wall = (now - last) / 1000;
    baseline = audio.currentTime;
    last = now;
    if (
      dt <= 0 ||
      dt > wall * audio.playbackRate + 0.35 ||
      audio.muted ||
      !audio.volume ||
      audio.seeking
    )
      return;
    if (!row) {
      row = {
        idTrack: t.id,
        title: t.title,
        artist: t.artist,
        startedAt: Date.now(),
        localHour: new Date().getHours(),
        duration: audio.duration || 0,
        listenedSeconds: 0,
      };
      events.push(row);
      if (events.length > 3000) events.shift();
    }
    row.listenedSeconds += Math.min(wall, dt / audio.playbackRate);
    dirty = true;
  }
  function begin() {
    baseline = audio.currentTime;
    last = performance.now();
  }
  function stop() {
    sample();
    baseline = null;
    flush();
  }
  function finish() {
    stop();
    if (row) {
      row.earlySkip =
        row.listenedSeconds < Math.min(10, row.duration * 0.25) && !audio.ended;
      dirty = true;
      flush();
    }
    row = null;
  }
  audio.addEventListener("playing", begin);
  audio.addEventListener("timeupdate", sample);
  for (const name of ["pause", "waiting", "seeking"])
    audio.addEventListener(name, stop);
  audio.addEventListener("seeked", () => {
    if (!audio.paused) begin();
  });
  audio.addEventListener("ended", finish);
  window.addEventListener("pagehide", stop);
  window.addEventListener("pageshow", () => {
    if (!audio.paused) begin();
  });
  setInterval(flush, 15000);
  async function scan(items, report = () => {}) {
    if (busy) return;
    busy = true;
    try {
      for (const item of items) {
        if (
          !item ||
          features.has(item.id) ||
          !(item.blob || item.demo) ||
          item.blob?.size > 40000000
        )
          continue;
        report("Analyzing " + item.title);
        try {
          const file = item.blob || (await (await fetch(item.src)).blob());
          const buffer = await new OfflineAudioContext(
            1,
            1,
            12000,
          ).decodeAudioData(await file.arrayBuffer());
          const result = analyze(
            buffer.getChannelData(0).subarray(0, 12000 * 120),
            buffer.sampleRate,
          );
          if (buffer.duration > 120) result.tail = 0;
          features.set(item.id, result);
          try {
            save("sounds-v1", [...features].slice(-650));
          } catch {
            toast("Sound analysis kept in memory only");
          }
        } catch {
          /* Unavailable decoders leave the song unscored. */
        }
        await new Promise((r) => setTimeout(r, 75));
      }
    } finally {
      busy = false;
      report("");
    }
  }
  return {
    feature,
    scan,
    change(x) {
      finish();
      t = x;
    },
    events() {
      sample();
      return events.map((e) => ({ ...e, sound: features.get(e.idTrack) }));
    },
    clear() {
      stop();
      row = null;
      events.length = 0;
      dirty = true;
      flush();
      if (!audio.paused) begin();
    },
  };
}
