export const get = (k, d) => {
    try {
      return JSON.parse(localStorage.getItem("afterhours:" + k)) ?? d;
    } catch {
      return d;
    }
  },
  save = (k, v) => localStorage.setItem("afterhours:" + k, JSON.stringify(v));
export function openDB() {
  return new Promise((res, rej) => {
    const req = indexedDB.open("afterhours-library", 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("tracks", { keyPath: "id" });
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}
export function dbGet(db) {
  return new Promise((res, rej) => {
    let r = db.transaction("tracks").objectStore("tracks").getAll();
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
export function dbPut(db, items) {
  return new Promise((res, rej) => {
    let tx = db.transaction("tracks", "readwrite"),
      s = tx.objectStore("tracks");
    for (let item of items) s.put(item);
    tx.oncomplete = res;
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error);
  });
}
