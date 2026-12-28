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
  // The host owns the board. Peers can vote only for themselves.
  let board=[], mine=null, theirs=null, allowRemote=false, voting=true;
  function resetRoom(){
    board=[];mine=theirs=null;allowRemote=false;voting=true;
    renderRoom();
  }
  function publish(){
    send({type:"board",board,voting,allowRemote});
    renderRoom();
  }
  function addSong(track,guest){
    if(!host||!voting||typeof track!=="string"||track.length>700||!lookup(track))return;
    const existing=board.find(x=>x.track===track);
    if(existing)existing[guest?"guest":"host"]=true;
    else if(board.length<20)board.push({track,host:!guest,guest});
    publish();
  }
  function roomMessage(p){
    if(p.type==="board"&&!host&&Array.isArray(p.board)){
      board=p.board.slice(0,20).filter(x=>typeof x?.track==="string"&&x.track.length<=700)
        .map(x=>({track:x.track,guest:x.guest===true,host:x.host===true}));
      voting=p.voting===true;allowRemote=p.allowRemote===true;
    }else if(p.type==="suggest"&&host){
      addSong(p.track,true);
      if(!lookup(p.track))send({type:"missing"});
    }else if(p.type==="vote"&&host&&voting){
      const row=board.find(x=>x.track===p.track);
      if(row){row.guest=p.vote===true;publish()}
    }else if(p.type==="missing"&&!host){
      if($("duetFeedback"))$("duetFeedback").textContent="The host does not have this track.";
    }else if(p.type==="compare"&&Array.isArray(p.likes)){
      theirs=new Set(p.likes.slice(0,30).filter(x=>typeof x==="string"&&x.length<=700));
    }else return false;
    renderRoom();
    return true;
  }
  function renderRoom(){
    const container=$("duet");
    if(!container)return;
    const online=channel?.readyState==="open";
    container.hidden=!online;
    $("guestControls").hidden=!online||host;
    $("rPrev").disabled=$("rToggle").disabled=$("rNext").disabled=!allowRemote;
    $("rAdd").disabled=!voting;
    $("blend").disabled=$("reaction").disabled=!online;
    if(!online){$("duetBoard").replaceChildren();$("duetFeedback").textContent="";$("duetHits").textContent="";$("duetSearch").value="";$("duetMatch").textContent="";return}
    $("duetHost").hidden=!host;
    $("duetAllow").checked=allowRemote;$("duetVote").checked=voting;
    $("duetSearch").disabled=!voting;
    $("duetLabel").textContent=voting?"Suggest a song · up to 20 picks":"Voting paused by host";
    const out=$("duetBoard");out.replaceChildren();
    function action(parent,label,fn){
      const b=document.createElement("button");b.textContent=label;b.onclick=fn;parent.append(b);
    }
    const points=x=>Number(x.host)+Number(x.guest);
    for(const item of [...board].sort((a,b)=>points(b)-points(a))){
      const row=document.createElement("div"), name=document.createElement("span");
      row.className="airLine";
      const t=lookup(item.track);
      let title="Unavailable";
      try{const parts=JSON.parse(item.track);if(Array.isArray(parts))title=parts.filter(x=>typeof x==="string").join(" · ")}catch{}
      name.textContent=title+" · "+points(item)+"/2";name.style.overflowWrap="anywhere";row.append(name);
      const side=host?"host":"guest";
      if(voting)action(row,item[side]?"Undo vote":"Vote",()=>{
        if(host){item.host=!item.host;publish()}
        else send({type:"vote",track:item.track,vote:!item.guest});
      });
      if(host){
        const drop=()=>{board=board.filter(x=>x!==item);publish()};
        if(t)action(row,"Add to queue",()=>{api.enqueue(t);drop()});
        action(row,"Dismiss",drop);
      }
      out.append(row);
    }
    function suggest(){
      const query=$("duetSearch").value.trim().toLowerCase(), list=$("duetHits");
      list.replaceChildren();
      if(!voting||!query)return;
      for(const t of tracks().filter(t=>key(t).toLowerCase().includes(query)).slice(0,5)){
        action(list,t.title+" · "+t.artist,()=>{
          if(board.length>=20)return $("duetFeedback").textContent="Board full. Ask the host to clear a pick.";
          if(host)addSong(key(t),false);else send({type:"suggest",track:key(t)});
          $("duetSearch").value="";list.replaceChildren();$("duetFeedback").textContent="Suggestion sent.";
        });
      }
    }
    $("duetSearch").oninput=suggest;suggest();
    $("duetAllow").onchange=e=>{if(host){allowRemote=e.target.checked;publish()}};
    $("duetVote").onchange=e=>{if(host){voting=e.target.checked;publish()}};
    $("duetShare").onclick=()=>{
      mine=new Set(api.likes().map(key).filter(k=>k.length<=700).slice(0,30));
      send({type:"compare",likes:[...mine]});renderRoom();
    };
    const match=$("duetMatch");
    match.textContent=mine?"Waiting for your partner to share.":theirs?"Your partner shared favorites. Share yours to compare.":"";
    if(mine&&theirs){
      const common=[...mine].filter(x=>theirs.has(x)), union=new Set([...mine,...theirs]);
      match.textContent=union.size?common.length+" shared out of "+union.size+" distinct favorites · "+Math.round(common.length*100/union.size)+"% overlap":"Neither device shared any favorites.";
      const songs=common.map(lookup).filter(Boolean);
      if(songs.length){
        const names=document.createElement("p");names.textContent=songs.map(t=>t.title).join(" · ");match.append(names);
        action(match,"Save our matches",()=>api.saveList("Duet · shared favorites",songs));
      }
    }
  }
  function receive({ data }) {
    if (typeof data !== "string" || data.length > 50000) return;
    let p;
    try {
      p = JSON.parse(data);
    } catch {
      return;
    }
    if (!p?.type || roomMessage(p)) return;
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
      if (p.type === "enqueue" && t) return addSong(p.track,true);
      if (!allowRemote) return;
      if (p.type === "toggle") toggle();
      if (p.type === "prev") prev();
      if (p.type === "next") next();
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
    c.onmessage = e => {if(channel===c)receive(e)};
    c.onopen = () => {
      if(channel!==c)return;
      renderRoom();
      status("Connected");
      if (host) {
        publish();snapshot();
        loop = setInterval(snapshot, 1500);
      }
    };
    c.onclose = () => {
      if (channel === c) {
        clearInterval(loop);
        resetRoom();status("Disconnected");
      }
    };
  }
  function stop() {
    clearInterval(loop);
    channel?.close();
    pc?.close();
    channel = pc = null;
    resetRoom();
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
    if (!session.localDescription?.sdp?.includes("a=candidate:")) {
      stop();
      status("No network address available. Check local network permissions and try again on the same Wi-Fi.");
      return;
    }
    code = JSON.stringify(session.localDescription);
    if ($("outgoing")) $("outgoing").value = code;
    status(host ? "Share offer, then paste answer" : "Share answer with host");
  }
  function panel(root) {
    root.innerHTML =
      '<h2>Afterhours Connect</h2><p>Pair two trusted devices on the same network. Host shares playing titles and approves queue picks. Remote playback controls start off. Exchange codes privately. They contain network details. No audio is sent.</p><div class="choices"><button id="host">Create offer</button><button id="accept">Answer offer</button><button id="finish">Apply answer</button><button id="disconnect">Disconnect</button></div><textarea id="incoming" placeholder="Paste the other device’s code"></textarea><textarea readonly id="outgoing" placeholder="Your code"></textarea><button id="copyCode">Copy code</button><p id="linkState"></p><article id="guestControls"><h4>Guest controls</h4><div class="choices"><button id="rPrev">Previous</button><button id="rToggle">Play / pause</button><button id="rNext">Next</button><button id="rAdd">Suggest current song</button></div><label><input id="follow" type="checkbox"> Listen along using matching local tracks</label></article><div class="choices"><button id="reaction">♥ React</button><button id="blend">Share favorites for Blend</button></div><p>Blend sends up to 100 favorite titles and artists to your paired device. It saves matching songs there as a playlist.</p>';
    root.insertAdjacentHTML("beforeend",`<article id="duet" hidden><h3>Duet · shared picks</h3>
      <div id="duetHost"><label><input id="duetVote" type="checkbox"> Allow voting</label>
      <label><input id="duetAllow" type="checkbox"> Allow guest playback controls</label></div>
      <p id="duetLabel"></p><input id="duetSearch" type="search" placeholder="Suggest from my library" aria-label="Suggest from my library">
      <div class="airLine" id="duetHits"></div><p role="status" id="duetFeedback"></p><div id="duetBoard"></div>
      <h3>Taste overlap</h3><p>Compare up to 30 favorite titles and artists from each device. Both must share to see the match rate. Disconnect clears the board and comparison. Saved playlists remain.</p>
      <button id="duetShare">Share up to 30 favorites</button><div id="duetMatch"></div></article>`);
    renderRoom();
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
      rAdd: "suggest",
      reaction: "heart",
    }))
      $(id).onclick = () => send({ type, track: key(current()) });
    $("blend").onclick = () =>
      send({ type: "blend", likes: api.likes().slice(0, 100).map(key) });
  }
  return { panel };
}
