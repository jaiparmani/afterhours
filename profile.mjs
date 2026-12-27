// Aggregate by listening time so a ten-second skip never outweighs an album side.
export function profile(events, days = 30, now = Date.now()) {
  const cutoff = days ? now - days * 86400000 : 0;
  const rows = events.filter(
    (e) => e.startedAt >= cutoff && e.startedAt <= now && e.listenedSeconds > 0,
  );
  const ranked = new Map(),
    artists = new Map(),
    hours = Array(24).fill(0),
    dates = new Map(),
    keys = new Map();
  let seconds = 0,
    finished = 0,
    judged = 0,
    skipped = 0,
    measured = 0,
    bpm = 0,
    tempoTime = 0,
    energy = 0,
    energyTime = 0;
  const add = (m, k, v) => m.set(k, (m.get(k) || 0) + v);
  for (const e of rows) {
    const s = Number(e.listenedSeconds),
      date = new Date(e.startedAt),
      h = e.localHour ?? date.getHours();
    const id = e.idTrack || JSON.stringify([e.title, e.artist]);
    const r = ranked.get(id) || {
      id,
      title: e.title,
      artist: e.artist,
      seconds: 0,
      plays: 0,
    };
    r.seconds += s;
    r.plays++;
    ranked.set(id, r);
    seconds += s;
    if (e.artist) add(artists, e.artist, s);
    hours[h] += s;
    const day =
      e.day ||
      [date.getFullYear(), date.getMonth() + 1, date.getDate()]
        .map((n) => String(n).padStart(2, "0"))
        .join("-");
    add(dates, day, s);
    if (e.duration > 0) {
      judged++;
      if (!e.earlySkip && s >= e.duration * 0.8) finished++;
    }
    if (e.earlySkip) skipped++;
    const f = e.sound;
    if (!f || f.estimated) continue;
    if (f.bpm > 0) {
      bpm += f.bpm * s;
      tempoTime += s;
    }
    if (Number.isFinite(f.energy)) {
      energy += f.energy * s;
      energyTime += s;
    }
    if (f.key) add(keys, f.key, s);
    if (f.bpm > 0 || Number.isFinite(f.energy) || f.key) measured += s;
  }
  const rank = (m) => [...m].sort((a, b) => b[1] - a[1]);
  const songs = [...ranked.values()].sort((a, b) => b.seconds - a.seconds);
  const peak = seconds ? hours.indexOf(Math.max(...hours)) : null;
  const night = seconds
    ? hours
        .slice(22)
        .concat(hours.slice(0, 5))
        .reduce((a, b) => a + b, 0) / seconds
    : null;
  const replay = seconds ? 1 - songs.length / rows.length : null;
  const traits = [];
  if (rows.length >= 5) {
    if (night >= 0.5) traits.push("Night owl");
    if (replay >= 0.4) traits.push("On repeat");
    if (artists.size >= rows.length * 0.6) traits.push("Wide explorer");
    if (judged >= 5 && finished / judged >= 0.8)
      traits.push("Full-track listener");
  }
  return {
    plays: rows.length,
    traits,
    seconds,
    songs,
    artists: rank(artists),
    hours,
    peak,
    dates: rank(dates),
    night,
    replay,
    finished,
    judged,
    skipped,
    measured,
    bpm: tempoTime ? Math.round(bpm / tempoTime) : null,
    energy: energyTime ? energy / energyTime : null,
    key: rank(keys)[0]?.[0] || null,
  };
}
export function historyOf(events, days, now) {
  const span = days * 86400000;
  return {
    current: profile(events, days, now),
    previous: days
      ? profile(
          events.filter((e) => e.startedAt < now - span),
          days,
          now - span,
        )
      : null,
  };
}
