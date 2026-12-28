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
    "Features",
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
      Features: guide,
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
  $("showFeatures").onclick = () => open("Features");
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
  const guides = [
    ["Music DNA", [
      ["◎", "Music DNA", "Your profile combines listening records with sound measurements. Fixed rules assign the labels. No AI prompt or mood prediction is involved.", "DNA", "This browser keeps up to 3,000 starts with positive playback time. Pauses, seeks and muted playback add no listening time. Your other Afterhours site keeps its own history."],
      ["◷", "Listening time and top songs", "Tracks and artists rank by total listening time. Ten seconds before a skip adds ten seconds. A full four-minute listen adds four minutes.", "DNA", "Choose 7, 30, 90 or 365 days to compare with the preceding period of equal length. A jump from 2 hours to 3 hours is +50%. All uses every available event. Missing older history can distort comparisons."],
      ["↻", "Repeat starts · On repeat", "Count the starts beyond the first for each track in the selected period. Divide by all starts.", "DNA", "10 starts across 6 different tracks give 4 repeat starts, or 40%. That earns On repeat. The repeat button itself has no effect on the calculation. All listening labels need at least 5 starts."],
      ["☾", "Night share · Night owl", "Night runs from 10 pm up to 5 am local time. Night owl appears when at least half of listening time falls in that group, after 5 starts.", "DNA", "Each play contributes all its seconds to the hour when it started. A song started at 9.59 pm counts toward the 9 pm bar even if it ends after 10. The tallest bar is your peak start hour."],
      ["✓", "80% heard · Full-track listener", "A play qualifies if you heard at least 80% of the track and the journal did not flag an early skip. Plays without a known duration are excluded.", "DNA", "A five-minute track qualifies at four minutes. Full-track listener needs 5 or more plays with known durations and at least 80% qualifying plays. Four qualifying plays out of five meet both thresholds."],
      ["✦", "Wide explorer", "The player divides the number of distinct artist names by total starts. A ratio of 60% or more earns this label after 5 starts.", "DNA", "Six different artists in ten starts meet the threshold. Missing artist names still add starts. You can earn several labels together. Learning your sound means fewer than 5 starts. Mixed listening means no label matched."],
      ["∿", "Sound signature · BPM, energy and key", "Listening time weights the tempo and energy averages. The key with the most listening time wins. Each metric uses only tracks with that measurement.", "DNA", "One minute at 90 BPM plus three at 130 BPM gives 120 BPM. Energy reflects audio intensity. It cannot tell how you felt. Beat detection can return half or double the tempo."],
      ["◌", "Why is my score blank?", "A dash means the player lacks a usable measurement. Coverage is the share of listening time with at least one sound measurement.", "DNA", "Choose Analyze local library in DNA. It checks up to the first two minutes of supported demos and local files up to 40 MB. Server streams are excluded. A scan can fill in earlier plays of the same track."],
      ["↓", "Wrapped poster", "Select a time window, press Refresh and save a poster with your listening time, labels and top tracks.", "DNA", "The totals update while music plays. Refresh recalculates the rankings and labels. The helix is decorative, with brighter lines for busier hours. The downloaded image contains track and artist names."]
    ]],
    ["Listening tools", [
      ["◉", "Listening room", "Tap the vinyl to play or pause. Drag across the waveform or timeline to seek. Tap a synced lyric to jump to that line.", "Room", "Mark saves a position on this browser. Set A and B at least half a second apart to repeat a passage. Seeking outside clears the loop. Track-end sleep and A–B looping cancel each other. Streams use a timeline."],
      ["⇄", "Mix lab", "Alternates favorites with tracks outside your recent history and tries to vary the artist. Remix makes a new selection.", "Mix", "The mix uses up to 20 unique tracks. Recently played songs fill remaining spaces. If personal tracks are available, demos drop out. Save playlist keeps the selection. Manual queue items keep priority."],
      ["↶", "Replay · Time machine", "Pick a date to see starts in chronological order. Replay day plays available tracks in that order.", "Replay", "A memory capsule belongs to the selected song. Notes and photos stay in local browser storage without separate encryption. Clearing site data can erase them."],
      ["✧", "Music map", "Tempo sets the angle, energy sets distance from the center and musical key sets color. Gray dots lack analysis.", "Map", "The map shows up to 1,200 tracks. Drag to rotate and tap a dot to play. Perspective changes apparent distances. Gray dots use placeholder positions."],
      ["∞", "Infinite DJ", "Builds a set of up to 40 tracks with energy measurements. Each next pick favors similar tempo, energy and compatible keys.", "DJ", "Tap cadence to set a workout BPM. The DJ gives closer tempos extra weight and leaves out tracks without BPM. It orders songs without changing their recorded speed."],
      ["✺", "Worlds", "Swipe or select a scene. Freeze pauses the motion while the music keeps playing.", "Worlds", "Supported local tracks use a volume pattern sampled during analysis. When no samples are available the scene moves on its own. The colors follow the estimated key when available."],
      ["♫", "Studio · Karaoke and pitch", "Render mix applies temporary effects to supported local audio. Center cut reduces sound shared by both stereo channels, including some instruments.", "Studio", "Use headphones and choose a target note. The microphone score measures pitch closeness to that note across octaves. It does not compare your entire performance to the singer. Word timing is estimated from synced lines."],
      ["◴", "Sessions · Focus and drive", "Deep work runs for 25 minutes and Sunday ritual for 45. Lower-energy tracks go first and playback pauses at the end.", "Sessions", "Background tabs can delay timers. Drive mode offers large controls. Set it up while stationary. Optional voice recognition may use your browser provider’s servers."],
      ["⇆", "Connect · Listen along and Blend", "Pair two trusted devices on the same network. The host creates an offer. The guest answers it. The host applies the answer.", "Connect", "The guest can control playback. Listen along matches local titles and artists, so timing can drift. Blend shares up to 100 favorite titles and artists when requested. Keep codes private and disconnect when finished."]
    ]]
  ];
  function guide() {
    content.innerHTML = '<h2>Features</h2><p>Find a tool or see how a score is calculated.</p><input id="findGuide" type="search" aria-label="Search features" placeholder="Try Night owl, BPM or karaoke"><div id="guideRows"></div>';
    const input = $("findGuide"), results = $("guideRows");
    function paint() {
      const q = input.value.trim().toLowerCase();
      results.innerHTML = guides.map(([section,items]) => {
        const matches = items.filter(item => q.split(/\s+/).every(word => (section+" "+item.join(" ")).toLowerCase().includes(word)));
        if (!matches.length) return "";
        return `<h4>${section}</h4>` + matches.map(([,name,desc,dest,extra]) =>
          `<details ${q?"open":""}><summary>${esc(name)}</summary><p>${esc(desc)}</p><p>${esc(extra)}</p><button data-tool="${dest}">Open ${dest==="Room"?"listening room":dest==="Mix"?"Mix lab":dest}</button></details>`
        ).join("");
      }).join("") || "<p>No matches. Try another word.</p>";
    }
    input.oninput = paint;
    results.onclick = e => {
      const dest = e.target.closest("[data-tool]")?.dataset.tool;
      if (!dest) return;
      if (dest === "Room" || dest === "Mix") {
        hub.close();
        $(dest === "Room" ? "enterRoom" : "makeMix").click();
      } else open(dest);
    };
    paint();
  }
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
