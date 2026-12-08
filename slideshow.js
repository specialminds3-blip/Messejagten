'use strict';
const BASE='https://okpjptrfelurdhozcwgm.supabase.co',KEY='sb_publishable_hoV9qSssWgGZflf5F12C0Q_T_R1xLAE';
const $=id=>document.getElementById(id);
let slides=[],current=null,front=0,playing=true,ready=false,serial=0,pending=null,busy=false,remaining=5000,clock=performance.now(),selected=null,delay=null;
let active=null, preload=null, retryAfter=0; const cache=new Map();
function stopPreload(){if(preload){preload.controller.abort();preload=null}}
function trimCache(){while(cache.size>8){const id=[...cache.keys()].find(id=>id!==current?.id&&id!==pending?.id&&id!==preload?.item.id);if(!id)break;URL.revokeObjectURL(cache.get(id).url);cache.delete(id)}}
async function loadEntry(item,signal){
 const cached=cache.get(item.id);if(cached?.path===item.billede_sti)return cached;
 const url=await signed(item.billede_sti,signal), response=await fetch(url,{signal});
 if(!response.ok)throw Error('Billedserver: HTTP '+response.status);
 const blob=await response.blob();if(signal.aborted)throw Error('Afbrudt');
 const objectURL=URL.createObjectURL(blob);
 try{const image=new Image();image.src=objectURL;await image.decode();if(signal.aborted||!slides.some(x=>x.id===item.id&&x.billede_sti===item.billede_sti))throw Error('Afbrudt');const entry={url:objectURL,path:item.billede_sti};cache.set(item.id,entry);trimCache();return entry}catch(e){URL.revokeObjectURL(objectURL);throw e}
}
function warm(){
 if(!playing||!ready||pending||!current||slides.length<2||($('rankingDialog').open||$('teamDialog').open)||performance.now()<retryAfter)return;
 const i=slides.findIndex(x=>x.id===current.id),item=slides[(i+1)%slides.length];
 if(cache.get(item.id)?.path===item.billede_sti||preload?.item.id===item.id)return;
 stopPreload();const controller=new AbortController(), job={item,controller};preload=job;
 const timer=setTimeout(()=>controller.abort(),20000);
 job.promise=loadEntry(item,controller.signal).catch(()=>{retryAfter=performance.now()+2000;return null}).finally(()=>{clearTimeout(timer);if(preload===job)preload=null});
}
function cancel(){if(active)active.abort();active=null}
function prune(){for(const [id,entry] of cache){if(!slides.some(x=>x.id===id&&x.billede_sti===entry.path)){URL.revokeObjectURL(entry.url);cache.delete(id)}}}
async function req(path,body={},signal){const r=await fetch(BASE+path,{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',signal});const d=await r.json();if(!r.ok)throw Error(d.message||d.error||'HTTP '+r.status);return d}
const rpc=(name,body={})=>req('/rest/v1/rpc/'+name,body);
let eventId='',generation=0;
async function loadEvents(){try{const rows=await rpc('hent_slideshow_arrangementer_v101');if(!Array.isArray(rows))throw Error('Uventet svar');const select=$('eventSelect');const previous=eventId;select.replaceChildren(new Option('Vælg arrangement',''));for(const e of rows)select.add(new Option(e.titel,e.id));if(previous&&rows.some(e=>e.id===previous)){select.value=previous;return}const saved=localStorage.getItem('messejagt_slideshow_event');select.value=rows.some(e=>e.id===saved)?saved:rows.some(e=>e.id==='1bcf01f2-a175-4594-81ff-415d35b653a0')?'1bcf01f2-a175-4594-81ff-415d35b653a0':rows[0]?.id||'';switchEvent();}catch(e){error(e)}}
function switchEvent(){generation++;eventId=$('eventSelect').value;ready=false;slides=[];clear();if($('teamDialog').open)$('teamDialog').close();if($('rankingDialog').open)$('rankingDialog').close();resetTeam();teamName=null;prune();rankRows=[];rankingSnapshot=null;renderRanking($('rankingList'),[]);renderRanking($('rankingMobile'),[]);$('openRanking').textContent='🏆 Se rangliste';const eventName=eventId?$('eventSelect').selectedOptions[0].textContent:'';$('eventTitle').textContent=eventName?'Billeder fra '+eventName:'Billeder fra Messejagten';document.title=eventName?'Billeder fra '+eventName:'Messejagten · Slideshow';for(const id of ['rankingTitle','rankingSideTitle'])$(id).textContent=eventName?'🏆 Rangliste – '+eventName:'🏆 Rangliste';$('waiting').textContent=eventName?'Venter på billeder fra '+eventName+'…':'Vælg arrangement';$('status').textContent='';if(eventId)localStorage.setItem('messejagt_slideshow_event',eventId);busy=false;rankingBusy=false;void refresh();void ranking();}
$('eventSelect').onchange=switchEvent;
function error(e){$('status').textContent='Opdatering: '+e.message}
async function signed(path,signal){const d=await req('/storage/v1/object/sign/messejagt-billeder/'+path.split('/').map(encodeURIComponent).join('/'),{expiresIn:120},signal);if(!d.signedURL)throw Error('Billedlink mangler');return d.signedURL.startsWith('http')?d.signedURL:BASE+(d.signedURL.startsWith('/storage/v1/')?d.signedURL:'/storage/v1/'+d.signedURL.replace(/^\/+/,''))}
function controls(){const i=slides.findIndex(x=>x.id===(selected||current)?.id);$('counter').textContent=(i+1)+' / '+slides.length;$('seek').max=Math.max(1,slides.length);$('seek').value=Math.max(1,i+1);for(const id of ['prev','next','seek'])$(id).disabled=!ready||!slides.length;$('play').textContent=playing?'⏸ Pause':'▶ Afspil';$('play').setAttribute('aria-pressed',String(!playing))}
function clear(){stopPreload();remaining=5000;clock=performance.now();cancel();serial++;clearTimeout(delay);delay=null;selected=null;pending=null;current=null;for(const id of ['slideA','slideB']){const img=$(id);img.classList.remove('visible');img.removeAttribute('src');img.style.visibility='hidden'}$('groupCaption').hidden=true;$('teamName').textContent='';$('taskName').textContent='';$('waiting').hidden=false;controls()}
async function show(index){
 if(!ready||!slides.length)return;
 cancel();const controller=new AbortController();active=controller;
 const item=slides[(index+slides.length)%slides.length],run=++serial;
 pending=item;selected=item;controls();$('status').textContent='Indlæser billede…';
 const timer=setTimeout(()=>controller.abort(),20000);
 let temporary=null;
 try{
  let entry=cache.get(item.id);
  if(!entry||entry.path!==item.billede_sti){
   if(preload?.item.id===item.id){const job=preload;controller.signal.addEventListener('abort',()=>job.controller.abort(),{once:true});entry=await job.promise;}
   if(!entry){if(controller.signal.aborted)return;entry=await loadEntry(item,controller.signal)}
  }
  if(run!==serial||controller.signal.aborted||!ready||!slides.some(x=>x.id===item.id&&x.billede_sti===item.billede_sti))return;
  const img=$('slide'+(front?'A':'B')),old=$('slide'+(front?'B':'A'));
  img.src=entry.url;img.style.visibility='';img.classList.add('visible');old.classList.remove('visible');front=1-front;current=item;
  $('groupCaption').textContent=item.team;$('groupCaption').hidden=String(item.task).trim().toLocaleLowerCase('da-DK')!=='gruppebillede';$('teamName').textContent=item.team;$('taskName').textContent=item.task;$('waiting').hidden=true;$('status').textContent='';remaining=5000;clock=performance.now();controls();
  // Hold hukommelsesforbruget nede; behold senest viste billeder.
  cache.delete(item.id);cache.set(item.id,entry);
  trimCache()
 }catch(e){if(run===serial){error(controller.signal.aborted?Error('Billedet tog for lang tid. Vælg billedet igen.'):e);remaining=5000;clock=performance.now()}}
 finally{clearTimeout(timer);if(temporary)URL.revokeObjectURL(temporary);if(run===serial){pending=null;active=null}}
}
function choose(index,manual=true){
 if(!ready||!slides.length)return;
 if(manual){playing=false;remaining=5000;stopPreload();}
 cancel();clearTimeout(delay);delay=null;serial++;
 selected=slides[((index%slides.length)+slides.length)%slides.length];pending=selected;controls();
 if(current?.id===selected.id){pending=null;$('status').textContent='';return}
 const run=serial;
 const load=()=>{delay=null;if(run!==serial)return;const i=slides.findIndex(x=>x.id===selected?.id);if(i>=0)void show(i)};
 if(manual){$('status').textContent='Indlæser valgt billede…';delay=setTimeout(load,100)}else load();
}
function move(delta,manual=true){const i=slides.findIndex(x=>x.id===(selected||current)?.id);choose(i<0?0:i+delta,manual)}
async function refresh(){if(busy||!eventId)return;busy=true;const g=generation;try{const rows=await rpc('hent_offentligt_slideshow_v101',{p_arrangement_id:eventId});if(g!==generation)return;const oldTeam=teamItems().map(x=>x.id+':'+x.billede_sti).join('|');slides=rows;prune();ready=true;redrawRanking();if($('teamDialog').open&&oldTeam!==teamItems().map(x=>x.id+':'+x.billede_sti).join('|'))void showTeam(0);if((current&&!slides.some(x=>x.id===current.id))||(selected&&!slides.some(x=>x.id===selected.id)))clear();controls();if(!current&&!pending&&slides.length)void show(Math.max(0,slides.findIndex(x=>x.id===selected?.id)))}catch(e){if(g!==generation)return;ready=false;clear();if($('teamDialog').open){resetTeam();$('teamStatus').textContent='Billeder midlertidigt utilgængelige';}slides=[];redrawRanking();for(const e of cache.values())URL.revokeObjectURL(e.url);cache.clear();error(e)}finally{if(g===generation)busy=false}}
let rankingBusy=false, rankingSnapshot=null, rankRows=[];
function renderRanking(target,rows){
 const top=target.scrollTop; const fragment=document.createDocumentFragment();
 if(!rows.length){const p=document.createElement('p');p.textContent='Ingen afleverede hold';fragment.append(p)}
 rows.forEach((t,i)=>{const row=document.createElement('div');row.className='rank-item rank96';const sec=Number(t.sekunder)||0;
 const place=document.createElement('span');place.className='rank-place';place.textContent=(i+1)+'.';
 const name=document.createElement('span');name.className='rank-name';name.textContent=t.navn;
 const pts=document.createElement('span');pts.className='rank-points';pts.textContent=t.point+' p';
 const time=document.createElement('span');time.className='rank-time';time.textContent=Math.floor(sec/60)+' min '+sec%60+' sek · 💡 '+(t.antal_hints??'–')+' hints';
 row.append(place,name,pts,time);
 const count=slides.filter(x=>x.team===t.navn).length;
 if(count&&rows.filter(x=>x.navn===t.navn).length===1){const btn=document.createElement('button');btn.className='rank-photo';btn.textContent='📷 Se billeder ('+count+')';btn.onclick=()=>openTeam(t.navn);row.append(btn);row.onclick=e=>{if(e.target!==btn)openTeam(t.navn)};row.classList.add('has-photos')}
 fragment.append(row)});target.replaceChildren(fragment);target.scrollTop=top;
}
function redrawRanking(){if(!rankRows.length&&rankingSnapshot===null)return;const snapshot=JSON.stringify([rankRows,slides.map(x=>[x.id,x.team])]);if(snapshot===rankingSnapshot)return;renderRanking($('rankingList'),rankRows);renderRanking($('rankingMobile'),rankRows);rankingSnapshot=snapshot;}
async function ranking(){if(rankingBusy||!eventId)return;rankingBusy=true;const g=generation;try{const rows=await rpc('hent_slideshow_rangliste_v101',{p_arrangement_id:eventId});if(g!==generation)return;if(!Array.isArray(rows))throw Error('Uventet svar');rankRows=rows;$('openRanking').textContent='🏆 Se rangliste ('+rows.length+')';redrawRanking();}catch(e){if(g!==generation)return;console.error('Rangliste:',e);if(!rankRows.length)for(const id of ['rankingList','rankingMobile'])$(id).textContent='Ranglisten kunne ikke hentes: '+e.message}finally{if(g===generation)rankingBusy=false}}
let teamName=null,teamIndex=0,teamPlaying=true,teamAbort=null,teamTimer=null,teamRun=0,teamURL=null;
const teamItems=()=>slides.filter(x=>x.team===teamName);
function resetTeam(){clearTimeout(teamTimer);teamAbort?.abort();teamRun++;if(teamURL){URL.revokeObjectURL(teamURL);teamURL=null}$('teamPhoto').removeAttribute('src')}
function scheduleTeam(){clearTimeout(teamTimer);if(teamPlaying&&teamItems().length>1&&$('teamDialog').open)teamTimer=setTimeout(()=>void showTeam(teamIndex+1),5000)}
async function showTeam(i){resetTeam();const items=teamItems();if(!items.length){$('teamStatus').textContent='Ingen synlige billeder';$('teamCounter').textContent='0 / 0';return}teamIndex=((i%items.length)+items.length)%items.length;const item=items[teamIndex],run=teamRun;const c=new AbortController();teamAbort=c;$('teamCounter').textContent=(teamIndex+1)+' / '+items.length;$('teamTask').textContent=item.task;$('teamStatus').textContent='Indlæser…';const timeout=setTimeout(()=>c.abort(),20000);try{const entry=await loadEntry(item,c.signal);if(run!==teamRun||c.signal.aborted||!$('teamDialog').open)return;$('teamPhoto').src=entry.url;$('teamStatus').textContent='';scheduleTeam()}catch(e){if(run===teamRun)$('teamStatus').textContent='Billedet kunne ikke hentes. Prøv næste.'}finally{clearTimeout(timeout)}}
function openTeam(name){teamName=name;teamPlaying=true;$('teamTitle').textContent=name;$('teamPlay').textContent='⏸ Pause';stopPreload();if(!$('teamDialog').open)$('teamDialog').showModal();void showTeam(0)}
$('closeTeam').onclick=()=>$('teamDialog').close();$('teamDialog').addEventListener('close',()=>{resetTeam();teamName=null;clock=performance.now()});
function teamMove(d){teamPlaying=false;$('teamPlay').textContent='▶ Afspil';void showTeam(teamIndex+d)}
$('teamPrev').onclick=()=>teamMove(-1);$('teamNext').onclick=()=>teamMove(1);$('teamPlay').onclick=()=>{teamPlaying=!teamPlaying;$('teamPlay').textContent=teamPlaying?'⏸ Pause':'▶ Afspil';scheduleTeam()};
$('prev').onclick=()=>move(-1);$('next').onclick=()=>move(1);$('play').onclick=()=>{playing=!playing;if(!playing)stopPreload();clock=performance.now();controls()};$('seek').oninput=()=>choose(Number($('seek').value)-1);
document.addEventListener('keydown',e=>{if($('rankingDialog').open||$('teamDialog').open||['INPUT','BUTTON','SELECT'].includes(e.target.tagName))return;if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();move(e.key==='ArrowLeft'?-1:1)}});
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch(e){error(e)}};if(!document.documentElement.requestFullscreen)$('fullscreen').hidden=true;
controls();void loadEvents();setInterval(loadEvents,30000);setInterval(refresh,3000);setInterval(ranking,15000);function tick(now){
 const elapsed=Math.max(0,now-clock);clock=now;
 warm();
 if(playing&&!$('rankingDialog').open&&!$('teamDialog').open&&ready&&!pending&&slides.length>1){
  remaining=Math.max(0,remaining-elapsed);
  if(remaining===0)move(1,false);
 }
 $('countdownFill').style.transform='scaleX('+(remaining/5000)+')';
 requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

const dialog=$('rankingDialog');
$('openRanking').onclick=()=>{dialog.showModal();stopPreload();void ranking()};
$('closeRanking').onclick=()=>dialog.close();
dialog.addEventListener('close',()=>{clock=performance.now()});


// Prevent browser pinch gestures where supported; leave ranking scrolling and slider intact.
for(const type of ['gesturestart','gesturechange','gestureend']) document.addEventListener(type,e=>{if(e.cancelable)e.preventDefault()},{passive:false});
document.addEventListener('touchmove',e=>{if(e.touches.length>1&&e.cancelable)e.preventDefault()},{passive:false});
