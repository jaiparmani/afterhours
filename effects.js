// Render local files to a temporary mix. The original media element and network path stay intact.
function wav(channels, rate) {
  const n = channels[0].length,
    size = 4 * n,
    b = new ArrayBuffer(44 + size),
    v = new DataView(b);
  const str = (i, s) =>
    [...s].forEach((x, j) => v.setUint8(i + j, x.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, size + 36, true);
  str(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 2, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 4, true);
  v.setUint16(32, 4, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, size, true);
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 2; k++)
      v.setInt16(
        44 + i * 4 + k * 2,
        Math.min(1, Math.max(-1, channels[k][i])) * 32767,
        true,
      );
  return new Blob([b], { type: "audio/wav" });
}
function pitch(samples, rate) {
  let best = 0.65,
    hz = 0;
  for (let lag = Math.floor(rate / 900); lag < rate / 75; lag += 1) {
    let a = 0,
      b = 0,
      c = 0;
    for (let i = 0; i < samples.length - lag; i += 4) {
      const x = samples[i],
        y = samples[i + lag];
      a += x * y;
      b += x * x;
      c += y * y;
    }
    const score = a / Math.sqrt(b * c);
    if (score > best && b > 0.008) {
      hz = rate / lag;
      best = score;
    }
  }
  return hz;
}
export function effects({ audio, current, lines }) {
  let original,
    url,
    revision = 0;
  function change() {
    revision++;
    if (url) URL.revokeObjectURL(url);
    url = original = null;
  }
  function replace(src) {
    const time = audio.currentTime,
      playing = !audio.paused;
    audio.src = src;
    audio.currentTime = time;
    if (playing) audio.play().catch(() => {});
  }
  function panel(root) {
    const $ = (id) => root.querySelector("#" + id);
    let stream,
      ctx,
      id,
      closed = false;
    root.innerHTML =
      '<h2>Sound studio</h2><p>Local stereo mixes up to 6 min and 40 MB. Center reduction affects other centered instruments too. Instrument controls are frequency and stereo approximations.</p><div class="choices"><select id="preset"><option>Custom</option><option>Headphones</option><option>Concert hall</option><option>Karaoke</option><option>Bass boost</option></select><button id="apply">Render mix</button><button id="restore">Original</button></div><p id="result"></p><div class="sliders"></div><article><h4>Vocal practice</h4><h2 id="sing"></h2><p>Use headphones. The meter compares detected microphone pitch with a chosen practice note. No recording is saved.</p><div class="choices"><select id="notePitch">' +
      ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "B♭", "B"]
        .map((s, i) => '<option value="' + i + '">' + s + "</option>")
        .join("") +
      '</select><button id="mic">Start microphone</button><span id="score"></span></div></article>';
    const knobs = [
      "Bass",
      "Mids",
      "Air",
      "Width",
      "Room",
      "Center cut",
      "Percussion",
    ];
    root.querySelector(".sliders").innerHTML = knobs
      .map(
        (name, i) =>
          "<label>" +
          name +
          '<input aria-label="' +
          name +
          '" type="range" min="' +
          (i < 3 || i === 3 || i === 6 ? -12 : 0) +
          '" max="12" value="0"></label>',
      )
      .join("");
    const controls = [...root.querySelectorAll("input")];
    $("preset").onchange = (e) => {
      const preset = [
        [0, 0, 0, 0, 0, 0, 0],
        [2, -1, 2, 3, 1, 0, 0],
        [1, 1, 0, 4, 8, 0, 0],
        [0, 0, 0, 0, 1, 12, 0],
        [8, 0, 0, 0, 0, 0, 0],
      ][e.target.selectedIndex];
      controls.forEach((el, i) => (el.value = preset[i]));
    };
    $("restore").onclick = () => {
      revision++;
      if (original) {
        replace(original);
        change();
      }
      $("result").textContent = "Original audio";
    };
    $("apply").onclick = async () => {
      const t = current(),
        token = ++revision;
      if (
        !(t?.demo || t?.blob) ||
        t.blob?.size > 40000000 ||
        !(audio.duration <= 360)
      ) {
        $("result").textContent = "Choose a supported local track first.";
        return;
      }
      $("apply").disabled = true;
      $("result").textContent = "Rendering locally…";
      try {
        const [low, mid, high, width, room, cut, drums] = controls.map(
          (x) => +x.value,
        );
        const rate = 32000,
          file = t.blob || (await (await fetch(t.src)).blob());
        const off = new OfflineAudioContext(
          2,
          Math.ceil(audio.duration * rate),
          rate,
        );
        const data = await off.decodeAudioData(await file.arrayBuffer());
        if (cut && data.numberOfChannels < 2)
          throw Error("Center cut requires stereo.");
        const l = data.getChannelData(0),
          r = data.getChannelData(data.numberOfChannels > 1 ? 1 : 0);
        let prev = 0,
          bass = 0,
          sidePower = 0;
        for (let i = 0; i < l.length; i++) {
          const center = (l[i] + r[i]) / 2,
            side = ((l[i] - r[i]) / 2) * (1 + width / 12);
          sidePower += side * side;
          bass += 0.025 * (center - bass);
          const body =
            center -
            ((center - bass) * cut) / 12 +
            ((center - prev) * drums) / 6;
          prev = center;
          l[i] = body + side;
          r[i] = body - side;
        }
        if (cut === 12 && sidePower / l.length < 0.000001)
          throw Error("No stereo separation detected.");
        const source = off.createBufferSource();
        source.buffer = data;
        let last = source;
        for (const [type, freq, gain] of [
          ["lowshelf", 140, low],
          ["peaking", 1300, mid],
          ["highshelf", 7000, high],
        ]) {
          const eq = off.createBiquadFilter();
          eq.type = type;
          eq.frequency.value = freq;
          eq.gain.value = gain;
          last.connect(eq);
          last = eq;
        }
        const limiter = off.createDynamicsCompressor();
        last.connect(limiter);
        limiter.connect(off.destination);
        if (room) {
          const ir = off.createBuffer(2, rate * 1.5, rate),
            conv = off.createConvolver(),
            wet = off.createGain();
          for (let j = 0; j < 2; j++) {
            const x = ir.getChannelData(j);
            for (let i = 0; i < x.length; i++)
              x[i] = (Math.random() * 2 - 1) * (1 - i / x.length) ** 4;
          }
          conv.buffer = ir;
          wet.gain.value = room / 18;
          last.connect(conv);
          conv.connect(wet);
          wet.connect(limiter);
        }
        source.start();
        const mixed = await off.startRendering();
        if (token !== revision || closed || current() !== t) return;
        const blob = wav(
          [mixed.getChannelData(0), mixed.getChannelData(1)],
          rate,
        );
        original ??= audio.src;
        if (url) URL.revokeObjectURL(url);
        url = URL.createObjectURL(blob);
        replace(url);
        $("result").textContent = "Mix active for this track";
      } catch (e) {
        if (!closed) $("result").textContent = e.message;
      } finally {
        if (!closed) $("apply").disabled = false;
      }
    };
    function stop() {
      stream?.getTracks().forEach((t) => t.stop());
      stream = null;
      ctx?.close();
      ctx = null;
      clearInterval(id);
    }
    const lyric = setInterval(() => {
      const { lines: list, index } = lines();
      const line = list[index];
      if (!line) {
        $("sing").textContent = "";
        return;
      }
      const words = line.text.split(/\s+/),
        end = list[index + 1]?.time ?? audio.duration,
        at = Math.floor(
          (words.length * (audio.currentTime - line.time)) /
            Math.max(0.1, end - line.time),
        );
      $("sing").replaceChildren(
        ...words.map((word, i) => {
          const el = document.createElement("span");
          el.style.color = i <= at ? "#ff9975" : "#aaa";
          el.textContent = word + " ";
          return el;
        }),
      );
    }, 200);
    $("mic").onclick = async () => {
      if (stream) {
        stop();
        $("mic").textContent = "Start microphone";
        return;
      }
      try {
        $("mic").disabled = true;
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (closed) return stop();
        ctx = new AudioContext();
        const node = ctx.createAnalyser();
        ctx.createMediaStreamSource(stream).connect(node);
        const x = new Float32Array(node.fftSize);
        $("mic").textContent = "Stop microphone";
        id = setInterval(() => {
          node.getFloatTimeDomainData(x);
          const hz = pitch(x, ctx.sampleRate);
          let delta =
            69 + 12 * Math.log2(hz / 440) - Number($("notePitch").value);
          delta -= 12 * Math.round(delta / 12);
          $("score").textContent = hz
            ? Math.round(hz) +
              " Hz · " +
              Math.max(0, Math.round(100 - 100 * Math.abs(delta))) +
              "/100"
            : "Listening…";
        }, 150);
      } catch {
        stop();
        if (!closed) $("score").textContent = "Microphone unavailable";
      } finally {
        if (!closed) $("mic").disabled = false;
      }
    };
    return () => {
      closed = true;
      clearInterval(lyric);
      stop();
    };
  }
  return { panel, change };
}
