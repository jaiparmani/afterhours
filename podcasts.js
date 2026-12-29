// The podcast deck owns a separate element and never writes to the music library.
(() => {
  'use strict';
  const text = v => typeof v === 'string' ? v.trim().slice(0,240) : '';
  const id = v => /^\d{1,17}$/.test(String(v)) ? String(v) : '';
  function source(url) {
    try {
      const u = new URL(String(url).replace(/^http:/i,'https:'));
      return u.protocol === 'https:' && !u.username && !u.password ? u.href : '';
    } catch { return ''; }
  }
  function shows(data) {
    return data.results.filter(r=>r?.kind==='podcast').map(r=>({
      id:id(r.collectionId || r.trackId), name:text(r.collectionName || r.trackName), by:text(r.artistName)
    })).filter(s=>s.id && s.name);
  }
  function episodes(data,show) {
    const seen = new Set();
    return data.results.filter(r=>r?.kind==='podcast-episode' && r.episodeContentType!=='video'
      && String(r.collectionId)===show.id).map(r=>({
        id:id(r.trackId), show:show.name, title:text(r.trackName), url:source(r.episodeUrl),
        at:Date.parse(r.releaseDate)||0
      })).filter(e=>e.id && e.title && e.url && !seen.has(e.id) && seen.add(e.id))
      .sort((a,b)=>b.at-a.at);
  }
  function places(old,e,seconds,ended) {
    const rest = old.filter(x=>x.id!==e.id);
    if (ended || !Number.isFinite(seconds) || seconds<1) return rest;
    return [{...e,pos:Math.floor(seconds)},...rest].slice(0,50);
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = {shows,episodes,places,source};
  if (typeof document === 'undefined') return;

  function node(tag, label, action) {
    const el=document.createElement(tag);
    if (label) el.textContent=label;
    if (action) el.onclick=action;
    return el;
  }
  const music=document.getElementById('audio'), sheet=node('dialog'), entry=node('button','Podcasts');
  entry.id='podcastLaunch';
  document.getElementById('dna').after(entry);
  sheet.id='podcasts';
  sheet.setAttribute('aria-label','Podcasts');
  sheet.innerHTML=`
    <style>
      #podcasts{width:min(96vw,640px);padding:16px;background:#111113;color:white;max-height:90dvh;overscroll-behavior:contain;overflow:auto}
      #podcasts .line,#podcasts form{display:flex;align-items:center;gap:8px}
      #podcasts .line{justify-content:space-between}
      #podcasts button,#podcasts select{border-radius:16px;min-height:44px;background:#262629;padding:9px 13px;color:inherit;font:600 14px system-ui;white-space:normal}
      #podcasts button:hover,#podcasts [aria-pressed=true]{color:#ffb495;background:#36271f}
      #podcasts form input{margin:12px 0;font-size:16px;min-width:0;border:1px solid #ffffff30;color:white}
      #podcasts audio{width:100%;height:48px;display:block;margin:8px auto}
      #podcasts section{background:#212124;border-radius:16px;padding:14px;margin-top:12px;overflow-wrap:anywhere}
      #podcasts h2,#podcasts h3{margin:0;font-weight:700;letter-spacing:-.04em}
      #podcasts h3{font-size:18px;margin:16px 0 6px}
      #podcasts article{padding:5px 0;border-bottom:1px solid #ffffff15}
      #podcasts article button:first-child{flex:1;text-align:left;background:none;padding-left:0;min-width:0;overflow-wrap:anywhere;line-height:1.4}
      #podcasts small{display:block;color:#b4b4ba;font-size:12px;margin-top:4px;font-weight:400}
      #podcasts p{font-size:13px;margin:8px 0}
      #podcasts [hidden]{display:none!important}
      #podcasts button:focus-visible{outline:2px solid #ffb495}
    </style>
    <div class="line"><h2>Podcasts</h2><button data-close>Done</button></div>
    <section hidden><strong></strong><audio controls preload="none"></audio>
      <div class="line"><button data-back>−15s</button>
      <select aria-label="Playback speed"><option value="1">1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option></select>
      <button data-skip>+30s</button></div><p role="alert"></p></section>
    <form><input type="search" aria-label="Search podcasts" placeholder="Search shows" maxlength="120" required><button>Search</button></form>
    <div class="line"><button data-home>My shows</button><button data-refresh>Refresh</button></div>
    <p role="status"></p><div data-list></div>
    <p>Search and refresh use Apple’s India directory. Episodes play from publishers. Follows and listening positions are stored unencrypted in this browser.</p>`;
  document.body.append(sheet);
  const $=s=>sheet.querySelector(s), voice=$('audio'), status=$('[role=status]'), list=$('[data-list]');
  const key='afterhours:podcasts-local-v1';
  let checked={},follows=[],history=[],feed={},active=null,owner=false,lastTick=-1,job=0;
  try {
    const d=JSON.parse(localStorage.getItem(key));
    if (d?.checked && typeof d.checked==="object") checked=d.checked;
    if (Array.isArray(d?.follows)) follows=d.follows.filter(s=>s&&id(s.id)&&text(s.name));
    if (Array.isArray(d?.history)) history=d.history.filter(e=>e&&source(e.url)&&id(e.id));
    if (d?.feed && typeof d.feed==='object') feed=d.feed;
  } catch {}
  function save() {
    try { localStorage.setItem(key,JSON.stringify({follows,history,feed,checked})); }
    catch { status.textContent='Storage unavailable. Changes stay in this tab only.'; }
  }
  function remember(ended=false) {
    if (!active || !voice.readyState || !owner) return;
    history=places(history,active,voice.currentTime,ended || voice.ended);
    save();
  }
  const ms=navigator.mediaSession;
  let previousMeta;
  function report() {
    if (!owner || !ms) return;
    try {
      ms.playbackState=voice.paused?'paused':'playing';
      if (Number.isFinite(voice.duration) && voice.duration>0)
        ms.setPositionState?.({duration:voice.duration,position:Math.min(voice.duration,voice.currentTime),playbackRate:voice.playbackRate});
      else ms.setPositionState?.();
    } catch {}
  }
  function jump(time) {
    if (Number.isFinite(time) && Number.isFinite(voice.duration)) voice.currentTime=Math.min(voice.duration,Math.max(0,time));
  }
  function start() {
    const e=active;
    voice.play().catch(err=>{if(active===e && err.name!=='AbortError') failure();});
  }
  function failure() {
    $('[role=alert]').textContent='This episode could not play. Refresh the show or try another episode.';
  }
  function play(e) {
    if (!source(e.url)) return;
    if (e.id===active?.id && !voice.error) { start(); sheet.scrollTop=0; return; }
    remember();
    voice.pause();
    active=e;
    lastTick=-1;
    const resume=history.find(x=>x.id===e.id)?.pos||0;
    $('section').hidden=false;
    $('strong').textContent=e.title+' · '+e.show;
    $('[role=alert]').textContent='';
    voice.onloadedmetadata=()=>{ if (resume>0 && resume<voice.duration) jump(resume); report(); };
    voice.src=source(e.url);
    voice.defaultPlaybackRate=voice.playbackRate=Number($('select').value);
    start();
    sheet.scrollTop=0;
  }
  voice.onerror=failure;
  voice.onplay=()=>{
    if (!owner) previousMeta=ms?.metadata;
    owner=true;
    music.pause();
    entry.textContent='Ⅱ Podcasts';
    try { if (ms && window.MediaMetadata) ms.metadata=podcastMeta=new MediaMetadata({title:active.title,artist:active.show}); } catch {}
    report();
  };
  music.addEventListener('play',()=>{
    if (!owner) return;
    remember();
    owner=false;
    voice.pause();
    try { if (ms && ms.metadata===podcastMeta) ms.metadata=previousMeta||null; } catch {}
  });
  let podcastMeta=null;
  voice.onplaying=report;
  voice.onpause=()=>{entry.textContent='Podcasts'; remember(); report();};
  voice.onended=()=>{remember(true); report();};
  voice.onseeked=()=>{remember(); report();};
  voice.ontimeupdate=()=>{
    const tick=Math.floor(voice.currentTime/10);
    if (voice.readyState && tick!==lastTick) {lastTick=tick; if (tick>0) remember();report();}
  };
  window.addEventListener('pagehide',()=>remember());
  document.addEventListener('visibilitychange',()=>{if(document.hidden) remember(); report();});
  $('select').onchange=()=>{voice.playbackRate=Number($('select').value); report();};
  $('[data-back]').onclick=()=>jump(voice.currentTime-15);
  $('[data-skip]').onclick=()=>jump(voice.currentTime+30);
  window.AfterhoursPodcasts={
    active:()=>owner,
    remote(name,d={}) {
      if (!owner) return false;
      if (name==='play') start();
      else if (name==='pause') voice.pause();
      else if (name==='seekto') jump(d.seekTime);
      else if (name==='nexttrack'||name==='seekforward') jump(voice.currentTime+(d.seekOffset||30));
      else if (name==='previoustrack'||name==='seekbackward') jump(voice.currentTime-(d.seekOffset||15));
      else return false;
      return true;
    }
  };
  async function directory(path) {
    const ctrl=new AbortController(), timer=setTimeout(()=>ctrl.abort(),12000);
    try {
      const r=await fetch('https://itunes.apple.com/'+path,{credentials:'omit',referrerPolicy:'no-referrer',signal:ctrl.signal});
      if (!r.ok) throw Error();
      return await r.json();
    } finally { clearTimeout(timer); }
  }
  const lookup=async s=>episodes(await directory('lookup?country=IN&entity=podcastEpisode&limit=40&id='+s.id),s);
  function row(label,detail,action) {
    const box=node('article'), open=node('button',label,action);
    box.className='line';
    open.append(node('small',detail));
    box.append(open);
    list.append(box);
    return box;
  }
  function showRow(s) {
    const followed=()=>follows.some(x=>x.id===s.id);
    const toggle=node('button');
    const paint=()=>{
      toggle.textContent=followed()?'Following':'Follow';
      toggle.setAttribute('aria-pressed',String(followed()));
    };
    paint();
    toggle.onclick=()=>{
      if (followed()) {
        follows=follows.filter(x=>x.id!==s.id);
        delete feed[s.id];delete checked[s.id];
      } else follows.push(s);
      save();paint();home();
      if (followed()) refresh([s]);
    };
    row(s.name,s.by||'Episodes',()=>browse(s)).append(toggle);
  }
  function episodeRow(e) {
    const pos=history.find(x=>x.id===e.id)?.pos;
    const detail=pos?'Resume at '+Math.floor(pos/60)+':'+String(pos%60).padStart(2,'0'):e.at?new Date(e.at).toLocaleDateString():'Play';
    row(e.title,e.show+' · '+detail,()=>play(e));
  }
  function home() {
    job++;
    $('input').value='';
    list.replaceChildren();
    status.textContent='';
    if (history.length) {
      list.append(node('h3','Continue listening'));
      history.slice(0,5).forEach(episodeRow);
    }
    if (follows.length) {
      list.append(node('h3','Following'));
      follows.forEach(showRow);
      const latest=follows.flatMap(s=>feed[s.id]||[]).filter(e=>e&&source(e.url)).sort((a,b)=>b.at-a.at);
      if (latest.length) list.append(node('h3','Latest episodes'));
      latest.slice(0,40).forEach(episodeRow);
    } else list.append(node('p','Search for a show and tap Follow to see its latest episodes here.'));
  }
  async function refresh(batch) {
    const me=++job;
    let errors=0;
    status.textContent='Checking for new episodes…';
    for (const [i,s] of batch.entries()) {
      if(i) await new Promise(resolve=>setTimeout(resolve,3500));
      if(me!==job) return;
      try {
        const entries=await lookup(s);
        if(me!==job) return;
        if (!entries.length && feed[s.id]?.length) throw Error('Empty directory result');
        feed[s.id]=entries.slice(0,8);
        checked[s.id]=Date.now();
        save();
      } catch { errors++; }
      if(me!==job) return;
    }
    if ($('input').value.trim()) { status.textContent='';return; }
    home();
    status.textContent=errors?'Some shows could not refresh. Showing saved episodes.':'Up to date';
    save();
  }
  async function browse(s) {
    const me=++job;
    list.replaceChildren();
    status.textContent=s?'Loading episodes…':'Finding shows…';
    try {
      const hits=s?await lookup(s):shows(await directory('search?country=IN&media=podcast&entity=podcast&limit=20&term='+encodeURIComponent($('input').value.trim())));
      if(me!==job) return;
      if(s) showRow(s);
      hits.forEach(s?episodeRow:showRow);
      status.textContent=hits.length?'':s?'No playable episodes found.':'No matching shows.';
    } catch { if(me===job) status.textContent='Directory unavailable. Try again or open My shows.'; }
  }
  $('form').onsubmit=e=>{e.preventDefault();if($('input').value.trim()) browse();};
  $('[data-home]').onclick=home;
  $('[data-refresh]').onclick=()=>{if(follows.length) refresh(follows);else status.textContent='Follow a show to refresh its episodes.';};
  $('[data-close]').onclick=()=>sheet.close();
  sheet.onclose=()=>{job++;remember();};
  function refreshDue() {
    if(!sheet.open || document.hidden || navigator.onLine===false || $('input').value.trim())return;
    const due=follows.filter(s=>Date.now()-(checked[s.id]||0)>=3*3600000);
    if(due.length) refresh(due);
  }
  window.addEventListener('online',refreshDue);
  entry.onclick=()=>{document.getElementById('sidebar').classList.remove('open');home();sheet.showModal();sheet.scrollTop=0;refreshDue();};
})();
