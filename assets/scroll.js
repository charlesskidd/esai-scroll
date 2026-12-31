(() => {
'use strict';
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const feed = $('#feed'), overlay = $('#overlay'), body = $('#sheetBody');
const TYPE = {esai:'Esai',buku:'Buku',kuliah:'Kuliah',pidato:'Pidato',podcast:'Podcast'};
const store = {
 get(k, fallback) { try { const v=localStorage.getItem(k); return v===null?fallback:JSON.parse(v); } catch { return fallback; } },
 set(k,v) { try { localStorage.setItem(k,typeof v==='string' && k==='esai-scroll-theme'?v:JSON.stringify(v)); } catch {} }
};
const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeURL = u => { try { const x=new URL(u); return /^https?:$/.test(x.protocol)?esc(x.href):'#'; } catch{return '#';} };
const num = n => n.toLocaleString('id-ID');
const fold = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const icons = {
 heart:'<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
 book:'<path d="M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1Z"/><path d="M12 5v15"/>',
 copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
 external:'<path d="M7 17 17 7M7 7h10v10"/>',
 shuffle:'<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>'
};
const icon=n=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[n]+'</svg>';
let items=[], byId=new Map(), cols=new Map(), list=[], current=0, tab='semua';
let saved=new Set(store.get('esai-scroll-saved',[]));
let filters=emptyFilters(), raf=0, toastTimer=0, lastFocus=null, historySeed=0;
function emptyFilters(){return {q:'',type:'',author:'',category:'',source:'',tag:'',featured:false,sort:'pilihan',saved:false};}
function filterActive(){return Object.entries(filters).some(([k,v])=>k==='sort'?v!=='pilihan':Boolean(v));}
function year(x){return x.year_label || (x.year?String(x.year):'');}
function group(x){return x.type==='esai'?'esai':x.type==='buku'?'buku':'media';}
function hash(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
function initials(s){return String(s||'?').split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0]).join('').toUpperCase();}
function domain(u){try{return new URL(u).hostname.replace(/^www\./,'');}catch{return '';}}
function toast(msg){const el=$('#toast');el.textContent=msg;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2200);}
function matchesTab(x,t=tab){return t==='semua'||group(x)===t;}
function matches(x,f=filters){
 if(f.type&&x.type!==f.type)return false;
 if(f.author&&x.author!==f.author)return false;
 if(f.category&&x.category!==f.category&&!(x.tags||[]).includes(f.category))return false;
 if(f.source&&!x.collections.includes(f.source))return false;
 if(f.tag&&!(x.tags||[]).includes(f.tag))return false;
 if(f.featured&&!x.featured)return false;
 if(f.saved&&!saved.has(x.id))return false;
 if(f.q){const terms=fold(f.q).trim().split(/\s+/);if(!terms.every(t=>x._search.includes(t)))return false;}
 return true;
}
function curated(arr){
 const out=[];
 for(const featured of [true,false]){
   const buckets={esai:new Map(),buku:new Map(),media:new Map()};
   for(const x of arr){
     if(Boolean(x.featured)!==featured)continue;
     const g=buckets[group(x)],k=x.collections[0];
     if(!g.has(k))g.set(k,[]);
     g.get(k).push(x);
   }
   const queues={};
   for(const [g,m] of Object.entries(buckets)){
     const bs=[...m.values()],q=[];
     const max=Math.max(0,...bs.map(b=>b.length));
     for(let i=0;i<max;i++)for(const b of bs)if(i<b.length)q.push(b[i]);
     queues[g]={q,i:0};
   }
   const pattern=['esai','buku','esai','buku','media'];
   let remaining=Object.values(queues).reduce((n,q)=>n+q.q.length,0);
   while(remaining){
     for(const g of pattern){const q=queues[g];if(q.i<q.q.length){out.push(q.q[q.i++]);remaining--;}}
   }
 }
 return out;
}
function ordered(arr,sort){
 if(sort==='pilihan')return curated(arr);
 if(sort==='baru')return arr.slice().sort((a,b)=>(b.year|| -9999)-(a.year||-9999));
 if(sort==='lama')return arr.slice().sort((a,b)=>(a.year||9999)-(b.year||9999));
 if(sort==='judul')return arr.slice().sort((a,b)=>a.title_id.localeCompare(b.title_id,'id'));
 const a=arr.slice();
 for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}
 return a;
}
function build(startId=null,sort=true){
 let arr=items.filter(x=>matchesTab(x)&&matches(x));
 list=sort?ordered(arr,filters.sort):arr;
 if(startId&&byId.has(startId)){
   const i=list.findIndex(x=>x.id===startId);
   if(i<0)return false;
   // Keep the linked item at its natural position below.
 }
 $$('[data-tab]').forEach(b=>{const active=b.dataset.tab===tab;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
 $('#filterDot').hidden=!filterActive();
 feed.replaceChildren();
 if(!list.length){
   feed.innerHTML='<div class="empty"><h1>Tidak ada bacaan</h1><p>Coba ubah filter atau pilih jenis bacaan lain.</p><button class="secondary" style="max-width:240px" id="emptyReset">Tampilkan semua bacaan</button></div>';
   $('#emptyReset').addEventListener('click',resetAll);
   current=0;updateProgress();return true;
 }
 const frag=document.createDocumentFragment();
 list.forEach((x,i)=>{const el=document.createElement('article');el.className='slide';el.dataset.index=i;el.dataset.id=x.id;el.style.setProperty('--hue',hash(x.author)%360);el.setAttribute('aria-label',x.title_id);frag.appendChild(el);});
 feed.appendChild(frag);
 const idx=startId?Math.max(0,list.findIndex(x=>x.id===startId)):0;
 go(idx,false);
 return true;
}
function cardHTML(x,i){
 const len=x.title_id.length;
 const size=len>105?' longer':len>55?' long':'';
 const y=year(x);
 const sub=x.type==='kuliah'?x.meta[0]:x.type==='podcast'?x.meta.join(' · '):x.collections.map(c=>cols.get(c)?.name).filter(Boolean)[0];
 const isSaved=saved.has(x.id);
 return '<div class="card-top"><span class="brand-mini"><img src="assets/favicon.svg" alt="" width="25" height="25">Esai Scroll</span><span class="counter">'+num(i+1)+' / '+num(list.length)+'</span></div>'+
 '<div class="content"><div class="meta"><span class="badge">'+esc(TYPE[x.type])+'</span>'+(y?'<span>'+esc((x.collections[0]==='0f64efff')?'Peristiwa '+y:y)+'</span>':'')+(x.featured?'<span class="featured">★ Pilihan</span>':'')+'</div>'+
 '<h1 class="title'+size+'">'+esc(x.title_id)+'</h1>'+
 (x.title_orig&&x.title_orig!==x.title_id?'<p class="original">'+esc(x.title_orig)+'</p>':'<div style="height:5px"></div>')+
 '<div class="author"><span class="avatar" aria-hidden="true">'+esc(initials(x.author))+'</span><div><div class="author-name">'+esc(x.author)+'</div><div class="author-sub">'+esc(sub||'')+'</div></div></div>'+
 (x.hook?'<p class="hook">'+esc(x.hook)+'</p>':'')+
 '<p class="summary">'+esc(x.summary)+'</p>'+
 '<div class="tags">'+x.tags.map(t=>'<span class="tag">'+esc(t)+'</span>').join('')+'</div>'+
 '<button type="button" class="read-more" data-action="detail">Baca Lengkap →</button></div>'+
 '<div class="rail">'+
 '<button type="button" class="action" data-action="save" aria-label="Simpan bacaan" aria-pressed="'+isSaved+'"><span class="circle">'+icon('heart')+'</span>'+(isSaved?'Tersimpan':'Simpan')+'</button>'+
 '<button type="button" class="action" data-action="detail" aria-label="Baca Lengkap"><span class="circle">'+icon('book')+'</span>Lengkap</button>'+
 '<button type="button" class="action" data-action="copy" aria-label="Salin ringkasan dan tautan"><span class="circle">'+icon('copy')+'</span>Salin</button>'+
 '<a class="action" href="'+safeURL(x.source_url)+'" target="_blank" rel="noopener noreferrer" aria-label="Buka sumber asli"><span class="circle">'+icon('external')+'</span>Asli</a>'+
 '<button type="button" class="action" data-action="random" aria-label="Bacaan acak"><span class="circle">'+icon('shuffle')+'</span>Acak</button>'+
 '</div><div class="card-bottom"><span class="source-domain">'+esc(domain(x.source_url))+'</span><span class="hint">'+(i===list.length-1?'Akhir daftar':'Geser ke atas ↑')+'</span></div>';
}
function fit(el){
 if(!el||!el.firstElementChild)return;
 const c=el.querySelector('.content');
 const parts=[...c.children];
 const sum=c.querySelector('.summary'),hook=c.querySelector('.hook'),tags=c.querySelector('.tags');
 sum.style.webkitLineClamp='';sum.classList.remove('clamped');
 if(hook){hook.classList.remove('clamped');hook.style.webkitLineClamp='';}
 tags.hidden=false;
 c.style.justifyContent='center';
 // Measure natural content including margins; centered flex overflow can hide in both directions.
 function overflow(){
   const cs=getComputedStyle(c);
   let h=0;
   for(const p of parts){if(p.hidden)continue;const s=getComputedStyle(p);h+=p.getBoundingClientRect().height+parseFloat(s.marginTop)+parseFloat(s.marginBottom);}
   return h>c.clientHeight+1;
 }
 if(!overflow())return;
 if(hook){hook.classList.add('clamped');hook.style.webkitLineClamp='3';}
 if(!overflow())return;
 tags.hidden=true;
 const line=parseFloat(getComputedStyle(sum).lineHeight);
 let n=Math.max(2,Math.floor(sum.getBoundingClientRect().height/line));
 sum.classList.add('clamped');
 while(n>1&&overflow()){sum.style.webkitLineClamp=String(--n);}
 if(overflow()&&hook){hook.style.webkitLineClamp='2';}
}
function renderAround(){
 for(let i=0;i<list.length;i++){
   // Only clear previously rendered cards, keeping track below.
   break;
 }
 const keep=new Set();
 for(let i=Math.max(0,current-2);i<=Math.min(list.length-1,current+2);i++)keep.add(i);
 rendered.forEach(i=>{if(!keep.has(i)){const el=feed.children[i];if(el)el.replaceChildren();}});
 const next=new Set();
 keep.forEach(i=>{
   const el=feed.children[i];if(!el)return;
   if(!el.firstElementChild){el.innerHTML=cardHTML(list[i],i);fit(el);}
   next.add(i);
 });
 rendered=next;
}
let rendered=new Set();
function go(i,smooth=true){
 if(!list.length)return;
 i=Math.max(0,Math.min(list.length-1,i));
 current=i;renderAround();
 feed.scrollTo({top:i*feed.clientHeight,behavior:smooth&&!matchMedia('(prefers-reduced-motion: reduce)').matches?'smooth':'instant'});
 updateProgress();
}
function updateProgress(){
 const x=list[current];
 $('#progressBar').style.width=list.length?((current+1)/list.length*100)+'%':'0%';
 $('#prevBtn').disabled=!list.length||current===0;
 $('#nextBtn').disabled=!list.length||current>=list.length-1;
 if(x){
   const h='#'+encodeURIComponent(x.id);
   if(location.hash!==h)history.replaceState(null,'',h);
 }
}
feed.addEventListener('scroll',()=>{
 if(raf)return;
 raf=requestAnimationFrame(()=>{
   raf=0;if(!list.length)return;
   const i=Math.max(0,Math.min(list.length-1,Math.round(feed.scrollTop/feed.clientHeight)));
   if(i!==current){current=i;renderAround();updateProgress();}
 });
},{passive:true});
function refresh(){rendered=new Set();return build();}
function selectTab(t){ filters.saved=false;
 tab=t;
 if(filters.type){
   const g=filters.type==='esai'?'esai':filters.type==='buku'?'buku':'media';
   if(t!=='semua'&&g!==t)filters.type='';
 }
 refresh();
}
function resetAll(){tab='semua';filters=emptyFilters();refresh();}
function updateSaved(){
 $('#savedCount').textContent=num(saved.size);
 $$('.slide[data-id]').forEach(el=>{
   const b=el.querySelector('[data-action="save"]');if(!b)return;
   const yes=saved.has(el.dataset.id);b.setAttribute('aria-pressed',String(yes));b.lastChild.textContent=yes?'Tersimpan':'Simpan';
 });
}
function toggleSave(x){
 if(saved.has(x.id)){saved.delete(x.id);toast('Dihapus dari Simpanan');}
 else{saved.add(x.id);toast('Disimpan di perangkat ini');}
 store.set('esai-scroll-saved',[...saved]);updateSaved();
}
function openSheet(title,html){
 if(overlay.hidden)lastFocus=document.activeElement;
 $('#sheetTitle').textContent=title;body.innerHTML=html;overlay.hidden=false;body.scrollTop=0;
 feed.inert=true;$('.topbar').inert=true;
 $('#closeBtn').focus({preventScroll:true});
}
function closeSheet(){
 if(overlay.hidden)return;
 overlay.hidden=true;body.replaceChildren();feed.inert=false;$('.topbar').inert=false;
 if(lastFocus&&document.contains(lastFocus))lastFocus.focus({preventScroll:true});
 else feed.focus({preventScroll:true});
}
let deepData=null, deepPromise=null, detailSeq=0, sheetItem=null;
function loadDeep(){
 if(deepData)return Promise.resolve(deepData);
 if(!deepPromise)deepPromise=fetch('data/essays-deep.json?v=deep2').then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json();}).then(d=>{deepData=d;return d;}).catch(e=>{deepPromise=null;console.warn('Bacaan mendalam belum dapat dimuat',e);return null;});
 return deepPromise;
}
const normText = s => fold(s).replace(/[^\p{L}\p{N}]+/gu,'');
function rich(s){return esc(s).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/(^|[^*])\*([^*\n]+)\*/g,'$1<em>$2</em>');}
function uniqueInsights(x,list){
 const quote=normText(x.hook), seen=new Set(), out=[];
 for(const t of list||[]){
   const n=normText(t);
   if(!n||seen.has(n))continue;
   if(quote&&n===quote)continue;
   seen.add(n);out.push(t);
 }
 return out;
}
function relatedFor(x){
 const au=fold(x.author), cat=x.category, tags=new Set(x.tags||[]);
 const scored=[];
 for(const y of items){
   if(y.id===x.id)continue;
   let s=0;
   if(au&&fold(y.author)===au)s+=5;
   if(cat&&y.category===cat)s+=2;
   for(const t of y.tags||[])if(tags.has(t))s+=1;
   if(y.type===x.type)s+=0.5;
   if(s>=1)scored.push([s,y]);
 }
 scored.sort((a,b)=>b[0]-a[0]||(b[1].featured?1:0)-(a[1].featured?1:0));
 return scored.slice(0,3).map(v=>v[1]);
}
// Pecah teks panjang menjadi paragraf tanpa memotong kalimat.
function readingParagraphs(text){
 const out=[];
 for(const line of String(text||'').trim().split(/\r?\n/).map(v=>v.trim()).filter(Boolean)){
  if(line.length<=320){out.push(line);continue;}
  let cur='',count=0;
  for(const sentence of line.split(/(?<=[.!?…])\s+/)){
   cur+=(cur?' ':'')+sentence;count++;
   if(count>=3||(count>=2&&cur.length>=180)||cur.length>=260){out.push(cur);cur='';count=0;}
  }
  if(cur)out.push(cur);
 }
 return out.map(v=>'<p>'+esc(v)+'</p>').join('');
}
function detailHTML(x,deep){
 let h='<div class="detail"><div class="meta"><span class="badge">'+esc(TYPE[x.type])+'</span><span>'+esc(x.category)+'</span></div>'+
 '<h3 class="detail-title">'+esc(x.title_id)+'</h3><div class="detail-author">'+
 (x.title_orig!==x.title_id?esc(x.title_orig)+'<br>':'')+
 ((x.aliases||[]).length?'Judul lain: '+esc(x.aliases.join(' · '))+'<br>':'')+
 esc([x.author,year(x)].filter(Boolean).join(' · '))+
 (x.meta.length?'<br>'+esc(x.meta.join(' · ')):'')+'</div>';
 if(x.hook&&x.type==='buku')h+='<p class="hook">'+esc(x.hook)+'</p>';
 const enriched=deep&&Array.isArray(deep.paragraphs)&&deep.paragraphs.length;
 if(enriched){
   h+='<div class="deep-body">'+deep.paragraphs.map(p=>'<p>'+rich(p)+'</p>').join('')+'</div>';
 }else{
   h+=readingParagraphs(x.summary);
   if((x.type==='esai'||x.type==='buku')&&!deepData)h+='<p class="deep-loading" role="status">Memuat bacaan mendalam…</p>';
 }
 const insights=uniqueInsights(x,enriched&&deep.takeaways&&deep.takeaways.length?deep.takeaways:x.insights);
 if(insights.length)h+='<h3>Wawasan Utama</h3><ul class="insights">'+insights.map(p=>'<li>'+rich(p)+'</li>').join('')+'</ul>';
 if(enriched&&deep.application)h+='<h3>Penerapan Praktis</h3><div class="apply-box"><p>'+rich(deep.application)+'</p></div>';
 if(!enriched)for(const a of x.alternate_summaries||[])h+='<h3>Catatan dari '+esc(cols.get(a.collection)?.name||'koleksi lain')+'</h3>'+readingParagraphs(a.summary);
 h+='<div class="tags">'+x.tags.map(t=>'<span class="tag">'+esc(t)+'</span>').join('')+'</div>';
 if(x.source_url)h+='<a class="primary source-btn" href="'+safeURL(x.source_url)+'" target="_blank" rel="noopener noreferrer">Buka Sumber Asli ↗</a><div class="source-label">'+esc(x.source_label||domain(x.source_url))+'</div><button type="button" class="secondary detail-copy-link" data-detail-copy="'+safeURL(x.source_url)+'">Salin Tautan</button>';
 for(const a of x.alternate_sources||[])h+='<a class="secondary" href="'+safeURL(a.url)+'" target="_blank" rel="noopener noreferrer">'+esc(a.label)+' ↗</a>';
 const rel=relatedFor(x);
 if(rel.length)h+='<h3>Bacaan Terkait</h3><div class="related">'+rel.map(y=>'<button type="button" class="related-card" data-related="'+esc(y.id)+'"><span class="related-type">'+esc(TYPE[y.type])+'</span><span class="related-title">'+esc(y.title_id)+'</span><span class="related-sub">'+esc([y.author,year(y)].filter(Boolean).join(' · '))+'</span></button>').join('')+'</div>';
 h+='<div class="collection-links">'+x.collections.map(c=>{const col=cols.get(c);return col?'<a href="'+safeURL(col.url)+'" target="_blank" rel="noopener noreferrer">Koleksi: '+esc(col.name)+' ↗</a>':'';}).join('')+'</div></div>';
 return h;
}
function detail(x){
 const seq=++detailSeq;
 sheetItem=x;
 const deep=deepData?deepData[x.id]:null;
 openSheet('Baca Lengkap',detailHTML(x,deep));
 if((x.type==='esai'||x.type==='buku')&&!deepData){
   loadDeep().then(d=>{
     if(seq!==detailSeq||overlay.hidden||sheetItem!==x)return;
     const top=body.scrollTop;
     body.innerHTML=detailHTML(x,d?d[x.id]:null);
     body.scrollTop=top;
   });
 }
}
async function copy(x){
 const text=[x.title_id+' — '+x.author,x.summary,...(x.insights.length?x.insights.map(p=>'• '+p):[]),x.source_url].join('\n\n');
 try{
   if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(text);
   else throw new Error('fallback');
   toast('Ringkasan dan tautan disalin');
 }catch{
   const ta=document.createElement('textarea');ta.value=text;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();
   let ok=false;try{ok=document.execCommand('copy');}catch{}ta.remove();
   if(ok)toast('Ringkasan dan tautan disalin');
   else{openSheet('Salin Ringkasan','<label class="field"><span>Salin teks di bawah ini</span><textarea id="copyText" readonly style="width:100%;min-height:240px;padding:12px;background:var(--bg);color:var(--ink);border:1px solid var(--line);border-radius:10px;font:inherit"></textarea></label>');$('#copyText').value=text;$('#copyText').select();}
 }
}
function random(){
 if(list.length<2){toast('Tidak ada bacaan lain dalam daftar ini');return;}
 let i=Math.floor(Math.random()*(list.length-1));if(i>=current)i++;
 go(i,false);
}
function jump(id){
 closeSheet();
 let i=list.findIndex(x=>x.id===id);
 if(i<0){tab='semua';filters=emptyFilters();rendered=new Set();build(id);}
 else go(i,false);
}
function savedSheet(){
 const arr=[...saved].reverse().map(id=>byId.get(id)).filter(Boolean);
 let h='';
 if(!arr.length)h='<p class="sheet-note">Belum ada simpanan. Ketuk ♥ Simpan pada kartu untuk membacanya lagi nanti.</p>';
 else h='<p class="sheet-note">'+num(arr.length)+' bacaan tersimpan di perangkat ini.</p><button class="primary" id="showSavedFeed">Geser semua simpanan</button>'+
 arr.map(x=>'<button type="button" class="list-item" data-jump="'+esc(x.id)+'"><span class="list-sub">'+esc(TYPE[x.type])+' · '+esc(x.author)+'</span><span class="list-title">'+esc(x.title_id)+'</span></button>').join('');
 openSheet('Simpanan',h);
 const b=$('#showSavedFeed');if(b)b.onclick=()=>{tab='semua';filters=emptyFilters();filters.saved=true;closeSheet();refresh();};
}
function menu(){
 const links=[
 ['Portal Utama','https://charlesskidd.github.io/','charlesskidd.github.io'],
 ['Teknikal Scroll','https://charlesskidd.github.io/teknikal-scroll/','Analisis teknikal dalam format geser'],
 ['Analisis Teknikal','https://charlesskidd.github.io/analisis-teknikal/','Chart, indikator, dan pasar'],
 ['Baihe Scroll','https://charlesskidd.github.io/baihe-scroll/','Jelajahi novel'],
 ['Baihe Gacha','https://charlesskidd.github.io/baihe-gacha/','Temukan novel berikutnya']
 ];
 let h=links.map(([a,b,c])=>'<a class="list-item library-item" href="'+b+'"><span><span class="list-title">'+a+'</span><span class="list-sub">'+c+'</span></span><span class="arrow">↗</span></a>').join('');
 h+='<h3 class="section-label">Sumber Koleksi Ralph</h3><a class="list-item library-item" href="https://grokarsip.github.io/perpustakaan/" target="_blank" rel="noopener noreferrer"><span><span class="list-title">Daftar Pustaka Utama</span><span class="list-sub">Perpustakaan pribadi Ralph</span></span><span class="arrow">↗</span></a>';
 for(const c of cols.values()){
   if(c.name.includes(' — '))continue;
   const count=items.filter(x=>x.collections.includes(c.id)).length;
   h+='<button type="button" class="list-item library-item" data-collection="'+c.id+'"><span><span class="list-title">'+esc(c.name)+'</span><span class="list-sub">'+num(count)+' bacaan</span></span><span class="arrow">→</span></button>';
 }
 openSheet('Koleksi Pustaka',h);
}
function options(values,selected,label){
 return '<option value="">'+esc(label)+'</option>'+values.map(v=>{const [val,name]=Array.isArray(v)?v:[v,v];return '<option value="'+esc(val)+'"'+(String(val)===String(selected)?' selected':'')+'>'+esc(name)+'</option>';}).join('');
}
function filterSheet(){
 const draft={...filters};
 const base=items.filter(x=>matchesTab(x));
 const sorted=a=>[...new Set(a.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'id'));
 const authors=sorted(base.map(x=>x.author));
 const cats=sorted(base.map(x=>x.category));
 const tags=sorted(base.flatMap(x=>x.tags||[]).filter(t=>!cats.includes(t)));
 const sources=[...cols.values()].filter(c=>base.some(x=>x.collections.includes(c.id))).map(c=>[c.id,c.name]);
 const types=Object.entries(TYPE).filter(([k])=>base.some(x=>x.type===k));
 if(draft.author&&!authors.includes(draft.author))authors.unshift(draft.author);
 if(draft.category&&!cats.includes(draft.category))cats.unshift(draft.category);
 const field=(id,label,content)=>'<label class="field"><span>'+label+'</span>'+content+'</label>';
 const select=(key,label,vals,all)=>field('f-'+key,label,'<select id="f-'+key+'" data-filter="'+key+'">'+options(vals,draft[key],all)+'</select>');
 let h=field('f-q','Cari','<input id="f-q" data-filter="q" type="search" placeholder="Judul, penulis, atau isi ringkasan" value="'+esc(draft.q)+'">')+
 '<div class="filter-grid">'+
 select('type','Jenis',types,'Semua jenis')+
 select('author','Penulis',authors,'Semua penulis')+'</div>'+
 select('category','Kategori',cats,'Semua kategori')+
 (tags.length?select('tag','Topik',tags,'Semua topik'):'')+
 select('source','Sumber koleksi',sources,'Semua sumber koleksi')+
 field('f-sort','Urutkan','<select id="f-sort" data-filter="sort">'+[['pilihan','Pilihan utama'],['baru','Tahun terbaru'],['lama','Tahun terlama'],['judul','Judul A–Z'],['acak','Acak']].map(([k,v])=>'<option value="'+k+'"'+(draft.sort===k?' selected':'')+'>'+v+'</option>').join('')+'</select>')+
 '<label class="check"><input type="checkbox" id="f-featured" data-filter="featured"'+(draft.featured?' checked':'')+'>Hanya pilihan utama</label>'+
 '<p class="result-count" id="filterCount" aria-live="polite"></p><div class="filter-actions"><button type="button" class="secondary" id="resetFilters">Reset</button><button type="button" class="primary" id="applyFilters">Terapkan</button></div>';
 openSheet('Filter Bacaan',h);
 const count=()=>{$('#filterCount').textContent=num(base.filter(x=>matches(x,draft)).length)+' bacaan cocok';};
 body.querySelectorAll('[data-filter]').forEach(el=>el.addEventListener('input',()=>{draft[el.dataset.filter]=el.type==='checkbox'?el.checked:el.value;count();}));
 count();
 $('#resetFilters').onclick=()=>{filters=emptyFilters();closeSheet();refresh();};
 $('#applyFilters').onclick=()=>{filters={...draft};closeSheet();refresh();};
}
function applyTheme(t){
 document.documentElement.dataset.theme=t;
 const label=t==='dark'?'Ganti ke mode terang':'Ganti ke mode gelap';
 $('#themeBtn').setAttribute('aria-label',label);$('#themeBtn').title=label;
 $('meta[name="theme-color"]').content=t==='dark'?'#0B0D12':'#FAF9F6';
}
$('#themeBtn').onclick=()=>{const t=document.documentElement.dataset.theme==='dark'?'light':'dark';applyTheme(t);store.set('esai-scroll-theme',t);};
$('#filterBtn').onclick=()=>{if(items.length)filterSheet();};
$('#savedBtn').onclick=savedSheet;
$('#menuBtn').onclick=menu;
$('#closeBtn').onclick=closeSheet;
overlay.addEventListener('click',e=>{if(e.target===overlay)closeSheet();});
body.addEventListener('click',e=>{
 const r=e.target.closest('[data-related]');if(r){const y=byId.get(r.dataset.related);if(y)detail(y);return;}
 const j=e.target.closest('[data-jump]');if(j){jump(j.dataset.jump);return;}
 const c=e.target.closest('[data-collection]');if(c){tab='semua';filters=emptyFilters();filters.source=c.dataset.collection;closeSheet();refresh();}
});
$$('[data-tab]').forEach(b=>b.onclick=()=>selectTab(b.dataset.tab));
$('#prevBtn').onclick=()=>go(current-1);
$('#nextBtn').onclick=()=>go(current+1);
feed.addEventListener('click',e=>{
 const b=e.target.closest('[data-action]');if(!b)return;
 const el=b.closest('.slide'),x=el&&byId.get(el.dataset.id);if(!x)return;
 switch(b.dataset.action){
 case 'save':toggleSave(x);break;
 case 'detail':detail(x);break;
 case 'copy':copy(x);break;
 case 'random':random();break;
 }
});
document.addEventListener('keydown',e=>{
 if(!overlay.hidden){
   if(e.key==='Escape'){e.preventDefault();closeSheet();return;}
   if(e.key==='Tab'){
     const f=[...overlay.querySelectorAll('button,a[href],input,select,textarea')].filter(el=>!el.disabled&&el.getClientRects().length);
     if(!f.length)return;
     if(e.shiftKey&&document.activeElement===f[0]){e.preventDefault();f[f.length-1].focus();}
     else if(!e.shiftKey&&document.activeElement===f[f.length-1]){e.preventDefault();f[0].focus();}
   }
   return;
 }
 if(e.ctrlKey||e.metaKey||e.altKey||/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName))return;
 if(['ArrowDown','ArrowRight','PageDown','j'].includes(e.key)||(e.key===' '&&!/^(BUTTON|A)$/.test(e.target.tagName))){e.preventDefault();go(current+1);}
 else if(['ArrowUp','ArrowLeft','PageUp','k'].includes(e.key)){e.preventDefault();go(current-1);}
 else if(e.key==='Home'){e.preventDefault();go(0,false);}
 else if(e.key==='End'){e.preventDefault();go(list.length-1,false);}
});
window.addEventListener('hashchange',()=>{
 let id='';try{id=decodeURIComponent(location.hash.slice(1));}catch{}
 if(byId.has(id)&&list[current]?.id!==id)jump(id);
});
let resizeTimer;
window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{
 if(!list.length)return;
 feed.scrollTo({top:current*feed.clientHeight,behavior:'instant'});
 rendered.forEach(i=>fit(feed.children[i]));
},100);});
async function init(){
 applyTheme(document.documentElement.dataset.theme==='light'?'light':'dark');
 try{
   const r=await fetch('data/essays.json?v=1');if(!r.ok)throw new Error('HTTP '+r.status);
   const data=await r.json();
   items=Array.isArray(data)?data:data.items;
   cols=new Map((data.collections||[]).map(c=>[c.id,c]));
   items.forEach(x=>{byId.set(x.id,x);x._search=fold([x.title_id,x.title_orig,x.author,x.category,x.summary,x.hook,...(x.tags||[]),...(x.insights||[]),...(x.aliases||[]),...(x.meta||[])].join(' '));});
   saved=new Set([...saved].filter(id=>byId.has(id)));updateSaved();
   let id='';try{id=decodeURIComponent(location.hash.slice(1));}catch{}
   const params=new URLSearchParams(location.search);
   const initialQuery=(params.get('q')||'').trim();
   if(!byId.has(id)&&initialQuery){
     filters.q=initialQuery;
     const kind=params.get('jenis');
     if(kind==='esai'||kind==='buku')filters.type=kind;
   }
   build(byId.has(id)?id:null);
   const counts={};items.forEach(x=>counts[x.type]=(counts[x.type]||0)+1);
   $('#totalInfo').innerHTML='<strong>'+num(items.length)+' bacaan</strong><br>'+Object.entries(TYPE).filter(([k])=>counts[k]).map(([k,v])=>num(counts[k])+' '+v.toLowerCase()).join(' · ');
   document.documentElement.dataset.ready='true';
   const prefetch=()=>loadDeep();
   if('requestIdleCallback' in window)requestIdleCallback(prefetch,{timeout:4000});else setTimeout(prefetch,1500);
 }catch(e){
   console.error(e);feed.innerHTML='<div class="empty"><h1>Pustaka belum dapat dimuat</h1><p>Periksa koneksi lalu coba lagi.</p><button class="secondary" style="max-width:200px" onclick="location.reload()">Coba lagi</button></div>';
 }
}
init();

document.addEventListener('click',async function(e){
 const b=e.target.closest&&e.target.closest('[data-detail-copy]');
 if(!b)return;
 const url=b.getAttribute('data-detail-copy');
 let ok=false;
 try{await navigator.clipboard.writeText(url);ok=true;}catch(err){
  const ta=document.createElement('textarea');ta.value=url;ta.setAttribute('readonly','');ta.style.cssText='position:fixed;opacity:0;top:0;left:0';
  document.body.appendChild(ta);ta.select();try{ok=document.execCommand('copy');}catch(_){}ta.remove();
 }
 toast(ok?'Tautan disalin':'Gagal menyalin tautan');
});
})();
