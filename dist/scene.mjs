import * as THREE from './vendor/three/build/three.module.js';
import {buildParticles, shapePoint, normalizeMode, ornamentAnchors, photoAnchors, palette, projectPoint, randomSequence, readableRotation, particleStyle, ribbonPoint, galaxyPoint, treeParticleStyle, treeFrameZoom, opticalScale, opticalDiameter, flightAnchor, flightStar, appleParticleStyle, photoMounts, frameCorners, crownMesh, pointInPolygon, heartParticleStyle, heartbeatScale, openingRevealAlpha, treeSpread, TREE_TURNS} from './scene-model.mjs';

const TAU=Math.PI*2, maxParticles=24000, samples=buildParticles(maxParticles,87613), ornaments=ornamentAnchors(49);
const styles=samples.map(particleStyle),fineStyles=samples.map(treeParticleStyle),appleStyles=samples.map(appleParticleStyle),heartStyles=samples.map(heartParticleStyle);
const fit=(n,a,b)=>Math.max(a,Math.min(b,n));
const reduceMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const countFor=(quality,w)=>quality==='high'?maxParticles:quality==='low'?7000:w<680?15500:20500;
const requestedPhotos=photos=>Array.isArray(photos)?photos.filter(p=>p?.id!=null&&typeof p.url==='string').slice(0,36):[];
const isPhotoURL=url=>/^(blob:|data:image\/)/i.test(url);

function setupEvents(container,canvas,{resize,pick,rotate,zoom}){
  let pointer=null,moved=false,initialX=0;
  function down(e){if(e.button!==0&&e.pointerType==='mouse')return;pointer=e.pointerId;initialX=e.clientX;moved=false;try{canvas.setPointerCapture(pointer)}catch{}}
  function move(e){if(e.pointerId!==pointer)return;const delta=e.clientX-initialX;if(Math.abs(delta)>3){moved=true;rotate(delta*.009);initialX=e.clientX}}
  function up(e){if(e.pointerId!==pointer)return;if(!moved&&e.type==='pointerup')pick(e);pointer=null;}
  function wheel(e){if(Math.abs(e.deltaY)<1)return;e.preventDefault();zoom(-e.deltaY*.0012)}
  const entries=[['pointerdown',down],['pointermove',move],['pointerup',up],['pointercancel',up],['wheel',wheel,{passive:false}]];
  for(const [event,fn,opt] of entries)canvas.addEventListener(event,fn,opt);
  const ro=typeof ResizeObserver!=='undefined'?new ResizeObserver(resize):null;
  ro?.observe(container);window.addEventListener('resize',resize);
  return ()=>{ro?.disconnect();window.removeEventListener('resize',resize);for(const [event,fn,opt] of entries)canvas.removeEventListener(event,fn,opt)};
}
function setupCanvas(canvas){Object.assign(canvas.style,{display:'block',width:'100%',height:'100%',position:'absolute',inset:'0',touchAction:'pan-y',cursor:'grab'});canvas.setAttribute('aria-hidden','true')}
function starPath(ctx,x,y,size,angle=0,inner=.44){
  ctx.beginPath();for(let i=0;i<10;i++){const a=angle+i*Math.PI/5-Math.PI/2,r=i%2?size*inner:size;const px=x+Math.cos(a)*r,py=y+Math.sin(a)*r;if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py)}ctx.closePath()
}
// Projected points are normalized canvas coordinates. Convert them to the
// live client/viewport rectangle at lookup time, including page scrolling.
export function projectedPhotoRect(points,rect,viewportWidth,viewportHeight){
 const valid=points.filter(p=>p&&Number.isFinite(p[0])&&Number.isFinite(p[1]));
 if(!valid.length||!(rect.width>0&&rect.height>0))return null;
 const left=Math.max(0,rect.left),top=Math.max(0,rect.top),right=Math.min(viewportWidth,rect.left+rect.width),bottom=Math.min(viewportHeight,rect.top+rect.height);
 if(right<left||bottom<top)return null;
 const xs=valid.map(p=>rect.left+p[0]*rect.width),ys=valid.map(p=>rect.top+p[1]*rect.height);
 const loX=Math.min(...xs),hiX=Math.max(...xs),loY=Math.min(...ys),hiY=Math.max(...ys);
 const width=Math.max(6,Math.min(rect.width,hiX-loX)),height=Math.max(6,Math.min(rect.height,hiY-loY));
 const cx=fit((loX+hiX)/2,left,right),cy=fit((loY+hiY)/2,top,bottom);
 return {x:cx-width/2,y:cy-height/2,width,height};
}
function photoProjectionRegistry(canvas){
 const data=new Map();
 const screen=()=>{const rect=canvas.getBoundingClientRect();return [rect,globalThis.innerWidth||rect.right,globalThis.innerHeight||rect.bottom]};
 function getPhotoScreenRect(id){const entry=data.get(id);return entry?projectedPhotoRect(entry.points,...screen()):null}
 function pickNearestPhoto(clientX,clientY,maxDistance=100){
   if(!Number.isFinite(clientX)||!Number.isFinite(clientY)||!(maxDistance>=0))return null;
   const [rect,vw,vh]=screen();let best=null,bestDistance=maxDistance;
   for(const [id,entry] of data){if(!entry.visible)continue;
     const xs=entry.points.map(p=>rect.left+p[0]*rect.width),ys=entry.points.map(p=>rect.top+p[1]*rect.height);
     if(!xs.length||Math.max(...xs)<Math.max(0,rect.left)||Math.min(...xs)>Math.min(vw,rect.right)||Math.max(...ys)<Math.max(0,rect.top)||Math.min(...ys)>Math.min(vh,rect.bottom))continue;
     const r=projectedPhotoRect(entry.points,rect,vw,vh);if(!r)continue;
     const distance=Math.hypot(r.x+r.width/2-clientX,r.y+r.height/2-clientY);
     if(distance<=bestDistance){bestDistance=distance;best=id}
   }return best;
 }
 return {record:(id,points,visible)=>{data.set(id,{points:points.filter(p=>p&&Number.isFinite(p[0])&&Number.isFinite(p[1])),visible})},clear:()=>data.clear(),getPhotoScreenRect,pickNearestPhoto};
}
function openingPoint(value){return Array.isArray(value)?value.slice(0,3):value&&[value.x,value.y,value.z]}
function openingProjection(point,rect,width,height,scale){
 if(!point||!(width>0&&height>0)||!Number.isFinite(point[0])||!Number.isFinite(point[1]))return null;
 return {x:rect.left+point[0]*rect.width/width,y:rect.top+point[1]*rect.height/height,scale:Math.max(0,scale||0)};
}
function photoDimensions(mount,iw,ih){
 const aspect=Math.max(.2,Math.min(5,(iw||1)/(ih||1)));
 const innerW=Math.min(mount.width-.034,(mount.height-.034)*aspect);
 const innerH=Math.min(mount.height-.034,(mount.width-.034)/aspect);
 return {w:innerW+.034,h:innerH+.034,innerW,innerH};
}
function colorsOf(c){return [c.foliage,c.tip,c.gold,c.white,c.sage,c.ruby,c.amber]}
const atmosphereRandom=randomSequence(5511), fireworkRays=Array.from({length:112},(_,i)=>({a:i/112*TAU+(atmosphereRandom()-.5)*.045,r:.68+atmosphereRandom()*.34,fade:.6+atmosphereRandom()*.4,glitter:atmosphereRandom()}));
function drawAtmosphere(ctx,w,h,t,reduced=false){
  const scale=Math.min(w,h);
  ctx.save();ctx.globalCompositeOperation='screen';ctx.lineCap='round';
  // Large, layered chrysanthemum-like fireworks behind the real tree. Their
  // staggered centers sit on the lateral sky, keeping the center uncluttered.
  const bursts=[{x:.78,y:.225,r:.215,offset:2.4,color:'#ffc077',hot:'#fff1ca'},{x:.22,y:.275,r:.185,offset:5.8,color:'#ee869f',hot:'#ffd0dd'},{x:.82,y:.42,r:.122,offset:9.1,color:'#88cbd4',hot:'#dcfaff'}];
  for(const b of bursts){
    const life=reduced?.53:((t+b.offset)%12)/3.45;if(life>1)continue;
    const radius=b.r*scale*(.09+.91*(1-Math.exp(-3.6*life))),alpha=Math.min(1,life*9+.35)*(1-life)**.75;
    const xx=w*b.x,yy=h*b.y,gravity=life**2*scale*.043;
    // A warm explosive flash preceding the visible spokes.
    if(life<.27){
      const flash=ctx.createRadialGradient(xx,yy,0,xx,yy,Math.max(1,scale*(.055+.10*life)));
      flash.addColorStop(0,b.hot+'df');flash.addColorStop(.18,b.color+'86');flash.addColorStop(.48,b.color+'24');flash.addColorStop(1,b.color+'00');
      ctx.fillStyle=flash;ctx.globalAlpha=(1-life/.27)**1.45;ctx.fillRect(xx-scale*.18,yy-scale*.18,scale*.36,scale*.36);
    }
    const paths=(inner=false)=>{
      ctx.beginPath();
      for(let i=0;i<fireworkRays.length;i++){
        const ray=fireworkRays[i];if(inner&&i%2)continue;
        const a=ray.a+(inner?.045:0),rr=radius*ray.r*(inner?.66:1);
        const ca=Math.cos(a),sa=Math.sin(a),tail=(inner?.55:.56)+life*.21;
        ctx.moveTo(xx+ca*rr*tail,yy+sa*rr*tail+gravity*.40);
        ctx.quadraticCurveTo(xx+ca*rr*.91,yy+sa*rr*.91+gravity*.70,xx+ca*rr,yy+sa*rr+gravity*ray.fade);
      }
    };
    paths();ctx.globalAlpha=alpha*.31;ctx.strokeStyle=b.color;ctx.lineWidth=3.3;ctx.shadowColor=b.color;ctx.shadowBlur=7;ctx.stroke();
    ctx.shadowBlur=0;
    paths();ctx.globalAlpha=alpha*.87;ctx.strokeStyle=b.color;ctx.lineWidth=1.25;ctx.stroke();
    paths(true);ctx.globalAlpha=alpha*.73;ctx.strokeStyle=b.hot;ctx.lineWidth=.85;ctx.stroke();
    // Hundreds of fine hot tips and smaller pieces of falling glitter.
    ctx.globalAlpha=alpha*.95;ctx.fillStyle=b.hot;ctx.beginPath();
    for(const ray of fireworkRays){const a=ray.a,rr=radius*ray.r,X=xx+Math.cos(a)*rr,Y=yy+Math.sin(a)*rr+gravity*ray.fade,r=.72+1.05*ray.glitter;ctx.moveTo(X+r,Y);ctx.arc(X,Y,r,0,TAU)}
    ctx.fill();ctx.globalAlpha=alpha*.58;ctx.fillStyle=b.color;ctx.beginPath();
    for(const ray of fireworkRays){if(ray.glitter<.42)continue;const a=ray.a,rr=radius*ray.r*(.82+.10*ray.glitter),X=xx+Math.cos(a)*rr,Y=yy+Math.sin(a)*rr+gravity*1.1;ctx.moveTo(X+.65,Y);ctx.arc(X,Y,.65,0,TAU)}
    ctx.fill();
  }
  // One fine shooting star, with elongated warm-gold taper.
  const trail=reduced?.55:((t+4)%9)/2.2;
  if(trail<1){const xx=w*(.13+trail*.61),yy=h*(.12+trail*.14),len=scale*.11;
    const g=ctx.createLinearGradient(xx-len,yy-len*.16,xx,yy);g.addColorStop(0,'#ffd28700');g.addColorStop(.8,'#ffd28766');g.addColorStop(1,'#fff7dc');
    ctx.globalAlpha=Math.sin(trail*Math.PI)*.92;ctx.strokeStyle=g;ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(xx-len,yy-len*.16);ctx.lineTo(xx,yy);ctx.stroke();
  }
  // A pair of understated, floating gold arc trails on the horizon.
  if(w/h>1.1){for(let j=0;j<2;j++){const life=reduced?.46:((t*.10+j*.5)%1),cx=w*(.19+j*.62),cy=h*.80;ctx.globalAlpha=.25*Math.sin(life*Math.PI);ctx.strokeStyle='#e8a253';ctx.lineWidth=.7;
     ctx.beginPath();for(let k=0;k<=40;k++){const a=life*TAU+k*.018;const x=cx+Math.cos(a)*scale*.14,y=cy+Math.sin(a)*scale*.022;k?ctx.lineTo(x,y):ctx.moveTo(x,y)}ctx.stroke();}}
  ctx.restore();
}
function getModes(n){return Object.fromEntries(['tree','galaxy','heart','ring'].map(mode=>[mode,samples.slice(0,n).map(p=>shapePoint(mode,p))]))}

function buildReflectionEnvironment(renderer){
  let texture=null,pmrem=null;
  try{
    const width=256,height=128,pixels=new Float32Array(width*height*4);
    // Three broad cinematic softboxes plus narrow warm specular strips.
    const lights=[{u:.16,v:.35,sx:.044,sy:.17,p:6.4,c:[1,.79,.48]},{u:.72,v:.42,sx:.10,sy:.13,p:2.7,c:[.58,.8,1]},{u:.48,v:.22,sx:.22,sy:.036,p:3.3,c:[1,.91,.74]},{u:.91,v:.57,sx:.017,sy:.11,p:4.7,c:[1,.38,.16]}];
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){const u=x/width,v=y/height,horizon=Math.exp(-(((v-.50)*3.7)**2))*.09;let r=.025+horizon,g=.034+horizon*.82,b=.06+horizon*.9;
      for(const l of lights){let dx=Math.abs(u-l.u);dx=Math.min(dx,1-dx);const f=Math.exp(-((dx/l.sx)**2+((v-l.v)/l.sy)**2)*.5)*l.p;r+=f*l.c[0];g+=f*l.c[1];b+=f*l.c[2]}
      const i=(y*width+x)*4;pixels.set([r,g,b,1],i)}
    texture=new THREE.DataTexture(pixels,width,height,THREE.RGBAFormat,THREE.FloatType);
    texture.mapping=THREE.EquirectangularReflectionMapping;texture.colorSpace=THREE.LinearSRGBColorSpace;texture.minFilter=THREE.LinearFilter;texture.magFilter=THREE.LinearFilter;texture.needsUpdate=true;
    pmrem=new THREE.PMREMGenerator(renderer);pmrem.compileEquirectangularShader();return pmrem.fromEquirectangular(texture);
  }catch(error){console.warn('Reflection environment unavailable',error?.message);return null}
  finally{texture?.dispose();pmrem?.dispose()}
}
function createWebGL(container,{onPhotoPick}){
  const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'});
  renderer.setClearColor(0x000000,0);renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.28;
  const canvas=renderer.domElement;setupCanvas(canvas);const atmosphere=document.createElement('canvas');setupCanvas(atmosphere);atmosphere.style.pointerEvents='none';container.append(atmosphere,canvas);const atmosphereCtx=atmosphere.getContext('2d');
  const world=new THREE.Scene(), scene=new THREE.Group();world.add(scene);const reflection=buildReflectionEnvironment(renderer);if(reflection){world.environment=reflection.texture;world.environmentIntensity=1.12}
  const camera=new THREE.PerspectiveCamera(35,1,.1,80);
  let mode='tree',theme='gold',quality='auto',intensity=.9,rotation=0,targetRotation=0,zoomValue=1,targetZoom=1,w=1,h=1,stopped=false,raf=0,previous=0;
  let cols=palette(theme), photoRecords=[],frameObjects=[],token=0;let openingReveal=null,openingCrown=1,openingCrownPoint=[0,2.70,0];
  const data=getModes(maxParticles), positions=new Float32Array(maxParticles*3), colors=new Float32Array(maxParticles*3), sizes=new Float32Array(maxParticles), phase=new Float32Array(maxParticles);
  const geometry=new THREE.BufferGeometry(), tempColor=new THREE.Color(), sparkleFlags=new Float32Array(maxParticles), opacityFlags=new Float32Array(maxParticles),glowFlags=new Float32Array(maxParticles),flightAttrs=new Float32Array(maxParticles*4);
  for(let i=0;i<maxParticles;i++){positions.set(data.tree[i],i*3);phase[i]=samples[i].j*TAU}
  function updateColors(){
    const active=mode==='tree'?fineStyles:mode==='ring'?appleStyles:mode==='heart'?heartStyles:styles,paletteList=colorsOf(cols);
    for(let i=0;i<maxParticles;i++){const ps=active[i];tempColor.set(paletteList[ps.colorIndex]).convertLinearToSRGB(); colors.set([tempColor.r,tempColor.g,tempColor.b],i*3);sizes[i]=ps.core*3.0*(mode==='tree'?.77:mode==='ring'?.86:mode==='heart'?.92:1);sparkleFlags[i]=ps.sparkle?1:0;opacityFlags[i]=ps.opacity*(mode==='tree'?.80:mode==='ring'?.90:1);glowFlags[i]=ps.glow}
    for(const a of ['color','aSize','aSparkle','aOpacity','aGlow'])if(geometry.attributes[a])geometry.attributes[a].needsUpdate=true;
  }
  updateColors();
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));geometry.setAttribute('aSize',new THREE.BufferAttribute(sizes,1));geometry.setAttribute('aPhase',new THREE.BufferAttribute(phase,1));geometry.setAttribute('aSparkle',new THREE.BufferAttribute(sparkleFlags,1));geometry.setAttribute('aOpacity',new THREE.BufferAttribute(opacityFlags,1));geometry.setAttribute('aGlow',new THREE.BufferAttribute(glowFlags,1));geometry.setAttribute('aFlight',new THREE.BufferAttribute(flightAttrs,4));
  const gl=renderer.getContext(),pointLimit=Math.min(128,gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)?.[1]||64);
  const sparkUniforms={uTime:{value:0},uDpr:{value:1},uScale:{value:1},uIntensity:{value:.9},uApple:{value:0},uScatter:{value:0},uPointLimit:{value:pointLimit},uReveal:{value:-1}};
  const sparkleShader=new THREE.ShaderMaterial({
    uniforms:sparkUniforms,transparent:true,depthWrite:false,depthTest:true,blending:THREE.AdditiveBlending,vertexColors:true,toneMapped:false,
    vertexShader:`attribute float aSize;attribute float aPhase;attribute float aSparkle;attribute float aOpacity;attribute float aGlow;attribute vec4 aFlight;
uniform float uTime;uniform float uDpr;uniform float uScale;uniform float uIntensity;uniform float uScatter;uniform float uPointLimit;uniform float uReveal;
varying vec3 vColor;varying float vPower;varying float vSparkle;varying float vGlow;
void main(){
 vColor=color;vSparkle=aSparkle;vGlow=aGlow;float phase=fract(aFlight.z+uTime*aFlight.w);
 float flightDistance=21.5-18.4*phase,fade=smoothstep(0.,.07,phase)*(1.-smoothstep(.925,1.,phase));
 vec3 fly=vec3(aFlight.xy,8.8-flightDistance);
 vec3 moving=mix(position,fly,uScatter);
 vec4 p=modelViewMatrix*vec4(moving,1.);
 float dist=max(1.,-p.z),depth=clamp(8.8/dist,.68,1.68);
 float depthLight=mix(.67,1.28,(1.-smoothstep(3.1,21.,flightDistance)));
 // Actual CSS-pixel diameter is independent of viewport perspective. DPR
 // converts it once; the identical Canvas formula only uses CSS pixels.
 gl_PointSize=clamp(aSize*uDpr*uScale*depth*mix(1.,1.17,uScatter)*sqrt(uIntensity),1.0,uPointLimit);
 float buildAlpha=uReveal<0.||uReveal>=1.?1.:uReveal<=0.?0.:smoothstep(0.,.18,-1.95+4.66*uReveal-position.y);
 vPower=buildAlpha*aOpacity*(.91+.16*sin(uTime*2.0+aPhase)+aSparkle*.15*sin(uTime*3.0+aPhase*1.7))*mix(1.,fade*depthLight,uScatter)*uIntensity;
 gl_Position=projectionMatrix*p;
}`,
    fragmentShader:`uniform float uApple;varying vec3 vColor;varying float vPower;varying float vSparkle;varying float vGlow;void main(){
 vec2 q=gl_PointCoord-.5;float r=length(q)*2.;
 float c=1.-smoothstep(.105,.30,r),mid=exp(-r*r*13.0),halo=exp(-r*r*3.25)*(1.-smoothstep(.65,1.,r));
 float rayA=exp(-abs(q.x)*63.)*(1.-smoothstep(.05,.48,abs(q.y)));
 float rayB=exp(-abs(q.y)*63.)*(1.-smoothstep(.05,.48,abs(q.x)));
 float ray=vSparkle*max(rayA,rayB);
 float alpha=(c*.96+mid*.37+halo*.26*vGlow+ray*.89)*vPower;
 // Lift saturated reds/greens to luminous spectral cores without bleaching them gold.
 float peak=max(max(vColor.r,vColor.g),vColor.b);
 vec3 hue=min(vec3(1.),vColor/max(.35,peak));
 vec3 chromatic=mix(vColor,hue,.67*c+.22*mid);
 chromatic=mix(chromatic,vec3(1.,.96,.86),.14*c+.07*mid);
 vec3 originalApple=mix(vColor,vec3(1.,.96,.86),.64*c+.22*mid);
 vec3 hot=mix(chromatic,originalApple,uApple);
 gl_FragColor=vec4(min(vec3(1.),hot*1.16),clamp(alpha,0.,1.));
}`

  });
  const sparks=new THREE.Points(geometry,sparkleShader);sparks.frustumCulled=false;scene.add(sparks);
  // Shadowed organic conifer interior; dim shells keep gold lights readable.
  const foliage=new THREE.Group(),foliageMaterial=new THREE.MeshBasicMaterial({color:0x18352b,transparent:true,opacity:.36,depthWrite:false,side:THREE.DoubleSide});
  for(let i=0;i<8;i++){const h0=i/8,height=.89,radius=1.46*Math.pow(1-h0,.92)*treeSpread(h0),g=new THREE.ConeGeometry(radius,height,48,2,true);
    const pos=g.attributes.position;
    for(let j=0;j<pos.count;j++){const x=pos.getX(j),z=pos.getZ(j),a=Math.atan2(z,x),b=.93+.07*Math.sin(a*13+i);pos.setX(j,x*b);pos.setZ(j,z*b)}
    const mesh=new THREE.Mesh(g,foliageMaterial);mesh.position.y=-1.95+h0*4.48+height*.47;mesh.renderOrder=-3;foliage.add(mesh)}
  scene.add(foliage);
  const ambient=new THREE.HemisphereLight(0xfff5e0,0x1d3836,2.8);world.add(ambient);
  const main=new THREE.DirectionalLight(0xffeed8,4.1);main.position.set(2,4,5);world.add(main);
  const rim=new THREE.DirectionalLight(0xffd09c,2.2);rim.position.set(-4,3,-3);world.add(rim);

  const sphereGeometry=new THREE.SphereGeometry(1,36,24),capGeometry=new THREE.CylinderGeometry(.24,.37,.28,28),loopGeometry=new THREE.TorusGeometry(1,.026,8,40);
  const capPos=capGeometry.attributes.position;for(let i=0;i<capPos.count;i++){const x=capPos.getX(i),z=capPos.getZ(i),a=Math.atan2(z,x),g=1+.075*Math.cos(a*14);capPos.setX(i,x*g);capPos.setZ(i,z*g)}capGeometry.computeVertexNormals();
  const ribbedGeometry=sphereGeometry.clone(),ribbedPos=ribbedGeometry.attributes.position;
  for(let i=0;i<ribbedPos.count;i++){const x=ribbedPos.getX(i),y=ribbedPos.getY(i),z=ribbedPos.getZ(i),a=Math.atan2(z,x),f=1+.065*Math.cos(a*12)*(1-y*y);ribbedPos.setX(i,x*f);ribbedPos.setZ(i,z*f)}ribbedGeometry.computeVertexNormals();
  const hangerRing=new THREE.TorusGeometry(.19,.043,8,28);
  const hookGeometry=new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0,1.15,0),new THREE.Vector3(.09,1.40,0),new THREE.Vector3(.04,1.67,.06),new THREE.Vector3(-.14,1.81,.11),new THREE.Vector3(-.27,1.62,.14)]),18,.028,6,false);
  const finialGeometry=new THREE.LatheGeometry([new THREE.Vector2(0,-1.57),new THREE.Vector2(.13,-1.30),new THREE.Vector2(.48,-.81),new THREE.Vector2(.67,-.28),new THREE.Vector2(.52,.15),new THREE.Vector2(.22,.47),new THREE.Vector2(.42,.67),new THREE.Vector2(.24,.88),new THREE.Vector2(.16,1.1)],32);
  const dropProfile=[new THREE.Vector2(0,-1.35),new THREE.Vector2(.28,-1.23),new THREE.Vector2(.64,-.9),new THREE.Vector2(.78,-.43),new THREE.Vector2(.73,.05),new THREE.Vector2(.53,.43),new THREE.Vector2(.28,.81),new THREE.Vector2(.17,1.12)];
  const dropGeometry=new THREE.LatheGeometry(dropProfile,32);
  const goldMaterial=new THREE.MeshPhysicalMaterial({color:cols.gold,roughness:.18,metalness:.97,clearcoat:.32,envMapIntensity:1.28});
  const redMaterial=new THREE.MeshPhysicalMaterial({color:cols.tip,roughness:.20,metalness:.46,clearcoat:.98,clearcoatRoughness:.09,envMapIntensity:1.43});
  const lightMaterial=new THREE.MeshPhysicalMaterial({color:cols.gold,roughness:.26,metalness:.75,clearcoat:.45,envMapIntensity:1.16});
  const greenMaterial=new THREE.MeshPhysicalMaterial({color:cols.foliage,roughness:.22,metalness:.44,clearcoat:.95,clearcoatRoughness:.12,envMapIntensity:1.35});
  function mesh(geometry,material,parent,x,y,z,sx,sy=sx,sz=sx){const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);m.scale.set(sx,sy,sz);parent.add(m);return m}
  const decorations=ornaments.map((o,i)=>{
    const g=new THREE.Group();g.position.set(...o.pos);g.scale.setScalar(o.size);g.rotation.set(.14*(o.j-.5),o.v*TAU+.35,.12*(o.k-.5));
    const material=i%6===0?greenMaterial:i%3===0?goldMaterial:redMaterial;
    if(o.kind==='drop'||o.kind==='finial'){
      mesh(o.kind==='finial'?finialGeometry:dropGeometry,material,g,0,0,0,1);
      mesh(capGeometry,goldMaterial,g,0,1.12,0,.80);
    }else{
      mesh(o.kind==='ribbed'?ribbedGeometry:sphereGeometry,material,g,0,0,0,1);
      mesh(capGeometry,goldMaterial,g,0,1.04,0,.79);
      if(o.kind==='filigree'){
        for(let j=-1;j<=1;j++){const r=Math.sqrt(1-(j*.30)**2)*1.01;const ring=mesh(loopGeometry,goldMaterial,g,0,j*.30,0,r,r,r);ring.rotation.x=Math.PI/2}
        for(const a of [0,Math.PI/3,2*Math.PI/3]){const ring=mesh(loopGeometry,goldMaterial,g,0,0,0,1.012);ring.rotation.y=a}
      }
    }
    mesh(hangerRing,goldMaterial,g,0,1.31,0,.86);const hook=mesh(hookGeometry,goldMaterial,g,0,0,0,1);hook.rotation.y=.24*(i%5);
    const base=g.position.clone();const targets=Object.fromEntries(['galaxy','heart','ring'].map(m=>[m,new THREE.Vector3(...shapePoint(m,o))]));scene.add(g);return {o,g,base,targets}
  });
  // A sculpted five-point star and a soft emissive halo above the tree.
  const starShape=new THREE.Shape();
  for(let i=0;i<10;i++){let a=Math.PI/2+i*Math.PI/5,r=i%2?.155:.35;const x=r*Math.cos(a),y=r*Math.sin(a);i===0?starShape.moveTo(x,y):starShape.lineTo(x,y)}
  starShape.closePath();
  const starGeom=new THREE.ExtrudeGeometry(starShape,{depth:.09,bevelEnabled:true,bevelThickness:.022,bevelSize:.025,bevelSegments:2,steps:1});
  const starMat=new THREE.MeshPhysicalMaterial({color:cols.gold,metalness:.88,roughness:.20,clearcoat:.6,envMapIntensity:1.5,emissive:cols.gold,emissiveIntensity:.60});
  starMat.transparent=true;starMat.opacity=.43;starMat.emissiveIntensity=.42;starMat.depthWrite=false;
  const crown=new THREE.Group(),starCore=new THREE.Mesh(starGeom,starMat);crown.add(starCore);
  const starLines=[],rimPts=[];
  for(let i=0;i<10;i++){const a=Math.PI/2+i*Math.PI/5,r=i%2?.155:.35;rimPts.push(new THREE.Vector3(Math.cos(a)*r,Math.sin(a)*r,0))}
  const apex=new THREE.Vector3(0,0,.17),backApex=new THREE.Vector3(0,0,-.07);
  const addLine=(a,b)=>starLines.push(...a.toArray(),...b.toArray());
  for(let i=0;i<10;i++){const a=rimPts[i],b=rimPts[(i+1)%10];addLine(a,b);addLine(a,apex);addLine(a,backApex)}
  const starLineMat=new THREE.LineBasicMaterial({color:cols.gold,transparent:true,opacity:.96});const starLineGeo=new THREE.BufferGeometry();starLineGeo.setAttribute('position',new THREE.Float32BufferAttribute(starLines,3));crown.add(new THREE.LineSegments(starLineGeo,starLineMat));
  const facets=[];for(let i=0;i<10;i++){facets.push(...rimPts[i].toArray(),...rimPts[(i+1)%10].toArray(),...apex.toArray(),...rimPts[(i+1)%10].toArray(),...rimPts[i].toArray(),...backApex.toArray())}
  const facetGeo=new THREE.BufferGeometry();facetGeo.setAttribute('position',new THREE.Float32BufferAttribute(facets,3));facetGeo.computeVertexNormals();crown.add(new THREE.Mesh(facetGeo,goldMaterial));
  crown.position.set(0,2.70,0);scene.add(crown);
  const haloCanvas=document.createElement('canvas');haloCanvas.width=128;haloCanvas.height=128;const hc=haloCanvas.getContext('2d');const hg=hc.createRadialGradient(64,64,0,64,64,64);hg.addColorStop(0,'rgba(255,255,255,.9)');hg.addColorStop(.18,'rgba(255,255,255,.70)');hg.addColorStop(.5,'rgba(255,255,255,.19)');hg.addColorStop(1,'rgba(255,255,255,0)');hc.fillStyle=hg;hc.fillRect(0,0,128,128);
  const haloTex=new THREE.CanvasTexture(haloCanvas);const haloMat=new THREE.SpriteMaterial({map:haloTex,color:cols.white,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,opacity:.55});const halo=new THREE.Sprite(haloMat);halo.position.set(0,2.70,.02);halo.scale.set(1.5,1.5,1);scene.add(halo);
  // Continuous, softly glowing red-gold spiral; solid thin core preserves detail.
  const ribbonCurve=new THREE.CatmullRomCurve3(Array.from({length:420},(_,i)=>new THREE.Vector3(...ribbonPoint(.025+i/419*.93))));
  const ribbonCoreMat=new THREE.MeshBasicMaterial({color:cols.gold,transparent:true,opacity:.96});
  const ribbonMidMat=new THREE.MeshBasicMaterial({color:cols.ruby,transparent:true,opacity:.82,depthWrite:false});
  const ribbonAuraMat=new THREE.MeshBasicMaterial({color:cols.ruby,transparent:true,opacity:.16,blending:THREE.AdditiveBlending,depthWrite:false});
  const garland=new THREE.Group();
  garland.add(new THREE.Mesh(new THREE.TubeGeometry(ribbonCurve,1000,.029,8,false),ribbonAuraMat));
  garland.add(new THREE.Mesh(new THREE.TubeGeometry(ribbonCurve,1000,.016,8,false),ribbonMidMat));
  garland.add(new THREE.Mesh(new THREE.TubeGeometry(ribbonCurve,1000,.008,8,false),ribbonCoreMat));
  scene.add(garland);
  function applyOpeningMask(material){
    material.onBeforeCompile=shader=>{
      shader.uniforms.uOpeningReveal=sparkUniforms.uReveal;
      shader.vertexShader='varying float vOpeningHeight;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vOpeningHeight=(modelMatrix*vec4(position,1.)).y;');
      shader.fragmentShader='uniform float uOpeningReveal; varying float vOpeningHeight;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n if(uOpeningReveal>=0.&&uOpeningReveal<1.){float a=uOpeningReveal<=0.?0.:smoothstep(0.,.18,-1.95+4.66*uOpeningReveal-vOpeningHeight);if(a<.001)discard;diffuseColor.a*=a;}');
    };
    material.customProgramCacheKey=()=> 'opening-mask-v1';
  }
  for(const mat of [foliageMaterial,ribbonCoreMat,ribbonMidMat,ribbonAuraMat])applyOpeningMask(mat);
  function updateGarlandColors(){ribbonCoreMat.color.set(cols.gold);ribbonMidMat.color.set(cols.ruby);ribbonAuraMat.color.set(cols.ruby)}
  // Quiet distant snow and a gold ring below the tree.
  const snowGeo=new THREE.BufferGeometry(),snowRand=randomSequence(524),snowPositions=new Float32Array(690*3);
  for(let i=0;i<690;i++)snowPositions.set([(snowRand()-.5)*13,(snowRand()-.5)*9,(snowRand()-.5)*7-3],i*3);
  snowGeo.setAttribute('position',new THREE.BufferAttribute(snowPositions,3));const snowMat=new THREE.PointsMaterial({color:cols.snow,size:.096,map:haloTex,opacity:.88,transparent:true,depthWrite:false});const snow=new THREE.Points(snowGeo,snowMat);world.add(snow);
  const baseRingGeometry=new THREE.TorusGeometry(1.72*treeSpread(0),.006,6,128),baseRingMaterial=new THREE.MeshBasicMaterial({color:cols.gold,transparent:true,opacity:.32});const baseRing=new THREE.Mesh(baseRingGeometry,baseRingMaterial);baseRing.position.y=-1.98;baseRing.rotation.x=Math.PI/2;scene.add(baseRing);
  const raycaster=new THREE.Raycaster(),ndc=new THREE.Vector2(),textureLoader=new THREE.TextureLoader(),photoProjection=photoProjectionRegistry(canvas);
  const photoGeom=new THREE.PlaneGeometry(1,1),photoBackGeom=new THREE.BoxGeometry(1,1,1),photoRopeGeo=new THREE.CylinderGeometry(.0055,.0055,1,8),photoLoopGeo=new THREE.TorusGeometry(.019,.004,8,20);
  const photoIvoryMat=new THREE.MeshPhysicalMaterial({color:0xffedd2,metalness:.35,roughness:.32,clearcoat:.35});
  const photoVelvetMat=new THREE.MeshStandardMaterial({color:0x38211c,metalness:.12,roughness:.72});
  const up=new THREE.Vector3(0,1,0);
  function clearPhotos(){for(const f of frameObjects){scene.remove(f.group);f.tex?.dispose();f.front.material.dispose()}frameObjects=[];photoProjection.clear()}
  function setFrameSize(f,m,iw,ih){
    const d=photoDimensions(m,iw,ih);f.dim=d;
    f.caseBox.scale.set(d.w,d.h,m.depth);
    f.ivory.scale.set(d.w-.014,d.h-.014,.006);f.ivory.position.z=m.depth/2+.003;
    f.front.scale.set(d.innerW,d.innerH,1);f.front.position.z=m.depth/2+.008;
    f.backInset.scale.set(d.w-.018,d.h-.018,.005);f.backInset.position.z=-m.depth/2-.003;
    f.loop.position.y=d.h/2+.014;
  }
  function setPhotos(photos){
    token++;const generation=token;clearPhotos();photoRecords=requestedPhotos(photos);const mounts=photoMounts(photoRecords.length,mode);
    for(let i=0;i<photoRecords.length;i++){
      const p=photoRecords[i],m=mounts[i],group=new THREE.Group(),frame=new THREE.Group();group.userData.photoId=p.id;group.add(frame);
      const caseBox=new THREE.Mesh(photoBackGeom,goldMaterial),ivory=new THREE.Mesh(photoBackGeom,photoIvoryMat),backInset=new THREE.Mesh(photoBackGeom,photoVelvetMat);
      const front=new THREE.Mesh(photoGeom,new THREE.MeshBasicMaterial({color:0x483327,side:THREE.FrontSide})),loop=new THREE.Mesh(photoLoopGeo,goldMaterial),rope=new THREE.Mesh(photoRopeGeo,goldMaterial);
      frame.add(caseBox,ivory,front,backInset,loop);group.add(rope);scene.add(group);
      group.position.set(...m.center);frame.rotation.y=m.yaw;const f={group,frame,caseBox,ivory,front,backInset,loop,rope,tex:null,p,iw:1,ih:1};frameObjects.push(f);setFrameSize(f,m,1,1);
      if(!isPhotoURL(p.url))continue;
      textureLoader.load(p.url,tex=>{
        if(stopped||generation!==token){tex.dispose();return}
        tex.colorSpace=THREE.SRGBColorSpace;tex.minFilter=THREE.LinearFilter;front.material.color.set(0xffffff);front.material.map=tex;front.material.needsUpdate=true;
        f.iw=tex.image?.naturalWidth||tex.image?.width||1;f.ih=tex.image?.naturalHeight||tex.image?.height||1;setFrameSize(f,m,f.iw,f.ih);f.tex=tex;
      },undefined,()=>{});
    }
    recordPhotoPositions();
  }
  function recordPhotoPositions(){
    if(!frameObjects.length)return;
    camera.updateMatrixWorld(true);scene.updateMatrixWorld(true);
    for(const f of frameObjects){
      const points=[];
      for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,.5]){
        const v=new THREE.Vector3(x,y,z).applyMatrix4(f.caseBox.matrixWorld).project(camera);
        points.push([v.x*.5+.5,.5-v.y*.5]);
      }
      photoProjection.record(f.p.id,points,f.group.visible);
    }
  }
  function setOpeningReveal(progress,crownVisibility=0,crownPoint=null){
    if(progress==null){openingReveal=null;openingCrown=1;openingCrownPoint=[0,2.70,0];sparkUniforms.uReveal.value=-1;return}
    if(openingReveal==null){rotation=targetRotation=0;zoomValue=treeFrameZoom(w,h)*targetZoom;scene.rotation.y=0;scene.scale.setScalar(1);camera.position.set(0,.28,8.8/zoomValue);camera.lookAt(0,.28,0)}
    openingReveal=fit(Number(progress)||0,0,1);openingCrown=fit(Number(crownVisibility)||0,0,1);
    const p=openingPoint(crownPoint);openingCrownPoint=p&&p.length===3&&p.every(Number.isFinite)?p:[0,2.70,0];sparkUniforms.uReveal.value=openingReveal;
  }
  function getOpeningProjection(point){
    const p=openingPoint(point);if(!p||p.length!==3||!p.every(Number.isFinite))return null;
    camera.updateMatrixWorld(true);scene.updateMatrixWorld(true);
    const project=v=>{const q=new THREE.Vector3(...v).applyMatrix4(scene.matrixWorld).project(camera);return [(q.x*.5+.5)*w,(.5-q.y*.5)*h]};
    const q=project(p),up=project([p[0],p[1]+1,p[2]]),r=canvas.getBoundingClientRect();
    return openingProjection(q,r,w,h,Math.hypot(q[0]-up[0],q[1]-up[1])*r.height/h);
  }
  function setMode(next){mode=normalizeMode(next);updateColors();if(mode==='heart'||mode==='ring'||mode==='galaxy'){rotation=Math.atan2(Math.sin(rotation),Math.cos(rotation));targetRotation=0}}
  function setTheme(next){theme=next;cols=palette(next);updateColors();goldMaterial.color.set(cols.gold);redMaterial.color.set(cols.tip);greenMaterial.color.set(cols.foliage);lightMaterial.color.set(cols.gold);starMat.color.set(cols.gold);starMat.emissive.set(cols.gold);starLineMat.color.set(cols.gold);haloMat.color.set(cols.gold);updateGarlandColors();snowMat.color.set(cols.snow);baseRingMaterial.color.set(cols.white);photoIvoryMat.color.set(cols.white)}
  function resize(){
    w=Math.max(1,container.clientWidth);h=Math.max(1,container.clientHeight);
    data.galaxy=samples.map(p=>galaxyPoint(p,w,h));for(let i=0;i<maxParticles;i++)flightAttrs.set(flightAnchor(samples[i],w,h),i*4);geometry.attributes.aFlight.needsUpdate=true;for(const {o,targets} of decorations)targets.galaxy.set(...galaxyPoint(o,w,h));
    const dpr=Math.min(window.devicePixelRatio||1,quality==='low'?1.2:quality==='high'?2:1.6);
    renderer.setPixelRatio(dpr);renderer.setSize(w,h,false);atmosphere.width=Math.round(w*dpr);atmosphere.height=Math.round(h*dpr);atmosphereCtx.setTransform(dpr,0,0,dpr,0,0);camera.position.set(0,.28,8.8/zoomValue);camera.lookAt(0,.28,0);camera.aspect=w/h;camera.fov=2*Math.atan(h/(2*Math.min(w,h)*1.64))*180/Math.PI;camera.updateProjectionMatrix();sparkUniforms.uDpr.value=dpr;sparkUniforms.uScale.value=opticalScale(w,h);geometry.setDrawRange(0,countFor(quality,w));
  }
  function pick(e){
    const r=canvas.getBoundingClientRect();ndc.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);
    raycaster.setFromCamera(ndc,camera); const hits=raycaster.intersectObjects(frameObjects.filter(f=>f.group.visible).map(f=>f.frame),true);if(hits[0]){let node=hits[0].object;while(node&&node.userData.photoId==null)node=node.parent;if(node)onPhotoPick?.(node.userData.photoId)}
  }
  const detach=setupEvents(container,canvas,{resize,pick,rotate:delta=>targetRotation+=delta,zoom:delta=>targetZoom=fit(targetZoom+delta,.73,1.35)});
  resize();
  function animate(ms){
    if(stopped)return;raf=requestAnimationFrame(animate);
    const dt=previous?Math.min(.05,(ms-previous)/1000):.017;previous=ms;const t=ms*.001,smooth=1-Math.exp(-dt*5),target=data[mode],isReduced=reduceMotion();
    if(document.body?.dataset.opening==='true')return;
    if(openingReveal==null&&!isReduced&&(mode==='tree'||mode==='ring'))targetRotation+=dt*(mode==='tree'?.13:.19);else if(openingReveal==null&&mode==='galaxy')targetRotation*=1-dt*.26;
    targetRotation=readableRotation(mode,targetRotation);
    rotation+=(targetRotation-rotation)*smooth;zoomValue+=((mode==='galaxy'?1:mode==='tree'?treeFrameZoom(w,h)*targetZoom:targetZoom)-zoomValue)*smooth;
    if(openingReveal!=null){rotation=targetRotation=0;zoomValue=treeFrameZoom(w,h)*targetZoom}
    scene.rotation.y=rotation;scene.scale.setScalar(mode==='heart'?heartbeatScale(t,isReduced):1);camera.position.set(0,.28,8.8/zoomValue);camera.lookAt(0,.28,0);
    const count=countFor(quality,w);
    for(let i=0;i<count;i++)for(let axis=0;axis<3;axis++)positions[3*i+axis]+=(target[i][axis]-positions[3*i+axis])*smooth;
    // Reset unused points to their destination without rendering them.
    geometry.attributes.position.needsUpdate=true;sparkUniforms.uTime.value=isReduced?0:t;sparkUniforms.uIntensity.value=intensity;sparkUniforms.uApple.value=mode==='ring'?1:0;sparkUniforms.uReveal.value=openingReveal==null?-1:openingReveal;sparkUniforms.uScatter.value+=(mode==='galaxy'?1-sparkUniforms.uScatter.value:-sparkUniforms.uScatter.value)*smooth;
    const tree=mode==='tree',treeScale=tree?1:0;
    for(const {g,o,base,targets} of decorations){const targetP=tree?base:targets[mode];g.position.lerp(targetP,smooth);const a=openingRevealAlpha(o.pos[1],openingReveal),s=o.size*(tree?1:.34)*a;g.visible=a>.002;if(openingReveal!=null)g.scale.setScalar(s);else g.scale.lerp(new THREE.Vector3(s,s,s),smooth)}
    const crownAlpha=openingReveal==null?treeScale:openingCrown,crownP=openingReveal==null?[0,2.70,0]:openingCrownPoint;crown.position.set(...crownP);halo.position.set(crownP[0],crownP[1],crownP[2]+.02);crown.rotation.y=0;
    if(openingReveal!=null){crown.scale.setScalar(crownAlpha);halo.scale.set(crownAlpha*.95,crownAlpha*.95,1)}else{crown.scale.lerp(new THREE.Vector3(treeScale,treeScale,treeScale),smooth);halo.scale.lerp(new THREE.Vector3(treeScale*.95,treeScale*.95,1),smooth)}
    crown.visible=crownAlpha>.002;halo.visible=crownAlpha>.002;halo.material.opacity=(.48+Math.sin(t*1.4)*.04)*crownAlpha;for(const [mat,alpha] of [[ribbonCoreMat,.96],[ribbonMidMat,.82],[ribbonAuraMat,.16]])mat.opacity+=(treeScale*alpha-mat.opacity)*smooth;garland.visible=ribbonCoreMat.opacity>.003;foliageMaterial.opacity+=(treeScale*.36-foliageMaterial.opacity)*smooth;foliage.visible=foliageMaterial.opacity>.003;baseRingMaterial.opacity+=(treeScale*.32*openingRevealAlpha(-1.95,openingReveal)-baseRingMaterial.opacity)*smooth;baseRing.visible=baseRingMaterial.opacity>.003;
    const mounts=photoMounts(frameObjects.length,mode);for(let i=0;i<frameObjects.length;i++){const f=frameObjects[i],m=mounts[i];f.group.position.lerp(new THREE.Vector3(...m.center),smooth);const yaw=(tree||mode==='ring')?m.yaw:-rotation;f.frame.rotation.y+=Math.atan2(Math.sin(yaw-f.frame.rotation.y),Math.cos(yaw-f.frame.rotation.y))*smooth;f.frame.rotation.z=isReduced?0:.035*Math.sin(t*1.4+i);
      const facing=Math.cos(f.frame.rotation.y+rotation),depth=-m.center[0]*Math.sin(rotation)+m.center[2]*Math.cos(rotation);const a=openingRevealAlpha(m.center[1],openingReveal);f.group.scale.setScalar(a);f.group.visible=a>.002&&!(tree&&facing<-.19&&depth<-.12);
      const start=new THREE.Vector3(0,f.dim.h/2+.021,0),end=new THREE.Vector3(...m.attachment).sub(f.group.position),delta=end.clone().sub(start);f.rope.position.copy(start).add(end).multiplyScalar(.5);f.rope.scale.set(1,Math.max(.012,delta.length()),1);if(delta.lengthSq()>1e-7)f.rope.quaternion.setFromUnitVectors(up,delta.normalize());
    }
    recordPhotoPositions();
    if(!isReduced){for(let i=1;i<snowPositions.length;i+=3){snowPositions[i]-=dt*(.19+(i%17)*.012);snowPositions[i-1]+=Math.sin(t*.7+i)*dt*.045;if(snowPositions[i]<-4.8)snowPositions[i]=4.8}snowGeo.attributes.position.needsUpdate=true}
    atmosphereCtx.clearRect(0,0,w,h);if(mode!=='galaxy')drawAtmosphere(atmosphereCtx,w,h,t,isReduced);renderer.render(world,camera);
  }
  raf=requestAnimationFrame(animate);
  function dispose(){if(stopped)return;stopped=true;cancelAnimationFrame(raf);detach();token++;clearPhotos();const geometries=new Set(),materials=new Set();world.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)materials.add(o.material)});for(const g of geometries)g.dispose();for(const m of materials)m.dispose();photoGeom.dispose();photoBackGeom.dispose();photoRopeGeo.dispose();photoLoopGeo.dispose();photoIvoryMat.dispose();photoVelvetMat.dispose();haloTex.dispose();reflection?.dispose();renderer.dispose();canvas.remove();atmosphere.remove();}
  return {setMode,setTheme,setPhotos,rotate:delta=>{if(Number.isFinite(delta))targetRotation+=delta},setQuality:q=>{quality=['auto','low','high'].includes(q)?q:'auto';resize()},setIntensity:v=>{if(Number.isFinite(v))intensity=fit(v,.7,1.6)},dispose,backend:'webgl',setOpeningReveal,getOpeningProjection,getPhotoScreenRect:photoProjection.getPhotoScreenRect,pickNearestPhoto:photoProjection.pickNearestPhoto};
}

function createCanvas(container,{onPhotoPick}){
 const canvas=document.createElement('canvas');setupCanvas(canvas);container.append(canvas);const ctx=canvas.getContext('2d',{alpha:true}),photoProjection=photoProjectionRegistry(canvas);
 let mode='tree',theme='gold',cols=palette(theme),quality='auto',intensity=.9,flightBlend=0,pulseScale=1,w=1,h=1,dpr=1,rotation=0,targetRotation=0,zoomValue=1,targetZoom=1,stopped=false,raf=0,previous=0,photoRecords=[],images=[],hitPhotos=[];
 const n=16500,data=getModes(n),current=data.tree.map(p=>p.slice());let flightAnchors=[],openingReveal=null,openingCrown=1,openingCrownPoint=[0,2.70,0];
 const rnd=randomSequence(512);const snowfall=Array.from({length:345},()=>({x:rnd(),y:rnd(),r:.62+rnd()*2.15,v:.027+rnd()*.033,phase:rnd()*TAU}));
 let sprites=[],starSprites=[],fineSprites=[],appleSprites=[],appleStarSprites=[];
 function luminousHue(hex,tint){
   const rgb=hex.slice(1).match(/../g).map(x=>parseInt(x,16)),hi=Math.max(1,...rgb);
   const hot=rgb.map((x,i)=>Math.round(fit((x/hi*245)*(1-tint)+[255,244,220][i]*tint,0,255)));
   return 'rgb('+hot.join(',')+')';
 }
 function makeSprite(hex,sparkle=false,fine=false,apple=false){
   const c=document.createElement('canvas');c.width=c.height=48;const g=c.getContext('2d'),grad=g.createRadialGradient(24,24,0,24,24,24);
   grad.addColorStop(0,apple?'#fff9e9':luminousHue(hex,.20));grad.addColorStop(.13,apple?'#fff5dc':luminousHue(hex,.08));grad.addColorStop(.24,hex);grad.addColorStop(.40,hex+'b8');grad.addColorStop(.65,hex+'46');grad.addColorStop(.84,hex+'13');grad.addColorStop(1,hex+'00');g.fillStyle=grad;g.fillRect(0,0,48,48);
   if(sparkle){const line=g.createLinearGradient(24,1,24,47);line.addColorStop(0,hex+'00');line.addColorStop(.42,hex);line.addColorStop(.5,apple?'#fff8dc':luminousHue(hex,.20));line.addColorStop(.58,hex);line.addColorStop(1,hex+'00');g.strokeStyle=line;g.lineWidth=1.45;g.beginPath();g.moveTo(24,1);g.lineTo(24,47);g.stroke();g.save();g.translate(24,24);g.rotate(Math.PI/2);g.translate(-24,-24);g.beginPath();g.moveTo(24,5);g.lineTo(24,43);g.stroke();g.restore()}return c
 }
 function setTheme(next){theme=next;cols=palette(next);const colors=colorsOf(cols);sprites=colors.map(hex=>makeSprite(hex));starSprites=colors.map(hex=>makeSprite(hex,true));fineSprites=colors.map(hex=>makeSprite(hex,false,true));appleSprites=colors.map(hex=>makeSprite(hex,false,false,true));appleStarSprites=colors.map(hex=>makeSprite(hex,true,false,true))}
 setTheme(theme);
 function resize(){w=Math.max(1,container.clientWidth);h=Math.max(1,container.clientHeight);data.galaxy=samples.slice(0,n).map(p=>galaxyPoint(p,w,h));flightAnchors=samples.slice(0,n).map(p=>flightAnchor(p,w,h));dpr=Math.min(devicePixelRatio||1,quality==='low'?1:1.5);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0)}
 function setPhotos(photos){photoProjection.clear();photoRecords=requestedPhotos(photos);images=photoRecords.map(p=>{const image=new Image();if(isPhotoURL(p.url))image.src=p.url;return image});recordCanvasPhotoPositions(photoMounts(photoRecords.length,mode))}
 const detach=setupEvents(container,canvas,{resize,pick(e){const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;const hit=hitPhotos.slice().reverse().find(p=>pointInPolygon([x,y],p.poly));if(hit)onPhotoPick?.(hit.id)},rotate:d=>targetRotation+=d,zoom:d=>targetZoom=fit(targetZoom+d,.73,1.35)});
 resize();
 function glowAt(x,y,r,color,alpha=1){
   ctx.globalAlpha=alpha;const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color+'cc');g.addColorStop(.25,color+'45');g.addColorStop(1,color+'00');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);ctx.globalAlpha=1
 }
 function setOpeningReveal(progress,crownVisibility=0,crownPoint=null){
   if(progress==null){openingReveal=null;openingCrown=1;openingCrownPoint=[0,2.70,0];return}
   if(openingReveal==null){rotation=targetRotation=0;zoomValue=treeFrameZoom(w,h)*targetZoom;pulseScale=1}
   openingReveal=fit(Number(progress)||0,0,1);openingCrown=fit(Number(crownVisibility)||0,0,1);
   const p=openingPoint(crownPoint);openingCrownPoint=p&&p.length===3&&p.every(Number.isFinite)?p:[0,2.70,0];
 }
 function getOpeningProjection(point){
   const p=openingPoint(point);if(!p||p.length!==3||!p.every(Number.isFinite))return null;
   const q=projectPointLive(p,rotation,w,h,zoomValue),r=canvas.getBoundingClientRect();
   return q?openingProjection(q,r,w,h,q[2]*r.height/h):null;
 }
 function drawRibbon(front){
   const line=[],segments=[];let active=[];
   for(let i=0;i<=600;i++){const p=ribbonPoint(.025+i/600*.93),q=projectPointLive(p,rotation,w,h,zoomValue);
     if(!q)continue;const visible=(q[3]>=0)===front&&openingRevealAlpha(p[1],openingReveal)>.05;
     if(visible)active.push(q);else if(active.length){segments.push(active);active=[]}}
   if(active.length)segments.push(active);
   const size=Math.min(w,h)/670;
   ctx.save();ctx.globalCompositeOperation='screen';ctx.lineCap='round';ctx.lineJoin='round';
   for(const [color,width,alpha,blur] of [[cols.ruby,6,.30,6],[cols.ruby,2.7,.82,2.6],[cols.gold,1.50,.98,2],[cols.white,.43,.82,0]]){
     ctx.strokeStyle=color;ctx.globalAlpha=alpha*(front?1:.60);ctx.lineWidth=Math.max(.6,size*width);ctx.shadowColor=color;ctx.shadowBlur=size*blur;
     for(const segment of segments){if(segment.length<2)continue;ctx.beginPath();for(let j=0;j<segment.length;j++){const q=segment[j];j?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1])}ctx.stroke()}
   }ctx.restore();
 }
 function drawTreeShadow(){
   const scale=Math.min(w,h),base=projectPointLive([0,-1.95,0],rotation,w,h,zoomValue),top=projectPointLive([0,2.49,0],rotation,w,h,zoomValue);
   ctx.save();ctx.globalCompositeOperation='source-over';
   if(openingReveal!=null){if(openingReveal<=0){ctx.restore();return}const cut=projectPointLive([0,-1.95+4.66*openingReveal,0],rotation,w,h,zoomValue);if(cut){ctx.beginPath();ctx.rect(0,Math.max(0,cut[1]),w,h);ctx.clip()}}
   const g=ctx.createLinearGradient(0,top[1],0,base[1]);g.addColorStop(0,'#213a2c35');g.addColorStop(.27,'#17342b77');g.addColorStop(1,'#0a251dcc');ctx.fillStyle=g;
   ctx.beginPath();for(let j=0;j<=160;j++){const u=j/160,r=1.65*Math.pow(1-u,.9)*treeSpread(u)*(.87+.13*Math.cos(u*TAU*TREE_TURNS));const q=projectPointLive([0,-1.95+4.48*u,0],rotation,w,h,zoomValue),x=q[0]+r*q[2];j?ctx.lineTo(x,q[1]):ctx.moveTo(x,q[1])}
   for(let j=160;j>=0;j--){const u=j/160,r=1.65*Math.pow(1-u,.9)*treeSpread(u)*(.87+.13*Math.cos(u*TAU*TREE_TURNS+.12));const q=projectPointLive([0,-1.95+4.48*u,0],rotation,w,h,zoomValue);ctx.lineTo(q[0]-r*q[2],q[1])}
   ctx.closePath();ctx.fill();ctx.restore();
 }
 function drawOrnament(o,q){
   const [x,y,s,z]=q,r=o.size*s;if(r<.35)return;
   const revealAlpha=openingRevealAlpha(o.pos[1],openingReveal);if(revealAlpha<.003)return;ctx.save();ctx.translate(x,y);ctx.scale(revealAlpha,revealAlpha);ctx.globalAlpha=(.94+fit(z/12,-.18,.05))*revealAlpha;
   const color=o.j>.6?cols.tip:o.j>.25?cols.gold:cols.foliage;
   const metallic=ctx.createRadialGradient(-r*.38,-r*.58,0,0,0,r*1.13);
   metallic.addColorStop(0,'#fff9df');metallic.addColorStop(.12,'#ffe5a2');metallic.addColorStop(.22,color);metallic.addColorStop(.52,color);metallic.addColorStop(.71,'#171622');metallic.addColorStop(.86,color);metallic.addColorStop(1,'#241426');
   const outline=()=>{ctx.beginPath();if(o.kind==='finial'){ctx.moveTo(0,-r*1.20);ctx.bezierCurveTo(-r*.68,-r*.55,-r*.26,-r*.39,-r*.61,-r*.15);ctx.bezierCurveTo(-r*.88,r*.28,-r*.29,r*.79,0,r*1.5);ctx.bezierCurveTo(r*.29,r*.79,r*.88,r*.28,r*.61,-r*.15);ctx.bezierCurveTo(r*.26,-r*.39,r*.68,-r*.55,0,-r*1.20)}else if(o.kind==='drop'){ctx.moveTo(0,-r*1.10);ctx.bezierCurveTo(-r*.93,-r*.12,-r*.83,r*.52,0,r*1.30);ctx.bezierCurveTo(r*.83,r*.52,r*.93,-r*.12,0,-r*1.10)}else{ctx.arc(0,0,r,0,TAU)}ctx.closePath()};
   outline();ctx.fillStyle=metallic;ctx.fill();ctx.strokeStyle='#ddbe866f';ctx.lineWidth=.45;ctx.stroke();
   ctx.save();outline();ctx.clip();const l=ctx.createLinearGradient(-r,0,r,0);l.addColorStop(0,'#ffffff00');l.addColorStop(.25,'#fff5d55c');l.addColorStop(.35,'#fff6e4af');l.addColorStop(.45,'#ffffff00');l.addColorStop(1,'#ffffff00');ctx.fillStyle=l;ctx.fillRect(-r,-r*1.3,r*2,r*2.6);
   ctx.strokeStyle='#f9d283af';ctx.lineWidth=Math.max(.45,r*.075);
   if(o.kind==='ribbed'){for(const a of [.25,.48,.72]){ctx.beginPath();ctx.ellipse(0,0,r*a,r,0,0,TAU);ctx.strokeStyle='#f8d99b62';ctx.stroke()}}if(o.kind==='filigree'){for(const b of [-.35,0,.35]){ctx.beginPath();ctx.ellipse(0,r*b,r*1.04,r*.13,0,0,TAU);ctx.stroke()}ctx.beginPath();ctx.ellipse(0,0,r*.39,r,0,0,TAU);ctx.stroke()}
   ctx.restore();
   const cap=ctx.createLinearGradient(-r*.25,0,r*.25,0);cap.addColorStop(0,'#76502a');cap.addColorStop(.40,'#ffe4a3');cap.addColorStop(.63,'#ad783b');cap.addColorStop(1,'#fff1c9');
   ctx.fillStyle=cap;ctx.beginPath();ctx.ellipse(0,-r*1.08,r*.27,r*.08,0,0,TAU);ctx.fill();ctx.fillRect(-r*.24,-r*1.29,r*.48,r*.22);
   ctx.strokeStyle='#d8b77c';ctx.lineWidth=Math.max(.45,r*.075);ctx.beginPath();ctx.ellipse(0,-r*1.39,r*.17,r*.16,0,0,TAU);ctx.stroke();ctx.beginPath();ctx.moveTo(0,-r*1.51);ctx.bezierCurveTo(r*.20,-r*1.70,r*.13,-r*1.91,-r*.17,-r*1.79);ctx.stroke();ctx.restore();
 }

 function projectPointLive(p,rot=rotation,ww=w,hh=h,zz=zoomValue){
   return projectPoint(pulseScale===1?p:p.map(v=>v*pulseScale),rot,ww,hh,zz);
 }
 function polygon(points){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath()}
 function projectedCorners(center,yaw,width,height,offset){return frameCorners(center,yaw,width,height,offset).map(p=>projectPointLive(p,rotation,w,h,zoomValue))}
 function recordCanvasPhotoPositions(mounts){
   for(let i=0;i<mounts.length;i++){
     const m=mounts[i],img=images[i],dim=photoDimensions(m,img?.naturalWidth||1,img?.naturalHeight||1),yaw=(mode==='tree'||mode==='ring')?m.yaw:-rotation;
     const center=projectPointLive(m.center,rotation,w,h,zoomValue),facing=Math.cos(yaw+rotation);
     const front=projectedCorners(m.center,yaw,dim.w,dim.h,m.depth/2),back=projectedCorners(m.center,yaw,dim.w,dim.h,-m.depth/2);
     const points=[...front,...back].filter(Boolean).map(q=>[q[0]/w,q[1]/h]);
     photoProjection.record(photoRecords[i].id,points,!!center&&!(mode==='tree'&&facing<-.19&&center[3]<-.12));
   }
 }
 function drawMemory(index,m){
   const img=images[index],dim=photoDimensions(m,img?.naturalWidth||1,img?.naturalHeight||1),yaw=(mode==='tree'||mode==='ring')?m.yaw:-rotation;
   const facing=Math.cos(yaw+rotation),center=projectPointLive(m.center,rotation,w,h,zoomValue);const revealAlpha=openingRevealAlpha(m.center[1],openingReveal);if(!center||revealAlpha<.003||(mode==='tree'&&facing<-.19&&center[3]<-.12))return;
   const a=projectPointLive(m.attachment,rotation,w,h,zoomValue),top=projectPointLive([m.center[0],m.center[1]+dim.h/2+.016,m.center[2]],rotation,w,h,zoomValue);
   if(!a||!top)return;
   ctx.save();ctx.globalAlpha=revealAlpha;ctx.strokeStyle='#f3cf8a';ctx.lineWidth=.85;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(top[0],top[1]);ctx.stroke();ctx.beginPath();ctx.ellipse(top[0],top[1],2,2.4,0,0,TAU);ctx.stroke();
   const front=projectedCorners(m.center,yaw,dim.w,dim.h,m.depth/2),back=projectedCorners(m.center,yaw,dim.w,dim.h,-m.depth/2);
   if([...front,...back].some(q=>!q)){ctx.restore();return}
   for(let j=0;j<4;j++){const k=(j+1)%4;polygon([front[j],front[k],back[k],back[j]]);ctx.fillStyle=j%2?'#805d31':'#b88d4e';ctx.fill()}
   const shown=facing>=0?front:back;const frameGradient=ctx.createLinearGradient(shown[0][0],shown[0][1],shown[2][0],shown[2][1]);
   frameGradient.addColorStop(0,'#fff0bb');frameGradient.addColorStop(.32,'#d5ae67');frameGradient.addColorStop(.62,'#9c723a');frameGradient.addColorStop(1,'#ffe9bb');
   polygon(shown);ctx.fillStyle=frameGradient;ctx.fill();
   const mat=projectedCorners(m.center,yaw,dim.w-.014,dim.h-.014,facing>=0?m.depth/2+.001:-m.depth/2-.001);
   polygon(mat);ctx.fillStyle=facing>=0?'#f9edda':'#382822';ctx.fill();
   if(facing>=0&&img?.complete&&img.naturalWidth){const q=projectedCorners(m.center,yaw,dim.innerW,dim.innerH,m.depth/2+.003),iw=img.naturalWidth,ih=img.naturalHeight;
     ctx.save();polygon(q);ctx.clip();ctx.transform((q[1][0]-q[0][0])/iw,(q[1][1]-q[0][1])/iw,(q[3][0]-q[0][0])/ih,(q[3][1]-q[0][1])/ih,q[0][0],q[0][1]);ctx.drawImage(img,0,0);ctx.restore();
   }else if(facing<0){const p=projectPointLive([m.center[0]-Math.sin(yaw)*m.depth/2,m.center[1],m.center[2]-Math.cos(yaw)*m.depth/2],rotation,w,h,zoomValue);ctx.strokeStyle='#b8975f';ctx.lineWidth=.7;ctx.beginPath();ctx.ellipse(p[0],p[1],Math.max(.8,Math.abs(facing)*2.8),3.4,0,0,TAU);ctx.stroke()}
   hitPhotos.push({poly:shown,id:photoRecords[index].id});ctx.restore();
 }
 function drawRotatingCrown(){
   const a=openingReveal==null?1:openingCrown;if(a<.003)return;
   const center=openingReveal==null?[0,2.70,0]:openingCrownPoint,model=crownMesh(),project=p=>projectPointLive([center[0]+p[0]*a,center[1]+(p[1]-2.70)*a,center[2]+p[2]*a],rotation,w,h,zoomValue);
   const front=model.front.map(project),back=model.back.map(project),apex=project(model.apex),backApex=project(model.backApex),mid=project([0,2.70,0]);
   if(!mid||!apex||!backApex||[...front,...back].some(p=>!p))return;
   ctx.save();ctx.globalCompositeOperation='screen';glowAt(mid[0],mid[1],mid[2]*.78*a,cols.gold,.31*a);ctx.globalCompositeOperation='source-over';
   const faces=[];for(let i=0;i<10;i++){const j=(i+1)%10;for(const [list,tip,base] of [[front,apex,0],[back,backApex,2]])faces.push({pts:[list[i],list[j],tip],color:['#e9be72','#9b6632','#ffdf9b','#7f552d'][(i+base)%4]});faces.push({pts:[front[i],front[j],back[j],back[i]],color:'#b18042'})}
   faces.sort((a,b)=>a.pts.reduce((s,p)=>s+p[3],0)/a.pts.length-b.pts.reduce((s,p)=>s+p[3],0)/b.pts.length);
   for(const f of faces){polygon(f.pts);ctx.fillStyle=f.color;ctx.fill();ctx.strokeStyle='#f4d08b';ctx.lineWidth=.55;ctx.stroke()}
   ctx.restore();
 }

 function animate(ms){
   if(stopped)return;raf=requestAnimationFrame(animate);
   const dt=previous?Math.min(.05,(ms-previous)/1000):.017;previous=ms;const t=ms*.001,k=1-Math.exp(-dt*5),isReduced=reduceMotion();
   if(document.body?.dataset.opening==='true')return;
   if(openingReveal==null&&!isReduced&&(mode==='tree'||mode==='ring'))targetRotation+=dt*(mode==='tree'?.13:.19);else if(openingReveal==null&&mode==='galaxy')targetRotation*=1-dt*.26;
   targetRotation=readableRotation(mode,targetRotation);
   rotation+=(targetRotation-rotation)*k;pulseScale=mode==='heart'?heartbeatScale(t,isReduced):1;zoomValue+=((mode==='galaxy'?1:mode==='tree'?treeFrameZoom(w,h)*targetZoom:targetZoom)-zoomValue)*k;
   if(openingReveal!=null){rotation=targetRotation=0;zoomValue=treeFrameZoom(w,h)*targetZoom}
   ctx.clearRect(0,0,w,h);const scale=Math.min(w,h),target=data[mode],count=mode==='tree'?(quality==='low'?6500:w<680?11200:quality==='high'?n:14400):(quality==='low'?3900:w<680?7300:quality==='high'?12500:9200);
   if(mode!=='galaxy')drawAtmosphere(ctx,w,h,t,isReduced);ctx.globalCompositeOperation='screen';
   for(const s of snowfall){if(!isReduced){s.y=(s.y+s.v*dt)%1;s.x=(s.x+Math.sin(t*.62+s.phase)*dt*.005+1)%1}ctx.globalAlpha=.28+.44*(.5+.5*Math.sin(t+s.phase));ctx.drawImage(sprites[3],s.x*w-s.r*1.7,s.y*h-s.r*1.7,s.r*3.4,s.r*3.4)}
   ctx.globalAlpha=1;
   const tree=mode==='tree';
   if(tree&&openingRevealAlpha(-1.95,openingReveal)>.001){
     const base=projectPointLive([0,-1.99,0],rotation,w,h,zoomValue);
     const baseAlpha=openingRevealAlpha(-1.95,openingReveal);glowAt(base[0],base[1],scale*.23,cols.gold,.42*baseAlpha);ctx.globalAlpha=baseAlpha;ctx.strokeStyle=cols.gold+'65';ctx.lineWidth=.75;ctx.beginPath();ctx.ellipse(base[0],base[1],base[2]*1.72*treeSpread(0),Math.max(4,base[2]*.13),0,0,TAU);ctx.stroke();ctx.globalAlpha=1;drawRibbon(false);drawTreeShadow();
   }
   flightBlend+=((mode==='galaxy'?1:0)-flightBlend)*k;
   for(let i=0;i<count;i++){
     const v=current[i],p=samples[i],ps=(tree?fineStyles:mode==='ring'?appleStyles:mode==='heart'?heartStyles:styles)[i];
     for(let axis=0;axis<3;axis++)v[axis]+=(target[i][axis]-v[axis])*k;
     let pos=v,fade=1,depthLight=1;
     if(flightBlend>.002){const star=flightStar(flightAnchors[i],isReduced?0:t),b=flightBlend;
       pos=[v[0]+(star.point[0]-v[0])*b,v[1]+(star.point[1]-v[1])*b,v[2]+(star.point[2]-v[2])*b];
       fade=1+(star.fade-1)*b;depthLight=1+(.67+.61*fit((21.5-star.distance)/18.4,0,1)-1)*b;
     }
     const q=projectPointLive(pos,rotation,w,h,zoomValue);if(!q)continue;
     const size=opticalDiameter(ps,w,h,8.8/zoomValue-q[3],mode,intensity)*.5,ci=ps.colorIndex;
     if(q[0]<-size||q[0]>w+size||q[1]<-size||q[1]>h+size||fade<.004)continue;
     ctx.globalAlpha=fit(openingRevealAlpha(pos[1],openingReveal)*ps.opacity*(tree?.80:mode==='ring'?.90:1)*fade*depthLight*intensity*(isReduced?1:.90+(ps.sparkle?.18:.12)*Math.sin(t*(ps.sparkle?2.4:1.7)+p.j*TAU)),0,1);
     ctx.drawImage((mode==='ring'?(ps.sparkle?appleStarSprites:appleSprites):(ps.sparkle?starSprites:tree?fineSprites:sprites))[ci],q[0]-size,q[1]-size,size*2,size*2);
   }
   ctx.globalAlpha=1;
   if(tree)drawRibbon(true);
   ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
   const objects=[];
   if(tree)for(const o of ornaments){const q=projectPointLive(o.pos,rotation,w,h,zoomValue);if(q)objects.push({q,o})}
   const mounts=photoMounts(photoRecords.length,mode);recordCanvasPhotoPositions(mounts);for(let i=0;i<mounts.length;i++){const q=projectPointLive(mounts[i].center,rotation,w,h,zoomValue);if(q)objects.push({q,index:i})}objects.sort((a,b)=>a.q[3]-b.q[3]);hitPhotos=[];
   for(const obj of objects){if(obj.o){if(obj.q[3]>-.55)drawOrnament(obj.o,obj.q);continue}drawMemory(obj.index,mounts[obj.index])}
   if(tree)drawRotatingCrown();

 }
 raf=requestAnimationFrame(animate);
 return {setMode:next=>{mode=normalizeMode(next);if(mode==='heart'||mode==='ring'||mode==='galaxy'){rotation=Math.atan2(Math.sin(rotation),Math.cos(rotation));targetRotation=0}},setTheme,setPhotos,rotate:delta=>{if(Number.isFinite(delta))targetRotation+=delta},setQuality:q=>{quality=['auto','low','high'].includes(q)?q:'auto';resize()},setIntensity:v=>{if(Number.isFinite(v))intensity=fit(v,.7,1.6)},dispose(){if(stopped)return;stopped=true;cancelAnimationFrame(raf);detach();canvas.remove();images=[];photoProjection.clear()},backend:'canvas',setOpeningReveal,getOpeningProjection,getPhotoScreenRect:photoProjection.getPhotoScreenRect,pickNearestPhoto:photoProjection.pickNearestPhoto};
}
export function createScene(container,{onPhotoPick,renderer='auto'}={}){
 if(!container)throw new TypeError('Scene container is required');
 if(getComputedStyle(container).position==='static')container.style.position='relative';
 if(renderer==='canvas')return createCanvas(container,{onPhotoPick});
 const before=new Set(container.children);
 try{return createWebGL(container,{onPhotoPick})}catch(error){
   // WebGL may be disabled in browser previews or on low-end devices.
   for(const node of Array.from(container.children))if(!before.has(node))node.remove();
   console.warn('3D acceleration unavailable; using interactive Canvas renderer.',error?.message||error);
   return createCanvas(container,{onPhotoPick});
 }
}
