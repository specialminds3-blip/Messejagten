'use strict';
const BASE='https://okpjptrfelurdhozcwgm.supabase.co';
const KEY='sb_publishable_hoV9qSssWgGZflf5F12C0Q_T_R1xLAE';
const AUTH_KEY='messejagten-admin-auth-v4';
const $=id=>document.getElementById(id);
let session=null,events=[],selectedEvent='',eventTasks=[];
function notice(message){$('notice').textContent=message;$('notice').hidden=!message}
function headers(token){return {'apikey':KEY,'Authorization':'Bearer '+token,'Content-Type':'application/json'}}
async function request(path,opts={}){const res=await fetch(BASE+path,opts);let body;try{body=await res.json()}catch{body=null}if(!res.ok)throw new Error(body?.message||body?.msg||body?.error_description||body?.error||`HTTP ${res.status}`);return body}
async function refreshSession(){if(!session?.refresh_token)throw new Error('Log ind igen');const data=await request('/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{'apikey':KEY,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:session.refresh_token})});session=data;session.expires_at=Math.floor(Date.now()/1000)+data.expires_in;sessionStorage.setItem(AUTH_KEY,JSON.stringify(session))}
async function token(){if(!session?.access_token)throw new Error('Log ind igen');if(Date.now()/1000>=(session.expires_at||0)-60)await refreshSession();return session.access_token}
async function adminRequest(path,options={}){let t=await token();try{return await request(path,{...options,headers:{...headers(t),...(options.headers||{})}})}catch(e){if(String(e.message).includes('JWT')||String(e.message).includes('401')){await refreshSession();t=await token();return request(path,{...options,headers:{...headers(t),...(options.headers||{})}})}throw e}}
async function verifyAdmin(){const result=await adminRequest('/rest/v1/rpc/er_administrator',{method:'POST',body:'{}'});if(result!==true)throw new Error('Denne konto har ikke administratorrettigheder')}
async function getAll(table,select,filter=''){const rows=[];for(let offset=0;offset<10000;offset+=500){const path=`/rest/v1/${table}?select=${encodeURIComponent(select)}${filter}&order=${table==='hold'?'startet_at.desc':'id.asc'}&limit=500&offset=${offset}`;const part=await adminRequest(path);if(!Array.isArray(part))throw new Error('Uventet svar fra '+table);rows.push(...part);if(part.length<500)return rows}throw new Error('Der er mere end 10.000 rækker; kontakt administrator')}
function showDashboard(){ $('loginPanel').hidden=true;$('dashboard').hidden=false; $('password').value=''}
function showLogin(){closeTeamEditing();session=null;sessionStorage.removeItem(AUTH_KEY);$('dashboard').hidden=true;$('loginPanel').hidden=false}
function fmtTime(seconds){if(seconds==null||seconds<0)return '—';seconds=Math.floor(seconds);return `${Math.floor(seconds/3600)?Math.floor(seconds/3600)+' t ':''}${Math.floor(seconds%3600/60)} min ${seconds%60} sek`}
function fmtDate(iso){return iso?new Date(iso).toLocaleString('da-DK',{dateStyle:'short',timeStyle:'short'}):'—'}
function cell(tr,value){const td=document.createElement('td');td.textContent=String(value);tr.append(td)}
function empty(tbody,text){const tr=document.createElement('tr');const td=document.createElement('td');td.colSpan=5;td.textContent=text;tr.append(td);tbody.append(tr)}
async function loadEvents(){events=await getAll('arrangementer','id,titel,adgangskode,status');const select=$('eventSelect');select.replaceChildren();for(const ev of events){const opt=document.createElement('option');opt.value=ev.id;opt.textContent=`${ev.titel} (${ev.status})`;select.append(opt)}if(!events.length){selectedEvent='';$('totalTeams').textContent='0';$('finishedTeams').textContent='0';$('activeTeams').textContent='0';$('rankingBody').replaceChildren();$('teamsBody').replaceChildren();notice('Der findes ingen arrangementer endnu. Opret et ovenfor.');return}if(!events.some(e=>e.id===selectedEvent))selectedEvent=events[0].id;select.value=selectedEvent;await loadData();await loadTasksAdmin();renderEventQR();}
async function loadData(){if(!selectedEvent)return;const overviewEvent=selectedEvent;notice('Henter oversigt…');const filter='&arrangement_id=eq.'+encodeURIComponent(selectedEvent);const teams=await getAll('hold','id,navn,status,startet_at,afleveret_at,skjul_slideshow,antal_hints',filter);const teamIds=teams.map(t=>t.id);let answers=[],judgements=[];if(teamIds.length){const chunks=[];for(let i=0;i<teamIds.length;i+=100)chunks.push(teamIds.slice(i,i+100));for(const chunk of chunks){const ids=chunk.join(',');const res=await adminRequest('/rest/v1/besvarelser?select=id,hold_id&hold_id=in.('+ids+')&limit=10000');answers.push(...res)}if(answers.length){for(let i=0;i<answers.length;i+=100){const ids=answers.slice(i,i+100).map(a=>a.id).join(',');const res=await adminRequest('/rest/v1/bedoemmelser?select=besvarelse_id,point&besvarelse_id=in.('+ids+')&limit=10000');judgements.push(...res)}}}
if(overviewEvent!==selectedEvent||!session)return;
const answerTeam=new Map(answers.map(a=>[a.id,a.hold_id]));const points=new Map(teams.map(t=>[t.id,0]));for(const j of judgements){const id=answerTeam.get(j.besvarelse_id);if(id)points.set(id,(points.get(id)||0)+Number(j.point||0))}
const finished=teams.filter(t=>t.status==='afleveret'&&t.afleveret_at);$('totalTeams').textContent=teams.length;$('finishedTeams').textContent=finished.length;$('activeTeams').textContent=teams.filter(t=>t.status==='aktiv').length;
const elapsed=t=>Math.max(0,Math.floor((new Date(t.afleveret_at)-new Date(t.startet_at))/1000));finished.sort((a,b)=>(points.get(b.id)||0)-(points.get(a.id)||0)||elapsed(a)-elapsed(b)||new Date(a.afleveret_at)-new Date(b.afleveret_at));const rb=$('rankingBody');rb.replaceChildren();finished.forEach((t,i)=>{const tr=document.createElement('tr');[i+1,t.navn,points.get(t.id)||0,fmtTime(elapsed(t)),t.antal_hints??0].forEach(v=>cell(tr,v));rb.append(tr)});if(!finished.length)empty(rb,'Ingen afleverede hold endnu');
const tb=$('teamsBody');tb.replaceChildren();teams.forEach(t=>{const tr=document.createElement('tr');[t.navn,t.status,points.get(t.id)||0,fmtDate(t.startet_at),fmtDate(t.afleveret_at)].forEach(v=>cell(tr,v));appendModeration(tr,t,overviewEvent);appendTeamAction(tr,t,overviewEvent);tb.append(tr)});if(!teams.length)empty(tb,'Ingen hold endnu');updateTeamControls(teams.length);notice('')}
async function boot(){try{await verifyAdmin();showDashboard();await loadEvents()}catch(e){showLogin();notice('Kunne ikke åbne administrationen: '+e.message)}}
$('loginForm').addEventListener('submit',async e=>{e.preventDefault();const btn=$('loginBtn');btn.disabled=true;notice('');try{const data=await request('/auth/v1/token?grant_type=password',{method:'POST',headers:{'apikey':KEY,'Content-Type':'application/json'},body:JSON.stringify({email:$('email').value.trim(),password:$('password').value})});session=data;session.expires_at=Math.floor(Date.now()/1000)+data.expires_in;sessionStorage.setItem(AUTH_KEY,JSON.stringify(session));await boot()}catch(err){notice('Login mislykkedes: '+err.message)}finally{btn.disabled=false}});
$('newStatus').addEventListener('change',()=>{$('openWarning').hidden=$('newStatus').value!=='aaben'});
$('createEventForm').addEventListener('submit',async e=>{
 e.preventDefault();
 const btn=$('createEventBtn');const result=$('createEventResult');
 const titel=$('newTitle').value.trim(),beskrivelse=$('newDescription').value.trim(),adgangskode=$('newCode').value.trim(),status=$('newStatus').value;
 if(!titel||!adgangskode){result.textContent='Udfyld navn og arrangementskode.';return}
 if(events.some(ev=>ev.adgangskode.toLocaleLowerCase('da-DK')===adgangskode.toLocaleLowerCase('da-DK'))){result.textContent='Arrangementskoden bruges allerede. Vælg en anden.';return}
 if(status==='aaben'&&!confirm('Arrangementet åbnes straks for deltagere med koden '+adgangskode+'. Vil du oprette det nu?'))return;
 btn.disabled=true;result.textContent='Opretter arrangement…';
 try{
   const data=await adminRequest('/rest/v1/arrangementer?select=id,titel,adgangskode,status',{
    method:'POST',headers:{'Prefer':'return=representation'},body:JSON.stringify({titel,beskrivelse:beskrivelse||null,adgangskode,status})
   });
   if(!Array.isArray(data)||!data[0]?.id)throw new Error('Arrangementet blev måske oprettet, men svaret var uventet. Opdater oversigten før du prøver igen.');
   closeTeamEditing();selectedEvent=data[0].id;await loadEvents();result.textContent='Arrangementet er oprettet! Du kan nu vælge det i oversigten.';
 }catch(err){result.textContent='Kunne ikke oprette arrangement: '+err.message}
 finally{btn.disabled=false}
});
$('eventSelect').addEventListener('change',async()=>{closeTeamEditing();selectedEvent=$('eventSelect').value;try{await loadData();await loadTasksAdmin();renderEventQR();}catch(e){notice('Kunne ikke hente data: '+e.message)}});
$('refreshBtn').addEventListener('click',async()=>{try{await loadData();await loadTasksAdmin();renderEventQR();}catch(e){notice('Kunne ikke opdatere: '+e.message)}});
$('logoutBtn').addEventListener('click',async()=>{try{if(session?.access_token)await request('/auth/v1/logout',{method:'POST',headers:headers(session.access_token)})}catch{}showLogin();notice('Du er logget ud.')});
try{session=JSON.parse(sessionStorage.getItem(AUTH_KEY)||'null')}catch{}if(session?.access_token)boot();

// Opgavestyring, version 6. Al adgang går via administratorens JWT og RLS.
function taskFormState(){const type=$('taskType').value; $('choiceFields').hidden=type!=='multiple_choice';$('answerFields').hidden=type==='foto';if(type==='foto')$('taskManual').checked=true;}
$('taskType').addEventListener('change',taskFormState);
function resetTaskForm(){ $('taskForm').reset();$('taskId').value='';$('taskSave').textContent='Opret opgave';$('taskCancel').hidden=true;$('taskResult').textContent='';taskFormState() }
$('taskCancel').addEventListener('click',resetTaskForm);
function unpackFacit(f){if(f==null)return '';if(typeof f==='string')return f;if(typeof f==='number')return String(f);return typeof f==='object'&&f.svar!=null?String(f.svar):JSON.stringify(f)}
async function loadTasksAdmin(){if(!selectedEvent){eventTasks=[];renderTasksAdmin();return}try{eventTasks=await adminRequest('/rest/v1/opgaver?select=id,arrangement_id,titel,beskrivelse,hint,type,svarmuligheder,facit,max_point,kraever_manuel_bedoemmelse,aktiv&arrangement_id=eq.'+encodeURIComponent(selectedEvent)+'&order=oprettet_at.asc&limit=1000');renderTasksAdmin()}catch(e){$('taskResult').textContent='Kunne ikke hente opgaver: '+e.message}}
function renderTasksAdmin(){const body=$('taskRows');body.replaceChildren();for(const t of eventTasks){const tr=document.createElement('tr');[t.titel,t.type,t.max_point,t.aktiv?'Aktiv':'Deaktiveret'].forEach(v=>cell(tr,v));const td=document.createElement('td');const edit=document.createElement('button');edit.type='button';edit.className='secondary task-small';edit.textContent='Rediger';edit.addEventListener('click',()=>editTask(t.id));const toggle=document.createElement('button');toggle.type='button';toggle.className='secondary task-small';toggle.textContent=t.aktiv?'Deaktivér':'Aktivér';toggle.addEventListener('click',()=>toggleTask(t.id));td.append(edit,toggle);tr.append(td);body.append(tr)}if(!eventTasks.length){const tr=document.createElement('tr');const td=document.createElement('td');td.colSpan=5;td.textContent='Ingen opgaver endnu';tr.append(td);body.append(tr)}}
function editTask(id){const t=eventTasks.find(x=>x.id===id);if(!t)return;$('taskFormDetails').open=true;$('taskId').value=t.id;$('taskTitle').value=t.titel;$('taskDescription').value=t.beskrivelse||'';$('taskHint').value=t.hint||'';$('taskType').value=t.type;$('taskChoices').value=Array.isArray(t.svarmuligheder)?t.svarmuligheder.join('\n'):'';$('taskAnswer').value=unpackFacit(t.facit);$('taskPoints').value=10;$('taskManual').checked=false;$('taskActive').checked=t.aktiv;$('taskSave').textContent='Gem ændringer';$('taskCancel').hidden=false;$('taskResult').textContent='Redigerer: '+t.titel;taskFormState();$('taskFormDetails').scrollIntoView({behavior:'smooth'})}
async function toggleTask(id){const t=eventTasks.find(x=>x.id===id);if(!t)return;if(!confirm((t.aktiv?'Deaktivér':'Aktivér')+' opgaven "'+t.titel+'"? Eksisterende hold kan stadig have opgaven tildelt.'))return;try{await adminRequest('/rest/v1/opgaver?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({aktiv:!t.aktiv})});await loadTasksAdmin()}catch(e){$('taskResult').textContent='Kunne ikke ændre status: '+e.message}}
$('taskForm').addEventListener('submit',async e=>{e.preventDefault();if(!selectedEvent){$('taskResult').textContent='Vælg et arrangement først';return}const id=$('taskId').value,type=$('taskType').value,title=$('taskTitle').value.trim(),choices=$('taskChoices').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),answer=$('taskAnswer').value.trim(),points=10,manual=false;if(!title||!Number.isInteger(points)||points<0){$('taskResult').textContent='Udfyld titel og gyldige point';return}if(type==='multiple_choice'&&(choices.length<2||new Set(choices).size!==choices.length)){$('taskResult').textContent='Angiv mindst to forskellige svarmuligheder';return}if(type==='multiple_choice'&&!manual&&!choices.includes(answer)){$('taskResult').textContent='Facit skal være en af svarmulighederne';return}if(type!=='foto'&&!answer){$('taskResult').textContent='Angiv facit, eller vælg manuel bedømmelse';return}const payload={titel:title,beskrivelse:$('taskDescription').value.trim()||null,hint:$('taskHint').value.trim()||null,type,svarmuligheder:type==='multiple_choice'?choices:null,facit:answer||null,max_point:10,kraever_manuel_bedoemmelse:false,aktiv:$('taskActive').checked};if(!id)payload.arrangement_id=selectedEvent;if(id&&!confirm('Gem ændringer? Eksisterende hold kan allerede have fået opgaven tildelt.'))return;const btn=$('taskSave');btn.disabled=true;$('taskResult').textContent='Gemmer…';try{await adminRequest('/rest/v1/opgaver'+(id?'?id=eq.'+encodeURIComponent(id):''),{method:id?'PATCH':'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify(payload)});resetTaskForm();await loadTasksAdmin();$('taskResult').textContent=id?'Opgaven er opdateret':'Opgaven er oprettet'}catch(err){$('taskResult').textContent='Kunne ikke gemme: '+err.message}finally{btn.disabled=false}});
taskFormState();

// Version 7: Fotos og manuel bedømmelse. Kun efter administratorlogin.
async function signedPhotoUrl(path){
 const data=await adminRequest('/storage/v1/object/sign/messejagt-billeder/'+path.split('/').map(encodeURIComponent).join('/'),{method:'POST',body:JSON.stringify({expiresIn:120})});
 if(!data?.signedURL)throw new Error('Kunne ikke åbne billedet');
 const signedPath=data.signedURL;
 if(/^https:\/\//i.test(signedPath))return signedPath;
 return BASE+(signedPath.startsWith('/storage/v1/')?signedPath:'/storage/v1/'+signedPath.replace(/^\/+/,''));
}
// Fotos er skjult, indtil administrator åbner det pågældende hold.
async function loadPhotoReviews(){
 const list=$('photoReviews');if(!list||!selectedEvent)return;
 list.replaceChildren();$('photoReviewStatus').textContent='Henter billedoversigt…';
 try{
  const teams=await getAll('hold','id,navn,status','&arrangement_id=eq.'+encodeURIComponent(selectedEvent));
  const submitted=teams.filter(t=>t.status==='afleveret');
  const photos=eventTasks.filter(t=>t.type==='foto');
  if(!submitted.length||!photos.length){$('photoReviewStatus').textContent='Ingen afleverede fotoopgaver endnu.';return}
  const teamMap=new Map(submitted.map(t=>[t.id,t])),taskMap=new Map(photos.map(t=>[t.id,t]));let answers=[];
  for(let i=0;i<submitted.length;i+=75){const ids=submitted.slice(i,i+75).map(t=>t.id).join(',');answers.push(...await adminRequest('/rest/v1/besvarelser?select=id,hold_id,opgave_id,billede_sti&hold_id=in.('+ids+')&billede_sti=not.is.null&limit=10000'))}
  answers=answers.filter(a=>taskMap.has(a.opgave_id)&&teamMap.has(a.hold_id));
  $('photoReviewStatus').textContent=answers.length+' billede(r) fra '+new Set(answers.map(a=>a.hold_id)).size+' afleverede hold. Klik på et hold for at se billederne.';
  const grouped=new Map();for(const answer of answers){if(!grouped.has(answer.hold_id))grouped.set(answer.hold_id,[]);grouped.get(answer.hold_id).push(answer)}
  for(const [id,items] of grouped){
   const team=teamMap.get(id),details=document.createElement('details');details.className='photo-team';
   const summary=document.createElement('summary');summary.textContent=team.navn+' · '+items.length+' billede(r)';details.append(summary);
   let loaded=false;
   details.addEventListener('toggle',async()=>{
    if(!details.open||loaded)return;loaded=true;
    const status=document.createElement('p');status.className='muted';status.textContent='Henter billeder…';details.append(status);
    try{
     const reviews=[];for(let i=0;i<items.length;i+=75){const ids=items.slice(i,i+75).map(a=>a.id).join(',');reviews.push(...await adminRequest('/rest/v1/bedoemmelser?select=id,besvarelse_id,point,kommentar&besvarelse_id=in.('+ids+')&limit=10000'))}
     const reviewMap=new Map(reviews.map(r=>[r.besvarelse_id,r]));status.remove();
     for(const answer of items){
      const task=taskMap.get(answer.opgave_id),review=reviewMap.get(answer.id),card=document.createElement('div');card.className='photo-review';
      const h=document.createElement('h3');h.textContent=task.titel;card.append(h);
      const img=document.createElement('img');img.className='review-image';img.alt='Indsendt foto fra '+team.navn;img.loading='lazy';
      const imgStatus=document.createElement('p');imgStatus.className='muted';imgStatus.textContent='Henter billede…';card.append(img,imgStatus);
      signedPhotoUrl(answer.billede_sti).then(url=>{img.src=url;imgStatus.textContent='Privat billedlink gælder i 2 minutter. Opdater siden ved behov.'}).catch(e=>{imgStatus.textContent='Kunne ikke hente billede: '+e.message});
      const toggle=document.createElement('button');toggle.type='button';toggle.className='secondary task-small';toggle.textContent='Justér point (nødløsning)';card.append(toggle);
      const form=document.createElement('form');form.hidden=true;
      const label=document.createElement('label');label.textContent='Point (0–10)';const points=document.createElement('input');points.type='number';points.min='0';points.max='10';points.step='10';points.required=true;points.value=review?String(review.point):'0';
      const save=document.createElement('button');save.type='submit';save.textContent='Gem point';const feedback=document.createElement('p');feedback.className='muted';form.append(label,points,save,feedback);
      toggle.addEventListener('click',()=>{form.hidden=!form.hidden;toggle.textContent=form.hidden?'Justér point (nødløsning)':'Skjul pointjustering'});
      form.addEventListener('submit',async e=>{e.preventDefault();const value=Number(points.value);if(value!==0&&value!==10){feedback.textContent='Vælg 0 eller 10 point';return}save.disabled=true;feedback.textContent='Gemmer…';try{
       if(review){await adminRequest('/rest/v1/bedoemmelser?id=eq.'+encodeURIComponent(review.id),{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({point:value,kommentar:'Manuelt justeret'})});review.point=value}
       else{const created=await adminRequest('/rest/v1/bedoemmelser?select=id',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify({besvarelse_id:answer.id,point:value,kommentar:'Manuelt justeret'})});if(created?.[0])reviewMap.set(answer.id,{...created[0],point:value})}
       feedback.textContent='✓ Point gemt';await loadData();
      }catch(err){feedback.textContent='Kunne ikke gemme: '+err.message}finally{save.disabled=false}});
      card.append(form);details.append(card);
     }
    }catch(e){status.textContent='Kunne ikke hente billeder: '+e.message;loaded=false}
   });list.append(details)
  }
 }catch(e){$('photoReviewStatus').textContent='Kunne ikke hente billedoversigt: '+e.message}
}

// Version 7.3: arrangementets deltagerlink og printvenlig QR-kode.
function renderEventQR(){
 const ev=events.find(e=>e.id===selectedEvent);
 const target=$('qrImage'),link=$('qrLink'),status=$('qrStatus');
 target.replaceChildren();status.textContent='';
 if(!ev){$('qrEventName').textContent='Vælg et arrangement';link.value='';return}
 $('qrEventName').textContent=ev.titel+' · '+ev.status;
 const url=new URL('index.html',location.href);
 url.searchParams.set('kode',ev.adgangskode);
 link.value=url.href;
 if(typeof QRCode==='undefined'){status.textContent='QR-biblioteket kunne ikke indlæses. Du kan stadig kopiere linket.';return}
 try{new QRCode(target,{text:url.href,width:256,height:256,colorDark:'#000000',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.M});}
 catch(e){status.textContent='Kunne ikke tegne QR-koden: '+e.message}
}
$('qrCopy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('qrLink').value);$('qrStatus').textContent='Link kopieret.'}catch{$('qrLink').select();$('qrStatus').textContent='Markér og kopiér linket manuelt.'}});
$('qrDownload').addEventListener('click',()=>{
 const qr=$('qrImage'),canvas=qr.querySelector('canvas'),img=qr.querySelector('img');
 if(!canvas&&!img){$('qrStatus').textContent='QR-koden er ikke klar endnu.';return}
 try{
 const out=document.createElement('canvas');out.width=640;out.height=750;
 const ctx=out.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,out.width,out.height);
 ctx.fillStyle='#111111';ctx.textAlign='center';ctx.font='bold 26px Arial, sans-serif';
 const title=$('qrEventName').textContent.split(' · ')[0];ctx.fillText(title.length>35?title.slice(0,32)+'…':title,320,62);
 ctx.drawImage(canvas||img,96,105,448,448);
 ctx.font='22px Arial, sans-serif';ctx.fillText('Scan for at deltage i Messejagten',320,610);
 ctx.font='16px Arial, sans-serif';ctx.fillText('Åbn kameraet på din telefon',320,647);
 const a=document.createElement('a');a.download='Messejagten-QR-'+selectedEvent.slice(0,8)+'.png';a.href=out.toDataURL('image/png');a.click();
 $('qrStatus').textContent='QR-koden er klar til print.';
 }catch(e){$('qrStatus').textContent='Download mislykkedes: '+e.message}
});


// Version 7.9: Permanent sletning via serverfunktion (aldrig service role i browseren).
$('deleteEventBtn').addEventListener('click', async () => {
 const ev=events.find(e=>e.id===selectedEvent), status=$('deleteEventStatus'), btn=$('deleteEventBtn');
 if(!ev){status.textContent='Vælg først et arrangement.';return}
 if(!confirm('Er du sikker på, at du vil slette "'+ev.titel+'"?\n\nAlle opgaver, hold, besvarelser, point og billeder slettes permanent.\n\nDette kan IKKE fortrydes.'))return;
 const typed=prompt('Sidste sikkerhedskontrol: Skriv arrangementets navn præcis som her for at bekræfte sletningen:\n\n'+ev.titel);
 if(typed===null)return;
 if(typed!==ev.titel){status.textContent='Sletning annulleret: Navnet stemte ikke.';return}
 btn.disabled=true;status.textContent='Sletter billeder og arrangement. Vent venligst…';
 try{
  const data=await adminRequest('/functions/v1/slet-messearrangement',{method:'POST',body:JSON.stringify({arrangement_id:ev.id,bekraeft_navn:typed})});
  if(!data?.ok)throw new Error('Serveren bekræftede ikke sletningen');
  closeTeamEditing();selectedEvent='';await loadEvents();status.textContent='Arrangementet er slettet permanent ('+data.deleted_photos+' billede(r) fjernet).';
 }catch(e){status.textContent='Sletning mislykkedes: '+e.message}
 finally{btn.disabled=false}
});

// Automatisk opdatering hvert 10. sekund
let autoRefreshing = false;

setInterval(async () => {
    if (!session || !selectedEvent ||
        document.hidden || autoRefreshing || teamDeleteBusy || moderationBusy.size) return;

    autoRefreshing = true;

    try {
        await loadData();
    } catch (e) {
        console.warn('Automatisk opdatering mislykkedes:', e);
    } finally {
        autoRefreshing = false;
    }
}, 10000);

// Sammenklappelige oprettelsesformularer (v8.2)
function foldAdminForm(id, formId, title, firstElement) {
 const form = $(formId);
 const details = document.createElement('details');
 details.id = id;
 const summary = document.createElement('summary');
 summary.textContent = title;
 summary.style.cssText = 'cursor:pointer;font-size:20px;font-weight:700;padding:4px 0;color:#075674;';
 details.append(summary);
 firstElement.before(details);
 let node = firstElement;
 while (node) {
   const next = node.nextElementSibling;
   details.append(node);
   if (node === form) break;
   node = next;
 }
 return details;
}
const createPanel = $('createEventPanel');
const createHeading = createPanel.querySelector('h2');
const createIntro = createHeading.nextElementSibling;
createHeading.remove();
foldAdminForm('createEventDetails','createEventForm','Opret arrangement',createIntro);
const taskPanel = $('tasksPanel');
const taskIntro = taskPanel.querySelector('p.muted');
foldAdminForm('taskFormDetails','taskForm','Opret opgave',taskIntro);
// v8.3 – holdadministration. Aktiver først efter installation af Edge Function.
const TEAM_DELETE_ENABLED = true;
let teamEditing=false, teamDeleteBusy=false, teamCount=0;
const teamPanel=$('teamsBody').closest('section');
const teamHeading=teamPanel.querySelector('h2');
const teamToolbar=document.createElement('div');
teamToolbar.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px';
teamHeading.before(teamToolbar);teamToolbar.append(teamHeading);teamHeading.style.margin='0';
const teamEditButton=document.createElement('button');teamEditButton.type='button';teamEditButton.className='secondary task-small';teamToolbar.append(teamEditButton);
const teamActionHeader=document.createElement('th');teamActionHeader.textContent='Handling';teamActionHeader.className='team-delete-column';teamPanel.querySelector('thead tr').append(teamActionHeader);
const teamDeleteArea=document.createElement('div');teamDeleteArea.style.cssText='margin-top:16px;text-align:right';teamPanel.append(teamDeleteArea);
const teamDeleteAll=document.createElement('button');teamDeleteAll.type='button';teamDeleteAll.className='delete-danger task-small';teamDeleteAll.textContent='Ryd alle hold';teamDeleteArea.append(teamDeleteAll);
const teamDeleteStatus=document.createElement('p');teamDeleteStatus.className='muted';teamDeleteStatus.setAttribute('role','status');teamPanel.append(teamDeleteStatus);
function updateTeamControls(count=teamCount){
 teamCount=count;teamEditButton.textContent=teamEditing?'Afslut redigering':'Redigér';teamEditButton.setAttribute('aria-expanded',String(teamEditing));
 teamPanel.querySelectorAll('.team-delete-column').forEach(el=>el.hidden=!teamEditing);
 teamDeleteArea.hidden=!teamEditing;teamDeleteAll.disabled=!TEAM_DELETE_ENABLED||teamDeleteBusy||!count||!selectedEvent;
 teamPanel.querySelectorAll('.team-delete-one').forEach(b=>b.disabled=!TEAM_DELETE_ENABLED||teamDeleteBusy);
 const emptyCell=$('teamsBody').querySelector('td[colspan]');if(emptyCell)emptyCell.colSpan=teamEditing?7:6;
}
function closeTeamEditing(){teamEditing=false;updateTeamControls(0);teamDeleteStatus.textContent='';}
function appendTeamAction(tr,t,eventId){
 const td=document.createElement('td');td.className='team-delete-column';td.hidden=!teamEditing;
 const b=document.createElement('button');b.type='button';b.className='delete-danger task-small team-delete-one';b.textContent='Slet hold';b.disabled=!TEAM_DELETE_ENABLED||teamDeleteBusy;
 b.addEventListener('click',()=>deleteTeams(eventId,t));td.append(b);tr.append(td);
}
teamEditButton.addEventListener('click',()=>{teamEditing=!teamEditing;updateTeamControls();teamDeleteStatus.textContent=teamEditing&&!TEAM_DELETE_ENABLED?'Sletning aktiveres, når Supabase-funktionen er installeret.':'';});
teamDeleteAll.addEventListener('click',()=>deleteTeams(selectedEvent,null));
async function deleteTeams(eventId,team){
 if(!TEAM_DELETE_ENABLED||!session||!teamEditing||teamDeleteBusy||!eventId||eventId!==selectedEvent)return;
 const ev=events.find(e=>e.id===eventId);if(!ev)return;
 const phrase=team?'SLET HOLD':'RYD ALLE HOLD';
 const target=team?'holdet '+team.navn:'ALLE hold';
 if(!confirm('Slet '+target+' i '+ev.titel+' permanent, inklusive svar, point og billeder?'))return;
 if(prompt('Skriv '+phrase+' for at bekræfte:')!==phrase)return;
 teamDeleteBusy=true;updateTeamControls();teamDeleteStatus.textContent='Sletter…';
 try{
  const data=await adminRequest('/functions/v1/slet-messehold',{method:'POST',body:JSON.stringify({arrangement_id:eventId,hold_id:team?team.id:null,alle_hold:!team,bekraeftelse:phrase})});
  if(data?.ok!==true)throw new Error('Serveren bekræftede ikke sletningen');
  if(selectedEvent===eventId){await loadData();teamDeleteStatus.textContent='Slettet: '+data.deleted_teams+' hold og '+data.deleted_photos+' billeder.';}
 }catch(e){teamDeleteStatus.textContent='Sletning kunne ikke bekræftes: '+e.message;}
 finally{teamDeleteBusy=false;updateTeamControls();}
}
updateTeamControls();
// v8.5: slideshow moderation
const moderationBusy=new Map();
const moderationHeader=document.createElement('th');moderationHeader.textContent='Skjul billeder';teamActionHeader.before(moderationHeader);
function appendModeration(tr,t,eventId){
 const td=document.createElement('td'), box=document.createElement('input');box.type='checkbox';box.style.cssText='width:22px;height:22px;cursor:pointer;accent-color:#086b92';box.setAttribute('aria-label','Skjul billeder fra '+t.navn);box.checked=moderationBusy.has(t.id)?moderationBusy.get(t.id):t.skjul_slideshow===true;box.disabled=moderationBusy.has(t.id);td.append(box);tr.append(td);
 box.addEventListener('change',async()=>{if(eventId!==selectedEvent||!session)return;const value=box.checked;moderationBusy.set(t.id,value);box.disabled=true;try{const result=await adminRequest('/rest/v1/hold?id=eq.'+encodeURIComponent(t.id)+'&arrangement_id=eq.'+encodeURIComponent(eventId)+'&select=id,skjul_slideshow',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({skjul_slideshow:value})});if(result?.length!==1||result[0].skjul_slideshow!==value)throw Error('Ændringen blev ikke bekræftet');t.skjul_slideshow=value;}catch(e){alert('Kunne ikke ændre slideshow: '+e.message);}finally{moderationBusy.delete(t.id);box.checked=t.skjul_slideshow===true;box.disabled=false;if(selectedEvent===eventId)await loadData().catch(e=>notice(e.message));}});
}
