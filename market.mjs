import {classify,stats,TARGET} from './parser.mjs';
const fmt=(n,d=1)=>n.toLocaleString('fr-FR',{minimumFractionDigits:d,maximumFractionDigits:d});
const palette={ok:['#80df9e','#48aa73','#2e8057'],low:['#8bc9ff','#4d91d1','#356ca9'],high:['#ffaca1','#e56f68','#b64c55']};
const WORDS={ok:'Conforme',low:'Trop léger',high:'Trop lourd'};
const COLS=15, ROWS=8, PAGE=COLS*ROWS;
const RACK={x:-7.30,z:-2.34,dx:.71,dz:.59,top:2.72,rise:.149};
export function slots(){
  return Array.from({length:PAGE},(_,i)=>{const row=Math.floor(i/COLS),col=i%COLS;return {slot:i+1,row,col,x:RACK.x+(col+.5)*RACK.dx,z:RACK.z+(row+.5)*RACK.dz,y:RACK.top-row*RACK.rise};});
}
export function layout(values,page=0){
  const cells=slots();
  return values.slice(page*PAGE,(page+1)*PAGE).map((p,i)=>({...p,...cells[i]}));
}
export function createMarket(canvas,ui,onPick){
  const ctx=canvas.getContext('2d');const state={values:[],summary:null,selected:null,filter:'all',page:0,yaw:15,zoom:!!window.matchMedia?.('(max-width: 700px)').matches,hit:[],raf:0};
  let W=1000,H=680,S=40,CX=0,CY=0,sin=0,cos=1,si=.62,co=.78;
  let queue=[],offsetX=0,offsetZ=0;
  const point=(x,y,z)=>[x,y,z];
  const project=([x,y,z])=>{x+=offsetX;z+=offsetZ;return {x:CX+S*(cos*x-sin*z),y:CY-S*(co*y-si*(sin*x+cos*z)),d:co*(sin*x+cos*z)+si*y};};
  function polygon(vertices,color,stroke=null,id=null){
    if(!vertices.length)return;const p=vertices.map(project);
    ctx.beginPath();p.forEach((v,i)=>i?ctx.lineTo(v.x,v.y):ctx.moveTo(v.x,v.y));ctx.closePath();
    if(color){ctx.fillStyle=color;ctx.fill();}
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=Math.max(.65,S*.020);ctx.stroke();}
    if(id!==null)state.hit.push({id,p});
  }
  function polyline(vertices,color,width=.035){const p=vertices.map(project);ctx.beginPath();p.forEach((v,i)=>i?ctx.lineTo(v.x,v.y):ctx.moveTo(v.x,v.y));ctx.strokeStyle=color;ctx.lineWidth=Math.max(.65,S*width);ctx.stroke();}
  function face(v,color,stroke=null){queue.push({v,color,stroke,d:v.reduce((a,p)=>a+project(p).d,0)/v.length});}
  function flush(){queue.sort((a,b)=>a.d-b.d);for(const q of queue)polygon(q.v,q.color,q.stroke);queue=[];}
  function box(x,y,z,w,h,d,pal,stroke=null){
    const c=typeof pal==='string'?[pal,pal,pal]:pal;
    const a=point(x,y,z),b=point(x+w,y,z),c0=point(x+w,y,z+d),d0=point(x,y,z+d),e=point(x,y+h,z),f=point(x+w,y+h,z),g=point(x+w,y+h,z+d),j=point(x,y+h,z+d);
    face([e,f,g,j],c[0],stroke);face([d0,c0,g,j],c[1],stroke);
    if(sin>=0)face([b,c0,g,f],c[2],stroke);else face([a,d0,j,e],c[2],stroke);
  }
  function solid(...args){box(...args);flush();}
  function wall(x,y,z,w,h,color,stroke=null){polygon([[x,y,z],[x+w,y,z],[x+w,y+h,z],[x,y+h,z]],color,stroke);}
  function nose(x,y,z,d,h,color){polygon([[x,y,z],[x,y,z+d],[x,y+h,z+d],[x,y+h,z]],color);}
  function circleZ(x,y,z,r,color,n=18){const v=[];for(let i=0;i<n;i++){let a=2*Math.PI*i/n;v.push([x+r*Math.cos(a),y+r*Math.sin(a),z]);}polygon(v,color);}
  function ground(){
    // The truck is the whole scene; a quiet continuous market surface, not a diorama.
    ctx.fillStyle='#c7e1d8';ctx.fillRect(0,0,W,H);
    const horizon=CY-S*.55;
    ctx.fillStyle='#e2d7be';ctx.fillRect(0,Math.max(0,horizon),W,H-Math.max(0,horizon));
    const patch=[[-8.3,.005,-3.15],[9.6,.005,-3.15],[10.3,.005,3.4],[-8.1,.005,3.4]];
    polygon(patch,'#afaa92');
    polygon([[-8.1,.008,-3],[9.35,.008,-3],[9.85,.008,2.7],[-7.8,.008,2.7]],'#a7a58d');
    for(let i=0;i<16;i++){const x=-9+i*1.12;polyline([[x,-.01,3.45],[x+1.4,-.01,6.8]],'#d0c4aa',.018);}
  }
  function wheel(x,z){
    const y=.78,r=.74;circleZ(x,y,z,r,'#26343d',24);circleZ(x,y,z+.014,.55,'#40505a',20);circleZ(x,y,z+.028,.34,'#c7c9bc',18);circleZ(x,y,z+.041,.17,'#80928e',12);
    for(let i=0;i<6;i++){let a=i*Math.PI/3;circleZ(x+Math.cos(a)*.23,y+Math.sin(a)*.23,z+.049,.042,'#60706c',6);}
  }
  function truck(){
    const body=['#fff1d2','#e8d7b8','#c9baa1'],teal=['#87c9b6','#4c9f96','#347971'],dark=['#435863','#344753','#293b46'];
    // Left rear and right front axles, chassis and lower body.
    for(const x of [-5.62,7.20])wheel(x,-2.53);
    solid(-7.69,.46,-2.48,16.85,.29,4.96,dark);
    solid(-7.64,.77,-2.60,12.82,.82,5.20,teal);
    // Interior: an actual open cargo body, with back wall and floor, not a closed box.
    solid(-7.62,1.54,-2.65,12.82,.16,5.23,['#d6b98f','#af8d66','#8e6d50']);
    solid(-7.62,1.62,-2.65,12.82,5.01,.18,['#e8dbc2','#e1d1b3','#c1af8f']);
    solid(-7.63,1.62,-2.48,.20,5.01,4.98,body);
    solid(5.00,1.62,-2.48,.2,5.01,4.98,body);
    // Interior wall lining and shallow upper shelving above the rack.
    for(let i=0;i<13;i++){let x=-7.38+i*.96;wall(x,2.70,-2.46,.025,2.78,'#b9b69f');}
    wall(-7.38,4.10,-2.45,12.13,.08,'#9b987f');
    solid(-7.37,4.09,-2.45,12.17,.10,.46,['#d4b68b','#a78b63','#8f7456']);
    for(let i=0;i<9;i++){let x=-7.05+i*1.16;solid(x,4.19,-2.37,.53,.27,.25,['#efd6a4','#c4a471','#a28658']);}
    // Cab: separate right-hand vehicle cab, bonnet, windshield, doors and lamps.
    offsetX=1.65;
    solid(3.53,.76,-2.48,2.77,3.25,4.96,body);
    solid(6.23,.76,-2.48,1.12,1.96,4.96,body);
    solid(3.57,.79,-2.52,3.78,.74,5.04,teal);
    solid(3.48,3.98,-2.55,2.87,.17,5.10,['#ffefd0','#d3c3a9','#bfae95']);
    wall(3.78,2.64,2.515,2.05,1.08,'#34566a');
    wall(3.88,2.75,2.53,1.85,.88,'#86b4c6');
    polygon([[3.91,3.60,2.535],[5.01,3.60,2.535],[3.91,2.83,2.535]],'#c0dedd');
    wall(5.54,1.99,2.54,.35,.08,'#405b62');
    wall(3.66,1.71,2.545,.025,.78,'#8ba69d');
    nose(6.315,2.77,-2.18,4.36,1.06,'#3b596c');
    nose(6.33,2.89,-2.06,4.12,.81,'#89b2c2');
    polygon([[6.34,3.66,-2.05],[6.34,3.66,-.48],[6.34,2.90,-2.05]],'#bddbdf');
    nose(7.37,1.21,-2.18,4.36,.71,'#465b60');
    for(let i=0;i<5;i++)nose(7.381,1.27+i*.105,-.94,1.88,.047,'#8fa6ab');
    nose(7.40,1.29,-2.12,.71,.44,'#f8eab9');nose(7.40,1.29,1.41,.71,.44,'#f8eab9');
    solid(7.30,.64,-2.56,.23,.22,5.12,['#d2d7c6','#869d9e','#718a8d']);
    solid(5.93,2.53,2.55,.14,.23,.35,['#829f9d','#4b6269','#314752']);
    solid(7.52,.88,-.47,.035,.16,.94,['#d5e0d8','#e7e8d5','#c6cecb']);
    offsetX=0;
    // Wheels are visible below the front body, in front of the chassis.
    for(const x of [-5.62,7.20])wheel(x,2.655);
    // Roof and thin raised awning. The open side is deliberately high so all eight rows are visible.
    solid(-7.76,6.60,-2.78,13.07,.25,5.55,['#fff3d4','#cfbea5','#c1b398']);
    const sw=12.91/20;
    for(let i=0;i<20;i++){const x=-7.69+i*sw,light=i%2===0;polygon([[x,6.76,2.75],[x+sw,6.76,2.75],[x+sw,6.59,3.12],[x,6.59,3.12]],light?'#f6dfb4':'#4b9d88');}
    // Front sill, useful ledge and body side panel under the rack.
    wall(-7.52,.87,2.64,12.63,.65,'#4c9f96');
    wall(-7.52,1.09,2.65,12.63,.07,'#b7d4be');
    solid(-7.58,1.48,2.44,12.75,.10,.27,['#f5d6a5','#b89567','#947549']);
  }
  function rack(){
    // Fifteen columns by eight stepped rows: all slots physically inside the truck.
    const cells=slots();
    for(let row=0;row<ROWS;row++){
      const z=RACK.z+row*RACK.dz,y=RACK.top-row*RACK.rise;
      const x=RACK.x,w=COLS*RACK.dx;
      solid(x,y-.13,z,w,.13,RACK.dz,['#ead0a2','#bd9667','#95754f']);
      for(const p of cells.filter(v=>v.row===row)){
        const rad=.255,ring=[];for(let i=0;i<12;i++){let a=i*Math.PI/6;ring.push([p.x+rad*Math.cos(a),p.y+.007,p.z+rad*Math.sin(a)]);}
        polygon(ring,'#c6ad83','#a78a62');
        const inner=[];for(let i=0;i<12;i++){let a=i*Math.PI/6;inner.push([p.x+.195*Math.cos(a),p.y+.009,p.z+.195*Math.sin(a)]);}
        polygon(inner,'#d7c197');
      }
      // Fine dividers define the 15 positions even where there is no cheese.
      for(let col=0;col<=COLS;col++){const xx=x+col*RACK.dx;polyline([[xx,y+.012,z],[xx,y+.012,z+RACK.dz]],'#af9066',.018);}
    }
    const cellsLeft=cells.filter(p=>p.col===0),cellsRight=cells.filter(p=>p.col===COLS-1);
    polyline(cellsLeft.map(p=>[p.x-.35,p.y+.08,p.z]),'#8f724f',.075);
    polyline(cellsRight.map(p=>[p.x+.35,p.y+.08,p.z]),'#8f724f',.075);
  }
  function fascia(){
    // Screen is attached to the truck above its open counter, not a separate sign.
    const z=2.78,x=-7.51,w=12.61,y=5.66,h=.94;
    wall(x-.13,y-.07,z,w+.26,h+.14,'#34766b');
    wall(x,y,z+.012,w,h,'#17383e');
    if(!state.summary){
      sideText('FROMAGERIE',-3.85,6.24,z+.024,.42,'#ffe9b2');
      sideText('120 EMPLACEMENTS',.73,6.21,z+.024,.27,'#cce8d3');
      sideText('IMPORTER UN PDF',.73,5.90,z+.024,.22,'#a8cabe');return;
    }
    const s=state.summary,c=s.count;
    const items=[
      {x:-6.29,label:'CONFORMITÉ',value:fmt(c.ok/s.n*100,1)+' %',color:'#ffe5a0',size:.42},
      {x:-4.32,label:'LÉGERS',value:String(c.low),color:palette.low[0],size:.38},
      {x:-2.69,label:'CONFORMES',value:String(c.ok),color:palette.ok[0],size:.38},
      {x:-1.07,label:'LOURDS',value:String(c.high),color:palette.high[0],size:.38},
      {x:.91,label:'MOYENNE',value:fmt(s.avg,2)+' g',color:'#f4e3b4',size:.32},
      {x:2.65,label:'ÉCART-TYPE',value:s.sd===null?'—':fmt(s.sd,2)+' g',color:'#c6ded0',size:.27},
      {x:4.20,label:'ÉTAL',value:Math.min(PAGE,s.n-state.page*PAGE)+'/120',color:'#ffe5a0',size:.29}
    ];
    for(const q of items){sideText(q.label,q.x,6.37,z+.025,.19,'#b9d4c6');sideText(q.value,q.x,5.98,z+.025,q.size,q.color);}
    for(const xx of [-5.18,-3.51,-1.89,-.27,2.02,3.42])wall(xx,5.77,z+.026,.015,.69,'#547c75');
  }
  function sideText(text,x,y,z,size,color){
    const p=project([x,y,z]),a=project([x+1,y,z]),b=project([x,y-1,z]);ctx.save();
    ctx.transform((a.x-p.x)/S,(a.y-p.y)/S,(b.x-p.x)/S,(b.y-p.y)/S,p.x,p.y);
    ctx.font='700 '+Math.max(7,size*S)+'px monospace';ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,0,0);ctx.restore();
  }
  function cheese(p){
    const kind=classify(p.weight),isSelected=state.selected===p.id,dim=state.filter!=='all'&&kind!==state.filter;
    const c=palette[kind],r=.245,y=p.y+.021,height=.154,vertices=12;
    const bottom=[],top=[];for(let i=0;i<vertices;i++){let a=2*Math.PI*i/vertices;bottom.push([p.x+r*Math.cos(a),y,p.z+r*Math.sin(a)]);top.push([p.x+r*Math.cos(a),y+height,p.z+r*Math.sin(a)]);}
    // Selectable 3D cheese wheels with a bevel and a distinct top.
    ctx.save();if(dim)ctx.globalAlpha=.23;
    const sides=[];
    for(let i=0;i<vertices;i++){const j=(i+1)%vertices;const a=(i+.5)*Math.PI*2/vertices;if(Math.cos(a)*sin+Math.sin(a)*cos<-.08)continue;const v=[bottom[i],bottom[j],top[j],top[i]];sides.push({v,d:v.reduce((sum,q)=>sum+project(q).d,0)/4,col:Math.cos(a)>.45?c[2]:c[1]});}
    sides.sort((a,b)=>a.d-b.d);for(const s of sides)polygon(s.v,s.col,null,p.id);
    polygon(top,c[0],isSelected?'#fff0a8':c[1],p.id);
    const inner=[];for(let i=0;i<vertices;i++){const a=i*Math.PI*2/vertices;inner.push([p.x+r*.78*Math.cos(a),y+height+.003,p.z+r*.78*Math.sin(a)]);}
    polygon(inner,null,c[1]);
    // Tiny rind marks, reflecting the old-game texture rather than changing data.
    for(let k=0;k<3;k++){const a=k*2.15+.4;const xx=p.x+Math.cos(a)*r*.43,zz=p.z+Math.sin(a)*r*.43;polygon([[xx-.026,y+height+.01,zz-.025],[xx+.026,y+height+.01,zz-.025],[xx+.026,y+height+.01,zz+.025],[xx-.026,y+height+.01,zz+.025]],c[1]);}
    if(isSelected){polyline([...top,top[0]],'#fff4be',.06);const pp=project([p.x,y+height+.15,p.z]);ctx.fillStyle='#192b38';ctx.font='700 '+Math.max(9,S*.26)+'px monospace';ctx.textAlign='center';ctx.textBaseline='bottom';ctx.fillText('#'+p.id,pp.x,pp.y);}
    ctx.restore();
  }
  function draw(){
    const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return;
    W=rect.width;H=rect.height;const dpr=Math.min(2,window.devicePixelRatio||1);canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
    sin=Math.sin(state.yaw*Math.PI/180);cos=Math.cos(state.yaw*Math.PI/180);si=Math.sin(24*Math.PI/180);co=Math.cos(24*Math.PI/180);
    const fit=[[-7.77,0,-2.8],[-7.77,0,3.12],[9.21,0,-2.8],[9.21,0,3.12],[-7.77,6.86,-2.8],[-7.77,6.86,3.12],[5.33,6.86,-2.8],[5.33,6.86,3.12],[9.21,4.3,-2.8],[9.21,4.3,3.12]];
    const raw=fit.map(([x,y,z])=>({x:cos*x-sin*z,y:co*y-si*(sin*x+cos*z)}));
    const minX=Math.min(...raw.map(p=>p.x)),maxX=Math.max(...raw.map(p=>p.x)),minY=Math.min(...raw.map(p=>p.y)),maxY=Math.max(...raw.map(p=>p.y));
    const margin=Math.max(8,Math.min(26,W*.025));
    // Reserve room only for the small floating controls, then fit the actual world.
    const top=Math.min(H*.34,(ui.hudTop?.getBoundingClientRect().height||0)+margin);
    const bottom=Math.min(H*.38,(ui.hudBottom?.getBoundingClientRect().height||0)+margin);
    const freeH=Math.max(H*.30,H-top-bottom);
    S=Math.min((W-2*margin)/(maxX-minX),freeH/(maxY-minY));
    CX=W/2-S*(minX+maxX)/2;CY=top+freeH/2+S*(minY+maxY)/2;
    ground();truck();rack();
    state.hit=[];const pageValues=layout(state.values,state.page);
    pageValues.sort((a,b)=>project([a.x,a.y,a.z]).d-project([b.x,b.y,b.z]).d);
    for(const p of pageValues)cheese(p);
    // The fascia stays above the aperture; edge and frame make it an open truck.
    fascia();
    solid(-7.66,1.59,2.56,.13,4.08,.13,['#f6e2b9','#d5c19d','#bda98a']);
    solid(5.08,1.59,2.56,.13,4.08,.13,['#f6e2b9','#d5c19d','#bda98a']);
  }
  function schedule(){if(state.raf)return;state.raf=requestAnimationFrame(()=>{state.raf=0;draw();});}
  function updateNav(){const pages=Math.max(1,Math.ceil(state.values.length/PAGE));ui.pages.hidden=pages<=1;ui.prev.disabled=state.page===0;ui.next.disabled=state.page>=pages-1;ui.page.textContent=(state.page+1)+' / '+pages;ui.range.textContent=state.values.length?((state.page*PAGE+1)+'–'+Math.min((state.page+1)*PAGE,state.values.length)+' / '+state.values.length+' fromages'):'';}
  function pointIn(p,arr){let odd=false;for(let i=0,j=arr.length-1;i<arr.length;j=i++){let a=arr[i],b=arr[j];if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)odd=!odd;}return odd;}
  function hitAt(e){const r=canvas.getBoundingClientRect(),p={x:e.clientX-r.left,y:e.clientY-r.top};for(let i=state.hit.length-1;i>=0;i--){const h=state.hit[i];if(pointIn(p,h.p))return state.values.find(v=>v.id===h.id);}return null;}
  let drag=null,suppressClick=false;
  canvas.addEventListener('pointerdown',e=>{suppressClick=false;if(state.zoom&&e.pointerType==='mouse'&&e.button===0){drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:ui.viewport.scrollLeft,top:ui.viewport.scrollTop,moved:false};canvas.setPointerCapture?.(e.pointerId);}});
  canvas.addEventListener('pointermove',e=>{if(drag&&e.pointerId===drag.id){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>5)drag.moved=true;if(drag.moved){ui.viewport.scrollLeft=drag.left-dx;ui.viewport.scrollTop=drag.top-dy;ui.tooltip.hidden=true;canvas.style.cursor='grabbing';return;}}const p=hitAt(e);canvas.style.cursor=p?'pointer':state.zoom?'grab':'default';if(!p){ui.tooltip.hidden=true;return;}const r=canvas.getBoundingClientRect();ui.tooltip.textContent='N° '+p.id+' · '+fmt(p.weight)+' g · '+WORDS[classify(p.weight)];ui.tooltip.hidden=false;ui.tooltip.style.left=Math.max(6,Math.min(e.clientX-r.left+12,canvas.clientWidth-ui.tooltip.offsetWidth-6))+'px';ui.tooltip.style.top=Math.max(6,e.clientY-r.top-ui.tooltip.offsetHeight-10)+'px';});
  canvas.addEventListener('pointerleave',()=>ui.tooltip.hidden=true);
  function endDrag(e){if(drag&&e.pointerId===drag.id){suppressClick=drag.moved;drag=null;canvas.releasePointerCapture?.(e.pointerId);}}
  canvas.addEventListener('pointerup',endDrag);canvas.addEventListener('pointercancel',endDrag);
  canvas.addEventListener('click',e=>{if(suppressClick){suppressClick=false;return;}const p=hitAt(e);if(p)onPick(p);});
  ui.prev.onclick=()=>{state.page=Math.max(0,state.page-1);updateNav();schedule();};
  ui.next.onclick=()=>{state.page=Math.min(Math.ceil(state.values.length/PAGE)-1,state.page+1);updateNav();schedule();};
  ui.view.onclick=()=>{state.yaw=state.yaw===15?0:15;ui.view.setAttribute('aria-pressed',String(state.yaw===0));ui.view.textContent=state.yaw===0?'Vue 3/4':'Vue de face';schedule();};
  function applyZoom(){
    ui.viewport.classList.toggle('zoomed',state.zoom);
    ui.zoom.setAttribute('aria-pressed',String(state.zoom));
    ui.zoom.textContent=state.zoom?'Vue entière':'Agrandir';
    requestAnimationFrame(()=>{if(state.zoom){ui.viewport.scrollLeft=Math.max(0,(ui.viewport.scrollWidth-ui.viewport.clientWidth)*.57);ui.viewport.scrollTop=Math.max(0,(ui.viewport.scrollHeight-ui.viewport.clientHeight)*.5);}else{ui.viewport.scrollLeft=0;ui.viewport.scrollTop=0;}schedule();});
  }
  ui.zoom.onclick=()=>{state.zoom=!state.zoom;applyZoom();};
  const observer=new ResizeObserver(schedule);observer.observe(canvas);if(ui.hudTop)observer.observe(ui.hudTop);if(ui.hudBottom)observer.observe(ui.hudBottom);
  applyZoom();
  updateNav();schedule();
  return {setData(values){state.values=values;state.summary=values.length?stats(values):null;state.selected=null;state.filter='all';state.page=0;ui.tooltip.hidden=true;updateNav();schedule();},select(id){state.selected=id;let idx=state.values.findIndex(v=>v.id===id);if(idx>=0)state.page=Math.floor(idx/PAGE);updateNav();schedule();},filter(kind){state.filter=kind;state.selected=null;schedule();},draw:schedule};
}
