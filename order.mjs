export function playOrder(order, id, shuffle) {
  let i = order.indexOf(id);
  const upcoming =
    i < 0 ? [...order] : [...order.slice(i + 1), ...order.slice(0, i)];
  if (shuffle)
    for (let j = upcoming.length - 1; j > 0; j--) {
      const k = Math.floor(Math.random() * (j + 1));
      [upcoming[k], upcoming[j]] = [upcoming[j], upcoming[k]];
    }
  if (i >= 0) upcoming.push(id);
  return upcoming;
}

// Interleave saved favorites with tracks outside the last 100 plays.
// Prefer a change of artist whenever the preferred pool allows one.
export function makeMix(
  tracks,
  favorites,
  recent,
  limit = 20,
  random = Math.random,
) {
  const history = new Set(recent);
  const library = tracks.some((t) => !t.demo)
    ? tracks.filter((t) => !t.demo)
    : tracks;
  const pools = [[], [], []];
  for (const t of library)
    pools[favorites.has(t.id) ? 0 : history.has(t.id) ? 2 : 1].push(t);
  const mix = [];
  while (mix.length < limit) {
    const priority = mix.length % 2 ? [1, 0, 2] : [0, 1, 2];
    const pool = pools[priority.find((k) => pools[k].length)];
    if (!pool) break;
    let index = Math.floor(random() * pool.length);
    for (
      let n = 0;
      n < pool.length && pool[index].artist === mix.at(-1)?.artist;
      n++
    )
      index = (index + 1) % pool.length;
    mix.push(pool.splice(index, 1)[0]);
  }
  return mix;
}
