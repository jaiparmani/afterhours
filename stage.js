import { get, save } from "./storage.js";
const worlds = [
  "Interstellar",
  "Tokyo midnight",
  "Deep ocean",
  "Event horizon",
  "Mumbai monsoon",
  "Northern lights",
  "Solar flare",
  "The void",
  "Infinite tunnel",
  "Floating Earth",
];
export function stage(api, root, feat, map) {
  const { audio, current, tracks, play, lines } = api;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let scene = get("scene", 0),
    raf,
    last = 0,
    angle = 0,
    points = [],
    drag,
    freeze = motion.matches;
  root.innerHTML =
    '<div class="spread"><h2>' +
    (map ? "Music map" : "Worlds") +
    '</h2><select id="scene" aria-label="Scene">' +
    worlds
      .map((s, i) => '<option value="' + i + '">' + s + "</option>")
      .join("") +
    '</select><button id="motion">' +
    (freeze ? "Animate" : "Freeze") +
    '</button><button id="screen">Expand</button></div><div class="space"><canvas id="sky"></canvas><div id="caption"></div></div><p id="legend"></p>';
  const $ = (id) => root.querySelector("#" + id),
    canvas = $("sky"),
    ctx = canvas.getContext("2d"),
    space = canvas.parentElement;
  $("scene").hidden = map;
  const reduce = () => {
    if (!motion.matches) return;
    freeze = true;
    $("motion").textContent = "Animate";
  };
  if (!map) motion.addEventListener?.("change", reduce);
  const picker = $("scene");
  let manual = scene;
  let follow = !map && get("worlds-follow", get("scene", null) === null);
  if (!map) {
    picker.insertBefore(new Option("Auto · Follow song", "auto"), picker.firstChild);
    picker.setAttribute("aria-label", "Scene · Auto follows the song");
    picker.parentElement.querySelector("h2").style.width = "100%";
  }
  picker.value = follow ? "auto" : manual;
  function select(value) {
    follow = value === "auto";
    if (!follow) manual = scene = Number(value);
    picker.value = follow ? "auto" : manual;
    try {
      save("worlds-follow", follow);
      if (!follow) save("scene", manual);
    } catch { /* Keep the selection for this visit. */ }
  }
  picker.onchange = () => select(picker.value);
  // Energy and brightness describe the whole song. Do not switch on individual drum hits.
  function chooseWorld(level, bright, bpm, minor) {
    if (level < .18) return 7;
    if (level < .36) return bright > .42 ? 5 : 2;
    if (level < .56) return minor ? 4 : bright > .48 ? 9 : 0;
    if (level < .76) return bpm >= 118 ? 1 : 3;
    return bpm >= 136 ? 8 : 6;
  }
  function tune(song) {
    const sample = feat(song);
    const f = sample && !sample.estimated ? sample : null;
    const measured = Number.isFinite(f?.energy);
    const level = measured ? Math.min(1, Math.max(0, f.energy)) : 0;
    const bpm = Number.isFinite(f?.bpm) && f.bpm > 0 ? f.bpm : 0;
    const bright = Number.isFinite(f?.brightness) ? f.brightness : .4;
    const minor = f?.keyConfident !== false && (f?.mode === "minor" || String(f?.key).endsWith("m"));
    const tuned = follow && measured;
    scene = tuned ? chooseWorld(level, bright, bpm, minor) : manual;
    const keyed = f?.root >= 0 && f.root < 12 && Number.isInteger(f.root) && f.keyConfident !== false;
    const hue = keyed ? f.root * 30 : tuned ? 220 + bright * 120 : 18;
    const speed = tuned ? (.45 + level * .7) * (bpm ? Math.min(1.55, Math.max(.65, bpm / 110)) : 1) : 1;
    const at = audio.currentTime;
    const playing = !!song && !freeze && !audio.paused && !audio.ended;
    // Sonic also synthesizes frames for unmeasured songs. Only use its hardware tap.
    const sonic = window.AfterhoursSonic;
    const live = playing && sonic?.live?.() ? sonic.frame() : null;
    const pulse = f?.pulse;
    const span = Math.min(audio.duration, 120);
    const envelope = playing && pulse?.length && at < span
      ? pulse[Math.floor(at / span * pulse.length)] / 100 : null;
    // A tempo pulse only estimates beat spacing, not the recording's beat phase.
    const beat = tuned && playing && bpm ? Math.pow(.5 + .5 * Math.cos(at * bpm * Math.PI / 30), 4) : 0;
    const base = live?.energy ?? envelope ?? (tuned && playing ? level * .4 : 0);
    const energy = Math.min(1, base + (tuned ? .28 * (live?.beatPulse ?? beat) : 0));
    const detail = [worlds[scene]];
    if (tuned) {
      detail.push(Math.round(level * 100) + "% energy");
      if (bpm) detail.push("≈" + Math.round(bpm) + " BPM");
      if (keyed && f.key) detail.push(f.key);
    } else if (follow) detail.push("No song analysis");
    detail.push(freeze ? "Frozen" : live ? "Live audio" : envelope != null ? "Audio envelope" :
      tuned && playing && bpm ? "Tempo pulse" : "Ambient");
    const text = detail.join(" · ");
    if ($("legend").textContent !== text) $("legend").textContent = text;
    return { speed, hue, energy, tuned };
  }
  $("motion").onclick = () => {
    freeze = !freeze;
    $("motion").textContent = freeze ? "Animate" : "Freeze";
  };
  $("screen").onclick = () => {
    space.classList.toggle("wide");
    $("screen").textContent = space.classList.contains("wide")
      ? "Collapse"
      : "Expand";
  };
  const rand = (n) => Math.abs(Math.sin(n * 382.25) * 137.73) % 1;
  function circle(x, y, r, c) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0, r), 0, 7);
    ctx.fill();
  }
  function line(x, y, u, v, c, width = 1) {
    ctx.strokeStyle = c;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(u, v);
    ctx.stroke();
  }
  const mapLibrary = map ? tracks().slice(0, 1200) : [];
  let time = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (now - last < (freeze ? 300 : 33)) return;
    const visual = map ? null : tune(current());
    if (!freeze) time += (visual?.speed ?? 1) * Math.min(0.08, (now - last) / 1000);
    last = now;
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      c = w / 2,
      d = h / 2,
      m = Math.min(c, d),
      t = time;
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.fillStyle = "#05050b";
    ctx.fillRect(0, 0, w, h);
    const { index, lines: words } = lines();
    $("caption").textContent = map
      ? ""
      : words[index]?.text || current()?.title || "";
    if (map) {
      const library = mapLibrary,
        rot = angle + t * 0.07;
      points = library
        .map((song, i) => {
          const a = feat(song),
            theta = rot + (a?.bpm ?? 60 + rand(i) * 120) * 0.046,
            r = m * (a?.energy != null ? 0.22 + 0.55 * a.energy : 0.94),
            z = Math.sin(theta) * r,
            k = 1 + z / (m * 4);
          return {
            x: c + Math.cos(theta) * r * k,
            y: d + ((a?.root ?? rand(i) * 12) - 6) * m * 0.1 + z * 0.24,
            z,
            song,
            a,
            k,
          };
        })
        .sort((u, v) => u.z - v.z);
      for (const { x, y, k, song, a } of points) {
        circle(
          x,
          y,
          k * (song === current() ? 11 : 6),
          a ? "hsl(" + a.root * 30 + " 90% 72%)" : "#898997",
        );
        if (song === current() || points.length < 12) {
          ctx.fillStyle = "#fff";
          ctx.font = "12px DM";
          ctx.fillText(song.title, Math.min(w - 95, x + 10), y, 90);
        }
      }
      $("legend").textContent =
        "Drag to rotate · Tap a song to play · Tempo sets angle, energy sets radius, key sets color. Gray tracks are unmeasured.";
      return;
    }
    const { energy, hue, tuned } = visual;
    const tint = (fallback, offset = 0) => tuned ? "hsl(" + (hue + offset) + " 90% 73%)" : fallback;
    const windows = tint(scene === 1 ? "#fe56d8" : "#ffa55e");
    const dust = tint("white", 28);
    if (scene !== 7)
      for (let i = 1; i < 240; i++)
        circle(
          rand(i) * w,
          (rand(i + 12) * h + t * 3) % h,
          rand(i) * 1.3,
          "#ffffff70",
        );
    if ([0, 3, 6, 9].includes(scene)) {
      const r = m * (0.39 + 0.12 * energy),
        color = tuned ? hue : scene === 9 ? 205 : scene === 6 ? 26 : hue;
      const g = ctx.createRadialGradient(c, d, 0, c, d, m * 1.3);
      g.addColorStop(0, "hsl(" + color + " 95% 60%)");
      g.addColorStop(1, "transparent");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      circle(
        c,
        d,
        r,
        scene === 9 ? "#21538b" : scene === 6 ? tint("#ffb343", 30) : "#020206",
      );
      for (let i = 0; i < 1100; i++) {
        const a = rand(i) * 6.28 + t * 0.35,
          b = rand(i + 41),
          radius = r * (1 + b * (scene === 3 ? 1.8 : 1.1));
        if (scene === 9) {
          const x = Math.sin(a) * Math.cos(b * 3.14 - 1.57),
            y = Math.sin(b * 3.14 - 1.57);
          if (Math.cos(a) > 0 && Math.sin(12 * x + t) + Math.cos(y * 14) > 0)
            circle(c + x * r, d + y * r, 2, "#6dd9b4");
        } else if (scene === 6) {
          line(
            c + Math.cos(a) * r,
            d + Math.sin(a) * r,
            c + Math.cos(a) * radius * 0.87,
            d + Math.sin(a) * radius * 0.87,
            "#ff953029",
          );
        } else {
          const x = Math.cos(a) * radius,
            y = Math.sin(a) * radius * (scene === 3 ? 0.65 : 0.18);
          if (y > 0 || x * x + y * y > r * r)
            circle(
              c + x,
              d + y - x * 0.23,
              1 + b,
              "hsla(" + (color + 50 * b) + " 100% 75% / .66)",
            );
        }
      }
    } else if (scene === 1 || scene === 4) {
      for (let i = 0; i < 50; i++) {
        const x = (i * w) / 48,
          y = h * (0.22 + 0.55 * rand(i));
        ctx.fillStyle = "#121327";
        ctx.fillRect(x, y, w / 45, h - y);
        for (let j = y + 6; j < h; j += 12)
          if (rand(i + j) > 0.35)
            line(
              x + 3,
              j,
              x + w / 65,
              j,
              windows,
              2,
            );
      }
      for (let i = 0; i < 350; i++) {
        let x = rand(i) * w,
          y = (rand(100 + i) * h + t * (scene === 1 ? 280 : 85)) % h;
        line(x, y, x - 3, y + 8 + energy * 20, "#96cfff55");
      }
    } else if (scene === 5 || scene === 2) {
      for (let i = 0; i < w; i += 3) {
        const y =
          d +
          m * 0.44 * Math.sin(i * 0.008 + t) +
          m * 0.18 * Math.cos(i * 0.02 - t);
        line(
          i,
          y,
          i,
          y + (scene === 2 ? 1 : -1) * m * (0.45 + energy + rand(i) * 0.35),
          "hsla(" +
            (tuned ? hue + i / w * 60 : scene === 2 ? 195 : 140 + (i / w) * 120) +
            " 90% 65% / .26)",
          3,
        );
      }
      if (scene === 2)
        for (let i = 0; i < 80; i++)
          circle(
            rand(i) * w,
            h - ((t * 22 + rand(i + 8) * h) % h),
            rand(i) * 4,
            "#7fffee90",
          );
    } else
      for (let i = 0; i < 400; i++) {
        const a = rand(i) * 6.28 + t * 0.12,
          r = ((rand(i + 7) + t * 0.16) % 1) ** 2 * Math.max(w, h);
        if (scene === 7)
          circle(
            c + Math.cos(a) * r,
            d + Math.sin(a) * r,
            rand(i + 6) * 2 + energy,
            dust,
          );
        else
          line(
            c + Math.cos(a) * r,
            d + Math.sin(a) * r,
            c + Math.cos(a) * (r * 1.12 + energy * 20),
            d + Math.sin(a) * (r * 1.12 + energy * 20),
            "hsl(" + (hue + (i % 90)) + " 90% 65%)",
            2,
          );
      }
  }
  canvas.onpointerdown = (e) => {
    drag = e.clientX;
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointerup = (e) => {
    const dx = e.clientX - drag;
    if (Math.abs(dx) > 12) {
      if (map) angle += dx / 90;
      else {
        select((scene + (dx < 0 ? 1 : worlds.length - 1)) % worlds.length);
      }
      return;
    }
    if (map) {
      const hit = points
        .slice()
        .reverse()
        .find((p) => Math.hypot(p.x - e.offsetX, p.y - e.offsetY) < 19);
      if (hit) play([hit.song]);
    }
  };
  raf = requestAnimationFrame(frame);
  return () => {
    motion.removeEventListener?.("change", reduce);
    cancelAnimationFrame(raf);
  };
}
