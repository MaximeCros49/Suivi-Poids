import {parsePages,stats,classify,TARGET,LOW,HIGH} from './parser.mjs';
import {createMarket} from './market.mjs';
const $=id=>document.getElementById(id);
const fmt=(x,d=1)=>x.toLocaleString('fr-FR',{minimumFractionDigits:d,maximumFractionDigits:d});
const sign=x=> (x>0?'+':x<0?'−':'')+fmt(Math.abs(x),2);
let data=null,selected=null,filter='all',generation=0,coords=[],pdfjs=null;
const status={ok:'Conforme',low:'Trop léger',high:'Trop lourd'};
const color={ok:'#76daba',low:'#80baff',high:'#ff868b'};
const showMessage=(s,error=false)=>{$('message').textContent=s;$('message').hidden=!s;$('message').className=error?'error':'';};
function clear(){generation++;data=null;selected=null;filter='all';coords=[];$('file').value='';$('choose').disabled=false;$('choose').textContent='Importer un PDF';$('reset').hidden=true;$('uploadTitle').textContent='Rapport d’échantillonnage';$('uploadSub').textContent='Glisse le PDF ici ou choisis-le.';$('results').hidden=true;$('empty').hidden=true;$('marketData').hidden=true;$('openAnalysis').hidden=true;$('localNotice').hidden=false;$('advanced').open=false;$('marketInfo').textContent='120 emplacements · Importe ton PDF.';market.setData([]);for(const id of ['marketRate','marketAvg','marketTotal'])$(id).textContent='';$('tiles').replaceChildren();$('tip').hidden=true;$('detail').textContent='';$('chart').getContext('2d').clearRect(0,0,$('chart').width,$('chart').height);for(const id of ['fileLabel','meta','reportTitle','rate','countOk','countText','rateNote','avg','avgDelta','sd','min','max','low','high','rangeText'])$(id).textContent='';showMessage('');}
$('choose').onclick=()=>$('file').click();$('reset').onclick=clear;
$('file').onchange=()=>{const f=$('file').files[0];if(f)load(f);};
const drop=$('drop');
for(const event of ['dragenter','dragover'])drop.addEventListener(event,e=>{e.preventDefault();drop.classList.add('drag');});
for(const event of ['dragleave','drop'])drop.addEventListener(event,e=>{e.preventDefault();drop.classList.remove('drag');});
drop.addEventListener('drop',e=>{if(e.dataTransfer.files.length!==1){showMessage('Choisis un seul fichier PDF.',true);return;}load(e.dataTransfer.files[0]);});
async function load(file){
  clear();const token=generation;
  if(!/\.pdf$/i.test(file.name)||(file.type&&file.type!=='application/pdf')){showMessage('Seuls les fichiers PDF sont autorisés.',true);return;}
  if(file.size>35*1024*1024){showMessage('Le PDF dépasse la limite de 35 Mo.',true);return;}
  $('choose').disabled=true;$('choose').textContent='Analyse…';$('reset').hidden=false;showMessage('Lecture du rapport PDF en cours…');
  let task=null;
  try{
    const bytes=new Uint8Array(await file.arrayBuffer());if(!new TextDecoder().decode(bytes.slice(0,1024)).includes('%PDF-'))throw Error('Ce fichier ne contient pas un PDF valide.');
    if(!pdfjs){pdfjs=await import('./vendor/pdf.mjs');pdfjs.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.mjs',import.meta.url).href;}
    if(token!==generation)return;
    task=pdfjs.getDocument({data:bytes,isEvalSupported:false,useSystemFonts:true,disableFontFace:true});
    const pdf=await task.promise;const pages=[];
    for(let i=1;i<=pdf.numPages;i++){if(token!==generation)return;const page=await pdf.getPage(i);const t=await page.getTextContent();pages.push(t.items.map(x=>(x.str||'')+(x.hasEOL?'\n':' ')).join(''));page.cleanup();}
    const parsed=parsePages(pages);if(token!==generation)return;
    data={...parsed,name:file.name};render();showMessage('');
  }catch(e){if(token===generation){clear();showMessage(e.name==='PasswordException'?'Ce PDF est protégé par un mot de passe. Importe un PDF lisible.':(e.message||'Impossible de lire ce PDF.'),true);}}
  finally{if(task){try{await task.destroy();}catch{}}if(token===generation){$('choose').disabled=false;$('choose').textContent='Changer de PDF';$('file').value='';}}
}
function weightHTML(n,d=1){return fmt(n,d)+' <small>g</small>';}
function render(){
  const s=stats(data.values);const c=s.count;const pct=c.ok/s.n*100;
  $('uploadTitle').textContent='Rapport importé';$('uploadSub').textContent=data.name;$('reset').hidden=false;$('empty').hidden=true;$('results').hidden=false;
  $('reportTitle').textContent=data.product+' · '+s.n+' pesées';$('meta').textContent=[data.date,data.lot?'Lot '+data.lot:''].filter(Boolean).join(' · ');
  $('fileLabel').textContent=data.name;$('rate').textContent=fmt(pct,1)+' %';$('ring').style.setProperty('--angle',pct+'%');$('countOk').textContent=c.ok+' / '+s.n;$('countText').textContent='dans la tolérance';$('rateNote').textContent=(s.n-c.ok)+' hors tolérance';$('rateNote').className='pill '+(s.n===c.ok?'ok':'neutral');
  $('avg').innerHTML=weightHTML(s.avg,2);$('avgDelta').textContent=sign(s.avg-TARGET)+' g · '+(classify(s.avg)==='ok'?'moyenne dans la tolérance':'moyenne hors tolérance');$('avgDelta').className='pill '+classify(s.avg);
  $('sd').innerHTML=s.sd===null?'—':weightHTML(s.sd,2);$('min').textContent=fmt(s.min)+' g';$('max').textContent=fmt(s.max)+' g';$('low').textContent=c.low;$('high').textContent=c.high;$('rangeText').textContent=fmt((s.n-c.ok)/s.n*100)+' % des pesées hors tolérance';
  for(const kind of ['low','ok','high'])$(kind+'bar').style.width=c[kind]/s.n*100+'%';
  selected=null;filter='all';$('marketData').hidden=false;$('openAnalysis').hidden=false;$('localNotice').hidden=true;$('marketInfo').textContent=data.product+' · '+s.n+' pesées'+(data.lot?' · Lot '+data.lot:'');$('marketRate').textContent=fmt(pct,1)+' %';$('marketAvg').textContent=fmt(s.avg,2)+' g';$('marketTotal').textContent=s.n;market.setData(data.values);for(const b of document.querySelectorAll('#filters button')){const f=b.dataset.filter;b.textContent=f==='all'?'Tous · '+s.n:f==='ok'?'Conformes · '+c.ok:f==='low'?'Légers · '+c.low:'Lourds · '+c.high;} $('detail').textContent='Sélectionne un fromage sur l’étal pour voir son poids.';renderTiles();requestAnimationFrame(draw);
}
function pick(p){selected=p.id;market.select(p.id);$('detail').textContent='Pesée n° '+p.id+' · '+fmt(p.weight)+' g · '+status[classify(p.weight)]+' · '+sign(p.weight-TARGET)+' g par rapport à la cible';renderTiles();draw();}
function renderTiles(){
  const tiles=$('tiles');tiles.replaceChildren();
  document.querySelectorAll('#filters button').forEach(b=>{b.classList.toggle('active',b.dataset.filter===filter);b.setAttribute('aria-pressed',String(b.dataset.filter===filter));});
  const visible=data.values.filter(p=>filter==='all'||classify(p.weight)===filter);
  if(!visible.length){tiles.textContent='Aucune pesée dans cette catégorie.';return;}
  for(const p of visible){const b=document.createElement('button');const kind=classify(p.weight);b.className='tile '+kind+(selected===p.id?' selected':'');b.type='button';b.setAttribute('aria-label','Pesée '+p.id+', '+fmt(p.weight)+' grammes, '+status[kind]);b.setAttribute('aria-pressed',String(selected===p.id));const small=document.createElement('small');small.textContent='n° '+p.id;const strong=document.createElement('b');strong.textContent=fmt(p.weight)+' g';b.append(small,strong);b.onclick=()=>{pick(p);$('world').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});};tiles.append(b);}
}
$('filters').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!data)return;filter=b.dataset.filter;selected=null;market.filter(filter);$('detail').textContent='Sélectionne un fromage pour afficher son poids.';renderTiles();draw();});
function draw(){
 if(!data)return;
 const canvas=$('chart'),rect=canvas.getBoundingClientRect();if(!rect.width)return;
 const w=rect.width,h=rect.height,dpr=devicePixelRatio||1;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);const ctx=canvas.getContext('2d');ctx.scale(dpr,dpr);
 const s=stats(data.values),left=49,right=w-15,top=22,bottom=h-28;let ymin=Math.floor((Math.min(s.min,LOW)-3)/5)*5,ymax=Math.ceil((Math.max(s.max,HIGH)+3)/5)*5;
 const x=i=>s.n===1?(left+right)/2:left+i*(right-left)/(s.n-1),y=v=>bottom-(v-ymin)/(ymax-ymin)*(bottom-top);
 ctx.fillStyle='#203d40';ctx.fillRect(left,y(HIGH),right-left,y(LOW)-y(HIGH));
 ctx.font='12px monospace';ctx.textBaseline='middle';
 const step=Math.max(5,Math.ceil((ymax-ymin)/7/5)*5);
 for(let v=Math.ceil(ymin/step)*step;v<=ymax;v+=step){ctx.strokeStyle='#354963';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(left,y(v));ctx.lineTo(right,y(v));ctx.stroke();ctx.fillStyle='#b4c6de';ctx.textAlign='right';ctx.fillText(fmt(v,0),left-10,y(v));}
 for(const [v,col,dash] of [[LOW,'#539c87',[5,4]],[HIGH,'#539c87',[5,4]],[TARGET,'#85e2bb',[6,5]]]){ctx.strokeStyle=col;ctx.lineWidth=1.5;ctx.setLineDash(dash);ctx.beginPath();ctx.moveTo(left,y(v));ctx.lineTo(right,y(v));ctx.stroke();ctx.setLineDash([]);}
 coords=data.values.map((p,i)=>({x:x(i),y:y(p.weight),p}));
 ctx.strokeStyle='#7c93b4';ctx.lineWidth=1.3;ctx.beginPath();coords.forEach((v,i)=>i?ctx.lineTo(v.x,v.y):ctx.moveTo(v.x,v.y));ctx.stroke();
 const radius=s.n>180?2:s.n>75?3:4;
 for(const v of coords){ctx.fillStyle=color[classify(v.p.weight)];const r=selected===v.p.id?radius+3:radius;ctx.fillRect(Math.round(v.x-r),Math.round(v.y-r),r*2,r*2);if(selected===v.p.id){ctx.strokeStyle='#ffe6a1';ctx.lineWidth=2;ctx.strokeRect(v.x-r-2,v.y-r-2,r*2+4,r*2+4);}}
 ctx.fillStyle='#b4c6de';ctx.textAlign='center';const stride=Math.max(1,Math.ceil((s.n-1)/Math.max(1,Math.floor(w/75))));const inds=new Set([0,s.n-1]);for(let i=stride;i<s.n-1;i+=stride)if(s.n-1-i>stride/2)inds.add(i);for(const i of inds)ctx.fillText(String(data.values[i].id),x(i),bottom+16);
}
const nearest=e=>{const r=$('chart').getBoundingClientRect();const x=e.clientX-r.left;return coords.reduce((a,b)=>!a||Math.abs(b.x-x)<Math.abs(a.x-x)?b:a,null);};
$('chart').addEventListener('pointermove',e=>{if(!data)return;const v=nearest(e);if(!v)return;const tip=$('tip');tip.textContent='n° '+v.p.id+' · '+fmt(v.p.weight)+' g · '+status[classify(v.p.weight)];tip.hidden=false;tip.style.left=Math.max(0,Math.min(v.x+9,$('chartwrap').clientWidth-tip.offsetWidth))+'px';tip.style.top=Math.max(0,v.y-38)+'px';});
$('chart').addEventListener('pointerleave',()=>$('tip').hidden=true);
$('chart').addEventListener('click',e=>{if(data){const v=nearest(e);if(v)pick(v.p);}});
const market=createMarket($('marketCanvas'),{viewport:$('marketViewport'),hudTop:$('worldTop'),hudBottom:$('worldBottom'),tooltip:$('marketTooltip'),pages:$('marketPages'),prev:$('marketPrev'),next:$('marketNext'),page:$('marketPage'),range:$('marketRange'),view:$('marketView'),zoom:$('marketZoom')},pick);
new ResizeObserver(draw).observe($('chartwrap'));
$('openAnalysis').onclick=()=>{$('advanced').open=true;$('results').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});requestAnimationFrame(draw);};
window.addEventListener('pageshow',e=>{if(e.persisted)clear();});
window.addEventListener('pagehide',clear);
