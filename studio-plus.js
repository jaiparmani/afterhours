import { profile, historyOf } from "./profile.mjs";
import { flow } from "./sound.mjs";
import { journal } from "./journal.js";
import { effects } from "./effects.js";
import { stage } from "./stage.js";
import { linkDevices } from "./link.js";
import { get, save } from "./storage.js";

export function studio(api) {
  const { audio, tracks, current, play, toggle, prev, next, toast, esc, fmt } =
    api;
  const $ = (id) => document.getElementById(id),
    log = api.log || journal(audio, toast),
    feat = log.feature;
  const FX = effects(api),
    hub = $("plus"),
    content = $("surface");
  let page = "DNA",
    days = 30,
    date = "",
    timer,
    focus = 0,
    cleanup = () => {},
    scanText = "",
    period = "all";
  const active = () => {
    const a = tracks(),
      real = a.filter((t) => !t.demo);
    return real.length ? real : a;
  };
  const byId = (id) => tracks().find((t) => t.id === id);
  const link = linkDevices(api);
  const pct = (n) => (n == null ? "—" : Math.round(n * 100) + "%");
  const duration = (n) =>
    n >= 3600
      ? (n / 3600).toFixed(1) + " h"
      : n >= 60
        ? Math.round(n / 60) + " min"
        : Math.floor(n) + " s";
  const btn = (id, name) => '<button id="' + id + '">' + name + "</button>";
  const tabs = [
    "DNA",
    "Replay",
    "Map",
    "DJ",
    "Worlds",
    "Studio",
    "Sessions",
    "Connect",
  ];
  $("plusNav").innerHTML = tabs.map((n) => btn("go" + n, n)).join("");
  tabs.forEach((n) => ($("go" + n).onclick = () => open(n)));
  function open(n) {
    cleanup();
    cleanup = () => {};
    page = n;
    $("sidebar")?.classList.remove("open");
    if (!hub.open) hub.showModal();
    tabs.forEach((x) =>
      $("go" + x).setAttribute("aria-pressed", String(n === x)),
    );
    $("go" + n).scrollIntoView({ block: "nearest", inline: "nearest" });
    content.scrollTop = 0;
    content.replaceChildren();
    const actions = {
      DNA: dna,
      Replay: replay,
      Map: () => {
        cleanup = stage(api, content, feat, true);
      },
      DJ: dj,
      Worlds: () => {
        cleanup = stage(api, content, feat, false);
      },
      Studio: () => {
        cleanup = FX.panel(content);
      },
      Sessions: sessions,
      Connect: () => link.panel(content),
    };
    actions[n]();
  }
  $("dna").onclick = () => open("DNA");
  if ($("dnaMobile")) $("dnaMobile").onclick = $("dna").onclick;
  $("plusClose").onclick = () => hub.close();
  hub.onclose = () => {
    cleanup();
    cleanup = () => {};
  };
  $("plusPlay").onclick = toggle;
  $("plusNext").onclick = next;
  $("plusPrev").onclick = prev;
  function status() {
    $("songStatus").textContent = current()?.title || "Select a track";
    $("plusPlay").textContent = audio.paused ? "Play" : "Pause";
  }
  audio.addEventListener("play", status);
  audio.addEventListener("pause", status);
  const ranges = () =>
    '<div class="choices">' +
    [7, 30, 90, 365, 0]
      .map(
        (d) =>
          '<button data-days="' +
          d +
          '" aria-pressed="' +
          (d === days) +
          '">' +
          (d ? d + "d" : "All") +
          "</button>",
      )
      .join("") +
    "</div>";
  function rows(items) {
    return items
      .slice(0, 40)
      .map(
        (e, i) =>
          '<button class="hit" data-song="' +
          esc(e.id) +
          '"><em>' +
          String(i + 1).padStart(2, "0") +
          "</em><span>" +
          esc(e.title) +
          "<small>" +
          esc(e.artist) +
          "</small></span><strong>" +
          esc(e.info ?? duration(e.seconds)) +
          "</strong></button>",
      )
      .join("");
  }
  content.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.days != null) {
      days = +b.dataset.days;
      open(page);
    }
    if (b.dataset.song) {
      const x = byId(b.dataset.song);
      if (x) play([x]);
      else toast("Track no longer in library");
    }
  };
  function metrics(p) {
    const stats = [
      [duration(p.seconds), "Listening"],
      [p.plays, "Starts"],
      [p.songs.length, "Tracks"],
      [p.artists.length, "Artists"],
      [pct(p.replay), "Repeat starts"],
      [p.judged ? pct(p.finished / p.judged) : "—", "80% heard"],
      [pct(p.night), "Night share"],
      [p.dates.length, "Active days"],
    ];
    return (
      '<div class="numbers">' +
      stats
        .map(([v, k]) => "<div><b>" + v + "</b><small>" + k + "</small></div>")
        .join("") +
      "</div>"
    );
  }
  function dna() {
    cleanup();
    const { current: p, previous: q } = historyOf(
      log.events(),
      days,
      Date.now(),
    );
    const heading =
      p.traits.join(" · ") ||
      (p.plays < 5 ? "Learning your sound" : "Mixed listening");
    const diff = q?.seconds
      ? Math.round((p.seconds / q.seconds - 1) * 100)
      : null;
    const peak = p.peak == null ? "" : String(p.peak).padStart(2, "0") + ":00";
    const max = Math.max(1, ...p.hours);
    const selected = tracks().filter((t) => feat(t)?.energy != null);
    content.innerHTML =
      '<div class="spread"><h2>Music DNA</h2>' +
      ranges() +
      '</div><div class="dnaHero"><canvas id="helix" width="1200" height="360"></canvas><div><small>LISTENING PROFILE</small><h3>' +
      heading +
      "</h3><p>" +
      (p.plays
        ? diff != null
          ? (diff > 0 ? "+" : "") +
            diff +
            "% listening time vs previous " +
            days +
            " days"
          : p.plays + " recorded starts"
        : api.log
          ? "Play a song to start. This profile uses your listening journal."
          : "Play a song to start. Your history stays in this browser.") +
      "</p></div></div>" +
      metrics(p) +
      '<div class="columns"><article><h4>When you listen</h4><div class="hourBars">' +
      p.hours
        .map(
          (s, h) =>
            '<i title="' +
            h +
            ":00 · " +
            duration(s) +
            '" style="height:' +
            Math.max(3, (100 * s) / max) +
            '%"></i>',
        )
        .join("") +
      '</div><div class="spread"><small>00</small><small>06</small><small>12</small><small>18</small><small>23</small></div><p>' +
      (peak ? "Peak start hour · " + peak : "Play time by local start hour") +
      "</p></article>" +
      '<article><h4>Sound signature</h4><div class="signature"><b>' +
      (p.bpm || "—") +
      " BPM</b><b>" +
      pct(p.energy) +
      " energy</b><b>" +
      (p.key || "—") +
      " key</b></div><p>" +
      pct(p.seconds ? p.measured / p.seconds : null) +
      " of listening time analyzed · " +
      selected.length +
      " tracks scanned</p>" +
      btn("scan", "Analyze local library") +
      '<small id="scanText">' +
      esc(scanText) +
      "</small></article></div>" +
      '<div class="columns"><article><h4>Most heard</h4>' +
      rows(p.songs.slice(0, 5)) +
      "</article><article><h4>Top artists</h4>" +
      p.artists
        .slice(0, 5)
        .map(
          ([a, v]) =>
            '<div class="artistRank"><span>' +
            esc(a) +
            "</span>" +
            duration(v) +
            "</div>",
        )
        .join("") +
      "</article></div>" +
      '<div class="choices">' +
      btn("poster", "Save Wrapped poster") +
      btn("refreshDNA", "Refresh") +
      btn("wipe", "Clear history") +
      "</div><details><summary>How this works</summary><p>" +
      (api.log
        ? "Available journal events with positive listening time. Older events may be outside the history window."
        : "Up to 3,000 starts with positive playback time.") +
      " Repeats are starts beyond each track’s first in this window. Night is 10 pm to 5 am. Tags start at 5 plays. Night owl means ≥50% night listening, On repeat ≥40% repeats, Wide explorer ≥60% distinct artists per start, Full-track listener ≥80% finishes. Tempo, key and loudness-based energy are estimates from up to two minutes of local audio. No mood or personality diagnosis.</p></details>";
    const refreshed = setInterval(() => {
      if (!hub.open || page !== "DNA" || !$("helix"))
        return clearInterval(refreshed);
      if (!audio.paused) {
        const live = profile(log.events(), days);
        content.querySelector(".numbers").outerHTML = metrics(live);
      }
    }, 5000);
    cleanup = () => clearInterval(refreshed);
    const canvas = $("helix"),
      ctx = canvas.getContext("2d");
    for (let i = 0; i < 90; i++) {
      const a = i * 0.13 + (p.peak || 0) / 12,
        x = 9 + i * 13.4,
        y = 180 + Math.sin(a) * 115,
        r = 4 + Math.cos(a) * 2;
      ctx.strokeStyle =
        "rgba(255,200,185," + (0.12 + 0.5 * (p.hours[i % 24] / max)) + ")";
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, 360 - y);
      ctx.stroke();
      for (const [y0, c] of [
        [y, "#ffa279"],
        [360 - y, "#bcaaff"],
      ]) {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(x, y0, r, 0, 7);
        ctx.fill();
      }
    }
    $("scan").onclick = async () => {
      await log.scan(tracks(), (s) => {
        scanText = s;
        if ($("scanText")) $("scanText").textContent = s;
      });
      if (hub.open && page === "DNA") dna();
    };
    $("refreshDNA").onclick = dna;
    if (!log.clear) $("wipe").hidden = true;
    $("wipe").onclick = () => {
      if (
        confirm(
          "Delete listening measurements from this browser? Your tracks and playlists will stay.",
        )
      ) {
        log.clear();
        dna();
      }
    };
    $("poster").onclick = () => {
      const c = document.createElement("canvas");
      c.width = 1080;
      c.height = 1600;
      const g = c.getContext("2d");
      g.fillStyle = "#151219";
      g.fillRect(0, 0, 1080, 1600);
      g.drawImage(canvas, 0, 280, 1080, 360);
      function line(txt, y, size, color = "#fff") {
        g.font = "bold " + size + "px DM,sans-serif";
        g.fillStyle = color;
        g.fillText(txt, 70, y, 935);
      }
      line(
        "afterhours.  /  " + (days ? days + " days" : "All history"),
        105,
        36,
        "#ffa279",
      );
      line(heading, 230, 80);
      line(duration(p.seconds) + "  ·  " + p.songs.length + " tracks", 770, 70);
      line("MOST HEARD", 920, 32, "#ffa279");
      p.songs
        .slice(0, 5)
        .forEach((t, i) =>
          line(
            i + 1 + "   " + t.title + "  /  " + t.artist,
            1020 + i * 100,
            48,
          ),
        );
      const a = document.createElement("a");
      a.href = c.toDataURL();
      a.download = "afterhours-dna.png";
      a.click();
    };
  }
  function replay() {
    const events = log.events();
    const dates = profile(events, 0)
      .dates.map((x) => x[0])
      .sort()
      .reverse();
    if (!dates.includes(date)) date = dates[0] || "";
    const which = (e) => {
      const d = new Date(e.startedAt);
      return [d.getFullYear(), d.getMonth() + 1, d.getDate()]
        .map((n) => String(n).padStart(2, "0"))
        .join("-");
    };
    const items = events
      .filter((e) => which(e) === date)
      .sort((a, b) => a.startedAt - b.startedAt);
    const replayList = items.map((e) => byId(e.idTrack)).filter(Boolean);
    content.innerHTML =
      '<h2>Time machine</h2><div class="choices"><select aria-label="Listening day" id="day">' +
      dates
        .map(
          (d) =>
            "<option " + (date === d ? "selected" : "") + ">" + d + "</option>",
        )
        .join("") +
      "</select>" +
      btn("rewind", "Replay day") +
      "</div>" +
      metrics(profile(items, 0)) +
      "<article>" +
      (items.length
        ? rows(
            items.map((e) => ({
              ...e,
              id: e.idTrack,
              info: new Date(e.startedAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              }),
            })),
          )
        : "Play a track to start your timeline.") +
      '</article><h4>Memory capsules</h4><div id="notes"></div>';
    $("day").onchange = (e) => {
      date = e.target.value;
      replay();
    };
    $("rewind").onclick = () => play(replayList);
    const t = current();
    if (!t) return;
    const k = "memory:" + t.id,
      note = get(k, {});
    $("notes").innerHTML =
      "<p>" +
      esc(t.title) +
      '</p><textarea id="note" maxlength="1000" placeholder="Place, people, a moment…"></textarea><input type="file" accept="image/*" id="photo"><img hidden id="memoryPic" alt="Saved memory">' +
      btn("saveNote", "Save on device") +
      btn("removeNote", "Remove memory");
    $("note").value = note.text || "";
    if (note.photo) {
      $("memoryPic").src = note.photo;
      $("memoryPic").hidden = false;
    }
    $("photo").onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const img = await createImageBitmap(f),
        c = document.createElement("canvas");
      c.width = 420;
      c.height = Math.min(700, (420 * img.height) / img.width);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      img.close();
      note.photo = c.toDataURL("image/jpeg", 0.78);
      $("memoryPic").src = note.photo;
      $("memoryPic").hidden = false;
    };
    $("saveNote").onclick = () => {
      try {
        save(k, { ...note, text: $("note").value });
        $("saveNote").textContent = "Saved";
      } catch {
        alert("Storage full");
      }
    };
    $("removeNote").onclick = () => {
      save(k, {});
      replay();
    };
  }
  let djList = [],
    djOn = false,
    target = 0,
    xf = 0;
  function dj() {
    content.innerHTML =
      '<h2>Infinite DJ</h2><p>Build a set from local tracks by estimated tempo, energy and key. Mixes keep your manual queue first.</p><div class="choices"><label>Workout BPM <input type="number" id="goal" min="60" max="200" placeholder="Auto" value="' +
      (target || "") +
      '"></label>' +
      btn("tap", "Tap cadence") +
      btn("build", "Scan & build") +
      btn("startDJ", "Play set") +
      '</div><label>Transition <select id="fade"><option value="0">Normal</option><option value="3">3s crossfade</option><option value="6">6s crossfade</option></select></label><p id="djInfo"></p><div id="djSet"></div>';
    $("fade").value = xf;
    $("fade").onchange = (e) => {
      xf = +e.target.value;
      api.setFade?.(xf);
      show();
    };
    function show() {
      djList = flow(active(), feat, target);
      $("djSet").innerHTML = rows(
        djList.map((t) => ({
          ...t,
          info: (feat(t).bpm || "—") + " BPM · " + (feat(t).key || "—"),
        })),
      );
      $("djInfo").textContent =
        djList.length +
        " analyzed tracks · " +
        (xf ? "Fades on supported local tracks" : "Auto order");
    }
    show();
    let taps = [];
    $("tap").onclick = () => {
      const now = Date.now();
      if (now - taps.at(-1) > 1800) taps = [];
      taps.push(now);
      taps = taps.slice(-8);
      if (taps.length > 1) {
        target = Math.min(
          200,
          Math.max(
            60,
            Math.round((60000 * (taps.length - 1)) / (now - taps[0])),
          ),
        );
        $("goal").value = target;
        show();
      }
    };
    $("goal").onchange = (e) => {
      target = +e.target.value;
      show();
    };
    $("build").onclick = async () => {
      await log.scan(active(), (s) => {
        if ($("djInfo")) $("djInfo").textContent = s;
      });
      if ($("djSet")) show();
    };
    $("startDJ").onclick = () => {
      if (!djList.length) {
        $("djInfo").textContent =
          "Scan local songs first, or clear the BPM target.";
        return;
      }
      play(djList, true);
      djOn = true;
    };
  }
  function sessions() {
    content.innerHTML =
      '<h2>Sessions</h2><div class="choices">' +
      btn("work", "Deep work · 25 min") +
      btn("read", "Sunday ritual · 45 min") +
      btn("cancelFocus", "End timer") +
      '</div><h3 id="clock"></h3><p>Low-energy tracks first. Playback pauses when the timer ends.</p><div class="drive">' +
      btn("backBig", "Previous") +
      btn("big", "Play / pause") +
      btn("forwardBig", "Next") +
      "</div><h4>Voice controls</h4><p>Use while stationary. Browser speech recognition may send voice to your provider.</p>" +
      btn("speak", "Listen once") +
      '<p id="speech"></p>';
    function clock() {
      if ($("clock"))
        $("clock").textContent = focus
          ? fmt(Math.max(0, Math.ceil((focus - Date.now()) / 1000)))
          : "Drive mode";
    }
    function start(min) {
      focus = Date.now() + min * 60000;
      clearTimeout(timer);
      timer = setTimeout(() => {
        audio.pause();
        focus = 0;
        clock();
      }, min * 60000);
      play(
        [...active()].sort(
          (a, b) => (feat(a)?.energy ?? 1) - (feat(b)?.energy ?? 1),
        ),
      );
      clock();
    }
    $("work").onclick = () => start(25);
    $("read").onclick = () => start(45);
    $("cancelFocus").onclick = () => {
      focus = 0;
      clearTimeout(timer);
      clock();
    };
    $("backBig").onclick = prev;
    $("big").onclick = toggle;
    $("forwardBig").onclick = next;
    let voice;
    $("speak").onclick = () => {
      const Voice = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Voice) {
        $("speech").textContent = "Speech recognition unavailable";
        return;
      }
      voice = new Voice();
      voice.onresult = (e) => {
        const s = e.results[0][0].transcript.toLowerCase();
        $("speech").textContent = s;
        if (/next/.test(s)) next();
        else if (/previous/.test(s)) prev();
        else if (/pause|stop/.test(s)) audio.pause();
        else if (/play/.test(s) && audio.paused) toggle();
      };
      voice.onerror = (e) => {
        $("speech").textContent = e.error;
      };
      voice.start();
    };
    clock();
    const id = setInterval(clock, 1000);
    cleanup = () => {
      clearInterval(id);
      voice?.abort();
    };
  }
  // Keep the outgoing deck independent so the main element retains all normal event handlers.
  let tail = null,
    fadeFrame;
  function cancel() {
    if (!tail) return;
    cancelAnimationFrame(fadeFrame);
    tail.pause();
    tail.removeAttribute("src");
    tail = null;
    audio.volume = api.volume();
  }
  audio.addEventListener("pause", cancel);
  audio.addEventListener("timeupdate", () => {
    const t = current(),
      left = audio.duration - audio.currentTime;
    if (
      api.setFade ||
      !xf ||
      tail ||
      !djOn ||
      !api.canFade() ||
      audio.paused ||
      audio.seeking ||
      !Number.isFinite(left) ||
      left > xf + Math.min(2, feat(t)?.tail || 0) ||
      left < 0.2 ||
      audio.duration < xf * 2 ||
      !(t?.demo || t?.blob) ||
      (!api.peek()?.demo && !api.peek()?.blob)
    )
      return;
    const deck = new Audio(audio.src);
    deck.currentTime = audio.currentTime;
    deck.playbackRate = audio.playbackRate;
    deck.volume = 0;
    deck.muted = audio.muted;
    tail = deck;
    deck
      .play()
      .then(() => {
        if (deck !== tail) return;
        if (audio.paused || current() !== t) return cancel();
        next();
        const begin = performance.now(),
          incoming = current();
        function ramp() {
          if (!tail) return;
          if (current() !== incoming) return cancel();
          const f = Math.min(1, (performance.now() - begin) / (1000 * left));
          deck.volume = (1 - f) * api.volume();
          deck.muted = audio.muted;
          audio.volume = f * api.volume();
          if (f === 1) return cancel();
          fadeFrame = requestAnimationFrame(ramp);
        }
        ramp();
      })
      .catch(cancel);
  });
  return {
    open,
    change(t) {
      log.change(t);
      FX.change(t);
      status();
      if (t) log.scan([t]);
      if (!djList.includes(t)) djOn = false;
    },
    status,
    log,
  };
}
