// Original procedural geometry; normalized coordinates and deterministic sampling.
const TAU = Math.PI*2;
export const MODES = ['tree','galaxy','heart','ring'];
export const normalizeMode = mode => MODES.includes(mode) ? mode : 'tree';
export function palette(theme) {
  return ({
    gold: {foliage:'#27764f',tip:'#9a2738',gold:'#e6bd70',white:'#fff5e7',accent:'#b33d4a',snow:'#fff7ed',sage:'#50845b',ruby:'#cf563c',amber:'#b0802d'},
    ice: {foliage:'#17698b',tip:'#8cddf0',gold:'#a5e3ff',white:'#f0fbff',accent:'#4275dc',snow:'#cae8ff',sage:'#85c8ed',ruby:'#839ce6',amber:'#6e9bd1'},
    rose: {foliage:'#773d5f',tip:'#dca0b3',gold:'#ffd1ab',white:'#fff2dc',accent:'#b22772',snow:'#ffdeed',sage:'#d99f9d',ruby:'#e281aa',amber:'#d99868'}
  })[theme] || palette('gold');
}
// Matching crisp highlights on the GPU and the Canvas fallback.
export function particleStyle(p) {
  const sparkle=p.j>.976;
  const colorIndex=p.glow>.83?3:p.glow>.50?2:p.glow>.43?6:p.glow>.28?1:p.glow>.19?5:p.glow>.08?0:4;
  const core=sparkle?7.1+p.k*3.2:p.k<.50?1.6+p.k*1.8:p.k<.86?2.85+(p.k-.5)*6.0:5.0+(p.k-.86)*12;
  return {colorIndex,core,opacity:.79+.20*p.glow,sparkle,glow:.93+.49*p.glow};
}
export function treeParticleStyle(p){
  const sparkle=p.j>.985,colorIndex=p.glow>.92?3:p.glow>.60?2:p.glow>.44?6:p.glow>.28?1:p.glow>.20?5:p.glow>.08?0:4;
  const core=sparkle?6.2+p.k*2.7:p.k<.58?1.05+p.k*1.9:p.k<.91?2.5+(p.k-.58)*6.5:4.75+(p.k-.91)*14;
  const opacity=colorIndex===3?.76+p.k*.17:.79+p.k*.20;
  return {colorIndex,core,opacity,sparkle,glow:.75+p.k*.58+(sparkle?.13:0)};
}
export const opticalClamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export function opticalScale(width,height){return opticalClamp(Math.min(width,height)/600,.82,1.55)}
export function opticalDiameter(style,width,height,distance,mode='tree',intensity=.9){
  return style.core*3.0*opticalScale(width,height)*opticalClamp(8.8/Math.max(1,distance),.68,1.68)*(mode==='galaxy'?1.17:mode==='tree'?.77:mode==='ring'?.86:.92)*Math.sqrt(opticalClamp(intensity,.7,1.6));
}
// Stable world-space fly-through anchor; depth phase moves independently of XY.
export function flightAnchor(p,width,height){
  const focal=Math.min(Math.max(1,width),Math.max(1,height))*1.64;
  const distance=p.t<.34?19:p.t<.78?12:6.5;
  let x=(p.v-.5)*2.1,y=(p.u-.5)*2.1;
  if(p.j>.86){y=.53*Math.sin(x*2.7)+(p.u-.5)*.72;}
  return [x*width*.5*distance/focal,.28+y*height*.5*distance/focal,p.w,.028+.022*p.k];
}
export function flightStar(anchor,seconds){
  const phase=((anchor[2]+seconds*anchor[3])%1+1)%1;
  const distance=21.5-18.4*phase;
  const ease=x=>{const a=opticalClamp(x,0,1);return a*a*(3-2*a)};
  const fade=ease(phase/.07)*ease((1-phase)/.075);
  return {point:[anchor[0],anchor[1],8.8-distance],distance,fade};
}
// The historical mode identifier 'ring' now renders a fully volumetric apple.
export function applePart(p){return (p.t??.5)>.968?'leaf':(p.t??.5)>.947?'stem':'body';}
export function appleParticleStyle(p){
  const base=particleStyle(p),part=applePart(p);
  if(part==='leaf')return {...base,colorIndex:p.glow>.46?4:0,core:base.core*.76,glow:base.glow*.93+.07};
  if(part==='stem')return {...base,colorIndex:6,core:base.core*.68};
  const colorIndex=p.glow>.94?3:p.glow>.76?2:p.glow>.35?5:1;
  return {...base,colorIndex,core:base.core*.88};
}
export function applePoint(p){
  const part=applePart(p),theta=p.v*TAU;
  if(part==='stem'){const h=p.u;return [.07+h*.20+Math.cos(theta)*.062,1.64+h*.53,Math.sin(theta)*.062]}
  if(part==='leaf'){const u=p.u,v=(p.v-.5)*2,width=.35*Math.sin(Math.PI*u);
    return [.14+u*1.04,.15*Math.sin(Math.PI*u)+1.91+u*.31+v*width*.68,(p.w-.5)*.09+v*width]}
  const h=p.u*2-1;
  const fill=.10+.90*Math.sqrt(p.w),r=1.68*Math.pow(Math.max(0,1-h*h),.45)*(1+.15*h)*(.97+.037*Math.cos(theta*5))*fill;
  const dimple=(Math.abs(h)**10)*(1-fill*.60)*.23;
  return [r*Math.cos(theta),.19+1.55*h-Math.sign(h)*dimple,r*Math.sin(theta)];
}
export function heartParticleStyle(p){
 const base=particleStyle(p),colorIndex=p.t<.17?(p.glow>.6?2:p.glow>.34?5:1):p.glow>.92?3:p.glow>.57?2:p.glow>.43?6:p.glow>.26?1:p.glow>.14?5:p.glow>.07?4:0;
 return {...base,colorIndex,core:base.core*.90};
}
// Weight each angular sector by the area it sweeps, rather than by angle.
// A uniform parameter angle concentrates points along x=0 because sin(theta)^3
// has zero derivative there; area-weighting removes the artificial seam.
const heartOutline=th=>[16*Math.sin(th)**3,13*Math.cos(th)-5*Math.cos(2*th)-2*Math.cos(3*th)-Math.cos(4*th)];
const heartAreaCdf=(()=>{const table=[0];let previous=heartOutline(0);for(let i=1;i<=512;i++){const next=heartOutline(i*TAU/512);const area=Math.abs(previous[0]*next[1]-next[0]*previous[1]);table.push(table[i-1]+area);previous=next;}return table;})();
function heartAreaAngle(v){const target=Math.max(0,Math.min(.9999999,v))*heartAreaCdf[512];let lo=0,hi=512;while(hi-lo>1){const mid=(lo+hi)>>1;if(heartAreaCdf[mid]<=target)lo=mid;else hi=mid;}const part=(target-heartAreaCdf[lo])/Math.max(1e-10,heartAreaCdf[hi]-heartAreaCdf[lo]);return (lo+part)*TAU/512;}
export function solidHeartPoint(p){
 const th=heartAreaAngle(p.v);
 const [outlineX,outlineY]=heartOutline(th);
 // Radial distribution derived from rounded-volume cross-section, with a thin
 // surface population to preserve the signature heart silhouette at its rim.
 const u=Math.max(0,Math.min(1,p.u)),rim=(p.t??.5)<.17;
 const fill=rim?.83+.165*Math.sqrt(u):Math.sqrt(1-(1-u)**(2/3));
 const halfDepth=1.32*Math.sqrt(Math.max(0,1-fill*fill));
 const depthSample=(p.j??.5)>.82?Math.sign(p.w-.5)*(.78+.22*(p.k??.5)):p.w*2-1;
 return [outlineX*.126*fill,outlineY*.133*fill+.28,halfDepth*depthSample];
}
export function heartbeatScale(seconds,reduced=false){
 if(reduced)return 1;
 const phase=((seconds%2)+2)%2;
 // One slow, rounded pulse, then rest; intentionally stylized rather than physiological.
 return phase<.9?1+.075*Math.sin(Math.PI*phase/.9)**2:1;
}
export function treeFrameZoom(width,height){
  return Math.min(1.12,.90*Math.max(1,height/width));
}
// Broader lower/middle boughs fade naturally into the existing pointed tip.
export function treeSpread(h){return 1+.19*Math.pow(1-opticalClamp(h,0,1),.55)}
export const TREE_TURNS=6.42;
export function ribbonPoint(h,offset=0) {
  const a=h*TAU*TREE_TURNS+offset-.42, r=1.89*Math.pow(1-h,.90)*treeSpread(h);
  return [r*Math.cos(a),-1.95+h*4.48,r*Math.sin(a)];
}
export function randomSequence(seed=12345) {
  let s=seed>>>0;
  return ()=>{s+=0x6d2b79f5;let t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296};
}
export function buildParticles(n,seed=709) {
  const rand=randomSequence(seed);
  return Array.from({length:n},()=>({u:rand(),v:rand(),w:rand(),t:rand(),glow:rand(),j:rand(),k:rand()}));
}
export function shapePoint(mode,p) {
  const a=p.v*TAU, r0=Math.sqrt(p.w);
  switch(normalizeMode(mode)) {
    case 'tree': {
      const h=p.u**.90;
      // Each branch layer opens out below its tips; radius is modulated smoothly by tier.
      const branch=0.83 + 0.17*Math.cos(h*TAU*TREE_TURNS + .22*Math.sin(a*7));
      const needle=.86+.14*Math.cos(a*13+h*35);
      const fill=p.t<.18 ? .18+.82*r0 : .52+.48*r0;
      const r=1.81*Math.pow(1-h,.90)*treeSpread(h)*branch*needle*fill;
      return [Math.cos(a)*r, -1.95+4.48*h, Math.sin(a)*r];
    }
    case 'galaxy': return galaxyPoint(p,1,1);
    case 'heart': return solidHeartPoint(p);
    case 'ring': return applePoint(p);
  }
}
// The field scales to the actual viewport, rather than a fixed central spiral.
// Each point is sampled in screen space, then unprojected to a genuine depth.
export function galaxyPoint(p,width,height) {
  width=Math.max(1,width);height=Math.max(1,height);
  const focal=Math.min(width,height)*1.64;
  const depth=-3.4+p.w*5.1,d=8.8-depth;
  let x=(p.v-.5)*2.14,y=(p.u-.5)*2.14;
  // A small diagonal stellar stream adds an organized constellation without
  // depriving the edges and corners of their independent star population.
  if(p.t>.84){x=(p.v-.5)*2.14;y=.42*Math.sin(x*2.5)+(p.u-.5)*.58;}
  return [x*width*.5*d/focal,.28+y*height*.5*d/focal,depth];
}
export function ornamentAnchors(count=44,seed=51) {
 const rng=randomSequence(seed);
 return Array.from({length:count},(_,i)=>{
   const h=.12+.74*(i+.5)/count, a=i*2.399963 +rng()*.12;
   const r=1.81*Math.pow(1-h,.90)*treeSpread(h)*(.89+.1*Math.cos(h*TAU*TREE_TURNS))+.06;
   return {pos:[r*Math.cos(a),-1.95+4.48*h,r*Math.sin(a)],u:h,v:(a%TAU)/TAU,w:rng(),t:rng(),j:rng(),k:rng(),glow:rng(),kind:i%11===0?'finial':i%7===0?'drop':i%5===0?'filigree':i%3===0?'ribbed':'ball',size:.055+rng()*.053};
 });
}
// Every photo is suspended from a branch tip. Its frame normal faces radially
// outward, so it is a real ornament rather than a camera-facing billboard.
export function photoMounts(n,mode='tree'){
 const count=Math.max(0,Math.min(36,Math.trunc(n)||0));
 return Array.from({length:count},(_,i)=>{
   const a=i*2.399963+.35,h=.28+.59*((i*.381966+.13)%1),f=Math.min(1,10/Math.max(10,count));
   const width=.27+.035*f,height=.31+.045*f,depth=.028;
   let center,attachment,yaw=0;
   if(mode==='tree'){
     const radius=1.81*(1-h)**.9*treeSpread(h)*(.88+.1*Math.cos(h*TAU*TREE_TURNS)),y=-1.95+h*4.48;
     attachment=[radius*Math.cos(a),y+.065,radius*Math.sin(a)];
     const r=radius+.13+.028*((i%3)-1);
     center=[r*Math.cos(a),y-.17,r*Math.sin(a)];
     yaw=Math.PI/2-a;
   }else if(mode==='ring'){
     const h0=.18+.66*((i*.381966+.13)%1),r=1.86*Math.pow(Math.max(0,1-(h0*2-1)**2),.45);
     center=[r*Math.cos(a),.19+1.55*(h0*2-1),r*Math.sin(a)];yaw=Math.PI/2-a;
     attachment=[center[0]*.92,center[1]+.23,center[2]*.92];
   }else if(mode==='heart'){
     const p={u:.96,v:(a%TAU)/TAU,w:.5,t:.5},q=shapePoint(mode,p);
     center=[q[0],q[1],q[2]+.2];attachment=[center[0],center[1]+.24,center[2]-.09];
   }else{
     const r=.75+1.45*((i+.5)/Math.max(1,count));
     center=[r*Math.cos(a),.27+r*.34*Math.sin(a),r*Math.sin(a)*.75];attachment=[center[0],center[1]+.24,center[2]-.09];
   }
   return {center,attachment,yaw,width,height,depth};
 });
}
export function photoAnchors(n,mode='tree'){return photoMounts(n,mode).map(m=>m.center);}
// Corners of a beveled frame plane in world space before global tree rotation.
export function frameCorners(center,yaw,width,height,offset=0){
 const cs=Math.cos(yaw),sn=Math.sin(yaw);
 return [[-width/2,height/2],[width/2,height/2],[width/2,-height/2],[-width/2,-height/2]].map(([x,y])=>[center[0]+cs*x+sn*offset,center[1]+y,center[2]-sn*x+cs*offset]);
}
// Double-sided, low-poly star crown, both ridges protrude from the rim.
export function crownMesh(){
 const rim=Array.from({length:10},(_,i)=>{const a=Math.PI/2+i*Math.PI/5,r=i%2?.155:.35;return [Math.cos(a)*r,2.70+Math.sin(a)*r]});
 return {front:rim.map(([x,y])=>[x,y,.048]),back:rim.map(([x,y])=>[x,y,-.048]),apex:[0,2.70,.18],backApex:[0,2.70,-.14]};
}
export function pointInPolygon([x,y],polygon){
 let inside=false;
 for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
   const [xi,yi]=polygon[i],[xj,yj]=polygon[j];
   if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)inside=!inside;
 }
 return inside;
}
// Basic pinhole projection matching the WebGL camera. z grows toward the camera.
export function projectPoint([x,y,z],rotation,width,height,zoom=1) {
  const cs=Math.cos(rotation),sn=Math.sin(rotation),xx=x*cs+z*sn,zz=-x*sn+z*cs;
  const d=8.8-zz;
  if(d<.2)return null;
  const focal=Math.min(width,height)*1.64*zoom;
  const scale=focal/d;
  return [width*.5+xx*scale,height*.5-(y-.28)*scale,scale,zz];
}

// Flat silhouettes stay readable while retaining subtle depth and gestures.
export function readableRotation(mode,angle) {
  if(mode==='galaxy')return Math.max(-.12,Math.min(.12,Math.atan2(Math.sin(angle),Math.cos(angle))));
  if (mode!=='heart') return angle;
  return Math.max(-.42,Math.min(.42,Math.atan2(Math.sin(angle),Math.cos(angle))));
}

// Shared bottom-up opening mask. At completion it matches the full scene exactly.
export function openingRevealAlpha(y,progress){
 if(progress==null||progress>=1)return 1;
 if(!(progress>0))return 0;
 const q=opticalClamp((-1.95+4.66*progress-y)/.18,0,1);
 return q*q*(3-2*q);
}
