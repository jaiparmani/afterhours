import { studio } from "./studio-plus.js";
import { createRoom } from "./room.js";
import { get, save, openDB, dbGet, dbPut } from "./storage.js";
import { playOrder, makeMix } from "./order.mjs";
function resetUpcoming() {
  upcoming = playOrder(order, current?.id, settings.shuffle);
}

const $ = (id) => document.getElementById(id),
  audio = $("audio"),
  esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    ),
  fmt = (s) =>
    Number.isFinite(s)
      ? Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0")
      : "—";
const demoTitles = [
  "Golden Hour",
  "Night Transit",
  "Slow Orbit",
  "Still Water",
  "Violet Signal",
];
const demo = demoTitles.map((title, i) => ({
  id: "demo-" + i,
  title,
  artist: "Afterhours Originals",
  album: "Sound Studies · Demo",
  quality: "WAV",
  duration: 24,
  art: i,
  demo: true,
  src: "demo-" + i + ".wav",
  lyrics:
    "[00:00.00]Original instrumental demo\n[00:06.00]No sung lyrics\n[00:12.00]Sample synchronized text\n[00:18.00]Import an LRC to see your own lyrics",
}));
let tracks = [],
  favorites = new Set(get("favorites", [])),
  playlists = get("playlists", []),
  recent = get("recent", []),
  queue = get("queue", []),
  settings = get("settings", {
    volume: 0.8,
    autoNext: true,
    shuffle: false,
    repeat: false,
    hideDemo: false,
  }),
  current = null,
  view = "home",
  tab = "lyrics",
  chosen = null,
  lyricLines = [],
  activeLine = -1,
  remote = get("remote", []),
  local = [],
  db,
  toastTimer;
function toast(s) {
  $("toast").textContent = s;
  $("toast").style.display = "block";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("toast").style.display = "none"), 3500);
}
function persist() {
  save("favorites", [...favorites]);
  save("playlists", playlists);
  save("recent", recent);
  save("queue", queue);
  save("settings", settings);
}
// Share the streaming app's accent-insensitive word matching and stable ranking.
const foldText = value => String(value ?? "").normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "").toLowerCase();
const searchKeys = new WeakMap();
function searchTracks(all, query) {
  const text = foldText(query).trim();
  if (!text) return all;
  const words = text.split(/\s+/);
  const ranked = Array.from({length: 6}, () => []);
  for (const t of all) {
    let key = searchKeys.get(t);
    if (!key || key.t !== t.title || key.a !== t.artist || key.b !== t.album) {
      const title = foldText(t.title), artist = foldText(t.artist);
      key = {t:t.title, a:t.artist, b:t.album, title, artist,
        all: title + " " + artist + " " + foldText(t.album)};
      searchKeys.set(t, key);
    }
    if (!words.every(word => key.all.includes(word))) continue;
    const rank = key.title === text ? 0 : key.title.startsWith(text) ? 1 :
      key.artist.startsWith(text) ? 2 : key.title.includes(text) ? 3 :
      key.artist.includes(text) ? 4 : 5;
    ranked[rank].push(t);
  }
  return ranked.flat();
}
const trackIndex = new Map();
function trackBy(id) {
  return trackIndex.get(id);
}
function list() {
  const q = $("search").value.trim();
  if (q) return searchTracks(tracks, q);
  return view === "favorites"
      ? tracks.filter((t) => favorites.has(t.id))
      : view === "recent"
        ? recent.map(trackBy).filter(Boolean)
        : view.startsWith("pl:")
          ? (playlists.find((p) => p.id === view.slice(3))?.ids ?? [])
              .map(trackBy)
              .filter(Boolean)
          : tracks;
}
function parseLRC(s) {
  return (s || "")
    .split(/\r?\n/)
    .flatMap((l) => {
      let tags = [...l.matchAll(/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g)],
        txt = l.replace(/\[[^\]]*\]/g, "").trim();
      return tags
        .map((m) => ({
          time: +m[1] * 60 + +m[2] + +(m[3] ? "0." + m[3] : 0),
          text: txt,
        }))
        .filter((x) => x.text);
    })
    .sort((a, b) => a.time - b.time);
}
async function loadLyrics(t) {
  activeLine = -1;
  lyricLines = [];
  $("lyricPanel").textContent = "Loading lyrics…";
  let s = t.lyrics || "";
  if (t.lrc) {
    try {
      let r = await fetch(t.lrc);
      if (!r.ok) throw Error();
      s = await r.text();
    } catch {
      s = "";
    }
  }
  if (current?.id !== t.id) return;
  lyricLines = parseLRC(s);
  $("lyricPanel").innerHTML = lyricLines.length
    ? lyricLines
        .map(
          (l, i) =>
            '<button class="line" data-line="' +
            i +
            '">' +
            esc(l.text) +
            "</button>",
        )
        .join("")
    : '<div class="empty">No synchronized lyrics yet. Import a matching .lrc file to follow along.</div>';
  updateTime();
}
let objectURL = null;
function updateTime() {
  $("elapsed").textContent = fmt(audio.currentTime);
  $("total").textContent = fmt(audio.duration);
  $("seek").value = audio.duration
    ? (audio.currentTime / audio.duration) * 1000
    : 0;
  let i = lyricLines.findLastIndex((l) => l.time <= audio.currentTime);
  if (i !== activeLine) {
    activeLine = i;
    room.refresh();
    document
      .querySelectorAll(".line")
      .forEach((b, j) => b.classList.toggle("current", j === i));
    if (i >= 0)
      $("lyricPanel")
        .querySelector('[data-line="' + i + '"]')
        ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
}
function switchTab(t) {
  tab = t;
  $("lyricTab").classList.toggle("active", t === "lyrics");
  $("queueTab").classList.toggle("active", t === "queue");
  $("lyricPanel").classList.toggle("hide", t !== "lyrics");
  $("queuePanel").classList.toggle("hide", t !== "queue");
}
const icon = (name) =>
  '<svg aria-hidden="true"><use href="assets/icons.svg#' + name + '"/></svg>';
document
  .querySelectorAll("[data-icon]")
  .forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
const state = (id, on) => $(id).setAttribute("aria-pressed", String(on));
const cover = (t) => "cover" + (Number(t?.art) % 5 || 0);
const artwork = (t) =>
  t?.cover
    ? '<img loading="lazy" referrerpolicy="no-referrer" alt="" src="' +
      esc(t.cover) +
      '">'
    : "";
document.addEventListener(
  "error",
  (e) => {
    if (e.target.matches?.(".art img, .hero img")) e.target.remove();
  },
  true,
);
const art = (t) =>
  '<span class="art ' + cover(t) + '">' + artwork(t) + "</span>";
const label = (t) =>
  '<span class="meta"><b>' +
  esc(t.title) +
  "</b><small>" +
  esc(t.artist) +
  "</small></span>";
const room = createRoom({
  audio,
  art,
  fmt,
  toast,
  toggle,
  lyrics: () => ({ lines: lyricLines, index: activeLine }),
});
let spot = 0,
  order = [],
  upcoming = [],
  past = [];
const plus = studio({
  audio,
  tracks: () => tracks,
  current: () => current,
  lines: () => ({ lines: lyricLines, index: activeLine }),
  prev: previous,
  next,
  toggle,
  toast,
  esc,
  fmt,
  volume: () => settings.volume,
  canFade: () =>
    settings.autoNext &&
    !settings.repeat &&
    $("timer").value === "off" &&
    !$("region").textContent,
  peek: () => trackBy(queue[0] ?? upcoming[0]),
  likes: () => tracks.filter((t) => favorites.has(t.id)),
  enqueue(t) {
    queue.push(t.id);
    persist();
    renderQueue();
  },
  saveList(name, items) {
    playlists.push({
      id: crypto.randomUUID(),
      name,
      ids: items.map((t) => t.id),
    });
    persist();
    render();
  },
  play(items, dj = false, { priority = false } = {}) {
    if (!items.length) return;
    if (priority) {
      queue.unshift(...items.slice(1).map((t) => t.id));
      persist();
      renderQueue();
      if (current !== items[0]) playTrack(items[0]);
      else if (audio.paused) start();
      return;
    }
    order = items.map((t) => t.id);
    if (current !== items[0]) playTrack(items[0]);
    else if (audio.paused) start();
    resetUpcoming();
    if (dj) upcoming = [...order.slice(1), order[0]];
    renderQueue();
  },
});
function rebuild() {
  tracks = [...local, ...remote, ...(settings.hideDemo ? [] : demo)];
  trackIndex.clear();
  for (const t of tracks) if (!trackIndex.has(t.id)) trackIndex.set(t.id, t);
  spot = 0;
  if (!current || !trackBy(current.id)) {
    order = tracks.map((t) => t.id);
    let t = trackBy(get("last", "")) || tracks[0];
    if (t) return playTrack(t, false);
  } else {
    current = trackBy(current.id);
    loadLyrics(current);
    order = order.filter(trackBy);
    if (!order.length) order = tracks.map((t) => t.id);
  }
  resetUpcoming();
  render();
}
function picks() {
  if (tracks.length <= 5) return tracks;
  const start = Math.floor(Date.now() / 86400000) % tracks.length;
  return Array.from(
    { length: 5 },
    (_, i) => tracks[(start + i) % tracks.length],
  );
}
function spotlight() {
  const t = picks()[spot];
  if (!t) return;
  $("hero").className = "hero " + cover(t);
  const hero = $("hero");
  if (hero.querySelector("img")?.src !== t.cover) {
    hero.querySelector("img")?.remove();
    hero.insertAdjacentHTML("afterbegin", artwork(t));
  }
  $("feature").textContent = t.title;
  $("byline").textContent = t.artist + "   ·   " + t.album;
  $("dots").innerHTML = picks()
    .map(
      (x, i) =>
        '<button data-spot="' +
        i +
        '" aria-label="Feature ' +
        esc(x.title) +
        '" aria-current="' +
        (spot === i) +
        '"></button>',
    )
    .join("");
  state("like", favorites.has(t.id));
  const playing = t === current && !audio.paused;
  $("playAll").innerHTML =
    icon(playing ? "pause" : "play") + (playing ? "Pause" : "Play now");
}
function sorted() {
  let a = list(),
    k = $("sort").value;
  return k ? [...a].sort((x, y) => x[k].localeCompare(y[k])) : a;
}
// Yield after each screenful so typing and transport controls stay responsive.
let rowsJob = 0, searchFrame = 0;
function paintRows(items, row) {
  const job = ++rowsJob, el = $("rows");
  // Keep the visible position stable when favoriting a row far down the list.
  const first = $("main").scrollTop ? Math.max(40, el.childElementCount) : 40;
  let at = 0;
  function draw() {
    if (job !== rowsJob) return;
    const chunk = items.slice(at, at ? at + 40 : first);
    const html = chunk.map((t, i) => row(t, at + i)).join("");
    if (!at) el.innerHTML = html;
    else el.insertAdjacentHTML("beforeend", html);
    at += chunk.length;
    if (at < items.length) requestAnimationFrame(draw);
  }
  draw();
}
function render(searchOnly = false) {
  cancelAnimationFrame(searchFrame);
  let a = sorted(),
    q = $("search").value.trim();
  $("home").hidden = view !== "home" || !!q || !tracks.length;
  $("listTitle").textContent = q
    ? "Search results"
    : {
        home: "Your collection",
        all: "All tracks",
        favorites: "Favorites",
        recent: "Recently played",
      }[view] ||
      playlists.find((p) => p.id === view.slice(3))?.name ||
      "Playlist";
  $("count").textContent = a.length + (a.length === 1 ? " track" : " tracks");
  $("empty").classList.toggle("hide", a.length > 0);
  paintRows(a,
      (t, i) =>
        '<div class="row' + (current?.id === t.id && !audio.paused ? " playing" : "") + '" data-id="' +
        esc(t.id) +
        '"><button class="song" title="Play ' +
        esc(t.title) +
        '"><span class="index">' +
        (i + 1) +
        "</span>" +
        art(t) +
        label(t) +
        '</button><span class="album">' +
        esc(t.album) +
        '</span><span class="quality">' +
        esc(t.quality) +
        '</span><button data-action="fav" aria-pressed="' +
        favorites.has(t.id) +
        '" aria-label="Favorite ' +
        esc(t.title) +
        '">' +
        icon("heart") +
        "</button><time>" +
        fmt(t.duration) +
        '</time><button data-action="more" aria-label="Options for ' +
        esc(t.title) +
        '">' +
        icon("ellipsis") +
        "</button></div>",
  );
  if (searchOnly === true) {
    document.querySelectorAll("[data-view]").forEach((b) =>
      b.classList.toggle("active", !q && b.dataset.view === view));
    return;
  }
  $("cards").innerHTML = picks()
    .map(
      (t) =>
        '<button class="tile" data-id="' +
        esc(t.id) +
        '">' +
        art(t) +
        label(t) +
        "</button>",
    )
    .join("");
  $("playlistNav").innerHTML =
    playlists
      .map(
        (p) =>
          '<button data-view="pl:' +
          esc(p.id) +
          '">' +
          icon("list-music") +
          "<span>" +
          esc(p.name) +
          "</span></button>",
      )
      .join("") ||
    '<button id="first">' + icon("plus") + "New playlist</button>";
  document
    .querySelectorAll("[data-view]")
    .forEach((b) =>
      b.classList.toggle("active", !q && b.dataset.view === view),
    );
  renderNow();
  renderQueue();
}
function renderNow() {
  plus.status();
  room.setTrack(current);
  for (let id of ["nowArt", "miniArt"])
    $(id).innerHTML = current ? art(current) : icon("disc-3");
  $("nowTitle").textContent = $("miniTitle").textContent =
    current?.title ?? "Select a track";
  $("nowArtist").textContent = $("miniArtist").textContent =
    current?.artist ?? "Add music to begin";
  state("miniFav", favorites.has(current?.id));
  state("shuffle", settings.shuffle);
  state("repeat", settings.repeat);
  $("play").title = audio.paused ? "Play" : "Pause";
  $("play").innerHTML = icon(audio.paused ? "play" : "pause");
  $("mute").innerHTML = icon(
    audio.muted || !audio.volume ? "volume-x" : "volume-2",
  );
  $("mute").title = audio.muted ? "Unmute" : "Mute";
  document
    .querySelectorAll("[data-id]")
    .forEach((b) =>
      b.classList.toggle(
        "playing",
        b.dataset.id === current?.id && !audio.paused,
      ),
    );
  spotlight();
}
function start() {
  audio.play().catch((e) => {
    if (e.name !== "AbortError")
      toast("Unable to play this file. Check its format or connection.");
  });
}
function playTrack(t, play = true) {
  if (!t) return;
  if (play && current && current !== t)
    past = [current.id, ...past].slice(0, 100);
  current = t;
  plus.change(t);
  if ("mediaSession" in navigator && window.MediaMetadata)
    navigator.mediaSession.metadata = new MediaMetadata({
      title: t.title,
      artist: t.artist,
      album: t.album,
    });

  if (objectURL) {
    URL.revokeObjectURL(objectURL);
    objectURL = null;
  }
  audio.src = t.blob ? (objectURL = URL.createObjectURL(t.blob)) : t.src;
  audio.load();
  save("last", t.id);
  loadLyrics(t);
  if (!play) {
    resetUpcoming();
    render();
  } else {
    start();
    renderNow();
    renderQueue();
  }
}
function select(t) {
  if (!t) return;
  order = sorted().map((x) => x.id);
  if (!order.includes(t.id)) order = tracks.map((x) => x.id);
  if (current === t) toggle();
  else playTrack(t);
  resetUpcoming();
  renderQueue();
}
function toggle() {
  if (!current) {
    if (tracks.length) select(sorted()[0] || tracks[0]);
    else $("importDialog").showModal();
  } else if (audio.paused) start();
  else audio.pause();
}
function next() {
  queue = queue.filter(trackBy);
  if (!queue.length && !upcoming.length) resetUpcoming();
  let id = queue.shift() ?? upcoming.shift();
  persist();
  playTrack(trackBy(id));
}
function previous() {
  if (audio.currentTime > 3) {
    audio.currentTime = 0;
    return;
  }
  const t =
    past.splice(0, 1).map(trackBy)[0] ||
    trackBy(
      order[(order.indexOf(current?.id) + order.length - 1) % order.length],
    );
  if (t) {
    const history = past;
    playTrack(t);
    past = history;
    resetUpcoming();
    renderQueue();
  }
}
function renderQueue() {
  const row = (id, i, manual) => {
    let t = trackBy(id);
    return t
      ? '<div class="queue"><button data-jump="' +
          i +
          '" data-manual="' +
          manual +
          '">' +
          art(t) +
          label(t) +
          "</button>" +
          (manual
            ? (i
                ? '<button title="Move up" data-move="' +
                  i +
                  '">' +
                  icon("arrow-up") +
                  "</button>"
                : "") +
              '<button title="Remove" data-remove="' +
              i +
              '">' +
              icon("x") +
              "</button>"
            : "") +
          "</div>"
      : "";
  };
  $("queuePanel").innerHTML =
    queue.map((id, i) => row(id, i, true)).join("") +
    "<h3>" +
    (settings.repeat
      ? "Repeat one enabled"
      : settings.shuffle
        ? "Shuffle"
        : "From your selection") +
    "</h3>" +
    upcoming.map((id, i) => row(id, i, false)).join("");
}
function navigate(v) {
  view = v;
  $("search").value = "";
  $("sort").value = "";
  $("sidebar").classList.remove("open");
  $("main").scrollTop = 0;
  render();
}
$("sidebar").onclick = (e) => {
  let b = e.target.closest("[data-view]");
  if (b) navigate(b.dataset.view);
  if (e.target.closest("#first")) $("newPlaylist").click();
};
$("menu").onclick = () => $("sidebar").classList.add("open");
$("closeNav").onclick = () => $("sidebar").classList.remove("open");
$("seeAll").onclick = () => navigate("all");
$("sort").onchange = render;
$("search").oninput = () => {
  $("main").scrollTop = 0;
  cancelAnimationFrame(searchFrame);
  searchFrame = requestAnimationFrame(() => render(true));
};
$("cards").onclick = (e) =>
  select(trackBy(e.target.closest("[data-id]")?.dataset.id));
$("playAll").onclick = () => select(picks()[spot]);
$("like").onclick = () => fav(picks()[spot]);
$("forward").onclick = () => {
  spot = (spot + 1) % picks().length;
  spotlight();
};
$("back").onclick = () => {
  spot = (spot + picks().length - 1) % picks().length;
  spotlight();
};
$("dots").onclick = (e) => {
  if (e.target.dataset.spot) {
    spot = +e.target.dataset.spot;
    spotlight();
  }
};
$("play").onclick = toggle;
$("next").onclick = next;
$("prev").onclick = previous;
$("shuffle").onclick = () => {
  settings.shuffle = !settings.shuffle;
  resetUpcoming();
  persist();
  renderNow();
  renderQueue();
};
$("repeat").onclick = () => {
  settings.repeat = !settings.repeat;
  persist();
  renderNow();
  renderQueue();
};
$("miniFav").onclick = () => fav(current);
$("seek").oninput = () => {
  if (Number.isFinite(audio.duration))
    audio.currentTime = (+$("seek").value / 1000) * audio.duration;
};
$("volume").oninput = () => {
  settings.volume = +$("volume").value;
  audio.muted = false;
  plus.applyVolume();
  persist();
};
$("mute").onclick = () => {
  audio.muted = !audio.muted;
};
audio.onvolumechange = renderNow;
audio.onplaying = () => {
  if (!current) return;
  recent = [current.id, ...recent.filter((x) => x !== current.id)].slice(
    0,
    100,
  );
  persist();
  if (view === "recent") render();
};
audio.onplay = audio.onpause = renderNow;
audio.ontimeupdate = audio.ondurationchange = () => {
  updateTime();
  $("seek").style.setProperty("--progress", $("seek").value / 10 + "%");
};
audio.onended = () => {
  if (room.ended()) return;
  if (settings.repeat) {
    audio.currentTime = 0;
    start();
  } else if (settings.autoNext) next();
};
$("lyricPanel").onclick = (e) => {
  let b = e.target.closest("[data-line]");
  if (b) audio.currentTime = lyricLines[+b.dataset.line].time;
};
$("queuePanel").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const { jump, manual, move, remove } = b.dataset;
  if (remove != null) queue.splice(+remove, 1);
  if (move != null) queue.splice(move - 1, 0, ...queue.splice(+move, 1));
  if (jump != null) {
    const id =
      manual === "true"
        ? queue.splice(+jump, 1)[0]
        : upcoming.splice(0, +jump + 1).pop();
    playTrack(trackBy(id));
  }
  persist();
  renderQueue();
};
function panel(t) {
  room.close();
  $("right").hidden = false;
  switchTab(t);
}
$("lyricTab").onclick = $("lyrics").onclick = () => panel("lyrics");
$("queueTab").onclick =
  $("up").onclick =
  $("detail").onclick =
    () => panel("queue");
$("closeRight").onclick = () => ($("right").hidden = true);
document.addEventListener("keydown", (e) => {
  if (
    document.querySelector("dialog[open]") ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey
  )
    return;
  if (e.key === "Escape") {
    room.close();
    $("right").hidden = true;
    $("closeNav").click();
  }
  if (e.target.matches("input,select")) return;
  if (e.key.toLowerCase() === "r" && !e.repeat) {
    $("room").hidden ? room.open() : room.close();
  }
  if (e.key === "/") {
    room.close();
    e.preventDefault();
    $("search").focus();
  }
  if (e.code === "Space" && !e.target.closest("button")) {
    e.preventDefault();
    toggle();
  }
});
function fav(t) {
  if (!t) return;
  favorites.has(t.id) ? favorites.delete(t.id) : favorites.add(t.id);
  persist();
  render();
}
$("rows").onclick = (e) => {
  let row = e.target.closest("[data-id]");
  if (!row) return;
  let t = trackBy(row.dataset.id),
    action = e.target.closest("button")?.dataset.action;
  if (action === "fav") fav(t);
  else if (action === "more") {
    chosen = t;
    $("trackDialogTitle").textContent = t.title;
    $("trackActions").innerHTML =
      playlists
        .map(
          (p) =>
            '<button class="nav" data-add="' +
            esc(p.id) +
            '">＋ ' +
            esc(p.name) +
            "</button>",
        )
        .join("") || "<p>Create a playlist first.</p>";
    $("trackDialog").showModal();
  } else select(t);
};
document
  .querySelectorAll("dialog .close")
  .forEach((b) => (b.onclick = () => b.closest("dialog").close()));
$("importBtn").onclick = () => $("importDialog").showModal();
$("settingsBtn").onclick = $("profile").onclick = () =>
  $("settings").showModal();
$("newPlaylist").onclick = () => $("playlistDialog").showModal();
$("createPlaylist").onclick = () => {
  let name = $("playlistName").value.trim();
  if (!name) return;
  let p = { id: crypto.randomUUID(), name, ids: [] };
  playlists.push(p);
  view = "pl:" + p.id;
  persist();
  $("playlistDialog").close();
  $("playlistName").value = "";
  navigate(view);
};
$("trackActions").onclick = (e) => {
  let b = e.target.closest("[data-add]");
  if (!b) return;
  let p = playlists.find((p) => p.id === b.dataset.add);
  if (!p.ids.includes(chosen.id)) p.ids.push(chosen.id);
  persist();
  $("trackDialog").close();
  render();
  toast("Added to " + p.name);
};
$("queueAdd").onclick = () => {
  queue.push(chosen.id);
  persist();
  $("trackDialog").close();
  renderQueue();
  toast("Added to queue");
};
$("autoNext").onchange = () => {
  settings.autoNext = $("autoNext").checked;
  persist();
};
$("clearDemo").onclick = () => {
  settings.hideDemo = !settings.hideDemo;
  if (current?.demo && settings.hideDemo) {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    current = null;
    plus.change(null);
    lyricLines = [];
    $("lyricPanel").textContent = "Select a track";
  }
  persist();
  rebuild();
  $("clearDemo").textContent = settings.hideDemo
    ? "Show demo tracks"
    : "Hide demo tracks";
};
function fileBase(n) {
  return n.replace(/\.[^.]+$/, "").toLowerCase();
}
$("localImport").onclick = async () => {
  const files = [...$("files").files];
  if (!files.length) return toast("Choose audio or LRC files first");
  $("importStatus").textContent = "Importing…";
  try {
    if (!db) throw Error("Browser storage unavailable");
    let lrc = new Map();
    for (let f of files.filter((f) => /\.lrc$/i.test(f.name)))
      lrc.set(fileBase(f.name), await f.text());
    let items = local.map((t) =>
      lrc.has(t.base) ? { ...t, lyrics: lrc.get(t.base) } : t,
    );
    for (let f of files.filter((f) => !/\.lrc$/i.test(f.name))) {
      const base = fileBase(f.name),
        ext = f.name.split(".").pop().toUpperCase(),
        clean = f.name.replace(/\.[^.]+$/, ""),
        parts = clean.split(" - "),
        id = "local-" + f.name + "-" + f.size;
      let t = {
        id,
        title: parts.length > 1 ? parts.slice(1).join(" - ") : clean,
        artist: parts.length > 1 ? parts[0] : "Unknown artist",
        album: "Local library",
        quality: ext,
        base,
        blob: f,
        lyrics: lrc.get(base) || "",
        art: items.length % 5,
      };
      let i = items.findIndex((x) => x.id === id);
      if (i >= 0) items[i] = t;
      else items.push(t);
    }
    await dbPut(db, items);
    local = items;
    rebuild();
    $("importStatus").textContent = "Saved " + local.length + " local tracks.";
    toast("Library updated");
  } catch (e) {
    $("importStatus").textContent = "Import failed: " + e.message;
  }
};
$("serverImport").onclick = async () => {
  let url = $("manifest").value.trim();
  $("importStatus").textContent = "Connecting…";
  try {
    let base = new URL(url);
    if (
      base.protocol !== "https:" &&
      !["localhost", "127.0.0.1"].includes(base.hostname)
    )
      throw Error("Use a secure HTTPS URL");
    let r = await fetch(base);
    if (!r.ok) throw Error("Server returned " + r.status);
    let data = await r.json(),
      a = Array.isArray(data) ? data : data.tracks;
    if (!Array.isArray(a)) throw Error("Expected a tracks array");
    const safe = (s) => {
      if (typeof s !== "string" || !s) throw Error("Missing audio URL");
      let u = new URL(s, base);
      if (
        u.protocol !== "https:" &&
        !(
          u.protocol === "http:" &&
          ["localhost", "127.0.0.1"].includes(u.hostname)
        )
      )
        throw Error("Insecure media URL");
      return u.href;
    };
    remote = a.map((t, i) => ({
      id: "server-" + String(t.id ?? i),
      title: String(t.title ?? "Untitled"),
      artist: String(t.artist ?? "Unknown artist"),
      album: String(t.album ?? "Private server"),
      quality: String(t.quality ?? "SOURCE").slice(0, 20),
      src: safe(t.src),
      cover: t.cover ? safe(t.cover) : undefined,
      lyrics: typeof t.lyrics === "string" ? t.lyrics : "",
      lrc: t.lrc ? safe(t.lrc) : null,
      duration: Number(t.duration) || undefined,
      art: i % 5,
    }));
    save("remote", remote);
    save("manifest", base.href);
    rebuild();
    $("importStatus").textContent = "Connected " + remote.length + " tracks.";
    toast("Private library connected");
  } catch (e) {
    $("importStatus").textContent =
      "Could not connect: " + e.message + ". Check HTTPS, access and CORS.";
  }
};
(async () => {
  audio.volume = settings.volume;
  $("volume").value = settings.volume;
  $("autoNext").checked = settings.autoNext;
  $("clearDemo").textContent = settings.hideDemo
    ? "Show demo tracks"
    : "Hide demo tracks";
  $("manifest").value = get("manifest", "");
  try {
    db = await openDB();
    local = await dbGet(db);
  } catch {
    toast("Local storage unavailable; server and demo playback still work.");
  }
  rebuild();
})();
if ("mediaSession" in navigator) {
  for (const [name, action] of Object.entries({
    play: start,
    pause: () => audio.pause(),
    nexttrack: () => window.AfterhoursDevices?.remote("nexttrack") || next(),
    previoustrack: () => window.AfterhoursDevices?.remote("previoustrack") || previous(),
    seekto: ({ seekTime }) => {
      if (Number.isFinite(seekTime)) audio.currentTime = seekTime;
    },
  })) {
    try {
      navigator.mediaSession.setActionHandler(name, d => window.AfterhoursPodcasts?.remote(name, d) || action(d));
    } catch {
      /* Action unsupported by this browser */
    }
  }
}

let mix = [];
function remix() {
  mix = makeMix(tracks, favorites, recent);
  $("mixInfo").textContent =
    mix.length +
    " tracks · Favorites and songs outside your recent history first. " +
    (queue.length ? "Your queued tracks still take priority." : "");
  $("mixList").innerHTML = mix
    .map((t) => '<div class="mixItem">' + art(t) + label(t) + "</div>")
    .join("");
  $("mixList").scrollTop = 0;
}
$("makeMix").onclick = () => {
  $("sidebar").classList.remove("open");
  if (!tracks.length) return $("importDialog").showModal();
  remix();
  $("mixDialog").showModal();
};
$("remix").onclick = remix;
$("saveMix").onclick = () => {
  const p = {
    id: crypto.randomUUID(),
    name:
      "Night mix · " +
      new Date().toLocaleDateString() +
      " #" +
      (playlists.length + 1),
    ids: mix.map((t) => t.id),
  };
  playlists.push(p);
  persist();
  $("mixDialog").close();
  navigate("pl:" + p.id);
};
$("playMix").onclick = () => {
  $("mixDialog").close();
  order = mix.map((t) => t.id);
  if (current !== mix[0]) playTrack(mix[0]);
  else if (audio.paused) start();
  resetUpcoming();
  renderQueue();
  panel("queue");
};

if ("serviceWorker" in navigator)
  navigator.serviceWorker
    .register("./offline.js")
    .catch(() => toast("Offline mode unavailable"));

  window.mountQuickPlay?.({
    audio, toast, current:()=>current, lookup:trackBy,
    recent:()=>recent.map(trackBy).filter(Boolean),
    likes:()=>tracks.filter(t=>favorites.has(t.id)),
    tracks:()=>tracks, valid:t=>!!t && !!(t.blob||t.src),
    start(t){ playTrack(t); resetUpcoming(); renderQueue(); },
    ids:()=>queue,
    commit(ids){
      queue=ids.slice();
      persist();
      renderQueue();
    },
    save(name,items){
      playlists.push({id:crypto.randomUUID(), name, ids:items.map(t=>t.id)});
      persist();
      render();
    }
  });
