import test from 'node:test';
import assert from 'node:assert/strict';
import { buildParticles, shapePoint, photoAnchors, projectPoint, normalizeMode, palette } from '../dist/scene-model.mjs';

test('deterministic finite particle model',()=>{
  const a=buildParticles(1000,45),b=buildParticles(1000,45);
  assert.deepEqual(a,b); assert.equal(a.length,1000);
  assert.ok(a.every(p=>[p.u,p.v,p.w,p.t,p.glow].every(Number.isFinite)));
});
test('tree is a tapered layered cone with strong base',()=>{
  const data=buildParticles(8000,42); let top=0,base=0,nt=0,nb=0;
  for(const p of data){const [x,y,z]=shapePoint('tree',p); if(y>1.65){top+=Math.hypot(x,z);nt++}if(y<0){base+=Math.hypot(x,z);nb++}}
  assert.ok(nt>30&&nb>30); assert.ok(top/nt<base/nb*.55);
});
test('all shapes stay finite, with distinct distributions',()=>{
 const data=buildParticles(300,11);
 for(const mode of ['tree','galaxy','heart','ring'])assert.ok(data.map(p=>shapePoint(mode,p)).flat().every(Number.isFinite));
 assert.notDeepEqual(data.map(p=>shapePoint('heart',p)),data.map(p=>shapePoint('galaxy',p)));
});
test('photo anchors distribute safely',()=>{
 const a=photoAnchors(8); assert.equal(a.length,8);assert.ok(a.every(p=>p.every(Number.isFinite))); assert.equal(photoAnchors(0).length,0);
});
test('perspective never returns nonfinite visible coordinates',()=>{
 const q=projectPoint([1,1,0],0,600,800,1);assert.ok(q&&q.every(Number.isFinite));
 assert.equal(projectPoint([0,0,100],0,600,800,1),null);
});
test('invalid modes fall back and themes differ',()=>{
 assert.equal(normalizeMode('wrong'),'tree');assert.notDeepEqual(palette('gold'),palette('ice'));
});

test('flat heart preserves a readable front view; volumetric apple can fully rotate',async()=>{
 const {readableRotation}=await import('../dist/scene-model.mjs');
 assert.ok(Math.abs(readableRotation('heart',Math.PI/2))<=.42);
 assert.equal(readableRotation('ring',-Math.PI/2),-Math.PI/2);
 assert.equal(readableRotation('tree',Math.PI/2),Math.PI/2);
});

test('signature palette has classic Christmas red, ivory snow, evergreen and champagne gold',()=>{
 const rgb=hex=>hex.slice(1).match(/../g).map(x=>parseInt(x,16));
 const theme=palette('gold');
 const [r,g,b]=rgb(theme.tip),white=rgb(theme.white),pine=rgb(theme.foliage),gold=rgb(theme.gold);
 assert.ok(r>=130&&r<=190&&r-g>=65&&b>40);
 assert.ok(Math.min(...white)>220);
 assert.ok(pine[1]>pine[0]*1.5&&pine[1]>pine[2]);
 assert.ok(gold[0]>190&&gold[1]>140&&gold[2]<gold[1]);
});
test('ribbon follows the conifer envelope and particle styles favor brilliant red and snow',async()=>{
 const {ribbonPoint,particleStyle}=await import('../dist/scene-model.mjs');
 const bottom=ribbonPoint(.05,0),top=ribbonPoint(.93,0);
 assert.ok(Math.hypot(bottom[0],bottom[2])>1.65);
 assert.ok(Math.hypot(top[0],top[2])<.4);
 const style=buildParticles(1000,42).map(p=>particleStyle(p));
 assert.ok(style.filter(p=>p.colorIndex>=2).length>450);
 assert.ok(style.every(p=>p.core>=1.35&&p.opacity>=.76));
});

test('Christmas particles offer several colors, large highlights and a size hierarchy',async()=>{
 const {particleStyle}=await import('../dist/scene-model.mjs');
 const styles=buildParticles(4000,8).map(particleStyle),colors=new Set(styles.map(s=>s.colorIndex));
 assert.ok(colors.size>=5);
 assert.ok(styles.some(s=>s.sparkle&&s.core>=5));
 assert.ok(styles.some(s=>!s.sparkle&&s.core<2.5));
});
test('wide galaxy covers every viewport region across desktop, phone and rotated view',async()=>{
 const {galaxyPoint,readableRotation}=await import('../dist/scene-model.mjs');
 const points=buildParticles(6000,25);
 for(const [w,h] of [[1440,720],[390,780],[1920,810],[600,600]])for(const rot of [0,.08,-.08]){
   const grids=new Array(24).fill(0);let visible=0;
   for(const p of points){
    const q=projectPoint(galaxyPoint(p,w,h),readableRotation('galaxy',rot),w,h,1);
    if(!q||q[0]<0||q[0]>=w||q[1]<0||q[1]>=h)continue;
    visible++;grids[Math.floor(q[1]/h*4)*6+Math.floor(q[0]/w*6)]++;
   }
   assert.ok(visible>3500, `visible ${w}x${h}: ${visible}`);
   assert.ok(grids.every(n=>n>45),`covered ${w}x${h} rotation ${rot}: ${grids}`);
 }
});

test('cinematic tree mixes fine amber points with visible mid-sized and foreground highlights',async()=>{
 const {treeParticleStyle}=await import('../dist/scene-model.mjs');
 const style=buildParticles(5000,12).map(treeParticleStyle);
 assert.ok(style.filter(s=>s.core<2.5).length>2200);
 assert.ok(style.filter(s=>s.core>=3).length>750);
 assert.ok(style.filter(s=>s.colorIndex===2||s.colorIndex===6).length>2000);
 assert.ok(style.filter(s=>s.colorIndex===3).length<500);
});
test('cinematic framing maintains negative space and six-turn ribbon',async()=>{
 const {treeFrameZoom,ribbonPoint}=await import('../dist/scene-model.mjs');
 assert.ok(treeFrameZoom(1440,810)>=.90 && treeFrameZoom(1440,810)<=.92);
 assert.ok(treeFrameZoom(390,730)>=1.1);
 assert.ok(treeFrameZoom(390,730)>treeFrameZoom(1440,810));
 let wraps=0,prev=-10;
 for(let i=0;i<=100;i++){const [x,,z]=ribbonPoint(i/100);const a=Math.atan2(z,x);if(a<prev-3)wraps++;prev=a;}
 assert.equal(wraps,6);
});

test('optical renderer shares CSS pixel sizing between WebGL and Canvas across DPI and depth',async()=>{
 const {opticalDiameter,particleStyle}=await import('../dist/scene-model.mjs');
 const p=particleStyle({glow:.85,j:.95,k:.88,w:.9});
 const mid=opticalDiameter(p,1440,810,8.8,'galaxy',1.25);
 const near=opticalDiameter(p,1440,810,6.0,'galaxy',1.25);
 const far=opticalDiameter(p,1440,810,12,'galaxy',1.25);
 assert.ok(mid>=12&&near>mid&&far<mid);
 assert.ok(opticalDiameter(p,390,730,8.8,'galaxy',1.25)>=8);
 assert.ok(opticalDiameter(p,1440,810,8.8,'galaxy',1.7)>mid);
});
test('optical styles contain luminous medium stars and restrained warm glow ranges',async()=>{
 const {particleStyle,treeParticleStyle}=await import('../dist/scene-model.mjs');
 for(const make of [particleStyle,treeParticleStyle]){
   const stars=buildParticles(5000,72).map(make);
   assert.ok(stars.every(p=>p.glow>=.75&&p.glow<=1.5));
   assert.ok(stars.filter(p=>p.core>=3).length>750);
   assert.ok(stars.some(p=>p.sparkle&&p.core>=6));
 }
});
test('immersive stars travel through true depth, grow, and recycle invisibly',async()=>{
 const {flightAnchor,flightStar,particleStyle,opticalDiameter}=await import('../dist/scene-model.mjs');
 const stars=buildParticles(5000,81);
 for(const [w,h] of [[1440,810],[390,780]]){
   const anchors=stars.map(p=>flightAnchor(p,w,h));
   for(const time of [0,9,27,45]){
     const bins=new Array(24).fill(0),depths=[];
     for(const a of anchors){
       const star=flightStar(a,time);if(star.fade<.15)continue;
       const q=projectPoint(star.point,0,w,h);if(!q||q[0]<0||q[0]>=w||q[1]<0||q[1]>=h)continue;
       bins[Math.floor(q[1]/h*4)*6+Math.floor(q[0]/w*6)]++;depths.push(star.distance);
     }
     assert.ok(bins.every(n=>n>=16),`${w}x${h} at ${time}: ${bins}`);
     assert.ok(depths.some(d=>d<6)&&depths.some(d=>d>17));
   }
 }
 const a=[1,1,.99,.04],before=flightStar(a,.2),after=flightStar(a,.3);
 assert.ok(before.distance<4&&after.distance>20);
 assert.ok(before.fade<.1&&after.fade<.1);
 assert.equal(before.point[0],after.point[0]);
});

test('internal ring mode now forms a volumetric apple with a leaf and stem',async()=>{
 const {applePart,appleParticleStyle}=await import('../dist/scene-model.mjs');
 const samples=buildParticles(6000,52);
 const body=samples.filter(p=>applePart(p)==='body').map(p=>shapePoint('ring',p));
 const leaf=samples.filter(p=>applePart(p)==='leaf');
 const stem=samples.filter(p=>applePart(p)==='stem');
 assert.ok(leaf.length>100&&stem.length>45);
 for(const axis of [0,2])assert.ok(Math.max(...body.map(p=>p[axis]))-Math.min(...body.map(p=>p[axis]))>2.5);
 assert.ok(leaf.every(p=>appleParticleStyle(p).colorIndex===4||appleParticleStyle(p).colorIndex===0));
 assert.ok(stem.every(p=>shapePoint('ring',p)[1]>1.35));
 assert.ok(body.some(p=>Math.abs(p[0])<.2&&Math.abs(p[2])<.2));
});

test('tree memory mounts hang below a real branch anchor and rotate radially',async()=>{
 const {photoMounts,frameCorners}=await import('../dist/scene-model.mjs');
 const mounts=photoMounts(24,'tree');
 assert.equal(mounts.length,24);
 for(const m of mounts){
   assert.ok(m.attachment[1]>m.center[1]+.11);
   assert.ok(Math.hypot(m.attachment[0],m.attachment[2])<Math.hypot(m.center[0],m.center[2]));
   assert.ok(m.width<.38&&m.height<.40&&m.depth>.015);
   const front=frameCorners(m.center,m.yaw,m.width,m.height,m.depth/2);
   const back=frameCorners(m.center,m.yaw,m.width,m.height,-m.depth/2);
   assert.ok(front.some((v,i)=>Math.hypot(v[0]-back[i][0],v[2]-back[i][2])>.02));
 }
 assert.notEqual(mounts[0].yaw,mounts[1].yaw);
});
test('3D crown facets present measurable profile depth and turn with camera projection',async()=>{
 const {crownMesh}=await import('../dist/scene-model.mjs');
 const mesh=crownMesh();
 assert.ok(mesh.front.length===10&&mesh.back.length===10);
 assert.ok(mesh.apex[2]>.12&&mesh.backApex[2]<-.08);
 const extents=a=>{const p=[...mesh.front,...mesh.back,mesh.apex,mesh.backApex].map(v=>projectPoint(v,a,1440,810,1));return Math.max(...p.map(q=>q[0]))-Math.min(...p.map(q=>q[0]))}
 assert.ok(extents(Math.PI/2)<extents(0)*.65);
});
test('projected polygon picking rejects clicks lying outside a tilted frame',async()=>{
 const {pointInPolygon}=await import('../dist/scene-model.mjs');
 const quad=[[3,4],[12,2],[15,12],[6,14]];
 assert.ok(pointInPolygon([9,8],quad));
 assert.ok(!pointInPolygon([3,13],quad));
});

test('photo transition rectangle follows live client coordinates and clamps only offscreen anchors',async()=>{
 const {registerHooks}=await import('node:module');
 const three=new URL('../dist/vendor/three/build/three.module.js',import.meta.url).href;
 const hook=registerHooks({resolve(specifier,context,next){return next(specifier==='three'?three:specifier,context)}});
 let projectedPhotoRect;
 try{({projectedPhotoRect}=await import('../dist/scene.mjs'))}finally{hook.deregister()}
 const r={left:100,top:80,width:800,height:600,right:900,bottom:680};
 const photo=projectedPhotoRect([[.2,.3],[.3,.3],[.3,.4],[.2,.4]],r,1000,800);
 assert.deepEqual(photo,{x:260,y:260,width:80,height:60});
 const shifted=projectedPhotoRect([[.2,.3],[.3,.3],[.3,.4],[.2,.4]],{...r,top:40,bottom:640},1000,800);
 assert.equal(shifted.y,220);
 const thin=projectedPhotoRect([[.5,.3],[.5,.4]],r,1000,800);
 assert.equal(thin.width,6);assert.equal(thin.x+thin.width/2,500);
 const off=projectedPhotoRect([[-.2,.8],[-.1,.9]],r,1000,800);
 assert.equal(off.x+off.width/2,100);
 const {photoMounts,frameCorners}=await import('../dist/scene-model.mjs');
 const m=photoMounts(3,'tree')[0];
 const points=[...frameCorners(m.center,m.yaw,m.width,m.height,m.depth/2),...frameCorners(m.center,m.yaw,m.width,m.height,-m.depth/2)];
 const project=rotation=>projectedPhotoRect(points.map(p=>{const q=projectPoint(p,rotation,800,600,1);return [q[0]/800,q[1]/600]}),r,1000,800);
 const a=project(0),b=project(Math.PI/2);
 assert.ok(Math.abs((a.x+a.width/2)-(b.x+b.width/2))>10);
 assert.ok(b.width>=6&&b.height>=6);
});

test('rounded solid heart occupies its central volume, front, back and sides',()=>{
 const all=buildParticles(12000,122).map(p=>shapePoint('heart',p));
 const center=all.filter(([x,y])=>Math.hypot(x,y-.28)<.45);
 assert.ok(center.length>500);
 assert.ok(center.some(p=>p[2]>.65)&&center.some(p=>p[2]<-.65));
 assert.ok(all.filter(p=>Math.abs(p[2])>.65).length>1200);
 assert.ok(all.some(p=>p[0]>1.35&&Math.abs(p[2])>.3)&&all.some(p=>p[0]<-1.35&&Math.abs(p[2])>.3));
});
test('all holiday shapes retain distinct red, green, gold, and ivory populations',async()=>{
 const {particleStyle,treeParticleStyle,heartParticleStyle}=await import('../dist/scene-model.mjs');
 for(const make of [particleStyle,treeParticleStyle,heartParticleStyle]){
   const colors=buildParticles(6000,21).map(p=>make(p).colorIndex);
   assert.ok(colors.filter(i=>i===1||i===5).length>1050);
   assert.ok(colors.filter(i=>i===0||i===4).length>450);
   assert.ok(colors.filter(i=>i===2||i===6).length>1600);
   assert.ok(colors.filter(i=>i===3).length>275);
 }
});
test('heart makes one gentle pulse per two seconds, with a resting interval',async()=>{
 const {heartbeatScale}=await import('../dist/scene-model.mjs');
 assert.equal(heartbeatScale(0),1);
 assert.ok(heartbeatScale(.45)>1.055);
 assert.ok(heartbeatScale(.25)<heartbeatScale(.45));
 assert.ok(heartbeatScale(.65)<heartbeatScale(.45));
 assert.equal(heartbeatScale(1),1);
 assert.equal(heartbeatScale(1.8),1);
 assert.ok(Math.abs(heartbeatScale(2.45)-heartbeatScale(.45))<1e-9);
 assert.equal(heartbeatScale(.45,true),1);
 const scales=Array.from({length:200},(_,i)=>heartbeatScale(i/100));
 const peaks=scales.filter((v,i)=>i>0&&i<199&&v>scales[i-1]&&v>scales[i+1]);
 assert.equal(peaks.length,1);
});
test('heart area sampling avoids a central over-dense particle seam',()=>{
 const points=buildParticles(20000,19).map(p=>shapePoint('heart',p)).filter(p=>p[1]>-.6&&p[1]<.6);
 const central=points.filter(p=>Math.abs(p[0])<.06).length;
 const adjacent=(points.filter(p=>p[0]>.25&&p[0]<.37).length+points.filter(p=>p[0]<-.25&&p[0]>-.37).length)/2;
 assert.ok(central/adjacent<1.7);
});

test('opening reveal increases smoothly from tree base to crown without final discontinuity',async()=>{
 const {openingRevealAlpha}=await import('../dist/scene-model.mjs');
 assert.equal(openingRevealAlpha(-1.95,0),0);
 assert.equal(openingRevealAlpha(2.53,1),1);
 assert.equal(openingRevealAlpha(2.70,null),1);
 assert.ok(openingRevealAlpha(-1.7,.35)>.99);
 assert.ok(openingRevealAlpha(1.7,.35)<.01);
 assert.ok(openingRevealAlpha(0,.43)>0&&openingRevealAlpha(0,.43)<1);
 for(let i=0;i<100;i++)assert.ok(openingRevealAlpha(.25,(i+1)/100)>=openingRevealAlpha(.25,i/100));
});

test('expanded lower and middle branches track the ribbon and fit mobile view',async()=>{
 const {treeSpread,ribbonPoint,treeFrameZoom,photoMounts}=await import('../dist/scene-model.mjs');
 assert.ok(treeSpread(.05)>=1.16&&treeSpread(.35)>=1.14);
 assert.ok(treeSpread(.8)<treeSpread(.2));
 const w=390,h=730,zoom=treeFrameZoom(w,h),points=Array.from({length:600},(_,i)=>ribbonPoint(.025+i/599*.93));
 for(let i=0;i<12;i++){
   const projected=points.map(p=>projectPoint(p,i*Math.PI/6,w,h,zoom));
   assert.ok(projected.every(q=>q[0]>=4&&q[0]<=w-4&&q[1]>=4&&q[1]<=h-4));
 }
 const m=photoMounts(24,'tree');
 assert.ok(m.every(q=>Math.hypot(q.center[0],q.center[2])>Math.hypot(q.attachment[0],q.attachment[2])));
});
