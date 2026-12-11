import {createWorkspaceHub} from './workspace-hub.js?v=workspace-hub-polish-v1';
import {createIdeasBoard} from './ideas.js?v=shared-resource-order-v1';
import {createAttachmentController} from './attachments.js?v=20261106-attachments1';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>new Intl.NumberFormat('cs-CZ',{style:'currency',currency:'CZK',minimumFractionDigits:0,maximumFractionDigits:0}).format(n);
const localDate=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const today=()=>localDate(new Date()); const date=d=>new Intl.DateTimeFormat('cs-CZ').format(new Date(d+'T12:00:00'));
const state=a=>a.reflection?.trim()?'done':a.activity_date<=today()?'pending':'planned';
const legacyFormatLabels = new Map([
  ['Článek', 'On-line zdroj'],
  ['Online kurz', 'E-learning'],
  ['Kniha', 'Publikace'],
]);
const formatLabel = value => legacyFormatLabels.get(value) ?? value;
const labels={done:'Zreflektováno',pending:'Čeká na reflexi',planned:'Plánováno'};
const safeUrl=s=>{try{const u=new URL(s);return ['https:','http:'].includes(u.protocol)?u.href:''}catch{return ''}};
const appReturnUrl=new URL('./',location.href).href;
const config=window.DVPP_CONFIG||{};const demo=!config.supabaseUrl||!config.supabasePublishableKey;
const authStorageKey=demo?'':`sb-${new URL(config.supabaseUrl).hostname.split('.')[0]}-auth-token`;
let signingOut=false;
const recoveryStorageKey='dvpp-password-recovery';
let recoveryMode=new URLSearchParams(location.hash.slice(1)).get('type')==='recovery';
let recoveryReady=false;
let recoverySaving=false;
let authInitialized=false;
try { recoveryMode=recoveryMode||Boolean(sessionStorage.getItem(recoveryStorageKey)); } catch {}

let db=null,user=demo?{id:'demo-me'}:null,activities=[],profiles=[],view='cards',tab='board',register=false,removeId=null;
const demoProfiles=[{id:'demo-me',display_name:'Jana Nováková'},{id:'demo-2',display_name:'Petr Svoboda'},{id:'demo-3',display_name:'Lucie Dvořáková'}];
const shift=n=>{const d=new Date();d.setDate(d.getDate()+n);return localDate(d)};
const samples=[
{id:'demo-1',user_id:'demo-me',title:'AI jako partner při přípravě vzdělávání',activity_date:shift(12),format:'Webinář',location:'Online · Microsoft Teams',url:'',description:'Praktické využití umělé inteligence při přípravě vzdělávacích programů. Chci si osvojit tvorbu zadání a získat inspiraci pro práci garantky DVPP.',reflection:'',cost:1490},
{id:'demo-2',user_id:'demo-2',title:'Jak vést smysluplnou reflexi',activity_date:shift(-4),format:'Seminář',location:'Plzeň · místo bude upřesněno',url:'',description:'Metody reflexe a vedení rozhovoru po vzdělávací aktivitě. Cílem je přenést nové techniky do spolupráce s lektory.',reflection:'Největším přínosem bylo rozlišení popisu zážitku a skutečné reflexe. V příštím programu vyzkouším tři otevřené otázky a krátký reflektivní deník.',cost:2200},
{id:'demo-3',user_id:'demo-3',title:'Zpětná vazba, která pomáhá růst',activity_date:shift(-9),format:'Článek',location:'Online · odborný článek',url:'',description:'Samostudium principů formativní zpětné vazby a jejich využití při evaluaci vzdělávání.',reflection:'',cost:0},
{id:'demo-4',user_id:'demo-me',title:'Facilitace skupin a práce s diskusí',activity_date:shift(-17),format:'Online kurz',location:'Online · samostudium',url:'',description:'Rozvoj facilitačních dovedností pro vedení setkání garantů a spolupráci při přípravě vzdělávacích aktivit.',reflection:'Vyzkoušela jsem strukturované střídání individuální práce a sdílení ve dvojicích. Příště ponechám více času na společné závěry.',cost:890},
{id:'demo-5',user_id:'demo-2',title:'Wellbeing ve vzdělávání dospělých',activity_date:shift(26),format:'Konference',location:'Praha · místo bude upřesněno',url:'',description:'Inspirace pro podporu psychické pohody účastníků i lektorů. Hledám konkrétní postupy pro bezpečné prostředí při učení.',reflection:'',cost:3200},
{id:'demo-6',user_id:'demo-3',title:'Od vzdělávacích potřeb k dobrému programu',activity_date:shift(7),format:'Seminář',location:'KCV · prezenční setkání',url:'',description:'Jak mapovat skutečné potřeby škol a promítnout je do cílů vzdělávacího programu.',reflection:'',cost:0}];
const person=id=>profiles.find(p=>p.id===id)?.display_name||'Jméno není doplněné';
function toast(s){$('#toast').textContent=s;$('#toast').hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>$('#toast').hidden=true,4000)}
const attachments=createAttachmentController({getDb:()=>db,getUser:()=>user,isDemo:()=>demo,onError:toast});
let activitySaving=false;
$('#editor').addEventListener('cancel',e=>{if(activitySaving)e.preventDefault();});
document.addEventListener('click',e=>{if(activitySaving&&e.target.closest('#editor')){e.preventDefault();e.stopImmediatePropagation();}},true);
function filtered(){const q=$('#search').value.toLocaleLowerCase('cs'),owner=$('#owner').value,status=$('#status').value,format=$('#formatFilter').value;const year=Number($('#period').value),from=year+'-09-01',to=(year+1)+'-08-31';return activities.filter(a=>(!owner||a.user_id===owner)&&(!status||state(a)===status)&&(!format||formatLabel(a.format)===format)&&a.activity_date>=from&&a.activity_date<=to&&(!q||[a.title,a.description,a.location,person(a.user_id)].join(' ').toLocaleLowerCase('cs').includes(q))).sort((a,b)=>a.activity_date.localeCompare(b.activity_date)||a.title.localeCompare(b.title,'cs'))}
function bars(selector,entries,format=n=>String(n)){const max=Math.max(...entries.map(x=>x[1]),1);$(selector).innerHTML=entries.length?entries.map(([name,n])=>`<div class="barrow"><div class="barlabel"><span>${esc(name)}</span><b>${esc(format(n))}</b></div><div class="track"><div class="bar" style="width:${n/max*100}%"></div></div></div>`).join(''):'<p>Pro tento výběr nejsou k dispozici žádné aktivity.</p>'}
function syncRecoveryFields(){
 $('#auth').setAttribute('aria-labelledby',recoveryMode?'recoveryTitle':'authTitle');
 $('#loginFields').hidden=recoveryMode;
 $('#recoveryFields').hidden=!recoveryMode;
 for(const input of $$('#loginFields input'))input.disabled=recoveryMode;
 for(const input of $$('#recoveryFields input')){
  input.disabled=!recoveryMode||!recoveryReady;
  input.required=recoveryMode;
 }
 $('#recoverySubmit').disabled=!recoveryReady||recoverySaving;
}
function rememberRecovery(userId){
 try { sessionStorage.setItem(recoveryStorageKey,userId); } catch {}
}
function forgetRecovery(){
 try { sessionStorage.removeItem(recoveryStorageKey); } catch {}
}
function handleAuthChange(event,session){
 if(signingOut)return;
 user=session?.user||null;
 if(event==='PASSWORD_RECOVERY'&&user){
  recoveryMode=true;
  recoveryReady=true;
  rememberRecovery(user.id);
  $('#recoveryError').textContent='';
 }
 if(event==='SIGNED_OUT'){
  recoveryReady=false;
  forgetRecovery();
 }
 syncAuthView();
 if(authInitialized&&!recoveryMode)setTimeout(()=>load().catch(err=>toast(err.message)),0);
}
async function saveRecoveredPassword(){
 if(recoverySaving)return;
 if(!recoveryReady||!user){
  $('#recoveryError').textContent='Odkaz pro obnovu hesla je neplatný nebo vypršel. Vraťte se k přihlášení a požádejte o nový.';
  return;
 }
 const password=$('#newPassword').value;
 if(password.length<8){
  $('#recoveryError').textContent='Nové heslo musí mít alespoň 8 znaků.';
  return;
 }
 if(password!==$('#confirmPassword').value){
  $('#recoveryError').textContent='Zadaná hesla se neshodují.';
  return;
 }
 recoverySaving=true;
 $('#recoverySubmit').disabled=true;
 $('#recoveryError').textContent='';
 try{
  const {error}=await db.auth.updateUser({password});
  if(error)throw error;
 }catch{
  $('#recoveryError').textContent='Heslo se nepodařilo změnit. Použijte jiné heslo a zkuste to znovu, případně požádejte o nový odkaz.';
  return;
 }finally{
  recoverySaving=false;
  $('#recoverySubmit').disabled=!recoveryReady||recoverySaving;
 }
 $('#newPassword').value='';
 $('#confirmPassword').value='';
 forgetRecovery();
 recoveryMode=false;
 recoveryReady=false;
 history.replaceState(null,'',location.pathname+location.search);
 syncAuthView();
 toast('Nové heslo bylo uloženo.');
 await load().catch(err=>toast('Heslo bylo změněno. '+err.message));
}
function syncAuthView(){
 const signedOut=!user||recoveryMode;
 syncRecoveryFields();
 document.body.classList.toggle('signed-out',signedOut);
 workspaceHub.sync(user?.id, !signedOut);
 $('main').hidden=signedOut;
 $('#authButton').hidden=signedOut;
 $('#identity').hidden=signedOut;
 if(signedOut){
  for(const dialog of $$('dialog:not(#auth)'))if(dialog.open)dialog.close();
  if(!$('#auth').open)$('#auth').show();
 }else if($('#auth').open)$('#auth').close();
}
const userIcon='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="6" r="5"/><path d="M4 22a8 8 0 0 1 16 0v1H4Z"/></svg>';
const clipIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m8 13 7-7a3 3 0 0 1 4 4L9 20a5 5 0 0 1-7-7L12 3a7 7 0 0 1 10 10L12 23" transform="translate(1 -1) scale(.9)"/></svg>';
const calendarIcon='<svg class="meta-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true"><path d="M3 8h18v13H3V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3M8 1v4M16 1v4"/><path fill="currentColor" stroke="none" d="M7 11h2v2H7zm4 0h2v2h-2zm4 0h2v2h-2zm-8 5h2v2H7zm4 0h2v2h-2zm4 0h2v2h-2z"/></svg>';
const statusIcons={
 done:'<circle cx="12" cy="12" r="11"/><path d="m6.5 12 3.5 3.5 7.5-8" fill="none" stroke="white" stroke-width="2.5"/>',
 pending:'<path d="M6 1h12c2 0 2 3 1 5-1 3-3 5-5 6 5 3 6 7 6 11H4c0-4 1-8 6-11C8 11 6 9 5 6 4 4 4 1 6 1Zm6 13-5 6h10Z" fill-rule="evenodd"/>',
 planned:'<circle cx="12" cy="12" r="11"/><path d="M12 5v7l4 3" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
};
function statusMarkup(a){const status=state(a);return `<span class="tag ${status}"><svg class="status-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${statusIcons[status]}</svg><span>${labels[status]}</span></span>`;}
const pinIcon='<svg class="meta-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>';
function activityActionButtons(activity, editLabel, showLabels = false) {
 const id = esc(activity.id);
 return `<button type="button" data-edit="${id}" aria-label="${editLabel}" title="${editLabel}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m16 3 5 5-12 12-6 1 1-6Z"/><path d="m14 5 5 5"/></svg>${showLabels ? editLabel : ''}</button>
 <button type="button" data-delete="${id}" aria-label="Smazat" title="Smazat"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></svg>${showLabels ? 'Smazat' : ''}</button>`;
}
function timelineMarkup(list){
 const ordered=[...list].sort((a,b)=>a.activity_date.localeCompare(b.activity_date)||a.title.localeCompare(b.title,'cs'));
 const day=today();let marked=false,month='';
 const marker=()=>`<div class="timeline-today"><span>Dnes · ${date(day)}</span></div>`;
 let html='<div class="timeline">';
 for(const a of ordered){
  if(!marked&&a.activity_date>=day){html+=marker();marked=true;}
  const key=a.activity_date.slice(0,7),d=new Date(a.activity_date+'T12:00:00');
  const monthLabel=key!==month?new Intl.DateTimeFormat('cs-CZ',{month:'long',year:'numeric'}).format(d):'';month=key;
  html+=`<div class="timeline-row"><h3 class="timeline-month">${esc(monthLabel)}</h3><article class="timeline-card"><div class="timeline-date"><strong>${new Intl.DateTimeFormat('cs-CZ',{day:'numeric',month:'numeric'}).format(d)}</strong><span>${new Intl.DateTimeFormat('cs-CZ',{weekday:'long'}).format(d)}</span></div><div class="timeline-content"><h3><button data-detail="${esc(a.id)}">${esc(a.title)}</button></h3><p class="timeline-format">${esc(formatLabel(a.format))}</p><p class="timeline-location">${pinIcon}<span>${esc(a.location)}</span></p><p class="timeline-description">${esc(a.description)}</p><div class="timeline-author">${userIcon}<span>${esc(person(a.user_id))}</span></div></div><div class="timeline-side"><div class="timeline-tags">${statusMarkup(a)}</div></div></article></div>`;
 }
 if(!marked)html+=marker();return html+'</div>';
}
function renderBoardSummary(list) {
 $('#resultCount').textContent = list.length;
 $('#plannedCount').textContent = list.filter(activity => state(activity) === 'planned').length;
}
function render(){
 syncAuthView();
 ideas.show(workspaceHub.isCurrent('development') && tab === 'ideas');
 $('#boardHeadingRow').hidden = tab === 'ideas';
 $('#boardTitle').hidden = tab !== 'board';
 $('#boardSummary').hidden = tab !== 'board';
 $('#statsTitle').hidden = tab !== 'stats';
 $('#boardActions').hidden = tab !== 'board';
 $('#addButton').hidden = tab !== 'board';
const list=filtered();const n=list.length,done=list.filter(a=>state(a)==='done').length;$('#total').textContent=n;$('#people').textContent=new Set(list.map(a=>a.user_id)).size;$('#reflections').textContent=done;$('#reflectionRate').textContent=n?Math.round(done/n*100)+' % z vybraných aktivit':'Zatím žádné aktivity';$('#cost').textContent=money(list.reduce((s,a)=>s+Number(a.cost),0));renderBoardSummary(list);$('#board').hidden=tab!=='board';$('#stats').hidden=tab!=='stats';$$('[data-tab]').forEach(button => {
  const active = button.dataset.tab === tab;
  button.classList.toggle('active', active);
  button.setAttribute('aria-pressed', String(active));
});$$('[data-view]').forEach(b=>{b.classList.toggle('selected',b.dataset.view===view);b.setAttribute('aria-pressed',String(b.dataset.view===view))});$('#activities').innerHTML=!list.length?`<div class="empty"><h3>${user?'Pro tento výběr tu zatím nic není.':'Váš společný prostor pro rozvoj'}</h3><p>${user?'Změňte filtry nebo přidejte první aktivitu.':'Přihlaste se a objevte vzdělávací aktivity svého týmu.'}</p></div>`:view==='timeline'?timelineMarkup(list):list.map(a=>`<article class="card"><div class="cardtop">${statusMarkup(a)}</div><h3><button data-detail="${esc(a.id)}">${esc(a.title)}</button></h3><p class="card-format">${esc(formatLabel(a.format))}</p><div class="meta"><span class="meta-item">${calendarIcon}<span>${date(a.activity_date)}</span></span><span class="meta-item">${pinIcon}<span>${esc(a.location)}</span></span></div><p class="description">${esc(a.description)}</p>${ratingMarkup(a.rating)}<div class="cardfoot"><div class="person">${userIcon}<span>${esc(person(a.user_id))}</span>${a.user_id===user?.id?`<div class="cardactions">${activityActionButtons(a, state(a)==='pending'?'Doplnit reflexi':'Upravit')}</div>`:''}</div><b>${money(a.cost)}</b></div></article>`).join('');
const owners=[...new Set(list.map(a=>a.user_id))];bars('#byOwner',owners.map(id=>[person(id),list.filter(a=>a.user_id===id).length]).sort((a,b)=>b[1]-a[1]));bars('#costByOwner',owners.map(id=>[person(id),list.filter(a=>a.user_id===id).reduce((s,a)=>s+Number(a.cost),0)]).sort((a,b)=>b[1]-a[1]),money);const months=[...new Set(list.map(a=>a.activity_date.slice(0,7)))].sort();bars('#byMonth',months.map(m=>[new Intl.DateTimeFormat('cs-CZ',{month:'long',year:'numeric'}).format(new Date(m+'-01T12:00:00')),list.filter(a=>a.activity_date.startsWith(m)).length]));bars('#byStatus',Object.entries(labels).map(([key,label])=>[label,list.filter(a=>state(a)===key).length]));$('#identity').innerHTML=user?userIcon+'<span>'+esc(person(user.id))+'</span>':'';$('#authButton').textContent=demo?'O ukázkovém režimu':user?'Odhlásit se':'Přihlásit se';}
let ownerFilterAccount = null;
function updateOwners() {
 const owner = $('#owner');
 const account = approvedTeamAccount;
 const selected = account !== ownerFilterAccount ? account ?? '' : owner.value;
 ownerFilterAccount = account;
 const surname = profile => profile.display_name.trim().split(/\s+/).at(-1) || '';
 const sortedProfiles = [...profiles].sort((a, b) =>
  surname(a).localeCompare(surname(b), 'cs') ||
  a.display_name.localeCompare(b.display_name, 'cs'));
 owner.innerHTML = '<option value="">Všichni garanti</option>' + sortedProfiles.map(profile =>
  `<option value="${esc(profile.id)}">${esc(profile.display_name)}</option>`).join('');
 owner.value = profiles.some(profile => profile.id === selected) ? selected : '';
}
async function allRows(table,columns,order){let rows=[];for(let offset=0;;offset+=1000){const r=await db.from(table).select(columns).order(order,{ascending:true}).range(offset,offset+999);if(r.error)throw Error('Data se nepodařilo načíst. Ověřte přístup do týmu a připojení.');rows.push(...r.data);if(r.data.length<1000)return rows;}}
let loadRevision=0;
let approvedTeamAccount = null;
async function load(){const revision=++loadRevision,accountId=user?.id;if(demo){profiles=demoProfiles;try{activities=JSON.parse(localStorage.getItem('dvpp-demo-v1'))||structuredClone(samples)}catch{activities=structuredClone(samples)}}else if(user){const membership=await db.from('dvpp_team_members').select('approved').eq('user_id',user.id).maybeSingle();if(membership.error)throw Error('Nelze ověřit členství v týmu.');const approved=membership.data?.approved===true;$('#notice').hidden=approved;$('#notice').textContent=approved?'':'Váš účet čeká na schválení správcem týmu. Teprve poté uvidíte a přidáte společné aktivity.';$('#addButton').disabled=!approved;const [nextActivities,nextProfiles]=await Promise.all([allRows('dvpp_activities','*','id'),allRows('dvpp_profiles','id, display_name','id')]);if(revision!==loadRevision||accountId!==user?.id)return;activities=nextActivities;profiles=nextProfiles;approvedTeamAccount=approved?accountId:null;}else{activities=[];profiles=[];approvedTeamAccount=null;$('#notice').hidden=true;$('#addButton').disabled=false}updateOwners();$('#updated').textContent='Aktualizováno '+new Intl.DateTimeFormat('cs-CZ',{hour:'2-digit',minute:'2-digit'}).format(new Date());render()}
function openEditor(id, draft) {
  if (!user) {
    $('#auth').showModal();
    return;
  }
  const activity = activities.find(item => item.id === id);
  if (activity && activity.user_id !== user.id) return;

  const form = $('#activityForm');
  const format = form.elements.format;
  format.querySelector('[data-legacy-format]')?.remove();
  format.querySelector('[data-draft-format]')?.remove();
  form.reset();

  if (activity) {
    const label = formatLabel(activity.format);
    if (![...format.options].some(option => option.value === label)) {
      const option = new Option(label, activity.format);
      option.dataset.legacyFormat = '';
      format.add(option);
    }
    format.value = label;
  }

  if (draft) {
    const draftFormat = formatLabel(draft.format);
    if ([...format.options].some(option => option.value === draftFormat)) {
      format.value = draftFormat;
    } else {
      const placeholder = new Option('Vyberte formu aktivity', '');
      placeholder.dataset.draftFormat = '';
      format.add(placeholder, 0);
      format.value = '';
    }
  }

  $('#formError').textContent = '';
  $('#editorTitle').textContent = activity ? 'Upravit rozvojovou aktivitu' : 'Nová rozvojová aktivita';
  const defaults = {activity_date: today(), cost: 0, ...draft};
  for (const name of ['id', 'title', 'activity_date', 'location', 'url', 'description', 'cost', 'reflection', 'rating']) {
    form.elements[name].value = activity?.[name] ?? defaults[name] ?? '';
  }
  loadReflectionEditor();
  syncReflection();
  renderRatingPicker();
  attachments.open(activity?.id);
  $('#editor').showModal();
}
function syncReflection(){const f=$('#activityForm'),future=f.elements.activity_date.value>today();attachments.setDisabled(future);f.elements.reflection.disabled=future;$('#reflectionEditor').contentEditable=String(!future);$('#reflectionEditor').setAttribute('aria-disabled',String(future));$('#reflectionLinkToggle').disabled=future;$('#reflectionLinkPanel').hidden=true;$('#reflectionLinkToggle').setAttribute('aria-expanded','false');$$('[data-reflection-format],[data-rating]').forEach(b=>b.disabled=future);$('#clearRating').disabled=future;$('#ratingHint').textContent=future?'Hodnocení můžete doplnit od data absolvování aktivity.':'';$('#reflectionHint').textContent=future?'Reflexi můžete doplnit od data absolvování aktivity.':'Co si odnášíte a jak to využijete ve své práci?'}
const richPrefix='@dvpp-richtext:';
function cleanReflectionHtml(html, allowColors = false){
 const root=document.createElement('template');root.innerHTML=String(html||'');
 const allowed=new Set(['P','DIV','BR','B','STRONG','I','EM','U','UL','OL','LI']);
 function clean(node){
  if(node.nodeType===3)return esc(node.textContent);
  if(node.nodeType!==1||['SCRIPT','STYLE','IFRAME','OBJECT','SVG','MATH'].includes(node.tagName))return '';
  const content=[...node.childNodes].map(clean).join('');
  if(node.tagName==='A'){const url=safeUrl(node.getAttribute('href'));return url?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${content}</a>`:content;}
  if (allowColors && ['SPAN', 'FONT'].includes(node.tagName)) {
    const colorNode = document.createElement('span');
    colorNode.style.color = node.tagName === 'FONT' ? node.getAttribute('color') : node.style.color;
    const palette = {'rgb(48,172,161)': '#30aca1', 'rgb(54,157,149)': '#369d95', 'rgb(36,95,168)': '#245fa8', 'rgb(0,0,0)': '#000000'};
    const color = palette[colorNode.style.color.replace(/\s+/g, '').toLowerCase()];
    return color ? `<span style="color:${color}">${content}</span>` : content;
  }
  if(!allowed.has(node.tagName))return content;
  const tag=node.tagName.toLowerCase();return tag==='br'?'<br>':`<${tag}>${content}</${tag}>`;
 }
 return [...root.content.childNodes].map(clean).join('');
}
function loadReflectionEditor(){const value=$('#reflectionText').value;$('#reflectionEditor').innerHTML=value.trim()?renderReflection(value):'';reflectionRange=null;}
function syncReflectionValue(){const editor=$('#reflectionEditor'),value=editor.textContent.trim()?richPrefix+cleanReflectionHtml(editor.innerHTML):'';$('#reflectionText').value=value;return value;}
function renderReflection(text){
 if(String(text||'').startsWith(richPrefix))return cleanReflectionHtml(String(text).slice(richPrefix.length));
 const plain=s=>esc(s).replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>').replace(/\*([^*\n]+)\*/g,'<em>$1</em>');
 const inline=s=>s.split(/(\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g).map(part=>{const match=/^\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(part);const url=match&&safeUrl(match[2]);return url?'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+plain(match[1])+'</a>':plain(part)}).join('');
 let html='',list='';
 for(const line of String(text||'').split(/\r?\n/)){
  const bullet=/^\s*-\s+(.+)$/.exec(line),number=/^\s*\d+\.\s+(.+)$/.exec(line),type=bullet?'ul':number?'ol':'';
  if(type!==list){if(list)html+='</'+list+'>';if(type)html+='<'+type+'>';list=type;}
  html+=type?'<li>'+inline((bullet||number)[1])+'</li>':line.trim()?'<p>'+inline(line)+'</p>':'<br>';
 }
 return html+(list?'</'+list+'>':'');
}
function reflectionPlainText(value){const root=document.createElement('div');root.innerHTML=renderReflection(value||'');return root.innerText||root.textContent||'';}
let reflectionRange=null;
function rememberReflectionSelection(){const selection=window.getSelection();if(selection.rangeCount&&$('#reflectionEditor').contains(selection.anchorNode)&&$('#reflectionEditor').contains(selection.focusNode))reflectionRange=selection.getRangeAt(0).cloneRange();}
function restoreReflectionSelection(){const editor=$('#reflectionEditor');editor.focus();const selection=window.getSelection();selection.removeAllRanges();if(reflectionRange&&editor.contains(reflectionRange.commonAncestorContainer))selection.addRange(reflectionRange);else{const range=document.createRange();range.selectNodeContents(editor);range.collapse(false);selection.addRange(range);}}
function formatReflection(kind){if($('#reflectionText').disabled)return;restoreReflectionSelection();const commands={bold:'bold',italic:'italic',bullet:'insertUnorderedList',numbered:'insertOrderedList'};if(!commands[kind])return;document.execCommand('styleWithCSS',false,false);document.execCommand(commands[kind],false,null);rememberReflectionSelection();syncReflectionValue();}
$$('[data-reflection-format]').forEach(b=>{b.onmousedown=e=>e.preventDefault();b.onclick=()=>formatReflection(b.dataset.reflectionFormat)});
$('#reflectionEditor').addEventListener('input',()=>{syncReflectionValue();rememberReflectionSelection()});
$('#reflectionEditor').addEventListener('keyup',rememberReflectionSelection);
$('#reflectionEditor').addEventListener('mouseup',rememberReflectionSelection);
$('#reflectionEditor').addEventListener('blur',rememberReflectionSelection);
$('#reflectionEditor').addEventListener('paste',e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));syncReflectionValue();rememberReflectionSelection()});
$('#reflectionEditor').addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&['b','i'].includes(e.key.toLowerCase())){e.preventDefault();rememberReflectionSelection();formatReflection(e.key.toLowerCase()==='b'?'bold':'italic')}});
$('#reflectionLinkToggle').onmousedown=e=>e.preventDefault();
$('#reflectionLinkToggle').onclick=()=>{if($('#reflectionText').disabled)return;rememberReflectionSelection();$('#reflectionLinkLabel').value=reflectionRange?.toString()||'';$('#reflectionLinkUrl').value='';$('#reflectionLinkError').textContent='';$('#reflectionLinkPanel').hidden=false;$('#reflectionLinkToggle').setAttribute('aria-expanded','true');$('#reflectionLinkUrl').focus()};
function closeReflectionLink(){ $('#reflectionLinkPanel').hidden=true;$('#reflectionLinkToggle').setAttribute('aria-expanded','false');restoreReflectionSelection() }
$('#reflectionLinkCancel').onclick=closeReflectionLink;
$('#reflectionLinkInsert').onclick=()=>{if($('#reflectionText').disabled)return;const url=safeUrl($('#reflectionLinkUrl').value.trim());if(!url){$('#reflectionLinkError').textContent='Zadejte platný odkaz začínající https:// nebo http://.';return;}const label=$('#reflectionLinkLabel').value.trim()||url;closeReflectionLink();const selection=window.getSelection(),range=selection.getRangeAt(0),link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.textContent=label;range.deleteContents();range.insertNode(link);range.setStartAfter(link);range.collapse(true);selection.removeAllRanges();selection.addRange(range);rememberReflectionSelection();syncReflectionValue()};
$('#reflectionLinkPanel').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('#reflectionLinkInsert').click()}if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeReflectionLink()}});
const starSvg='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.8 5.7 6.3.9-4.6 4.5 1.1 6.3-5.6-3-5.6 3 1.1-6.3L3 9.6l6.2-.9Z"/></svg>';
function ratingMarkup(rating){const value=Number(rating)||0;return `<div class="activity-rating" role="img" aria-label="Celkové hodnocení: ${value?value+' z 5 hvězdiček':'zatím nehodnoceno'}" title="${value?value+' z 5 hvězdiček':'Zatím nehodnoceno'}">${[1,2,3,4,5].map(n=>`<span class="${n<=value?'filled':''}">${starSvg}</span>`).join('')}</div>`;}
function renderRatingPicker(){const value=Number($('#activityForm').elements.rating.value)||0;$$('[data-rating]').forEach(b=>{const n=Number(b.dataset.rating);b.classList.toggle('filled',n<=value);b.setAttribute('aria-checked',String(n===value));b.tabIndex=n===(value||1)?0:-1});$('#ratingValue').textContent=value?value+' / 5':'Nehodnoceno';}
$$('[data-rating]').forEach(b=>{b.onclick=()=>{if(b.disabled)return;$('#activityForm').elements.rating.value=b.dataset.rating;renderRatingPicker()};b.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key)||b.disabled)return;e.preventDefault();const next=e.key==='Home'?1:e.key==='End'?5:Math.max(1,Math.min(5,Number(b.dataset.rating)+(['ArrowLeft','ArrowDown'].includes(e.key)?-1:1)));$('#activityForm').elements.rating.value=next;renderRatingPicker();$(`[data-rating="${next}"]`).focus()}});
$('#clearRating').onclick=()=>{if($('#clearRating').disabled)return;$('#activityForm').elements.rating.value='';renderRatingPicker()};

function detail(id){const a=activities.find(x=>x.id===id);if(!a)return;const url=safeUrl(a.url);const hasReflection=Boolean(a.reflection?.trim());$('#detailContent').innerHTML=`<div class="dialoghead"><div>${statusMarkup(a)}<h2>${esc(a.title)}</h2><p class="detail-format">${esc(formatLabel(a.format))}</p><p class="detail-date detail-icon-row">${calendarIcon}<span>${date(a.activity_date)}</span></p><p class="detail-author detail-icon-row">${userIcon}<span>${esc(person(a.user_id))}</span></p></div><button class="close" data-close="detail" aria-label="Zavřít">×</button></div><p class="detailtitle detail-location-title">Místo nebo online zdroj</p><p class="detailbody"><span class="detail-icon-row">${pinIcon}<span>${esc(a.location)}</span></span>${url?`<a class="detail-icon-row" href="${esc(url)}" rel="noopener noreferrer" target="_blank">${clipIcon}<span>Otevřít odkaz</span></a>`:''}</p><p class="detailtitle detail-section-heading">Popis rozvojové aktivity</p><p class="detailbody detail-description">${esc(a.description)}</p><section class="detail-reflection" aria-labelledby="detailReflectionTitle"><p id="detailReflectionTitle" class="detailtitle detail-section-heading detail-reflection-heading"><svg class="reflection-heading-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3h14a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3h-3l-4 3.5L8 19H5a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Z"/><path d="M7.5 7.5h4.5M7.5 11h9M7.5 14.5h9"/></svg><span>Reflexe vzdělávací aktivity</span></p><div class="detailbody formatted-reflection">${hasReflection ? renderReflection(a.reflection) : '<p class="reflection-empty">Reflexe zatím nebyla doplněna.</p>'}</div><button type="button" class="reflection-help-link" data-reflection-help aria-haspopup="dialog" aria-controls="reflectionHelp">Jak správně vyplnit reflexi?</button></section><div id="detailAttachments"></div><div class="detail-summary"><div><p class="detailtitle detail-section-heading">Celkové hodnocení</p>${ratingMarkup(a.rating)}</div><div><p class="detailtitle">Náklady</p><p>${money(a.cost)}</p></div></div>${user?.id===a.user_id?`<div class="actions"><div class="cardactions">${activityActionButtons(a, 'Upravit', true)}</div></div>`:''}`;$('#detail').showModal();attachments.showDetail(a.id,$('#detailAttachments'));}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.close)$('#'+b.dataset.close).close();if(b.hasAttribute('data-reflection-help'))$('#reflectionHelp').showModal();if(['cards','timeline'].includes(b.dataset.view)){view=b.dataset.view;render()}if(b.dataset.tab){tab=b.dataset.tab;render()}if(b.dataset.detail)detail(b.dataset.detail);if(b.dataset.edit){$('#detail').close();openEditor(b.dataset.edit)}if(b.dataset.delete){const a=activities.find(x=>x.id===b.dataset.delete);if(a?.user_id!==user?.id)return;removeId=a.id;$('#confirmDelete').showModal()}});
$('#addButton').onclick=()=>openEditor();$('#activityForm').elements.activity_date.onchange=syncReflection;
$('#activityForm').onsubmit=async e=>{e.preventDefault();if(activitySaving)return;if(attachments.loading){$('#formError').textContent='Počkejte na načtení příloh.';return;}syncReflectionValue();const f=e.target,d=Object.fromEntries(new FormData(f));if(!user)return;const old=activities.find(a=>a.id===d.id);if(old&&old.user_id!==user.id)return;const payload={title:d.title.trim(),activity_date:d.activity_date,format:d.format,location:d.location.trim(),url:d.url.trim(),description:d.description.trim(),cost:Number(d.cost),reflection:(d.reflection||'').trim(),rating:d.rating?Number(d.rating):null};if(payload.reflection.length>10000){$('#formError').textContent='Reflexe včetně formátování může mít nejvýše 10 000 znaků.';return;}if(payload.rating!==null&&(!Number.isInteger(payload.rating)||payload.rating<1||payload.rating>5)){$('#formError').textContent='Vyberte hodnocení od 1 do 5 hvězdiček.';return;}if(payload.rating&&payload.activity_date>today()){$('#formError').textContent='Hodnocení lze doplnit až po absolvování aktivity.';return;}if(!payload.title||!payload.description||!payload.location||!Number.isFinite(payload.cost)||payload.cost<0||payload.cost>99999999){$('#formError').textContent='Vyplňte název, místo, popis a platné nezáporné náklady.';return}if(payload.url&&!safeUrl(payload.url)){$('#formError').textContent='Zadejte platný odkaz začínající https:// nebo http://.';return}if(payload.reflection&&payload.activity_date>today()){$('#formError').textContent='Reflexi lze přidat až po absolvování aktivity.';return}if(attachments.changes&&payload.activity_date>today()){$('#formError').textContent='Přílohy lze upravovat až po absolvování aktivity.';return;}activitySaving=true;f.inert=true;$('#saveButton').disabled=true;$('#saveButton').textContent='Ukládání…';try{let savedId=old?.id;if(demo){if(old)Object.assign(old,payload);else{savedId=crypto.randomUUID();activities.push({...payload,id:savedId,user_id:user.id});}localStorage.setItem('dvpp-demo-v1',JSON.stringify(activities));render()}else{const q=old?db.from('dvpp_activities').update(payload).eq('id',old.id).eq('user_id',user.id):db.from('dvpp_activities').insert({...payload,user_id:user.id});const r=await q.select('id');if(r.error||!r.data?.length)throw Error('Aktivitu se nepodařilo uložit. Ověřte oprávnění a připojení.');savedId=r.data[0].id;}f.elements.id.value=savedId;if(!activities.some(a=>a.id===savedId))activities.push({...payload,id:savedId,user_id:user.id});await attachments.save(savedId);if(!demo)await load();$('#editor').close();toast(demo?'Ukázková aktivita uložena v tomto prohlížeči.':'Aktivita byla uložena.')}catch(err){$('#formError').textContent=err.message}finally{activitySaving=false;f.inert=false;$('#saveButton').disabled=false;$('#saveButton').textContent='Uložit aktivitu';syncReflection()}};
$('#deleteConfirmed').onclick=async()=>{const a=activities.find(x=>x.id===removeId);if(!a||a.user_id!==user?.id)return;$('#deleteConfirmed').disabled=true;try{await attachments.removeAll(a.id);if(demo){activities=activities.filter(x=>x.id!==removeId);localStorage.setItem('dvpp-demo-v1',JSON.stringify(activities));render()}else{const r=await db.from('dvpp_activities').delete().eq('id',removeId).eq('user_id',user.id).select('id');if(r.error||!r.data?.length)throw Error('Aktivitu nelze smazat.');await load()}$('#confirmDelete').close();$('#detail').close();toast('Aktivita byla smazána.')}catch(err){toast(err.message)}finally{$('#deleteConfirmed').disabled=false}};
['search','owner','period','status','formatFilter'].forEach(id=>$('#'+id).addEventListener(id==='search'?'input':'change',render));$('#reset').onclick=()=>{$('#search').value=$('#owner').value=$('#status').value=$('#formatFilter').value='';$('#period').value='2026';render()};
function clearSignedInView(){
 ++loadRevision;user=null;activities=[];profiles=[];approvedTeamAccount=null;
 $('#activityForm').reset();$('#reflectionEditor').replaceChildren();$('#authForm').reset();
 $('#detailContent').replaceChildren();$('#identity').replaceChildren();
 updateOwners();render();
}
async function signOutCurrentBrowser(){
 if(signingOut)return;
 signingOut=true;
 clearSignedInView();
 $('#loginSubmit').disabled=true;$('#forgot').disabled=true;$('#toggleRegister').disabled=true;
 $('#authError').textContent='Odhlašování…';
 let timeout;
 try{
  // Revocation is best effort; an expired/missing server session must not retain local credentials.
  await Promise.race([
   Promise.resolve().then(()=>db.auth.signOut({scope:'local'})).catch(()=>null),
   new Promise(resolve=>{timeout=setTimeout(resolve,5000);})
  ]);
  localStorage.removeItem(authStorageKey);
  localStorage.removeItem(authStorageKey+'-code-verifier');
  localStorage.removeItem(authStorageKey+'-user');
  if(localStorage.getItem(authStorageKey)!==null)throw Error('Session storage was not cleared');
  location.replace(location.origin+location.pathname);
 }catch{
  $('#authError').textContent='Prohlížeč nedovolil odstranit přihlášení. Zavřete tuto kartu a vymažte data tohoto webu.';
 }finally{clearTimeout(timeout);}
}
window.addEventListener('storage',event=>{
 if(!demo&&event.key===authStorageKey&&event.newValue===null&&!signingOut){
  signingOut=true;clearSignedInView();location.replace(location.origin+location.pathname);
 }
});
$('#authButton').onclick=async()=>{
 if(demo){toast('Ukázková data jsou jen v tomto prohlížeči. Týmové sdílení vyžaduje připojení Supabase.');return;}
 if(user)await signOutCurrentBrowser();else if(!$('#auth').open)$('#auth').show();
};
$('#toggleRegister').onclick=()=>{register=!register;$('#nameLabel').hidden=!register;$('#displayName').required=register;$('#authTitle').textContent=register?'Vytvořit účet garanta DVPP':'Přihlásit se';$('#loginSubmit').textContent=register?'Vytvořit účet':'Přihlásit se';$('#toggleRegister').textContent=register?'Mám účet – přihlásit se':'Vytvořit účet';$('#authError').textContent=''};
function setPasswordVisibility(visible){$('#password').type=visible?'text':'password';const button=$('#togglePassword');button.setAttribute('aria-pressed',String(visible));button.setAttribute('aria-label',visible?'Skrýt heslo':'Zobrazit heslo');button.title=visible?'Skrýt heslo':'Zobrazit heslo';}
$('#togglePassword').onclick=()=>setPasswordVisibility($('#password').type==='password');
$('#authForm').addEventListener('reset',()=>setPasswordVisibility(false));
$('#authForm').onsubmit=async e=>{e.preventDefault();if(recoveryMode){await saveRecoveredPassword();return;}$('#loginSubmit').disabled=true;$('#authError').textContent='';try{let r;if(register){r=await db.auth.signUp({email:$('#email').value,password:$('#password').value,options:{data:{display_name:$('#displayName').value.trim()},emailRedirectTo:appReturnUrl}});if(r.error)throw r.error;if(!r.data.session){$('#authError').textContent='Zkontrolujte e-mail a potvrďte registraci. Potvrzené adresy @kcv.cz získají přístup automaticky; ostatní účty schvaluje správce.';return}}else{r=await db.auth.signInWithPassword({email:$('#email').value,password:$('#password').value});if(r.error)throw r.error}user=r.data.user;await load();$('#auth').close();$('#password').value='';setPasswordVisibility(false);toast('Jste přihlášeni.')}catch{$('#authError').textContent='Přihlášení nebo registrace se nezdařily. Zkontrolujte údaje, potvrzení e-mailu a členství v týmu.'}finally{$('#loginSubmit').disabled=false}};
$('#cancelRecovery').onclick=async()=>{
 forgetRecovery();
 recoveryMode=false;
 recoveryReady=false;
 if(user)await signOutCurrentBrowser();
 else location.replace(appReturnUrl);
};
function recoverySendError(error){
 if(error?.code==='over_email_send_rate_limit'){
  return 'Byl vyčerpán limit pro odesílání e-mailů. Vyčkejte přibližně hodinu a poté požádejte o nový odkaz. Opakované klikání nyní nepomůže.';
 }
 if(error?.status===429||error?.code==='over_request_rate_limit'){
  return 'O obnovu hesla bylo požádáno příliš často. Vyčkejte chvíli a zkuste to znovu.';
 }
 if(error?.code==='email_address_not_authorized'){
  return 'Poštovní služba zatím nemá povolené odesílání na tuto adresu. Obraťte se na správce aplikace.';
 }
 return 'Odkaz se nepodařilo odeslat. Zkontrolujte připojení a zkuste to později. Pokud chyba trvá, obraťte se na správce aplikace.';
}
let recoveryEmailPending=false;
let recoveryEmailRetryAt=0;
async function requestRecoveryEmail(){
 if(recoveryEmailPending)return;
 const email=$('#email').value.trim();
 if(!email||!$('#email').checkValidity()){
  $('#authError').textContent='Nejprve vyplňte platný e-mail.';
  return;
 }
 if(Date.now()<recoveryEmailRetryAt){
  $('#authError').textContent='Před další žádostí o obnovu hesla vyčkejte alespoň minutu.';
  return;
 }
 recoveryEmailPending=true;
 $('#forgot').disabled=true;
 $('#authError').textContent='Odesílání odkazu…';
 try{
  const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:appReturnUrl});
  if(error){
   $('#authError').textContent=recoverySendError(error);
   return;
  }
  recoveryEmailRetryAt=Date.now()+60000;
  $('#authError').textContent='Pokud účet existuje, přijde vám odkaz pro obnovu hesla. Zkontrolujte také nevyžádanou poštu.';
 }catch{
  $('#authError').textContent=recoverySendError(null);
 }finally{
  recoveryEmailPending=false;
  $('#forgot').disabled=false;
 }
}
$('#forgot').onclick=requestRecoveryEmail;
$('#export').onclick = async () => {
  const account = getIdeasAccount();
  if (!account) return;
  const button = $('#export');
  button.disabled = true;
  try {
    const activities = filtered().map(a => [
      a.title, a.activity_date, person(a.user_id), formatLabel(a.format), a.location, a.url,
      a.description, reflectionPlainText(a.reflection), a.cost, labels[state(a)], a.rating || '',
      'Nástěnka aktivit',
    ]);
    const inspirations = await ideas.exportRows();
    if (getIdeasAccount() !== account) return;
    const header = ['Název', 'Datum', 'Garant DVPP', 'Forma', 'Místo', 'Odkaz', 'Popis',
      'Reflexe', 'Náklady Kč', 'Stav', 'Celkové hodnocení', 'Záložka'];
    const csv = '\uFEFF' + [header, ...activities, ...inspirations].map(row => row.map(value => {
      const text = String(value ?? '');
      const safeText = /^(?:\s*[=+\-@]|[\t\r\n])/.test(text) ? "'" + text : text;
      return '"' + safeText.replaceAll('"', '""') + '"';
    }).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'osobni-rozvoj-dvpp.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    if (getIdeasAccount() === account) toast('CSV se nepodařilo exportovat. Zkuste to znovu.');
  } finally {
    button.disabled = false;
  }
};
async function init(){
 syncAuthView();
 if(demo){
  $('#notice').innerHTML='<span><b>Ukázkový režim</b> · Smyšlené aktivity pro vyzkoušení. Úpravy se ukládají pouze v tomto prohlížeči.</span><span>Týmové sdílení čeká na připojení Supabase.</span>';
  await load();
  return;
 }
 $('#notice').hidden=true;
 $('#authButton').disabled=true;
 $('#addButton').disabled=true;
 try{
  const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.4/+esm');
  db=createClient(config.supabaseUrl,config.supabasePublishableKey,{auth:{storageKey:authStorageKey}});
  // Subscribe before awaiting initialization: recovery events are emitted while the URL is processed.
  db.auth.onAuthStateChange(handleAuthChange);
  const {data,error}=await db.auth.getSession();
  if(error)throw error;
  user=data.session?.user||null;
  try{
   if(user&&sessionStorage.getItem(recoveryStorageKey)===user.id){
    recoveryMode=true;
    recoveryReady=true;
   }else if(!recoveryReady){
    forgetRecovery();
   }
  }catch{}
  authInitialized=true;
  if(recoveryMode){
   syncAuthView();
   if(!recoveryReady)$('#recoveryError').textContent='Odkaz pro obnovu hesla je neplatný nebo vypršel. Vraťte se k přihlášení a požádejte o nový.';
  }else await load();
  $('#authButton').disabled=false;
  $('#loginSubmit').disabled=false;
  $('#forgot').disabled=false;
  db.channel('activities-changes').on('postgres_changes',{event:'*',schema:'public',table:'dvpp_activities'},()=>{
   if(!recoveryMode)load().catch(err=>toast(err.message));
  }).subscribe();
 }catch(err){
  if(recoveryMode){
   recoveryReady=false;
   syncAuthView();
   $('#recoveryError').textContent='Odkaz pro obnovu hesla se nepodařilo ověřit. Vraťte se k přihlášení a požádejte o nový.';
  }else{
   $('#notice').hidden=false;
   $('#notice').textContent='Společný prostor se nepodařilo načíst. '+err.message;
   $('#authError').textContent='Přihlášení se nepodařilo načíst. Obnovte stránku a zkuste to znovu.';
   render();
  }
 }
}
const getIdeasAccount = () => !recoveryMode && user && (demo || approvedTeamAccount === user.id) ? user.id : null;
const ideas = createIdeasBoard({
  getAccount: getIdeasAccount,
  getDb: () => db,
  loadRows: () => allRows('dvpp_ideas', 'id, author_id, title, format, description, url, event_date, created_at', 'id'),
  demo,
  esc,
  safeUrl,
  person,
  userIcon,
  calendarIcon,
  date,
  today,
  toast,
  richPrefix,
  cleanRichHtml: html => cleanReflectionHtml(html, true),
  planActivity: draft => openEditor(undefined, draft),
});
const workspaceHub = createWorkspaceHub({esc, onChange: () => { tab = 'board'; render(); }});
init();
