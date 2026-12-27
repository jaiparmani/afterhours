import { get, save } from "./storage.js";
import { envelope, setLoop, addMark } from "./waveform.mjs";

export function createRoom({ audio, art, fmt, toast, toggle, lyrics }) {
  const $ = (id) => document.getElementById(id);
  const room = $("room"),
    canvas = $("scope"),
    ctx = canvas.getContext("2d");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let track = null,
    loop = [],
    marks = [],
    deadline = 0,
    timeout,
    frame,
    peaks,
    loading = false,
    attempted = false,
    version = 0;
  const position = () => audio.currentTime;
  const valid = () => Number.isFinite(audio.duration) && audio.duration > 0;
  function showTime() {
    const fraction = valid() ? position() / audio.duration : 0;
    $("scrub").value = fraction * 1000;
    $("scrub").setAttribute("aria-valuetext", fmt(position()));
    $("stamp").textContent = fmt(position()) + " / " + fmt(audio.duration);
    const { lines, index } = lyrics();
    $("liveLine").textContent = lines[index]?.text || "";
    $("liveNext").textContent = lines[index + 1]?.text || "";
    $("liveNext").disabled = !lines[index + 1];
    $("liveLine").disabled = !lines[index];
    if (reduce.matches) $("disc").style.transform = "none";
    $("needle").style.transform = "rotate(" + (fraction * 17 - 11) + "deg)";
    draw(fraction);
  }
  function draw(fraction) {
    const w = canvas.width,
      h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const len = Math.max(1, Math.floor(w / 9));
    for (let i = 0; i < len; i++) {
      const progress = i / len;
      const value = peaks ? peaks[Math.floor(progress * peaks.length)] : 0;
      const size = peaks ? Math.max(6, h * value * 0.86) : 6;
      ctx.fillStyle = progress <= fraction ? "#ffa07c" : "#ffffff55";
      ctx.fillRect((i * w) / len, (h - size) / 2, peaks ? 5 : 10, size);
    }
    if (valid()) {
      if (loop.length === 2) {
        ctx.fillStyle = "#ff875533";
        ctx.fillRect(
          (loop[0] / audio.duration) * w,
          0,
          ((loop[1] - loop[0]) / audio.duration) * w,
          h,
        );
      }
      for (const p of [...marks, ...loop]) {
        ctx.fillStyle = loop.includes(p) ? "#9eeede" : "#fff";
        ctx.fillRect((p / audio.duration) * w, 0, 3, loop.includes(p) ? h : 14);
      }
    }
    ctx.fillStyle = "white";
    ctx.fillRect(fraction * (w - 3), 0, 3, h);
  }
  async function analyze() {
    if (!track || attempted || room.hidden || !valid()) return;
    attempted = true;
    if (
      !(track.blob || track.demo) ||
      audio.duration > 900 ||
      track.blob?.size > 40000000 ||
      !window.OfflineAudioContext
    )
      return;
    const token = version;
    loading = true;
    try {
      const file = track.blob || (await (await fetch(track.src)).blob());
      if (token !== version) return;
      const buffer = await new OfflineAudioContext(1, 1, 12000).decodeAudioData(
        await file.arrayBuffer(),
      );
      if (token === version) peaks = envelope(buffer.getChannelData(0));
    } catch {
      /* Playback works independently of waveform decoding. */
    } finally {
      if (token === version) {
        loading = false;
        refresh();
      }
    }
  }
  function refresh() {
    if (room.hidden) return;
    $("scopeLabel").textContent = peaks
      ? "Waveform"
      : loading
        ? "Reading audio…"
        : "Timeline";
    showTime();
  }
  function spin() {
    if (room.hidden || audio.paused || reduce.matches) return;
    $("disc").style.transform = "rotate(" + position() * 24 + "deg)";
    frame = requestAnimationFrame(spin);
  }
  function tick() {
    cancelAnimationFrame(frame);
    refresh();
    spin();
  }
  function setTrack(t) {
    if (t === track) return;
    version++;
    track = t;
    loop = [];
    peaks = null;
    loading = attempted = false;
    marks = t ? get("marks:" + t.id, []) : [];
    $("roomTitle").textContent = t?.title || "";
    $("roomArtist").textContent = t?.artist || "";
    $("roomFormat").textContent = t?.quality || "";
    $("discLabel").innerHTML = $("ambient").innerHTML = t ? art(t) : "";
    if (!t) close();
    renderTools();
    refresh();
  }
  function open() {
    if (!track) return toast("Add a track to open the listening room");
    $("right").hidden = true;
    $("sidebar").classList.remove("open");
    $("main").inert = $("sidebar").inert = true;
    room.hidden = false;
    $("exitRoom").focus();
    analyze();
    tick();
  }
  function close() {
    if (room.hidden) return;
    room.hidden = true;
    $("main").inert = $("sidebar").inert = false;
    cancelAnimationFrame(frame);
    $("enterRoom").focus({ preventScroll: true });
  }
  function renderTools() {
    watchLoop();
    $("loop").textContent =
      loop.length === 2 ? "Clear loop" : loop.length ? "Set B" : "Set A";
    $("loop").setAttribute("aria-pressed", String(loop.length > 0));
    $("region").textContent = loop.map(fmt).join(" → ");
    $("resetLoop").hidden = loop.length !== 1;
    $("markers").replaceChildren();
    marks.forEach((time, i) => {
      const group = document.createElement("span");
      const jump = document.createElement("button"),
        del = document.createElement("button");
      jump.textContent = fmt(time);
      jump.title = "Jump to " + fmt(time);
      jump.onclick = () => {
        audio.currentTime = time;
      };
      del.textContent = "×";
      del.title = "Remove " + fmt(time);
      del.onclick = () => {
        marks.splice(i, 1);
        storeMarks();
      };
      group.append(jump, del);
      $("markers").append(group);
    });
    refresh();
  }
  function storeMarks() {
    save("marks:" + track.id, marks);
    renderTools();
  }
  function sleep() {
    clearTimeout(timeout);
    deadline = 0;
    $("sleepLeft").textContent = "";
    if ($("timer").value === "end") {
      loop = [];
      renderTools();
    }
    const minutes = Number($("timer").value);
    if (minutes > 0) {
      deadline = Date.now() + minutes * 60000;
      countdown();
    }
  }
  function countdown() {
    if (!deadline) return;
    const left = deadline - Date.now();
    if (left <= 0) {
      stop();
      return;
    }
    $("sleepLeft").textContent = fmt(Math.ceil(left / 1000));
    timeout = setTimeout(countdown, Math.min(1000, left));
  }
  function stop() {
    audio.pause();
    $("timer").value = "off";
    sleep();
    toast("Sleep timer finished");
  }
  function ended() {
    if ($("timer").value === "end" || (deadline && Date.now() >= deadline)) {
      stop();
      return true;
    }
    if (loop.length === 2) {
      audio.currentTime = loop[0];
      audio.play().catch(() => toast("Press play to resume"));
      return true;
    }
    return false;
  }
  $("timer").onchange = sleep;
  $("loop").onclick = () => {
    if (!valid()) return;
    const changed = setLoop(loop, position());
    if (changed === loop)
      return toast("Leave at least half a second between A and B");
    loop = changed;
    if (loop.length === 2) {
      if ($("timer").value === "end") {
        $("timer").value = "off";
        sleep();
      }
      audio.currentTime = loop[0];
    }
    renderTools();
  };
  $("resetLoop").onclick = () => {
    loop = [];
    renderTools();
  };
  $("pin").onclick = () => {
    if (valid()) {
      marks = addMark(marks, position());
      storeMarks();
    }
  };
  $("speed").onchange = () => {
    audio.defaultPlaybackRate = audio.playbackRate = Number($("speed").value);
  };
  $("scrub").oninput = () => {
    if (valid()) audio.currentTime = (audio.duration * $("scrub").value) / 1000;
  };
  $("liveLine").onclick = () => {
    const { lines, index } = lyrics();
    if (lines[index]) audio.currentTime = lines[index].time;
  };
  $("liveNext").onclick = () => {
    const { lines, index } = lyrics();
    if (lines[index + 1]) audio.currentTime = lines[index + 1].time;
  };
  $("enterRoom").onclick = open;
  $("exitRoom").onclick = close;
  $("platter").onclick = toggle;
  audio.addEventListener("loadedmetadata", () => {
    analyze();
    refresh();
  });
  audio.addEventListener("play", tick);
  audio.addEventListener("pause", tick);
  function wrap() {
    if (
      loop.length === 2 &&
      !audio.paused &&
      !audio.seeking &&
      position() >= loop[1]
    )
      audio.currentTime = loop[0];
  }
  let loopCheck;
  function watchLoop() {
    clearInterval(loopCheck);
    if (!audio.paused && loop.length === 2) loopCheck = setInterval(wrap, 50);
  }
  audio.addEventListener("play", watchLoop);
  audio.addEventListener("pause", watchLoop);
  audio.addEventListener("timeupdate", () => {
    if (deadline && Date.now() >= deadline) return stop();
    wrap();
    refresh();
  });
  audio.addEventListener("seeking", () => {
    if (
      loop.length === 2 &&
      (position() < loop[0] - 0.05 || position() > loop[1] + 0.05)
    ) {
      loop = [];
      renderTools();
    }
  });
  return { open, close, setTrack, ended, refresh };
}
