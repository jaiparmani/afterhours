// One explicitly paired peer, no discovery server and no audio transfer.
export function linkDevices(api) {
  let pc,
    channel,
    host,
    loop,
    connection = "Disconnected",
    code = "",
    reaction = "",
    sync = false;
  const { audio, tracks, current, toggle, prev, next, play } = api;
  const key = (t) => (t ? JSON.stringify([t.title, t.artist]) : "");
  const lookup = (k) => tracks().find((t) => key(t) === k);
  const $ = (id) => document.getElementById(id);
  function status(s) {
    connection = s;
    if ($("linkState")) $("linkState").textContent = s;
  }
  function send(payload) {
    if (channel?.readyState === "open") channel.send(JSON.stringify(payload));
  }
  function snapshot() {
    send({
      type: "state",
      track: key(current()),
      playing: !audio.paused,
      time: audio.currentTime,
      rate: audio.playbackRate,
    });
  }
  function receive({ data }) {
    if (typeof data !== "string" || data.length > 50000) return;
    let p;
    try {
      p = JSON.parse(data);
    } catch {
      return;
    }
    if (!p?.type) return;
    const t = lookup(p.track);
    if (p.type === "heart") {
      reaction = "♥";
      status("Connected · " + reaction);
      return;
    }
    if (p.type === "blend" && Array.isArray(p.likes)) {
      const theirs = p.likes.slice(0, 100).map(lookup).filter(Boolean),
        mine = api.likes();
      const mix = [
        ...new Set(
          Array.from(
            { length: Math.max(mine.length, theirs.length) },
            (_, i) => [mine[i], theirs[i]],
          )
            .flat()
            .filter(Boolean),
        ),
      ];
      if (mix.length) api.saveList("Our blend", mix);
      status("Blend saved · " + mix.length + " matches");
      return;
    }
    if (host) {
      if (p.type === "toggle") toggle();
      if (p.type === "prev") prev();
      if (p.type === "next") next();
      if (p.type === "enqueue" && t) {
        api.enqueue(t);
        status("Queued · " + t.title);
      }
      return;
    }
    if (p.type !== "state") return;
    status(t ? "Host · " + t.title : "No matching local song");
    if (!sync || !t) return;
    if (current() !== t) play([t]);
    if (
      Number.isFinite(p.time) &&
      p.time >= 0 &&
      Math.abs(audio.currentTime - p.time) > 0.8
    )
      audio.currentTime = p.time;
    if (Number.isFinite(p.rate) && p.rate >= 0.5 && p.rate <= 2)
      audio.playbackRate = p.rate;
    if (!p.playing) audio.pause();
    else if (audio.paused)
      audio.play().catch(() => status("Press Play once to allow sync"));
  }
  function bind(c) {
    channel = c;
    c.onmessage = receive;
    c.onopen = () => {
      status("Connected");
      if (host) {
        snapshot();
        loop = setInterval(snapshot, 1500);
      }
    };
    c.onclose = () => {
      if (channel === c) {
        clearInterval(loop);
        status("Disconnected");
      }
    };
  }
  function stop() {
    clearInterval(loop);
    channel?.close();
    pc?.close();
    channel = pc = null;
    code = "";
    sync = false;
    status("Disconnected");
    if ($("outgoing")) $("outgoing").value = "";
  }
  async function gather() {
    const session = pc;
    await session.setLocalDescription();
    if (session.iceGatheringState !== "complete")
      await new Promise((resolve) => {
        session.onicegatheringstatechange = () => {
          if (session.iceGatheringState === "complete") resolve();
        };
        setTimeout(resolve, 4500);
      });
    if (session !== pc) return;
    code = JSON.stringify(session.localDescription);
    if ($("outgoing")) $("outgoing").value = code;
    status(host ? "Share offer, then paste answer" : "Share answer with host");
  }
  function panel(root) {
    root.innerHTML =
      '<h2>Afterhours Connect</h2><p>Pair two trusted devices on the same network. Host shares playing titles and grants remote control until disconnected. Exchange codes privately. They contain network details. No audio is sent.</p><div class="choices"><button id="host">Create offer</button><button id="accept">Answer offer</button><button id="finish">Apply answer</button><button id="disconnect">Disconnect</button></div><textarea id="incoming" placeholder="Paste the other device’s code"></textarea><textarea readonly id="outgoing" placeholder="Your code"></textarea><button id="copyCode">Copy code</button><p id="linkState"></p><article><h4>Guest controls</h4><div class="choices"><button id="rPrev">Previous</button><button id="rToggle">Play / pause</button><button id="rNext">Next</button><button id="rAdd">Queue current song</button></div><label><input id="follow" type="checkbox"> Listen along using matching local tracks</label></article><div class="choices"><button id="reaction">♥ React</button><button id="blend">Share favorites for Blend</button></div><p>Blend sends up to 100 favorite titles and artists to your paired device. It saves matching songs there as a playlist.</p>';
    $("outgoing").value = code;
    status(connection);
    $("follow").checked = sync;
    $("follow").onchange = (e) => (sync = e.target.checked);
    const read = (type) => {
      const d = JSON.parse($("incoming").value);
      if (d?.type !== type || typeof d.sdp !== "string") throw Error();
      return d;
    };
    function run(id, fn) {
      $(id).onclick = async () => {
        try {
          await fn();
        } catch {
          status("Pairing failed. Check the code and network.");
        }
      };
    }
    function start(isHost) {
      stop();
      host = isHost;
      pc = new RTCPeerConnection({ iceServers: [] });
      pc.ondatachannel = (e) => bind(e.channel);
      pc.onconnectionstatechange = () => {
        if (pc?.connectionState === "failed") stop();
      };
    }
    run("host", async () => {
      start(true);
      bind(pc.createDataChannel("remote"));
      await gather();
    });
    run("accept", async () => {
      const offer = read("offer");
      start(false);
      await pc.setRemoteDescription(offer);
      await gather();
    });
    run("finish", () => pc.setRemoteDescription(read("answer")));
    $("disconnect").onclick = stop;
    $("copyCode").onclick = () => {
      $("outgoing").select();
      navigator.clipboard?.writeText(code).catch(() => {});
    };
    for (const [id, type] of Object.entries({
      rPrev: "prev",
      rToggle: "toggle",
      rNext: "next",
      rAdd: "enqueue",
      reaction: "heart",
    }))
      $(id).onclick = () => send({ type, track: key(current()) });
    $("blend").onclick = () =>
      send({ type: "blend", likes: api.likes().slice(0, 100).map(key) });
  }
  return { panel };
}
