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
