import {createIdeasBoard} from './ideas.js';
const $=id=>document.getElementById(id);
document.querySelector('main').hidden=false;document.getElementById('developmentApp').hidden=false;document.body.classList.remove('signed-out');$('notice').hidden=true;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pause=()=>new Promise(r=>setTimeout(r,70));
const check=(v,m)=>{if(!v)throw Error(m)};
let account='user-one',server={resource_ids:[],revision:0},failSave=false,failRead=false,holdSave=null,releaseSave;
let rows=[
 {id:'a',title:'Zdroj A',format:'Vzdělávací zdroj',created_at:'2026-12-03'},
 {id:'b',title:'Zdroj B s delším názvem',format:'Vzdělávací zdroj',created_at:'2026-12-02'},
 {id:'c',title:'Zdroj C',format:'Publikace',created_at:'2026-12-01'},
 {id:'later',title:'Pozdější událost',format:'Vzdělávací akce',created_at:'2026-12-03',event_date:'2027-03-01'},
 {id:'early',title:'Nejbližší událost',format:'Vzdělávací akce',created_at:'2026-12-02',event_date:'2027-01-01'},
 {id:'undated',title:'Bez termínu',format:'Vzdělávací akce',created_at:'2026-12-01'}
].map(row=>({author_id:'user-one',description:'Popis zdroje a jeho přínosu pro rozvoj. '.repeat(15),url:'https://example.com/',...row}));
const clone=x=>JSON.parse(JSON.stringify(x));
const db={from(table){
 if(table==='dvpp_ideas') {
  let values,id;const q={update(v){values=v;return q},eq(k,v){id=v;return q},select(){return q},async single(){const row=rows.find(r=>r.id===id);Object.assign(row,values);return {data:clone(row)}}};return q;
 }
 check(table==='dvpp_resource_order','only order table written');
 let payload,revision;
 const q={
  select(){return q},
  eq(key,value){if(key==='revision')revision=value;return q},
  update(value){payload=value;return q},
  async single(){if(failRead)return {error:Error('read failed')};return {data:clone(server)}},
  async maybeSingle(){
   if(holdSave)await holdSave;
   if(failSave)return {error:Error('offline')};
   if(revision!==server.revision)return {data:null};
   server=clone(payload);return {data:clone(server)};
  }
 };return q;
}};
const board=createIdeasBoard({getAccount:()=>account,getDb:()=>db,loadRows:async()=>clone(rows),demo:false,esc,safeUrl:s=>s,person:()=> 'Garant',userIcon:'',calendarIcon:'',date:s=>s,today:()=> '2026-12-11',toast:message=>{window.lastToast=message},richPrefix:'@dvpp-richtext:',cleanRichHtml:s=>s,planActivity(){}});
const ids=()=>[...$('ideaCards').querySelectorAll('[data-resource-id]')].map(e=>e.dataset.resourceId);
const card=id=>[...$('ideaCards').querySelectorAll('[data-resource-id]')].find(e=>e.dataset.resourceId===id);
const handle=id=>card(id).querySelector('.idea-reorder');
const key=(id,key)=>handle(id).dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
const drag=(id,target,after)=>{
 const transfer=new DataTransfer(),rect=card(target).getBoundingClientRect();
 handle(id).dispatchEvent(new DragEvent('dragstart',{bubbles:true,cancelable:true,dataTransfer:transfer}));
 const x=rect.left+rect.width*(after?.8:.2),y=rect.top+rect.height/2;
 card(target).dispatchEvent(new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer:transfer,clientX:x,clientY:y}));
 check(card(target).dataset.dropSide===(after?'after':'before'),'drop marker');
 card(target).dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:transfer,clientX:x,clientY:y}));
};
window.dragQa={ids,get revision(){return server.revision}};
(async()=>{try{
 board.show(true);await pause();
 check(!$('ideaCards').querySelector('.idea-reorder'),'events do not have handles');
 check([...$('ideaCards').querySelectorAll('h3 button')].map(e=>e.textContent).join('|')==='Nejbližší událost|Pozdější událost|Bez termínu','event date sorting unchanged');
 $('showIdeaResources').click();
 check(ids().join('')==='abc','initial newest first');
 check(handle('a').draggable&&!handle('a').disabled,'drag handle enabled');
 card('a').querySelector('[data-edit-idea]').click();$('ideaForm').elements.title.value='Upravený zdroj A';$('ideaForm').requestSubmit();await pause();
 check(!$('ideaEditor').open&&!handle('a').disabled&&handle('a').draggable,'editing does not leave handles disabled');
 drag('c','a',false);await pause();
 check(ids().join('')==='cab'&&server.resource_ids.join('')==='cab'&&server.revision===1,'drop persisted shared order');
 board.show(false);board.show(true);await pause();
 check(ids().join('')==='cab','order survives reload');
 account='user-two';board.show(false);board.show(true);await pause();$('showIdeaResources').click();
 check(ids().join('')==='cab','other account sees shared order');
 key('a','ArrowRight');await pause();check(ids().join('')==='cba','keyboard persisted order');
 const stable=ids().join(''),revision=server.revision;
 failSave=true;key('a','ArrowLeft');await pause();
 check(ids().join('')===stable&&server.revision===revision,'failed save rolls back');
 check($('resourceOrderStatus').textContent.includes('nepodařilo uložit'),'failure reported');failSave=false;
 server={resource_ids:['b','a','c'],revision:server.revision+1};
 key('a','ArrowLeft');await pause();
 check(ids().join('')==='bac'&&server.resource_ids.join('')==='bac','concurrent order loaded without overwrite');
 check($('resourceOrderStatus').textContent.includes('někdo jiný'),'conflict reported');
 rows.push({id:'new',title:'Nový zdroj',format:'Vzdělávací zdroj',created_at:'2026-12-04',author_id:'user-one',description:'Nový zdroj',url:''});
 board.show(false);board.show(true);await pause();check(ids().join('|')==='new|b|a|c','new resource appears before saved order');
 rows=rows.filter(row=>row.id!=='a');board.show(false);board.show(true);await pause();check(ids().join('|')==='new|b|c','stale deleted IDs ignored');
 failRead=true;board.show(false);board.show(true);await pause();
 check(handle('b').disabled&&!handle('b').draggable,'read failure prevents overwrite');
 failRead=false;$('retryIdeas').click();await pause();check(!handle('b').disabled,'retry restores dragging');
 $('showIdeaEvents').click();check(!$('ideaCards').querySelector('.idea-reorder')&&$('resourceOrderStatus').hidden,'events remain automatic');
 $('showIdeaResources').click();
 holdSave=new Promise(r=>releaseSave=r);key('b','ArrowRight');
 check([...$('ideaCards').querySelectorAll('.idea-reorder')].every(e=>e.disabled),'saving locks further moves');
 account=null;board.show(false);releaseSave();holdSave=null;await pause();
 check($('ideaCards').children.length===0,'late save cannot restore logged-out data');
 account='user-one';board.show(true);await pause();$('showIdeaResources').click();
 check(!handle('b').disabled,'new session loads current order');
 document.body.dataset.qa='PASS drag, persisted shared order, keyboard, failures, concurrency, new/deleted rows, logout and chronological events';
}catch(error){document.body.dataset.qa='FAIL '+error.message}})();
