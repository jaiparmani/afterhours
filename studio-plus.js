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
    // Daily Radio. Scores are private to this origin. No changes to the play log.
  function dailyRadio(player, history, allow) {
    const modes = [
      ['Your hour',null,'Favorites and songs you return to around this time'],
      ['Sunday reads',.24,'Low energy for a quiet chapter'],
      ['Deep work',.4,'Steady energy for a coding block'],
      ['Training',.86,'Higher energy for a run or a gym session'],
      ['After midnight',.31,'Familiar voices and softer sounds']
    ];
    const today = () => new Date().toDateString();
    const suggest=()=>{const d=new Date(),h=d.getHours();return h<5||h>=22?4:d.getDay()===0&&h<12?1:0};
    let mode=suggest();
    let seed=0, muted=[], depth=35, day=today();
    try {
      const saved=JSON.parse(localStorage.getItem('ah:radio-v1'));
      if(saved?.day===day && Array.isArray(saved.muted)) muted=saved.muted;
      if([0,35,75].includes(saved?.depth)) depth=saved.depth;
    } catch {}
    const write=()=>{try{localStorage.setItem('ah:radio-v1',JSON.stringify({day,muted,depth}))}catch{player.toast('Radio changes apply to this visit only')}};
    const css=document.createElement('style');
    css.textContent=`
    #plus .airCover{position:relative;isolation:isolate;overflow:hidden;display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:5px;width:100%;text-align:left;box-sizing:border-box;background:radial-gradient(ellipse at 86% 0,#f3aa7a,transparent 32%),linear-gradient(112deg,#211934 10%,#673d91 70%,#dc687c);color:white;border:1px solid #ffffff28;border-radius:20px;padding:20px;margin:14px 0;white-space:normal}
    #plus .airCover:after{content:"";z-index:-1;position:absolute;width:clamp(138px,28%,290px);aspect-ratio:1;right:-4%;top:50%;transform:translateY(-50%);border-radius:50%;background:radial-gradient(circle,#231936 2%,#ffd4a3 2.5% 18%,#180f27 19% 23%,transparent 24%),conic-gradient(#29132e,#ab799b,#191129,#180f22,#83527b,#201327);box-shadow:0 0 0 6px #ffffff1c,0 0 0 16px #ffffff0f,0 0 0 30px #ffffff0c}
    #plus .airCover small{font:750 10px system-ui;letter-spacing:2px;color:#ffe0bf}
    #plus .airCover b{font:800 clamp(22px,4vw,38px)/1.12 system-ui;letter-spacing:-.045em;max-width:72%}
    #plus .airCover span{max-width:68%;font:500 13px/1.45 system-ui;color:#f4eaff}
    #plus .airLine{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:12px 0}
    #plus .airLine button[aria-pressed=true],#plus button.airPlay{background:#e7d4ff;color:#251738}
    #plus .airRow{display:flex;align-items:center;gap:7px;padding:10px 0;border-bottom:1px solid #ffffff17}
    #plus .airRow button{padding:0 10px;min-width:40px}
    #plus .airRow div{flex:1;min-width:0;overflow-wrap:anywhere}
    #plus .airRow small{display:block;color:#c5bbd2;font-size:12px;line-height:1.5}
    #plus .airRow b{font-size:15px}
    #plus .airRow em{color:#edcfae;font:500 12px system-ui}
    #plus .airNote{font:500 13px/1.55 system-ui;color:#cbc2d7}
    `;
    document.head.append(css);
    const refresh=window.afterhoursShelf({
      modes,initial:mode,open,toast:player.toast,
      choose(index,start){
        dayCheck();
        mode=index;
        headline();
        if(start){
          const items=radio(true);
          if(items.length){
            player.play(items,true);
            player.toast('Playing '+modes[mode][0]);
            return;
          }
        }
        open('Radio');
      }
    });
    const headline=()=>refresh(mode);
    headline();
    function dayCheck(){
      if(today()!==day){day=today();muted=[];seed=0;mode=suggest();headline()}
    }
    function radio(quick=false){
      dayCheck();
      const now=Date.now(), hr=new Date(now).getHours();
      const events=history.events().filter(e=>e.listenedSeconds>0 && e.startedAt<=now && now-e.startedAt<90*86400000);
      const stats=new Map(), likes=new Set(player.likes().map(t=>t.id));
      for(const e of events){
        const a=stats.get(e.idTrack)||{seconds:0,hour:0,last:0,skip:0};
        const diff=Math.abs((e.localHour??new Date(e.startedAt).getHours())-hr);
        a.seconds+=Number(e.listenedSeconds);
        if(Math.min(diff,24-diff)<=1 && !e.earlySkip)a.hour++;
        if(e.earlySkip)a.skip++;
        a.last=Math.max(a.last,e.startedAt);
        stats.set(e.idTrack,a);
      }
      const eligible=allow(), pool=active().filter(eligible);
      const seen=new Set(), escape=s=>player.esc(String(s??''));
      const candidates=pool.filter(t=>!seen.has(t.id)&&seen.add(t.id)).map(t=>({t,a:stats.get(t.id),energy:history.feature(t)?.energy}));
      const rules=new Map(), undo=[];
      const key=m=>'ah:station-v1:'+m;
      function preferences(m){
        if(!rules.has(m)){
          try{rules.set(m,new Map(JSON.parse(localStorage.getItem(key(m))||'[]')))}
          catch{rules.set(m,new Map())}
        }
        return rules.get(m);
      }
      function changeRule(id,value,remember=true){
        const prefs=preferences(mode);
        if(remember)undo.push({mode,id,old:prefs.get(id)});
        if(value)prefs.set(id,value);else prefs.delete(id);
        try{localStorage.setItem(key(mode),JSON.stringify([...prefs]))}
        catch{player.toast('Station edits last for this visit only')}
        draw();
      }
      function results(ids){
        const subset=events.filter(e=>ids.has(e.idTrack));
        const known=subset.filter(e=>e.duration>0);
        return subset.length?subset.length+' starts · '+Math.round(100*subset.filter(e=>e.earlySkip).length/subset.length)+'% skips · '+(known.length?Math.round(100*known.filter(e=>!e.earlySkip&&e.listenedSeconds>=e.duration*.8).length/known.length)+'% finished':'lengths unknown'):'No recorded starts';
      }
      function draw(){
        const prefs=preferences(mode);
        const [name,target,hint]=modes[mode], excluded=new Set(muted);
        const ranked=candidates.filter(x=>!excluded.has(x.t.id)&&prefs.get(x.t.id)!=="Never").map(({t,a,energy})=>{
          const liked=likes.has(t.id), fresh=!a&&!liked;
          const measured=target!==null&&Number.isFinite(energy);
          const close=measured?1-Math.abs(energy-target):0;
          let n=17;
          for(const c of day+':'+seed+':'+mode+':'+t.id)n=(Math.imul(n,31)+c.charCodeAt(0))>>>0;
          n=Math.imul(n^(n>>>16),0x45d9f3b)>>>0;
          n=Math.imul(n^(n>>>16),0x45d9f3b)>>>0;
          const vote=prefs.get(t.id);
          const score=(vote==='More'?6:vote==='Less'?-6:0)+(liked?(mode===4?4:2):0)+(a?Math.min(3,Math.log1p(a.seconds/90))+Math.min(3,a.hour)*(mode===0?1.5:.35)-Math.min(5,a.skip*1.5)-(now-a.last<3600000?4:0):0)+(measured?8*(close-.45):0)+n/4294967296*2;
          const reason=[vote?('You chose '+vote):'',measured?Math.round(energy*100)+'% energy':'',liked?'Favorite':'',a?.hour?a.hour+' plays near this hour':a?Math.max(0.1,Math.round(a.seconds/6)/10)+' min in 90 days':fresh?'No plays logged in 90 days':''].filter(Boolean).join(' · ');
          return {t,score,fresh,reason};
        }).sort((a,b)=>b.score-a.score);
        const list=[];
        while(ranked.length&&list.length<15){
          const newSlot=Math.round((list.length+1)*depth/100)>Math.round(list.length*depth/100);
          const spaced=x=>!list.slice(-2).some(y=>y.t.artist===x.t.artist);
          let i=ranked.findIndex(x=>x.fresh===newSlot&&spaced(x));
          if(i<0)i=ranked.findIndex(x=>x.fresh===newSlot);
          if(i<0)i=ranked.findIndex(spaced);
          list.push(ranked.splice(Math.max(0,i),1)[0]);
        }
        const items=list.map(x=>x.t);
        if(quick)return items;
        const controls=(key,labels,selected)=>labels.map(([value,label])=>'<button data-'+key+'="'+value+'" aria-pressed="'+(selected===value)+'">'+label+'</button>').join('');
        content.innerHTML='<div class="airCover"><small>DAILY RADIO / '+items.length+' TRACKS</small><b>'+name+'</b><span>'+hint+'</span></div>'+
        '<div class="airLine">'+controls('station',modes.map(([label],i)=>[i,label]),mode)+'</div>'+
        '<div class="airLine"><span class="airNote">Discovery</span>'+controls('depth',[[0,'Familiar'],[35,'Blend'],[75,'Explore']],depth)+'</div>'+
        '<div class="airLine">'+(items.length?'<button class="airPlay" id="airStart">▶ Play station</button><button id="airSave">Save playlist</button><button id="airMix">Remix</button>':'')+(muted.length?'<button id="airUndo">Undo snooze</button>':'')+'</div>'+
        '<div class="airNote">'+(!items.length?'No picks available. Reset station preferences, undo snoozes or add tracks to this library. ':!events.length?'Starting with your library until you log some plays. ':'')+
        (target!==null&&!candidates.some(x=>Number.isFinite(x.energy))?'Energy unavailable. Using history and favorites. ':'')+
        'Your existing queue takes priority after the first song. Tap − to snooze a pick for today.</div>'+
        '<details class="airNote"><summary>How this station works</summary>Radio looks back 90 days. Favorites, listening time and plays within one hour of now lift songs. Early skips and plays in the last hour lower them. Energy targets use analyzed tracks when possible. Familiar, Blend and Explore aim for 0%, 35% and 75% unheard non-favorites, filling gaps from the rest. Discovery and snoozes stay on this device.</details>'+
        list.map(({t,reason},i)=>'<div class="airRow"><button data-hear="'+i+'" aria-label="Play '+escape(t.title)+'">▶</button><div><b>'+escape(t.title)+'</b><small>'+escape(t.artist)+'</small><em>'+reason+'</em><details class="airNote"><summary>Teach station</summary><div class="airLine">'+['More','Less','Never'].map(v=>'<button data-row="'+i+'" data-teach="'+v+'">'+v+'</button>').join('')+'</div></details></div><button data-mute="'+i+'" aria-label="Snooze '+escape(t.title)+' for today">−</button></div>').join('');
        const preferencesBox=document.createElement('details');
        preferencesBox.className='airNote';
        const edited=[...prefs];
        preferencesBox.innerHTML='<summary>Station preferences ('+edited.length+') · Compare history</summary><p>More and Less adjust the ranking. Never removes a song from this station only. Changes stay in this browser.</p>'+
          edited.map(([id,v],i)=>'<div class="airRow"><div>'+escape(pool.find(t=>t.id===id)?.title||'Unavailable track')+' · '+escape(v)+'</div><button data-forget="'+i+'">Reset</button></div>').join('')+
          '<p>Previous 90 days for the songs in this set<br>'+results(new Set(items.map(t=>t.id)))+'</p><p>All favorite songs<br>'+results(likes)+'</p>These are past plays from all sources. Completion means at least 80% heard without an early skip, among known lengths.';
        content.querySelector('.airNote:not(span)').before(preferencesBox);
        preferencesBox.querySelectorAll('[data-forget]').forEach(b=>b.onclick=()=>changeRule(edited[b.dataset.forget][0],null));
        const recentUndo=undo.findLastIndex(u=>u.mode===mode);
        if(recentUndo>=0){
          const back=document.createElement('button');
          back.textContent='Undo station edit';back.id='undoStation';
          back.onclick=()=>{const [u]=undo.splice(recentUndo,1);changeRule(u.id,u.old,false)};
          preferencesBox.before(back);
        }
        content.querySelectorAll('[data-teach]').forEach(b=>b.onclick=()=>changeRule(items[b.dataset.row].id,b.dataset.teach));
        content.querySelectorAll('[data-station]').forEach(b=>b.onclick=()=>{mode=+b.dataset.station;headline();draw()});
        content.querySelectorAll('[data-depth]').forEach(b=>b.onclick=()=>{depth=+b.dataset.depth;write();draw()});
        content.querySelectorAll('[data-mute]').forEach(b=>b.onclick=()=>{muted.push(items[b.dataset.mute].id);write();draw()});
        content.querySelectorAll('[data-hear]').forEach(b=>b.onclick=()=>player.play([items[b.dataset.hear]]));
        if($('airUndo'))$('airUndo').onclick=()=>{muted.pop();write();draw()};
        if(!items.length)return;
        $('airMix').onclick=()=>{seed++;draw()};
        $('airStart').onclick=()=>{player.play(items,true);hub.close()};
        $('airSave').onclick=()=>{player.saveList(name+' · '+day,items);$('airSave').textContent='Saved ✓';$('airSave').disabled=true};
      }
      return draw();
    }
    return radio;
  }
  // Calendar boundaries are local midnights, including across daylight-saving changes.
  function pulsePanel(player, history, eligible) {
    const now = Date.now(), midnight = new Date(now);
    midnight.setHours(0,0,0,0);
    const day = offset => new Date(midnight.getFullYear(),midnight.getMonth(),midnight.getDate()+offset);
    const label = d => d.toLocaleDateString('en',{day:'numeric',month:'short',year:'numeric'});
    const events = history.events().filter(e=>e.listenedSeconds>0 && e.startedAt>0 && e.startedAt<=now).sort((a,b)=>a.startedAt-b.startedAt);
    const escape = s => player.esc(String(s??''));
    const library = new Map(player.tracks().filter(eligible).map(t=>[t.id,t]));
    const earliest = events[0]?.startedAt || now;
    let end=0, selection=41, mix=0;
    function paint(){
      const buckets=Array.from({length:42},(_,i)=>({date:day(end-41+i),rows:[],seconds:0}));
      let i=0;
      for(const e of events){
        if(e.startedAt<buckets[0].date)continue;
        while(i<41 && e.startedAt>=buckets[i+1].date)i++;
        if(i===41 && e.startedAt>=+day(end+1))break;
        buckets[i].rows.push(e);
        buckets[i].seconds+=Number(e.listenedSeconds);
      }
      const peak=Math.max(1,...buckets.map(b=>b.seconds));
      const week=(start,stop)=>profile(buckets.slice(start,stop).flatMap(b=>b.rows),0,now);
      const recent=week(35,42), prior=week(28,35);
      const last=new Map(prior.artists);
      const gains=recent.artists.map(([name,s])=>[name,s-(last.get(name)||0)]).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]);
      const activeIds=new Set(recent.songs.map(x=>x.id));
      const old=week(0,35).songs.filter(x=>!activeIds.has(x.id));
      const selected=buckets[selection];
      const rows=mix===0?selected.rows.map(e=>({id:e.idTrack,title:e.title,artist:e.artist,seconds:e.listenedSeconds})):mix===1?recent.songs:old;
      const playable=rows.map(r=>library.get(r.id)).filter(Boolean).slice(0,50);
      const title=[label(selected.date),'Weekly favorites','Lost rotation'][mix];
      const summary=recent.plays && prior.plays
        ? (gains.length?'Gaining listening time · '+gains.slice(0,3).map(([name,s])=>escape(name)+' +'+duration(s)).join(' · '):'No artist gained time this week.')
        :'Log plays in both weeks to compare artists.';
      content.innerHTML='<div class="airCover"><small>PULSE / SIX WEEKS</small><b>'+duration(recent.seconds)+'</b><span>Final 7 days · '+recent.songs.length+' tracks</span></div>'+
        '<div class="airLine"><button id="pulsePrev" '+(earliest>=+buckets[0].date?'disabled':'')+'>Earlier</button><button id="pulseNext" '+(!end?'disabled':'')+'>Later</button><span class="airNote">'+label(buckets[0].date)+' – '+label(buckets[41].date)+'</span></div>'+
        '<p class="airNote">Brighter days mean more listening. Tap a date to replay it.</p>'+
        '<div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px">'+buckets.slice(0,7).map(b=>'<small style="text-align:center">'+b.date.toLocaleDateString('en',{weekday:'short'})+'</small>').join('')+
        buckets.map((b,i)=>'<button data-pulse-day="'+i+'" aria-label="'+label(b.date)+', '+duration(b.seconds)+'" aria-pressed="'+(!mix&&selection===i)+'" style="padding:0;width:100%;min-width:0;border-radius:10px;color:white;background:rgba(181,100,80,'+(.09+.76*Math.sqrt(b.seconds/peak))+');border:2px solid '+(!mix&&selection===i?'#ffc299':'transparent')+'">'+b.date.getDate()+'</button>').join('')+'</div>'+
        '<p class="airNote">Final 7 days vs previous 7 · '+duration(recent.seconds)+' vs '+duration(prior.seconds)+'<br>'+summary+'</p>'+
        '<div class="airLine">'+['Day','Top tracks','Lost rotation'].map((s,i)=>'<button data-pulse-mix="'+i+'" aria-pressed="'+(mix===i)+'">'+s+'</button>').join('')+'</div>'+
        '<h3>'+title+'</h3><p class="airNote">'+['Starts in time order, including repeats.','Ranked by time heard in the final seven days.','Played earlier in these six weeks but absent in the final seven days.'][mix]+' Based on available history only.</p>'+
        (playable.length?'<div class="airLine"><button id="pulsePlay" class="airPlay">Play '+playable.length+'</button><button id="pulseSave">Save playlist</button></div>':'')+
        (rows.length?'<p class="airNote">Play and save use up to 50 available tracks.</p><div id="pulseList"></div>':'<p class="airNote" id="pulseList">No plays here yet. Try a brighter day or another mix.</p>');
      const list=$('pulseList');
      let start=0;
      function more(){
        const chunk=rows.slice(start,start+50);
        list.insertAdjacentHTML('beforeend',chunk.map((r,i)=>'<div class="airRow"><div><b>'+escape(r.title)+'</b><small>'+escape(r.artist)+' · '+duration(r.seconds)+'</small></div>'+(library.has(r.id)?'<button data-pulse-song="'+(start+i)+'" aria-label="Play '+escape(r.title)+'">▶</button>':'<small>Unavailable</small>')+'</div>').join(''));
        start+=chunk.length;
        if(start<rows.length)list.insertAdjacentHTML('beforeend','<button id="pulseMore">More tracks</button>');
      }
      more();
      list.onclick=e=>{
        if(e.target.id==='pulseMore'){e.target.remove();more();return}
        const row=rows[e.target.dataset.pulseSong], song=row&&library.get(row.id);
        if(song)player.play([song]);
      };
      $('pulsePrev').onclick=()=>{end-=42;selection=41;paint()};
      $('pulseNext').onclick=()=>{end=Math.min(0,end+42);selection=41;paint()};
      content.querySelectorAll('[data-pulse-day]').forEach(b=>b.onclick=()=>{selection=+b.dataset.pulseDay;mix=0;paint()});
      content.querySelectorAll('[data-pulse-mix]').forEach(b=>b.onclick=()=>{mix=+b.dataset.pulseMix;paint()});
      if(playable.length){
        $('pulsePlay').onclick=()=>{player.play(playable);hub.close()};
        $('pulseSave').onclick=()=>{player.saveList('Pulse · '+title+(mix?' · '+label(buckets[41].date):''),playable);$('pulseSave').textContent='Saved ✓';$('pulseSave').disabled=true};
      }
    }
    paint();
  }
  function eras(player, journal) {
    const now=Date.now(), esc=s=>player.esc(String(s??''));
    const events=journal.events().filter(e=>e.startedAt>0 && e.startedAt<=now && e.listenedSeconds>0).sort((a,b)=>a.startedAt-b.startedAt);
    const available=player.tracks().filter(radioEligible());
    const library=new Map(available.map(t=>[t.id,t]));
    const month=t=>{const d=new Date(t);return d.getFullYear()*12+d.getMonth()};
    const label=m=>new Date(Math.floor(m/12),m%12,1).toLocaleDateString('en',{month:'long',year:'numeric'});
    const groups=new Map();
    for(const e of events){
      const m=month(e.startedAt);
      if(!groups.has(m))groups.set(m,[]);
      groups.get(m).push(e);
    }
    const months=[...groups.keys()].reverse();
    let selected=months[0]??month(now);
    const noteKey='afterhours:era-notes-v1';
    function render(){
      const rows=groups.get(selected)||[], previous=groups.get(selected-1)||[];
      const p=profile(rows,0,now), q=profile(previous,0,now);
      const prior=new Map(q.artists);
      const gains=p.artists.map(([name,s])=>[name,s-(prior.get(name)||0)]).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]);
      const sessions=[];
      let end=0;
      for(const e of rows){
        if(!sessions.length||e.startedAt-end>1800000)sessions.push([]);
        sessions.at(-1).push(e);
        end=Math.max(end,e.startedAt+Number(e.listenedSeconds)*1000);
      }
      const albumKey=t=>JSON.stringify([t.albumArtist||t.artist,t.album]);
      const albums=new Map(), heard=new Set(events.map(e=>e.idTrack));
      for(const t of available){
        if(!t.album||t.demo)continue;
        const k=albumKey(t);
        if(!albums.has(k))albums.set(k,[]);
        albums.get(k).push(t);
      }
      const crates=[...new Set(rows.map(e=>library.get(e.idTrack)).filter(Boolean).map(albumKey))]
        .map(k=>albums.get(k)?.filter(t=>!heard.has(t.id))).filter(a=>a?.length);
      let note='';
      try {note=JSON.parse(localStorage.getItem(noteKey)||'{}')[selected]||''}catch{}
      const title=p.artists.length?p.artists[0][0]+' era':'Your listening eras';
      const sets=[];
      function set(name,items,detail){
        const tracks=items.map(r=>library.get(r.idTrack)).filter(Boolean);
        const i=sets.push({name,items,tracks})-1;
        return '<section style="margin:12px 0;padding:16px;background:#ffffff08;border:1px solid #ffffff14;border-radius:18px;overflow-wrap:anywhere"><b>'+esc(name)+'</b><p class="airNote">'+esc(detail)+'</p><div class="airLine">'+(tracks.length?'<button data-era-play="'+i+'">▶ Play '+tracks.length+'</button><button data-era-save="'+i+'">Save playlist</button>':'')+'</div><details data-era-list="'+i+'"><summary>'+items.length+' tracks or starts</summary></details></section>';
      }
      const stamp=e=>new Date(e.startedAt).toLocaleString('en',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'});
      const rises=previous.length?gains.slice(0,3).map(([artist,s])=>set(artist,rows.filter(e=>e.artist===artist),'Up '+duration(s)+' from '+label(selected-1))).join(''):'';
      const picks=crates.slice(0,5).map(a=>set(a[0].album,a.map(t=>({idTrack:t.id,title:t.title,artist:t.artist})),(a[0].albumArtist||a[0].artist)+' · no starts for these tracks in available history')).join('');
      content.innerHTML='<div class="airCover"><small>MUSIC DNA / '+label(selected).toUpperCase()+'</small><b style="overflow-wrap:anywhere">'+esc(title)+'</b><span>'+duration(p.seconds)+' · '+p.plays+' starts · '+p.artists.length+' artists</span></div>'+
        '<div class="airLine"><label>Month <select aria-label="Listening month" id="eraMonth">'+(months.length?months:[selected]).map(m=>'<option value="'+m+'" '+(m===selected?'selected':'')+'>'+label(m)+'</option>').join('')+'</select></label></div>'+
        '<div class="airNote">Named for the artist you heard longest. Only months with recorded plays are listed. Current and partial months can understate listening.</div>'+
        (rows.length?'<p>Night listening '+pct(p.night)+' · Repeat starts '+pct(p.replay)+' · '+(p.bpm?p.bpm+' BPM':'Tempo unknown')+'</p>'+
        '<div class="airLine"><input maxlength="220" id="eraNote" aria-label="Memory for this month" placeholder="A memory from this month" style="min-width:0;padding:12px;flex:1"><button id="eraKeep">Save note</button></div><small class="airNote">Notes stay unencrypted in this browser. Save an empty note to delete it.</small>'+
        set('Monthly replay',p.songs.slice(0,25).map(t=>({idTrack:t.id,title:t.title,artist:t.artist,listenedSeconds:t.seconds})),'Top 25 by time heard. Playback skips unavailable tracks and respects your queue.')+
        '<h3>Artist breakthroughs</h3>'+(rises||'<p class="airNote">'+(previous.length?'No artist gained listening time.':'No recorded plays in the preceding month.')+'</p>')+
        '<h3>Unheard album tracks</h3>'+(picks||'<p class="airNote">No unheard tracks found on matching library albums.</p>')+
        '<h3>Replay a session</h3><p class="airNote">A gap of over 30 minutes after estimated listening ends starts a new session. Sessions split at month boundaries.</p><div id="eraSessions"></div>':'<p>Play a track to begin your first era.</p>');
      $('eraMonth').onchange=e=>{selected=+e.target.value;render()};
      if(!rows.length)return;
      $('eraNote').value=note;
      $('eraNote').oninput=()=>$('eraKeep').textContent='Save note';
      $('eraKeep').onclick=()=>{
        try{
          const notes=JSON.parse(localStorage.getItem(noteKey)||'{}'), value=$('eraNote').value.trim();
          if(value)notes[selected]=value;else delete notes[selected];
          localStorage.setItem(noteKey,JSON.stringify(notes));
          $('eraKeep').textContent=value?'Saved ✓':'Removed';
        }catch{player.toast('Could not save this note')}
      };
      let count=sessions.length;
      function more(){
        const host=$('eraSessions');
        for(let stop=Math.max(0,count-10);count>stop;){
          const run=sessions[--count];
          host.insertAdjacentHTML('beforeend',set(stamp(run[0]),run,duration(run.reduce((s,e)=>s+Number(e.listenedSeconds),0))+' · '+run[0].title));
        }
        if(count)host.insertAdjacentHTML('beforeend','<button id="eraMore">Earlier sessions</button>');
        host.querySelector('#eraMore')?.addEventListener('click',e=>{e.target.remove();more()});
        content.querySelectorAll('details[data-era-list]:not([data-ready])').forEach(el=>{
          el.dataset.ready='1';
          el.ontoggle=()=>{
            if(!el.open||el.childElementCount>1)return;
            el.insertAdjacentHTML('beforeend',sets[el.dataset.eraList].items.map(e=>'<div class="airRow"><div><b>'+esc(e.title)+'</b><small>'+esc(e.artist)+(e.startedAt?' · '+stamp(e):'')+(e.listenedSeconds?' · '+duration(e.listenedSeconds):'')+(!library.has(e.idTrack)?' · unavailable':'')+'</small></div></div>').join(''));
          };
        });
        content.querySelectorAll('[data-era-play]').forEach(b=>b.onclick=()=>{player.play(sets[b.dataset.eraPlay].tracks,true);hub.close()});
        content.querySelectorAll('[data-era-save]').forEach(b=>b.onclick=()=>{const a=sets[b.dataset.eraSave];player.saveList(label(selected)+' · '+a.name,a.tracks);b.disabled=true;b.textContent='Saved ✓'});
      }
      more();
    }
    render();
  }
  let curve=[30,82,45], tempo='', pins=new Map(), arcLength=8;
  function arc(player){
    const esc=s=>player.esc(String(s??''));
    const pool=active().filter(radioEligible()).map(t=>({t,f:feat(t)})).filter(x=>x.f&&!x.f.estimated&&Number.isFinite(x.f.energy));
    const lookup=new Map(pool.map(x=>[x.t.id,x]));
    const plan=[];
    let roll=0;
    const energy=x=>Math.round(100*x.f.energy);
    const bpm=x=>x.f.bpm>0?Math.round(x.f.bpm):null;
    const target=i=>{
      const t=i/Math.max(1,Math.min(arcLength,pool.length)-1)*2;
      return Math.round(t<=1?curve[0]+(curve[1]-curve[0])*t:curve[1]+(curve[2]-curve[1])*(t-1));
    };
    function rebuild(){
      plan.length=0;
      const used=new Set();
      for(const [i,id] of pins){
        if(!lookup.has(id)||i>=Math.min(arcLength,pool.length)||used.has(id))pins.delete(i);
        else used.add(id);
      }
      for(let i=0;i<Math.min(pool.length,arcLength);i++){
        const prev=plan.at(-1);
        let winner=lookup.get(pins.get(i)), low=Infinity;
        if(!winner)for(const x of pool){
          if(used.has(x.t.id))continue;
          const beat=Number(tempo)|| (prev&&bpm(prev));
          const cost=Math.abs(target(i)-energy(x))+(beat?(bpm(x)?Math.abs(beat-bpm(x))*.4:12):0)+(prev?.t.artist===x.t.artist?9:0)+(roll?Math.random()*10:0);
          if(cost<low){low=cost;winner=x}
        }
        if(!winner)break;
        plan.push(winner);used.add(winner.t.id);
      }
      paint();
    }
    function paint(){
      const chart=plan.map((x,i)=>'<i style="flex:1;height:'+Math.max(2,energy(x))+'%;background:'+(pins.has(i)?'#ffcf88':'#b198fc')+';border-radius:6px 6px 0 0"></i>').join('');
      content.innerHTML='<div class="airCover"><small>SET DESIGN / '+pool.length+' ANALYZED</small><b>Energy arc</b><span>Shape a set from measured tracks.</span></div>'+
        '<div class="airLine">'+['Start','Peak / dip','End'].map((label,i)=>'<label style="flex:1;min-width:78px">'+label+' <output>'+curve[i]+'</output><input data-arc="'+i+'" style="width:100%" type="range" min="0" max="100" value="'+curve[i]+'"></label>').join('')+'</div>'+
        '<div class="airLine"><label>Target BPM <input id="arcTempo" type="number" min="50" max="220" placeholder="Auto" value="'+tempo+'" style="width:90px;padding:8px"></label><button id="arcRebuild">Rebuild</button><button id="arcClear">Unpin all</button></div>'+
        '<div class="airNote">Up to eight tracks. Closer energy and tempo rank higher. Pins hold their positions when you rebuild. BPM is a preference and never changes playback speed.</div>'+
        (plan.length?'<div aria-hidden="true" style="height:84px;display:flex;gap:5px;align-items:end;margin:16px 0">'+chart+'</div><div class="airLine"><button id="arcPlay" class="airPlay">Play set</button><button id="arcSave">Save playlist</button></div>':'<p>Analyze tracks in Music DNA to start building a set.</p><button id="arcDNA">Open Music DNA</button>')+
        plan.map((x,i)=>{
          const last=plan[i-1], change=last&&bpm(last)&&bpm(x)?bpm(x)-bpm(last):null;
          return '<div class="airRow"><button data-audition="'+i+'" aria-label="Play '+esc(x.t.title)+'">▶</button><div><b>'+esc(x.t.title)+'</b><small>'+esc(x.t.artist)+' · '+(bpm(x)||'—')+' BPM · '+esc(x.f.key||'Key unknown')+'</small><em>Energy '+energy(x)+' / target '+target(i)+(change==null?'':' · '+(change>=0?'+':'')+change+' BPM')+'</em></div><button data-pin="'+i+'" aria-pressed="'+pins.has(i)+'">'+(pins.has(i)?'Unpin':'Pin')+'</button></div>';
        }).join('');
      content.querySelectorAll('[data-arc]').forEach(b=>b.oninput=()=>{curve[b.dataset.arc]=Number(b.value);b.previousElementSibling.textContent=b.value});
      $('arcTempo').oninput=e=>{tempo=e.target.value?Math.min(220,Math.max(50,Number(e.target.value))):''};
      $('arcRebuild').onclick=()=>{roll++;rebuild()};
      $('arcClear').onclick=()=>{pins.clear();rebuild()};
      if(!plan.length){$('arcDNA').onclick=()=>open('DNA');return}
      content.querySelectorAll('[data-pin]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.pin);if(pins.has(i))pins.delete(i);else pins.set(i,plan[i].t.id);paint()});
      content.querySelectorAll('[data-audition]').forEach(b=>b.onclick=()=>player.play([plan[b.dataset.audition].t]));
      $('arcPlay').onclick=()=>{player.play(plan.map(x=>x.t),true);hub.close()};
      $('arcSave').onclick=()=>{player.saveList('Energy arc · '+curve.join(' / '),plan.map(x=>x.t));$('arcSave').textContent='Saved ✓';$('arcSave').disabled=true};
    }
    rebuild();
  }
  async function tasteJournal(){
    content.textContent='Opening your taste journal…';
    try{
      const {journalView}=await import('./taste-journal.mjs');
      if(page==='Journal' && hub.open)journalView({root:content,player:api,log:log,eligible:radioEligible(),site:'afterhours'});
    }catch{
      if(page==='Journal')content.textContent='Could not open the journal. Check your connection and reopen this tab.';
    }
  }
  const radioEligible=() => () => true;
  const pulse=()=>pulsePanel(api,log,radioEligible());
  const radio=dailyRadio(api,log,radioEligible);
  const tabs = [
    "DNA", "Journal", "Radio", "Pulse", "Eras", "Arc",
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
      DNA: dna, Journal: tasteJournal, Radio: radio, Pulse: pulse, Arc: () => arc(api), Eras: () => eras(api,log),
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
      ["✦", "Taste Journal", "Explore monthly and yearly listening, replay your top tracks, and keep dated notes.", "Journal", "Open each finding to see recorded plays. Manual entries stay in local storage. Encrypt a portable backup to restore them on this same site."],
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
      ["∿", "Energy arc", "Set three energy targets, choose a tempo and pin your favorite transitions.", "Arc", "Rebuild changes unpinned slots. Each transition shows its tempo change when both tracks have measured tempos. Pins last for this visit."],
      ["◷", "Listening eras", "Revisit a month, see which artists rose and save a past session.", "Eras", "Listening time names each era. Album suggestions exclude tracks in the available history. Notes stay in local browser storage without encryption."],
      ["▦", "Pulse · Listening calendar", "Tap a day to replay it or save its songs. Top tracks and Lost rotation cover the selected six-week window.", "Pulse", "Days use local start times. Compare the final seven days with the previous seven. Lost rotation collects songs from the first five weeks that you did not start in the last week. Play and save use the first 50 available tracks."],
      ["◉", "Daily Radio", "Choose Your hour, Sunday reads, Deep work, Training or After midnight. Tune discovery, snooze a pick until tomorrow or save a playlist.", "Radio", "The last 90 days of listening, favorites, early skips and measured energy shape your station. Familiar, Blend and Explore aim for 0%, 35% and 75% tracks with no recent plays that are outside your favorites. The rest of your library fills gaps."],
      ["◉", "Listening room", "Tap the vinyl to play or pause. Drag across the waveform or timeline to seek. Tap a synced lyric to jump to that line.", "Room", "Mark saves a position on this browser. Set A and B at least half a second apart to repeat a passage. Seeking outside clears the loop. Track-end sleep and A–B looping cancel each other. Streams use a timeline."],
      ["⇄", "Mix lab", "Alternates favorites with tracks outside your recent history and tries to vary the artist. Remix makes a new selection.", "Mix", "The mix uses up to 20 unique tracks. Recently played songs fill remaining spaces. If personal tracks are available, demos drop out. Save playlist keeps the selection. Manual queue items keep priority."],
      ["↶", "Replay · Time machine", "Pick a date to see starts in chronological order. Replay day plays available tracks in that order.", "Replay", "A memory capsule belongs to the selected song. Notes and photos stay in local browser storage without separate encryption. Clearing site data can erase them."],
      ["✧", "Music map", "Tempo sets the angle, energy sets distance from the center and musical key sets color. Gray dots lack analysis.", "Map", "The map shows up to 1,200 tracks. Drag to rotate and tap a dot to play. Perspective changes apparent distances. Gray dots use placeholder positions."],
      ["∞", "Infinite DJ", "Builds a set of up to 40 tracks with energy measurements. Each next pick favors similar tempo, energy and compatible keys.", "DJ", "Tap cadence to set a workout BPM. The DJ gives closer tempos extra weight and leaves out tracks without BPM. It orders songs without changing their recorded speed."],
      ["✺", "Worlds", "Swipe or select a scene. Freeze pauses the motion while the music keeps playing.", "Worlds", "Supported local tracks use a volume pattern sampled during analysis. When no samples are available the scene moves on its own. The colors follow the estimated key when available."],
      ["♫", "Studio · Karaoke and pitch", "Render mix applies temporary effects to supported local audio. Center cut reduces sound shared by both stereo channels, including some instruments.", "Studio", "Use headphones and choose a target note. The microphone score measures pitch closeness to that note across octaves. It does not compare your entire performance to the singer. Word timing is estimated from synced lines."],
      ["◴", "Sessions · Focus and drive", "Deep work runs for 25 minutes and Sunday ritual for 45. Lower-energy tracks go first and playback pauses at the end.", "Sessions", "Background tabs can delay timers. Drive mode offers large controls. Set it up while stationary. Optional voice recognition may use your browser provider’s servers."],
      ["⇆", "Connect · Duet and Blend", "Pair two trusted devices on the same network. The host creates an offer. The guest answers it. The host applies the answer.", "Connect", "In Duet, each person gets one vote per song. Only the host adds picks to the queue and can enable guest controls. Both can opt in to compare up to 30 favorites each. Overlap counts shared title and artist pairs divided by all distinct pairs. Listen along matches local titles and artists, so timing can drift. Blend shares up to 100 favorite titles and artists when requested. Keep codes private and disconnect when finished."]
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
    const journalButton=document.createElement('button');
    journalButton.textContent='Open Taste Journal ↗';
    journalButton.id='openJournal';
    journalButton.className='airPlay';
    journalButton.onclick=()=>open('Journal');
    content.querySelector('.dnaHero').after(journalButton);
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
  let tail = null, fadeFrame, gain = 1, outgoing = 1, fade = 1;
  function applyVolume() {
    const base = api.volume();
    if (tail) {
      tail.volume = base * outgoing * (1 - fade);
      tail.muted = audio.muted;
    }
    audio.volume = base * gain * fade;
  }
  const level = window.afterhoursAutoLevel?.({
    audio, current, feature: feat, toast,
    apply(value) { gain = value; applyVolume(); },
  });
  audio.addEventListener("volumechange", () => {
    if (tail) tail.muted = audio.muted;
  });
  function cancel() {
    if (!tail) return;
    cancelAnimationFrame(fadeFrame);
    tail.pause();
    tail.removeAttribute("src");
    tail = null;
    fade = 1;
    applyVolume();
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
        outgoing = gain;
        fade = 0;
        next();
        const begin = performance.now(),
          incoming = current();
        function ramp() {
          if (!tail) return;
          if (current() !== incoming) return cancel();
          const f = Math.min(1, (performance.now() - begin) / (1000 * left));
          fade = f;
          applyVolume();
          if (f === 1) return cancel();
          fadeFrame = requestAnimationFrame(ramp);
        }
        ramp();
      })
      .catch(cancel);
  });
  return {
    open,
    applyVolume,
    change(t) {
      log.change(t);
      level?.change();
      FX.change(t);
      status();
      if (t) log.scan([t]);
      if (!djList.includes(t)) djOn = false;
    },
    status,
    log,
  };
}
