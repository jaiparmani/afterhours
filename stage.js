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
  let scene = get("scene", 0),
    raf,
    last = 0,
    angle = 0,
    points = [],
    drag,
    freeze = matchMedia("(prefers-reduced-motion: reduce)").matches;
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
  $("scene").value = scene;
  $("scene").onchange = (e) => {
    scene = +e.target.value;
    save("scene", scene);
  };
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
    if (!freeze) time += Math.min(0.08, (now - last) / 1000);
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
    const f = feat(current()),
      p = f?.pulse,
      energy =
        freeze || audio.paused
          ? 0
          : (api.signal?.() ??
            (p?.[
              Math.floor(
                (audio.currentTime / Math.min(audio.duration, 120)) * p.length,
              )
            ] || 0) / 100);
    const hue = f?.root != null ? f.root * 30 : 18;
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
    $("legend").textContent = api.signal
      ? "Sonic motion · " + worlds[scene]
      : p && audio.currentTime < 120
        ? "Local audio envelope · " + worlds[scene]
        : "Ambient animation · " + worlds[scene];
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
        color = scene === 9 ? 205 : scene === 6 ? 26 : hue;
      const g = ctx.createRadialGradient(c, d, 0, c, d, m * 1.3);
      g.addColorStop(0, "hsl(" + color + " 95% 60%)");
      g.addColorStop(1, "transparent");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      circle(
        c,
        d,
        r,
        scene === 9 ? "#21538b" : scene === 6 ? "#ffb343" : "#020206",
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
              scene === 1 ? "#fe56d8" : "#ffa55e",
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
            (scene === 2 ? 195 : 140 + (i / w) * 120) +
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
            "white",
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
        scene = (scene + (dx < 0 ? 1 : 9)) % 10;
        $("scene").value = scene;
        save("scene", scene);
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
  return () => cancelAnimationFrame(raf);
}
