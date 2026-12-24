// Original silent local opening. Use the project's actual tree geometry
// for final dust positions so the last frame leads naturally into the tree.
import {projectPoint,treeFrameZoom,randomSequence,ribbonPoint} from './scene-model.mjs';

export const OPENING_DURATION=10.2;
const clamp=(v,min=0,max=1)=>Math.max(min,Math.min(max,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const ease=t=>{const v=clamp(t);return v*v*(3-2*v)};
const between=(t,start,end)=>ease((t-start)/(end-start));
const TAU=Math.PI*2;
const RIBBON_START=3.5,RIBBON_END=8.4,CROWN_END=9.1;
function ribbonProgress(t){return clamp((t-RIBBON_START)/(RIBBON_END-RIBBON_START));}
function projectIntro(point,frame){
 const projected=frame.project?.(point);
 if(projected&&Number.isFinite(projected.x)&&Number.isFinite(projected.y))return [projected.x,projected.y];
 const scene=frame.scene;
 const rotation=0;
 const q=projectPoint(point,rotation,scene.width,scene.height,treeFrameZoom(scene.width,scene.height));
 return [scene.x+(q?.[0]??scene.width*.5),scene.y+(q?.[1]??scene.height*.5)];
}
function ribbonScreen(progress,frame){return projectIntro(ribbonPoint(.025+.93*clamp(progress)),frame);}
export function openingState(seconds){
  const t=clamp(seconds,0,OPENING_DURATION),flap=between(t,.35,1.64),letter=between(t,1.38,2.25);
  const dissolved=between(t,2.08,3.35),light=between(t,1.15,2.15)*(1-between(t,2.5,3.44));
  return {time:t,progress:t/OPENING_DURATION,flap,letter,
    envelopeAlpha:1-dissolved,letterAlpha:1-between(t,2.14,3.23),
    sealAlpha:1-between(t,.15,.7),sealScale:1+.19*between(t,.15,.7),
    envelopeScale:1-.17*dissolved,float:Math.sin(t*1.7)*3*(1-dissolved),
    glow:light,glowScale:.8+1.1*between(t,1.9,3.5),
    headingAlpha:1-between(t,1.3,2.65),controlsAlpha:1-between(t,8.4,9.45),
    backgroundAlpha:1-between(t,2.72,3.48),finished:t>=OPENING_DURATION};
}
export function createOpeningPlayback(){
  let seconds=0,started=false;
  return {get seconds(){return seconds;},get started(){return started;},get finished(){return seconds>=OPENING_DURATION;},
    advance(ms){if(started&&Number.isFinite(ms)&&ms>0)seconds=Math.min(OPENING_DURATION,seconds+ms/1000);return seconds;},
    start(){started=true;},skip(){seconds=OPENING_DURATION;}};
}
export function openingStarAt(seconds,frame){
  const e=frame.envelope,s=frame.scene;
  const origin=[e.x+e.width*.52,e.y+e.height*.18];
  const base=ribbonScreen(0,frame),edge=ribbonScreen(1,frame),crown=projectIntro([0,2.70,0],frame);
  const path=ribbonProgress(seconds);
  const lift=between(seconds,1.9,2.38),travel=between(seconds,2.38,RIBBON_START);
  let x,y;
  if(seconds<RIBBON_START){
    const launch=[origin[0]+e.width*.14,origin[1]-e.height*.50];
    x=lerp(lerp(origin[0],launch[0],lift),base[0],travel);
    y=lerp(lerp(origin[1],launch[1],lift),base[1],travel)-Math.sin(travel*Math.PI)*Math.min(s.width,s.height)*.12;
  }else if(seconds<=RIBBON_END){[x,y]=ribbonScreen(path,frame);}
  else{const settle=between(seconds,RIBBON_END,CROWN_END);x=lerp(edge[0],crown[0],settle);y=lerp(edge[1],crown[1],settle);}
  const alpha=between(seconds,1.8,2.1)*(1-between(seconds,3.40,3.65));
  return {x,y,alpha,progress:path,angle:(1-between(seconds,8.55,9.1))*seconds*1.75,
    radius:Math.min(s.width,s.height)*(.025+.022*between(seconds,8.3,9.05))};
}
// The real renderer owns every tree point, all ornaments, the ribbon, and
// the final crown.  The cutscene draws only the initial flying spark and
// a short-lived comet tail, never another tree.
export function openingRevealAt(seconds){
 const progress=ribbonProgress(seconds);
 const edge=ribbonPoint(.025+.93*progress),settle=between(seconds,RIBBON_END,CROWN_END);
 const crownPoint=edge.map((v,i)=>lerp(v,[0,2.7,0][i],settle));
 const crownVisibility=between(seconds,3.40,3.65);
 return {progress,crownVisibility,crownPoint};
}
function paintCrown(ctx,star){
 if(star.alpha<.005)return;
 const {x,y,radius:r,angle}=star;
 ctx.save();ctx.globalCompositeOperation='source-over';ctx.globalAlpha=star.alpha;
 const halo=ctx.createRadialGradient(x,y,0,x,y,r*3.2);
 halo.addColorStop(0,'#ffe8a673');halo.addColorStop(.3,'#ffc96332');halo.addColorStop(1,'#f9c36900');
 ctx.fillStyle=halo;ctx.beginPath();ctx.arc(x,y,r*3.2,0,TAU);ctx.fill();
 const v=Array.from({length:10},(_,i)=>{const a=-Math.PI/2+i*Math.PI/5+angle,rad=i%2?r*.43:r;return [x+Math.cos(a)*rad,y+Math.sin(a)*rad]});
 const colors=['#fff5bd','#b77731','#f9d375','#8b4d1b','#eabb55','#fff1a6','#b4762d','#f5d16a','#955719','#ead284'];
 for(let i=0;i<10;i++){ctx.fillStyle=colors[i];ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(...v[i]);ctx.lineTo(...v[(i+1)%10]);ctx.closePath();ctx.fill();}
 ctx.strokeStyle='#fff3b0';ctx.lineWidth=Math.max(1,r*.04);ctx.shadowColor='#ffcb64';ctx.shadowBlur=r*.35;ctx.beginPath();v.forEach(([xx,yy],i)=>i?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy));ctx.closePath();ctx.stroke();ctx.restore();
}
function paintTrail(ctx,time,frame){
 if(time<1.95||time>9.05)return;
 ctx.save();ctx.globalCompositeOperation='screen';
 const alpha=between(time,1.95,2.2)*(1-between(time,8.5,9.05));
 // Tail is transient and never forms an additional tree or full ribbon.
 for(let i=1;i<=31;i++){const back=time-i*.041;if(back<1.82)continue;
   const q=openingStarAt(back,frame),a=(1-i/32)**1.6*alpha;
   ctx.globalAlpha=a*.75;ctx.fillStyle=i%3?'#ffc660':'#fff0bf';
   ctx.beginPath();ctx.arc(q.x,q.y,.9+(1-i/32)*3.7,0,TAU);ctx.fill();
 }
 ctx.restore();
}
function rectOf(element,fallback){
  const b=element?.getBoundingClientRect?.();
  return b&&b.width>0&&b.height>0 ? {x:b.x??b.left,y:b.y??b.top,width:b.width,height:b.height}:fallback;
}
const activeOpenings=new WeakMap();
export function startOpening({document:doc=globalThis.document,window:win=globalThis.window,renderer=null}={}){
  const overlay=doc?.getElementById?.('letter-opening');
  if(!overlay || !win)return {finished:true,skip(){}};
  if(activeOpenings.has(overlay))return activeOpenings.get(overlay);
  const experience=doc.querySelector('.experience');
  const envelope=doc.getElementById('opening-envelope');
  const canvas=doc.getElementById('opening-dust');
  const scene=doc.getElementById('scene');
  const enter=doc.getElementById('opening-enter'),skip=doc.getElementById('opening-skip'),status=doc.getElementById('opening-status');
  const clock=createOpeningPlayback();
  const motion=win.matchMedia?.('(prefers-reduced-motion: reduce)');
  let raf=0,last=null,finished=false,ctx=null,width=1,height=1,dpr=1,stars=[],realSeconds=0;
  let envelopeRect=null,sceneRect=null,lastStatus='';
  const vars=overlay.style;
  function writeState(state){
    const reveal=openingRevealAt(state.time);
    renderer?.setOpeningReveal?.(reveal.progress,reveal.crownVisibility,reveal.crownPoint);
    if(state.backgroundAlpha<1&&doc.body?.dataset)doc.body.dataset.opening='revealing';
    const v=(key,value)=>vars.setProperty('--opening-'+key,String(value));
    v('background',state.backgroundAlpha);v('envelope-alpha',state.envelopeAlpha);
    v('flap-angle',(-174*state.flap)+'deg');v('letter-lift',(-82*state.letter)+'%');
    v('seal-alpha',state.sealAlpha);v('seal-scale',state.sealScale);v('letter-alpha',state.letterAlpha);
    v('glow-alpha',state.glow);v('glow-scale',state.glowScale);v('heading-alpha',state.headingAlpha);
    v('controls-alpha',state.controlsAlpha);v('progress',state.progress);v('float',state.float+'px');v('envelope-scale',state.envelopeScale);
    if(status){
      const next=!clock.started?'请亲手拆开属于你的来信':state.time<2.0?'温柔悄然拆封':state.time<3.5?'一颗星星，落入冬夜':state.time<8.4?'沿星轨播撒光芒':'让星光成为今夜的祝福';
      if(next!==lastStatus){status.textContent=next;lastStatus=next;}
    }
  }
  function resize(){
    width=Math.max(1,overlay.clientWidth||win.innerWidth||1);height=Math.max(1,overlay.clientHeight||win.innerHeight||1);
    dpr=Math.min(win.devicePixelRatio||1,1.65);
    if(canvas&&ctx){canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);}
    // Keep source fixed in layout coordinates rather than following the
    // shrinking animated letter geometry each frame.
    envelopeRect=rectOf(envelope?.parentElement||envelope,{x:width*.31,y:height*.39,width:width*.38,height:height*.22});
    sceneRect=rectOf(scene,{x:0,y:0,width,height});
  }
  function draw(state){
    if(!ctx)return;
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
    ctx.save();
    for(const star of stars){
      ctx.globalAlpha=state.backgroundAlpha*(.55+.45*Math.sin(state.time*.57+star.phase)**2)*star.a;
      ctx.fillStyle='#f8e7c0';ctx.beginPath();ctx.arc(star.x*width,star.y*height,star.r,0,TAU);ctx.fill();
    }
    ctx.restore();
    if(state.time<1.8)return;
    ctx.globalCompositeOperation='screen';
    const frame={scene:sceneRect,envelope:envelopeRect,realSeconds,project:p=>renderer?.getOpeningProjection?.(p)};
    const starPath=openingStarAt(state.time,frame);
    paintTrail(ctx,state.time,frame);
    ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
    paintCrown(ctx,starPath);
  }
  function finish({focus=true}={}){
    if(finished)return;
    finished=true;clock.skip();renderer?.setOpeningReveal?.(null);if(raf)win.cancelAnimationFrame?.(raf);
    win.removeEventListener?.('resize',resize);doc.removeEventListener?.('keydown',key,true);
    motion?.removeEventListener?.('change',motionChanged);
    const restore=overlay.contains?.(doc.activeElement);
    overlay.hidden=true;overlay.setAttribute?.('aria-hidden','true');
    if(experience){experience.inert=false;experience.removeAttribute?.('inert');}
    if(doc.body?.dataset)delete doc.body.dataset.opening;
    if(focus&&restore)scene?.focus?.({preventScroll:true});
  }
  function open(){
    if(finished||clock.started)return;
    if(motion?.matches||typeof win.requestAnimationFrame!=='function'){finish();return;}
    clock.start();if(overlay.dataset)overlay.dataset.playing='true';if(enter){enter.disabled=true;enter.textContent='星光正在路上…';}
  }
  function key(event){
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();finish();return;}
    if(/^[1-4]$/.test(event.key)||event.key==='ArrowLeft'||event.key==='ArrowRight')event.stopPropagation();
  }
  function motionChanged(){if(motion?.matches&&clock.started)finish();}
  function tick(now){
    if(finished)return;
    if(last===null)last=now;
    const dt=Math.max(0,now-last);last=now;realSeconds+=dt/1000;
    const state=openingState(clock.advance(dt));writeState(state);draw(state);
    if(state.finished){finish();return;}
    raf=win.requestAnimationFrame(tick);
  }
  const controller={get finished(){return finished;},skip:()=>finish(),open};
  activeOpenings.set(overlay,controller);
  renderer?.setOpeningReveal?.(0,0,ribbonPoint(.025));
  if(motion?.matches){envelope?.addEventListener('click',open);enter?.addEventListener('click',open);skip?.addEventListener('click',()=>finish());doc.addEventListener?.('keydown',key,true);return controller;}
  try{ctx=canvas?.getContext('2d')||null;}catch{ctx=null;}
  if(ctx){
    const r=randomSequence(1224);
    stars=Array.from({length:(win.innerWidth||1000)<680?90:165},()=>({x:r(),y:r(),r:.28+r()**3*.65,a:.16+r()*.48,phase:r()*TAU}));
  }
  resize();writeState(openingState(0));draw(openingState(0));
  envelope?.addEventListener('click',open);
  enter?.addEventListener('click',open);
  skip?.addEventListener('click',()=>finish());
  doc.addEventListener?.('keydown',key,true);win.addEventListener?.('resize',resize);
  motion?.addEventListener?.('change',motionChanged);
  win.addEventListener?.('pagehide',()=>finish({focus:false}),{once:true});
  enter?.focus?.({preventScroll:true});
  if(typeof win.requestAnimationFrame==='function')raf=win.requestAnimationFrame(tick);
  return controller;
}
