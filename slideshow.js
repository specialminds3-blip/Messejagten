'use strict';
const BASE='https://okpjptrfelurdhozcwgm.supabase.co',KEY='sb_publishable_hoV9qSssWgGZflf5F12C0Q_T_R1xLAE';
const $=id=>document.getElementById(id);
let slides=[],current=null,front=0,playing=true,ready=false,serial=0,pending=null,busy=false,lastShown=0,selected=null,delay=null;
async function req(path,body={}){const r=await fetch(BASE+path,{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});const d=await r.json();if(!r.ok)throw Error(d.message||d.error||'HTTP '+r.status);return d}
const rpc=name=>req('/rest/v1/rpc/'+name);
function error(e){$('status').textContent='Opdatering: '+e.message}
async function signed(path){const d=await req('/storage/v1/object/sign/messejagt-billeder/'+path.split('/').map(encodeURIComponent).join('/'),{expiresIn:120});if(!d.signedURL)throw Error('Billedlink mangler');return d.signedURL.startsWith('http')?d.signedURL:BASE+(d.signedURL.startsWith('/storage/v1/')?d.signedURL:'/storage/v1/'+d.signedURL.replace(/^\/+/,''))}
function controls(){const i=slides.findIndex(x=>x.id===(selected||current)?.id);$('counter').textContent=(i+1)+' / '+slides.length;$('seek').max=Math.max(1,slides.length);$('seek').value=Math.max(1,i+1);for(const id of ['prev','next','seek'])$(id).disabled=!ready||!slides.length;$('play').textContent=playing?'⏸ Pause':'▶ Afspil';$('play').setAttribute('aria-pressed',String(!playing))}
function clear(){serial++;clearTimeout(delay);delay=null;selected=null;pending=null;current=null;for(const id of ['slideA','slideB']){const img=$(id);img.classList.remove('visible');img.removeAttribute('src');img.style.visibility='hidden'}$('groupCaption').hidden=true;$('teamName').textContent='';$('taskName').textContent='';$('waiting').hidden=false;controls()}
async function show(index){if(!ready||!slides.length)return;const item=slides[(index+slides.length)%slides.length],run=++serial;pending=item;selected=item;controls();try{const url=await signed(item.billede_sti);if(run!==serial)return;const pre=new Image();await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Billedet tog for lang tid')),12000);pre.onload=()=>{clearTimeout(timer);resolve()};pre.onerror=()=>{clearTimeout(timer);reject(Error('Billedet kunne ikke indlæses'))};pre.src=url});if(run!==serial||!ready||!slides.some(x=>x.id===item.id))return;const img=$('slide'+(front?'A':'B')),old=$('slide'+(front?'B':'A'));img.src=url;img.style.visibility='';img.classList.add('visible');old.classList.remove('visible');front=1-front;current=item;$('groupCaption').textContent=item.team;$('groupCaption').hidden=String(item.task).trim().toLocaleLowerCase('da-DK')!=='gruppebillede';$('teamName').textContent=item.team;$('taskName').textContent=item.task;$('waiting').hidden=true;$('status').textContent='';lastShown=Date.now();controls()}catch(e){if(run===serial)error(e)}finally{if(run===serial)pending=null}}
function choose(index,manual=true){
 if(!ready||!slides.length)return;
 if(manual)playing=false;
 clearTimeout(delay);delay=null;serial++;
 selected=slides[((index%slides.length)+slides.length)%slides.length];pending=selected;controls();
 if(current?.id===selected.id){pending=null;$('status').textContent='';return}
 const run=serial;
 const load=()=>{delay=null;if(run!==serial)return;const i=slides.findIndex(x=>x.id===selected?.id);if(i>=0)void show(i)};
 if(manual){$('status').textContent='Indlæser valgt billede…';delay=setTimeout(load,200)}else load();
}
function move(delta,manual=true){const i=slides.findIndex(x=>x.id===(selected||current)?.id);choose(i<0?0:i+delta,manual)}
async function refresh(){if(busy)return;busy=true;try{const rows=await rpc('hent_offentligt_slideshow');slides=rows;ready=true;if((current&&!slides.some(x=>x.id===current.id))||(selected&&!slides.some(x=>x.id===selected.id)))clear();controls();if(!current&&!pending&&slides.length)void show(Math.max(0,slides.findIndex(x=>x.id===selected?.id)))}catch(e){ready=false;clear();error(e)}finally{busy=false}}
async function ranking(){try{const rows=await rpc('hent_slideshow_rangliste');const list=$('rankingList');list.replaceChildren();if(!rows.length){const p=document.createElement('p');p.className='rank-empty';p.textContent='Venter på afleverede hold…';list.append(p)}rows.forEach((t,i)=>{const row=document.createElement('div');row.className='rank-item';const sec=Number(t.sekunder)||0;for(const [cls,value] of [['rank-place',(i+1)+'.'],['rank-name',t.navn],['rank-points',t.point+' p'],['rank-time',Math.floor(sec/60)+' min '+sec%60+' sek']]){const span=document.createElement('span');span.className=cls;span.textContent=value;row.append(span)}list.append(row)});$('rankingMobile').replaceChildren(...Array.from(list.children,node=>node.cloneNode(true)))}catch(e){error(e)}}
$('prev').onclick=()=>move(-1);$('next').onclick=()=>move(1);$('play').onclick=()=>{playing=!playing;lastShown=Date.now();controls()};$('seek').oninput=()=>choose(Number($('seek').value)-1);
document.addEventListener('keydown',e=>{if($('rankingDialog').open||['INPUT','BUTTON'].includes(e.target.tagName))return;if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();move(e.key==='ArrowLeft'?-1:1)}});
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch(e){error(e)}};if(!document.documentElement.requestFullscreen)$('fullscreen').hidden=true;
controls();void refresh();void ranking();setInterval(refresh,3000);setInterval(ranking,15000);setInterval(()=>{if(playing&&!$('rankingDialog').open&&ready&&!pending&&Date.now()-lastShown>=5000)move(1,false)},250);

const dialog=$('rankingDialog');
$('openRanking').onclick=()=>{dialog.showModal();void ranking()};
$('closeRanking').onclick=()=>dialog.close();
dialog.addEventListener('close',()=>{lastShown=Date.now()});
matchMedia('(max-width: 760px)').addEventListener('change',e=>{if(!e.matches&&dialog.open)dialog.close()});
