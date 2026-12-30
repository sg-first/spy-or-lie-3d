(function(G){
'use strict';
const T=G.THREE;
const {inside,key,coord,DIRS,next,linked,hasPort,immune}=G.SOL;
const cells=[];
for(let r=-5;r<=5;r++)for(let q=-5;q<=5;q++)if(inside(q,r))cells.push(key(q,r));
const pos=k=>{const [q,r]=coord(k);return [Math.sqrt(3)*(q+r/2),1.5*r];};
const TAU=Math.PI*2, sides=[0x54b7ff,0xff557e], mint=0x67ffe1, amber=0xffc277;
const pal={capture:mint,mole:0xff537e,cyber:0xba8aff,catcher:amber,miss:0xff775c,place:0x80baff};
const flatEvent=['capture','mole','cyber','catcher','miss'];
const styles={spy:0x8fd4ff,mole:0xff7ba9,catcher:0xffc178,cyber:0xc2a7ff};
const fast=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const display=(frame,c)=>c.point?'point':(!c.revealed&&c.owner!==0&&!frame.over)?'hidden':(c.type||'spy');
const material=(color,e=0)=>new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:e,roughness:.49,metalness:.35});
const basic=(color,o=1)=>new T.MeshBasicMaterial({color,transparent:o<1,opacity:o,depthWrite:o===1,side:T.DoubleSide,toneMapped:false});
const box=new T.BoxGeometry(1,1,1), ball=new T.IcosahedronGeometry(1,0), diamond=new T.OctahedronGeometry(1), hex=new T.CylinderGeometry(1,1,1,6,1), pillar=new T.CylinderGeometry(1,1,1,10), rod=new T.CylinderGeometry(1,1,1,6), ringGeo=new T.TorusGeometry(1,.025,5,36), hexRing=new T.TorusGeometry(1,.022,4,6);
const cone=new T.ConeGeometry(1,1,6), disc=new T.CylinderGeometry(1,1,1,12), hoop=new T.TorusGeometry(1,.055,6,20);
const flagShape=new T.Shape();flagShape.moveTo(0,.22);flagShape.lineTo(.60,.11);flagShape.lineTo(0,0);flagShape.closePath();const flagGeo=new T.ShapeGeometry(flagShape);
const up=new T.Vector3(0,1,0);
function mesh(root,geo,mat,x=0,y=0,z=0,sx=1,sy=sx,sz=sx){const o=new T.Mesh(geo,mat);o.position.set(x,y,z);o.scale.set(sx,sy,sz);root.add(o);return o;}
function beam(root,from,to,rad,mat){const a=new T.Vector3(...from),b=new T.Vector3(...to),delta=b.clone().sub(a),m=mesh(root,rod,mat,...a.clone().lerp(b,.5).toArray(),rad,delta.length(),rad);if(delta.lengthSq())m.quaternion.setFromUnitVectors(up,delta.normalize());return m;}
function ring(root,geo,mat,x,y,z,r){const o=mesh(root,geo,mat,x,y,z,r);o.rotation.x=-Math.PI/2;return o;}
function empty(group){for(const child of [...group.children]){for(const m of child.userData.owned||[])m.dispose();group.remove(child);}}
function rng(seed){return()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};}
function glyph(letter,color){const c=document.createElement('canvas');c.width=c.height=96;const ctx=c.getContext('2d');ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 44px Microsoft YaHei UI, sans-serif';ctx.fillText(letter,48,47);const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return new T.SpriteMaterial({map:tex,transparent:true,depthWrite:false});}
const clamp=T.MathUtils.clamp;
function makeScene(node,callbacks){
 let renderer;
 try{renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});}catch{return fallback(node,callbacks);}
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.32;
 renderer.domElement.setAttribute('aria-hidden','true');node.append(renderer.domElement);
 const stage=new T.Scene();stage.background=new T.Color(0x101e30);stage.fog=new T.FogExp2(0x111e30,.021);
 const camera=new T.PerspectiveCamera(39,1,.1,130);const cam={yaw:-.40,tilt:.56,zoom:1,top:false}, target=new T.Vector3(0,0,0), ray=new T.Raycaster(), pointer=new T.Vector2(), hit=new T.Vector3(), plane=new T.Plane(up,0);
 const land=new T.Group(), city=new T.Group(), pieces=new T.Group(), marks=new T.Group(), effects=new T.Group(), scan=new T.Group();stage.add(land,city,pieces,marks,effects,scan);
 const hemisphere=new T.HemisphereLight(0xb7dbff,0x31415c,2.5);stage.add(hemisphere);const keyLight=new T.DirectionalLight(0x9dd7ff,3);keyLight.position.set(-8,16,7);stage.add(keyLight);const rim=new T.DirectionalLight(0x889afa,1.8);rim.position.set(7,6,-10);stage.add(rim);
 const rnd=rng(4935);let sites=new Map(),launch=[],active=[],lastHover=null,signature='',frame={board:{},moves:[],targets:[],recent:[]};
 const deck=material(0x1d354d), wall=material(0x122238), surface=[material(0x2a4055),material(0x30485e),material(0x283e56),material(0x2d4459)], hatch=basic(0x52798e,.64), yellow=basic(0xffc580,.83), lanes=basic(0x3395b8,.45);
 const moveMat=basic(mint), moveFill=basic(mint,.37), targetMat=basic(amber), targetFill=basic(amber,.33), selectMat=basic(0xffffff), centerMat=basic(0x99ffed,.55);
 for(const m of [moveMat,moveFill,targetMat,targetFill,selectMat])m.fog=false;
 const metals=sides.map(c=>material(c,.26)), lights=sides.map(c=>basic(c)), cores=sides.map(c=>material(c,.67)), shadows=sides.map(c=>basic(c,.12));
 const armor=material(0x26364c), ivory=material(0xd5efff,.2), gunMetal=material(0x52667b), pointWhite=basic(0xe6f5ff), marksMaterial=Object.fromEntries(Object.entries(styles).map(([k,c])=>[k,material(c,.58)]));
 const darkSteel=material(0x142133,.05), visor=basic(0x9df0ff,.78), warn=basic(0xff3f6b), warnSteel=material(0x8d2541,.42), gold=material(0xffc978,.95), violet=material(0xb993ff,.62), lens=basic(0xd6f6ff,.30), holo=basic(0x9fe8ff,.45), starGold=basic(0xffd996);
 const glyphs={spy:glyph('特','#c4eaff'),mole:glyph('鬼','#ffc2d5'),catcher:glyph('捕','#ffe2ad'),cyber:glyph('网','#eddefe'),hidden:glyph('?','#ffe5ed'),point:glyph('旗','#ffffff')};
 const base=mesh(land,hex,wall,0,-.76,0,10.3,1.15,10.3);base.rotation.y=Math.PI/6;const trim=mesh(land,hex,deck,0,-.25,0,10.53,.33,10.53);trim.rotation.y=Math.PI/6;
 for(const k of cells){const [x,z]=pos(k),i=Math.floor(rnd()*surface.length);const block=mesh(land,hex,surface[i],x,-.19,z,.964,.29,.964);block.userData.k=k;
  const direct= rnd()>.5?1:-1;for(let j=0;j<3;j++)mesh(land,box,hatch,x+direct*.36,-.038,z-.23+j*.16,.09,.008,.018);
  if(k==='0,0'){ring(land,hexRing,centerMat,x,.006,z,.64);mesh(land,box,centerMat,x,.005,z,.42,.009,.025);mesh(land,box,centerMat,x,.005,z,.025,.009,.42);}
 }
 mesh(land,box,material(0x172536),0,-1.65,0,102,.5,102);
 const grid=new T.GridHelper(90,45,0x416880,0x233d55);grid.position.y=-1.39;stage.add(grid);
 const skyline=[material(0x22394f),material(0x2b4459),material(0x2f425b),material(0x233247)], glass=[basic(0x5488a7,.8),basic(0x72d7e8,.75),basic(0xd2996b,.8),basic(0x4d6a8f,.7)];
 const windowData=glass.map(()=>[]), matrix=new T.Matrix4();
 for(let r=-11;r<=11;r++)for(let q=-11;q<=11;q++){
  const d=Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r));if(d<7||d>12||rnd()<.15)continue;
  const [x,z]=pos(key(q,r)),w=.45+rnd()*.50,depth=.48+rnd()*.48,near=z>2.8,h=d===7?.38+rnd()*.80:near?.36+rnd()*2.1:.55+rnd()*4.1;
  mesh(city,box,skyline[Math.floor(rnd()*4)],x,-1.37+h/2,z,w,h,depth);
  const step=.34;
  for(let y=-1.1;y<h-1.48;y+=step)for(const u of [-1,1])if(rnd()>.32){const row=windowData[Math.floor(rnd()*4)];row.push([x+w*.22*u,y,z+depth*.501,.13,.075,.014],[x-w*.501,y,z+depth*.22*u,.014,.075,.13]);}
  if(!near&&h>2.6&&rnd()>.5){mesh(city,rod,skyline[0],x,h-1.1,z,.018,.54,.018);mesh(city,ball,yellow,x,h-.81,z,.06);}
 }
 for(let n=0;n<windowData.length;n++){const data=windowData[n],instances=new T.InstancedMesh(box,glass[n],data.length);for(let i=0;i<data.length;i++){const [x,y,z,a,b,c]=data[i];matrix.makeScale(a,b,c);matrix.setPosition(x,y,z);instances.setMatrixAt(i,matrix);}city.add(instances);}
 for(let i=0;i<32;i++){const a=i*TAU/32,x=Math.cos(a)*10.9,z=Math.sin(a)*10.9;const m=mesh(land,box,i%4===0?yellow:lanes,x,-.83,z,.50,.055,.11);m.rotation.y=-a+Math.PI/2;}
 const radar=ring(scan,ringGeo,basic(0x57f6df,.16),0,-.01,0,1), radar2=ring(scan,ringGeo,basic(0x589ff9,.08),0,-.03,0,1);
 const stars=new Float32Array(225*3);for(let i=0;i<stars.length;i+=3){stars[i]=(rnd()-.5)*60;stars[i+1]=rnd()*9;stars[i+2]=(rnd()-.5)*58;}const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(stars,3));const dust=new T.Points(geo,new T.PointsMaterial({color:0x7698b2,size:.049,transparent:true,opacity:.49,depthWrite:false}));stage.add(dust);
 const hoverRing=ring(stage,hexRing,selectMat,0,.045,0,.87);hoverRing.visible=false;
 function unit(root,form,side){
  const lit=lights[side],body=metals[side],mark=marksMaterial[form]||cores[side],rig=new T.Group();root.add(rig);rig.position.y=.16;rig.scale.set(1.15,1.45,1.15);
  if(form==='hidden'){
   // 密封情报箱：未公开身份，带锁扣与悬浮问号
   mesh(rig,box,darkSteel,0,.30,0,.56,.34,.44);
   mesh(rig,box,armor,0,.48,0,.60,.06,.48);
   for(const x of [-.25,.25])for(const z of [-.19,.19])mesh(rig,box,gunMetal,x,.31,z,.055,.36,.055);
   mesh(rig,box,lit,0,.32,.23,.14,.15,.028);
   beam(rig,[-.19,.51,0],[.19,.51,0],.021,gunMetal);
   const q=new T.Sprite(glyphs.hidden);q.position.set(0,1.35,0);q.scale.set(.52,.52,1);q.renderOrder=2;root.add(q);
   ring(rig,ringGeo,holo,0,.66,0,.30);
  }else if(form==='point'){
   // 已夺取据点：高旗杆 + 三角军旗 + 星标
   mesh(rig,hex,body,0,.08,0,.50,.12,.50);
   ring(rig,hexRing,lit,0,.17,0,.48);
   beam(rig,[0,.14,0],[0,1.42,0],.032,ivory);
   mesh(rig,flagGeo,lit,.02,1.12,0,1,1,1);
   mesh(rig,box,pointWhite,.25,1.18,.015,.24,.028,.014);
   const star=mesh(rig,diamond,starGold,0,1.50,0,.09,.13,.09);star.userData.spin=true;
  }else if(form==='cyber'){
   // 网络突袭：数据塔 + 三根天线 + 悬浮闪电晶核 + 双数据环
   mesh(rig,hex,darkSteel,0,.11,0,.55,.15,.55);
   for(let i=0;i<3;i++){const a=i*TAU/3+.3,x=Math.cos(a)*.40,z=Math.sin(a)*.40;beam(rig,[x,.18,z],[x*.72,.64,z*.72],.036,body);mesh(rig,ball,lit,x*.72,.66,z*.72,.055);}
   beam(rig,[0,.18,0],[0,.80,0],.062,body);
   const gem=mesh(rig,diamond,violet,0,1.00,0,.22,.36,.22);gem.userData.spin=true;
   const r1=ring(rig,ringGeo,violet,0,.72,0,.40),r2=ring(rig,ringGeo,lit,0,.96,0,.30);r1.userData.spinH=true;r2.userData.spinH=true;
   mesh(rig,box,pointWhite,0,1.00,.20,.045,.22,.02);
   beam(rig,[.12,1.20,.24],[-.11,.97,.24],.028,starGold);
   beam(rig,[-.11,.97,.24],[.11,.92,.24],.028,starGold);
   beam(rig,[.11,.92,.24],[-.10,.69,.24],.028,starGold);
  }else if(form==='mole'){
   // 内鬼：红色触发地雷 + 六根倒刺 + 警示三角，避开人形轮廓
   mesh(rig,disc,darkSteel,0,.12,0,.46,.10,.46);
   ring(rig,ringGeo,warn,0,.18,0,.42);
   for(let i=0;i<6;i++){const a=i*TAU/6,x=Math.cos(a)*.30,z=Math.sin(a)*.30;beam(rig,[x,.13,z],[x*1.72,.54,z*1.72],.04,warnSteel);mesh(rig,cone,warn,x*1.72,.63,z*1.72,.072,.22,.072);}
   const core=mesh(rig,diamond,warn,0,.36,0,.16,.24,.16);core.userData.spin=true;
   mesh(rig,cone,warn,0,.92,0,.19,.22,.055); // 倒三角警示牌
   mesh(rig,box,pointWhite,0,.89,.032,.045,.11,.014); // 感叹号
  }else if(form==='catcher'){
   // 抓内鬼专家：手铐 + 高举的放大镜 + 聚光锥
   mesh(rig,box,darkSteel,0,.13,0,.44,.14,.38);
   for(const x of [-.15,.15]){const cuff=mesh(rig,hoop,gold,x,.34,.12,.16);cuff.rotation.y=x<0?.25:-.25;}
   beam(rig,[-.05,.33,.12],[.05,.33,.12],.02,gunMetal);
   const scope=new T.Group();scope.position.set(0,.82,0);scope.rotation.x=-.32;scope.userData.scope=true;rig.add(scope);
   beam(rig,[0,.20,0],[0,.60,0],.03,gold);
   mesh(scope,hoop,gold,0,0,0,.30);
   const glass=mesh(scope,disc,lens,0,0,0,.27,.014,.27);glass.rotation.x=Math.PI/2;
   beam(scope,[0,-.30,0],[0,-.56,0],.032,gold);
   mesh(scope,cone,holo,0,-.26,0,.20,.40,.20);
  }else{
   // 特工：战术人形 + 头盔护目镜 + 步枪 + 背部天线
   mesh(rig,box,darkSteel,-.11,.18,0,.12,.34,.15);mesh(rig,box,darkSteel,.11,.18,0,.12,.34,.15);
   mesh(rig,box,body,0,.50,0,.40,.38,.27);
   mesh(rig,box,armor,0,.52,.145,.28,.26,.03);mesh(rig,box,lit,0,.57,.165,.10,.05,.02);
   mesh(rig,box,gunMetal,-.25,.62,0,.13,.12,.24);mesh(rig,box,gunMetal,.25,.62,0,.13,.12,.24);
   beam(rig,[-.24,.58,0],[-.27,.36,.11],.055,body);beam(rig,[.24,.58,0],[.20,.42,.22],.055,body);
   mesh(rig,ball,armor,0,.84,0,.18,.17,.17);mesh(rig,ball,body,0,.90,-.02,.16,.12,.15);
   mesh(rig,box,visor,0,.84,.15,.22,.06,.03);
   beam(rig,[.17,.45,.16],[-.08,.50,.54],.032,darkSteel);
   mesh(rig,box,gunMetal,-.07,.50,.54,.055,.055,.24);
   beam(rig,[-.14,.70,-.12],[-.21,1.08,-.20],.013,gunMetal);
   mesh(rig,ball,lit,-.21,1.09,-.20,.04);
   ring(rig,ringGeo,lit,0,.05,0,.36);
  }
  if(form!=='hidden'){const tag=new T.Sprite(glyphs[form]);tag.position.y=form==='point'?2.75:form==='cyber'?2.20:form==='catcher'?2.08:form==='mole'?1.98:2.04;tag.scale.set(.52,.52,1);tag.renderOrder=2;root.add(tag);}
  return rig;
 }
 function board(){empty(pieces);sites.clear();launch=[];
  const links=new T.Group();pieces.add(links);
  for(const [k,c] of Object.entries(frame.board)){
   const [x,z]=pos(k),g=new T.Group();g.position.set(x,0,z);pieces.add(g);sites.set(k,g);const side=c.owner,glow=lights[side], form=display(frame,c);
   mesh(g,hex,shadows[side],0,.012,0,.91,.02,.91);mesh(g,hex,armor,0,.085,0,.77,.16,.77);ring(g,hexRing,glow,0,.18,0,.75);
   for(let d=0;d<6;d++)if(hasPort(c,d)){
    const a=d*TAU/6,n=next(k,d),b=frame.board[n],x1=Math.cos(a),z1=Math.sin(a),v=mesh(g,box,glow,x1*.665,.20,z1*.665,.11,.035,.43);v.rotation.y=-a;
    if(b&&linked(frame.board,k,d)&&k<n){const [nx,nz]=pos(n),mid=[(x+nx)/2,.045,(z+nz)/2];beam(links,[x+x1*.65,.20,z+z1*.65],mid,.028,glow);beam(links,[nx-x1*.65,.20,nz-z1*.65],mid,.028,lights[b.owner]);}
    else if(!b&&inside(...coord(n))){const m=mesh(g,box,glow,x1*.83,.065,z1*.83,.12,.033,.20);m.rotation.y=-a;}
   }
   unit(g,form,side);if(immune(frame,c))ring(g,ringGeo,basicCached.shield,0,1.55,0,.58);
  }
 }
 const basicCached={shield:basic(0xffcc86,.69), recent:basic(0xe9f4ff,.64)};
 function highlights(){empty(marks);for(const [keys,fill,line] of [[frame.moves,moveFill,moveMat],[frame.targets,targetFill,targetMat]])for(const k of keys){const [x,z]=pos(k);const m=mesh(marks,hex,fill,x,.006,z,.88,.021,.88);ring(marks,hexRing,line,x,.032,z,.77);if(keys===frame.moves){mesh(marks,box,line,x,.031,z,.22,.012,.028);mesh(marks,box,line,x,.031,z,.028,.012,.22);}else ring(marks,ringGeo,line,x,1.90,z,.32);}
  for(const k of frame.recent||[]){const [x,z]=pos(k);ring(marks,hexRing,basicCached.recent,x,.035,z,.94);}if(frame.pending){const [x,z]=pos(frame.pending);ring(marks,hexRing,targetMat,x,.096,z,.79);mesh(marks,hex,targetFill,x,.018,z,.87,.02,.87);}
 }
 function clearFx(){empty(effects);active=[];}
 function play(kind,ks,{duration=900,source=null}={}){
  clearFx();if(fast||!duration||!ks.length)return;const color=pal[kind]||mint,rnd=rng(Math.floor(performance.now()*23)),at=performance.now(),src=source||ks[0], [sx,sz]=pos(src);
  for(const k of ks){const [x,z]=pos(k),g=new T.Group();g.position.set(x,.12,z);effects.add(g);
   const outer=basic(color,.8),inner=basic(color,.56),m=basic(color,.9);g.userData.owned=[outer,inner,m];const a=ring(g,ringGeo,outer,0,.06,0,.85),b=ring(g,hexRing,inner,0,.14,0,.66), stars=[];
   if(kind==='place'||flatEvent.includes(kind)){const p=sites.get(k);if(p&&(kind==='place'||frame.board[k]?.point))launch.push({p,at,duration,kind});}
   const particleCount=kind==='place'?8:kind==='cyber'?25:19;
   for(let i=0;i<particleCount;i++){const angle=rnd()*TAU, v=.32+rnd()*1.25, s=.02+rnd()*.046;stars.push({o:mesh(g,i%2?ball:box,m,0,0,0,s),vx:Math.cos(angle)*v,vz:Math.sin(angle)*v,vy:.47+rnd()*2});}
   let column=null;if(kind==='cyber'||kind==='catcher'||kind==='mole'){const top=kind==='cyber'?7:3.3;column=mesh(g,pillar,inner,0,top*.5,0,.06,top,.06);}
   if(k!==src&&kind!=='place'){beam(g,[sx-x,.58,sz-z],[0,.74,0],kind==='cyber'?.047:.024,m);beam(g,[sx-x,.63,sz-z],[0,.79,0],.019,inner);}
   active.push({g,a,b,m,outer,inner,stars,column,at,duration,kind});
  }
 }
 function resize(){const w=node.clientWidth,h=node.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
 const ro=new ResizeObserver(resize);ro.observe(node);resize();
 function cameraFrame(){const asp=camera.aspect,dist=(asp<1.22?25.5+(1.22-asp)*10:25)/cam.zoom,t=cam.top?1.565:cam.tilt;camera.position.set(Math.sin(cam.yaw)*Math.cos(t)*dist,Math.sin(t)*dist,Math.cos(cam.yaw)*Math.cos(t)*dist);camera.lookAt(target);camera.updateMatrixWorld();}
 const vector=new T.Vector3();let incoming=null, keyboard=null, drag=null;
 function setHover(k){if(lastHover===k)return;lastHover=k;node.classList.toggle('pointing',!!k&&(frame.moves.includes(k)||frame.targets.includes(k)||!!frame.board[k]));callbacks.hover(k);}
 function hitKey(e){const r=node.getBoundingClientRect();pointer.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(pointer,camera);if(!ray.ray.intersectPlane(plane,hit))return null;let found=null,best=.94*.94;
  const targets=new Set(frame.targets);for(const k of cells){const [x,z]=pos(k),d=(x-hit.x)**2+(z-hit.z)**2;if(d<best){found=k;best=d;}}
  // A click on a raised miniature or target also belongs to its pedestal.
  if(!frame.moves.includes(found)||targets.size){for(const [k,g] of sites){if(targets.size&&!targets.has(k))continue;const [x,z]=pos(k);vector.set(x,targets.has(k)?1.35:1.05,z).project(camera);const dx=(vector.x-pointer.x)*r.width/2,dy=(vector.y-pointer.y)*r.height/2;if(dx*dx+dy*dy<12**2)return k;}}
  return found;
 }
 node.addEventListener('pointerdown',e=>{if(e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:cam.yaw,tilt:cam.tilt,moved:false};node.setPointerCapture(e.pointerId);});
 node.addEventListener('pointermove',e=>{if(drag&&drag.id===e.pointerId){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>5)drag.moved=true;if(drag.moved){cam.yaw=drag.yaw-dx*.009;if(!cam.top)cam.tilt=clamp(drag.tilt+dy*.006,.37,1.34);node.classList.add('dragging');return;}}setHover(hitKey(e));});
 node.addEventListener('pointerup',e=>{if(!drag||drag.id!==e.pointerId)return;const was=drag;drag=null;node.classList.remove('dragging');if(!was.moved){const k=hitKey(e);if(k)callbacks.click(k);}});
 node.addEventListener('pointercancel',()=>{drag=null;node.classList.remove('dragging');setHover(null);});node.addEventListener('pointerleave',()=>setHover(null));
 node.addEventListener('wheel',e=>{e.preventDefault();cam.zoom=clamp(cam.zoom*Math.exp(-e.deltaY*.001),.65,2.65);},{passive:false});
 function animate(now){requestAnimationFrame(animate);if(document.hidden)return;cameraFrame();const t=now/1000;
  if(!fast){const s=1+(t*.82%9);radar.scale.setScalar(s);radar.material.opacity=.17*(1-(s-1)/9);const s2=1+((t*.82+4.4)%9);radar2.scale.setScalar(s2);radar2.material.opacity=.105*(1-(s2-1)/9);dust.position.y=Math.sin(t*.16)*1.1;}
  for(const l of launch){const v=clamp((now-l.at)/l.duration,0,1);if(l.kind==='place')l.p.position.y=3*(1-v)**3;else{const w=Math.min(v*2.25,1);l.p.scale.y=.53+.47*w;l.p.rotation.y=Math.PI*(1-w)**2;l.p.position.y=Math.sin(v*Math.PI)*.27;}}
  launch=launch.filter(l=>now-l.at<l.duration);
  for(const a of active){const p=clamp((now-a.at)/a.duration,0,1);a.a.scale.setScalar(.20+p*(a.kind==='cyber'?3.4:2.4));a.b.scale.setScalar(.45+p*1.25);a.b.rotation.z=p*1.5;a.outer.opacity=(1-p)*.85;a.inner.opacity=(1-p)*.68;a.m.opacity=(1-p)*.96;
   for(const b of a.stars){b.o.position.set(b.vx*p,Math.max(.04,b.vy*2.2*p-1.7*p*p),b.vz*p);b.o.rotation.set(p*5,p*3,p*8);}if(a.column){a.column.scale.x=a.column.scale.z=.035+Math.sin(p*Math.PI)*.24;}
   if(p===1){effects.remove(a.g);for(const m of a.g.userData.owned)m.dispose();}}
  active=active.filter(a=>now-a.at<a.duration);
  const cursor=keyboard||lastHover;hoverRing.visible=!!cursor;if(cursor){const [x,z]=pos(cursor);hoverRing.position.set(x,.045,z);}
  for(const g of sites.values())for(const part of g.children)if(part.type==='Group'){
   if(part.userData.scope&&!fast)part.rotation.z=Math.sin(t*.9)*.09;
   for(const o of part.children){if(o.userData.spin&&!fast)o.rotation.y=t*1.6;if(o.userData.spinH&&!fast)o.rotation.z=t*1.4;}
  }
  renderer.render(stage,camera);
 }
 requestAnimationFrame(animate);
 return {is3D:true,update(f){frame=f;const nextSig=JSON.stringify([f.board,f.over,f.ply]);if(signature!==nextSig){signature=nextSig;board();}highlights();},effect:play,clearFx,focus(k){keyboard=k;},camera(action){if(action==='top'){cam.top=!cam.top;return cam.top;}if(action==='reset'){Object.assign(cam,{yaw:-.40,tilt:.56,zoom:1,top:false});return false;}cam.zoom=clamp(cam.zoom*(action==='in'?1.18:.85),.65,2.65);return cam.top;}};
}
function fallback(node,callbacks){const ns='http://www.w3.org/2000/svg';const make=(tag,a={},text)=>{const o=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(a))o.setAttribute(k,v);if(text)o.textContent=text;return o;};const svg=make('svg',{viewBox:'-10 -9 20 18','aria-hidden':'true'});node.replaceChildren(svg);let data,focus=null,zoom=1;
 function draw(){if(!data)return;svg.replaceChildren();svg.setAttribute('viewBox',`${-10/zoom} ${-9/zoom} ${20/zoom} ${18/zoom}`);for(const k of cells){const [x,z]=pos(k),c=data.board[k],target=data.targets.includes(k),legal=data.moves.includes(k),side=c?.owner===0?'#76baff':'#ff7f96';const g=make('g',{transform:`translate(${x} ${z})`,'data-k':k});const coords=Array.from({length:6},(_,i)=>{const a=(i+.5)*TAU/6;return `${Math.cos(a)*.95},${Math.sin(a)*.95}`;}).join(' ');g.append(make('polygon',{points:coords,fill:target?'#56422b':legal?'#194a51':c?'#213751':'#142437',stroke:target?'#ffc47c':legal?'#6ff5e0':c?side:'#33506a','stroke-width':focus===k?.092:.042}));if(c){for(let d=0;d<6;d++)if(hasPort(c,d)){const a=d*TAU/6;g.append(make('line',{x1:.57*Math.cos(a),y1:.57*Math.sin(a),x2:.79*Math.cos(a),y2:.79*Math.sin(a),stroke:side,'stroke-width':.09}));}g.append(make('text',{y:.17,'text-anchor':'middle',fill:'#f6f9ff','font-size':.48,'pointer-events':'none'},{spy:'特',mole:'鬼',catcher:'捕',cyber:'网',hidden:'?',point:'旗'}[display(data,c)]));}if(legal)g.append(make('text',{y:.14,'text-anchor':'middle',fill:'#6ff5e0','font-size':.44,'pointer-events':'none'},'＋'));svg.append(g);}}
 const select=e=>e.target.closest('[data-k]')?.dataset.k;svg.addEventListener('click',e=>{const k=select(e);if(k)callbacks.click(k);});svg.addEventListener('pointermove',e=>callbacks.hover(select(e)));svg.addEventListener('pointerleave',()=>callbacks.hover(null));return {is3D:false,update(f){data=f;draw();},focus(k){focus=k;draw();},effect(){},clearFx(){},camera(a){if(a!=='top'){zoom=a==='reset'?1:clamp(zoom*(a==='in'?1.2:.82),.7,2.5);draw();}return true;}};
}

Object.assign(G.SOL,{cells,pos,makeScene});
})(window);
