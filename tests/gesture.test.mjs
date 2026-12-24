import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyGesture, createGestureInterpreter, createGestureController } from '../dist/gesture.mjs';

function hand(shape='open', offset=0) {
  const points=[[.5,.78],[.43,.68],[.38,.6],[.32,.54],[.28,.49],
    [.42,.56],[.41,.42],[.4,.32],[.39,.22],
    [.51,.53],[.51,.36],[.51,.25],[.51,.14],
    [.6,.56],[.61,.4],[.61,.29],[.62,.19],
    [.67,.61],[.7,.47],[.72,.38],[.73,.3]];
  const fold=(start)=>{const [x,y]=points[start]; points[start+1]=[x,y-.09]; points[start+2]=[x+.027,y-.04];points[start+3]=[x+.018,y+.035]};
  if(shape==='fist') {
    [5,9,13,17].forEach(fold);
    points[2]=[.43,.61]; points[3]=[.48,.58];points[4]=[.51,.61];
  }
  if(shape==='thumbs-up' || shape==='thumb-sideways') {
    [5,9,13,17].forEach(fold);
    points[1]=[.43,.68];
    if(shape==='thumbs-up') {points[2]=[.38,.58];points[3]=[.375,.45];points[4]=[.37,.32];}
    else {points[2]=[.34,.63];points[3]=[.21,.62];points[4]=[.10,.61];}
  }
  if(shape==='point') [9,13,17].forEach(fold);
  if(shape==='peace') [13,17].forEach(fold);
  if(shape==='pinch') {
    points[3]=[.34,.48]; points[4]=[.38,.38];
    points[6]=[.4,.43];points[7]=[.39,.37];points[8]=[.385,.381];
  }
  return points.map(([x,y])=>({x:x+offset,y,z:0}));
}
function mirror(points) {return points.map(p=>({...p,x:1-p.x}));}
function tilt(points,degrees) {
  const a=degrees*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  return points.map(p=>({...p,x:.5+(p.x-.5)*c-(p.y-.5)*s,y:.5+(p.x-.5)*s+(p.y-.5)*c}));
}
function heartHands() {
  const a=hand('pinch',-.18), b=mirror(a);
  a[0]={x:.27,y:.55,z:0}; b[0]={x:.73,y:.55,z:0};
  a[4]={x:.49,y:.6,z:0};b[4]={x:.51,y:.6,z:0};
  a[8]={x:.49,y:.30,z:0};b[8]={x:.51,y:.3,z:0};
  return [a,b];
}
test('classifies fist, open palm and pointing distinctly',()=>{
  assert.equal(classifyGesture([hand('fist')]).kind,'fist');
  assert.equal(classifyGesture([hand('open')]).kind,'open');
  assert.equal(classifyGesture([hand('point')]).kind,'point');

});
test('pinch works in mirrored and original hands',()=>{
  assert.equal(classifyGesture([hand('pinch')]).kind,'pinch');
  assert.equal(classifyGesture([mirror(hand('pinch'))]).kind,'pinch');
});
test('previous two-hand heart pose no longer selects heart',()=>assert.notEqual(classifyGesture(heartHands()).kind,'heart'));
test('single V selects apple independently with the left or right hand',()=>{
  assert.equal(classifyGesture([hand('peace')]).kind,'peace');
  assert.equal(classifyGesture([mirror(hand('peace'))]).kind,'peace');
  assert.equal(classifyGesture([hand('peace',-.18),mirror(hand('peace',-.18))]).kind,'peace');
});
test('thumbs up selects heart with either hand, but sideways thumb and fist do not',()=>{
  assert.equal(classifyGesture([hand('thumbs-up')]).kind,'heart');
  assert.equal(classifyGesture([mirror(hand('thumbs-up'))]).kind,'heart');
  assert.notEqual(classifyGesture([hand('thumb-sideways')]).kind,'heart');
  assert.equal(classifyGesture([hand('fist')]).kind,'fist');
});
test('slightly tilted thumbs up still selects heart but a sideways thumb does not',()=>{
  for(const a of [-50,-35,35,50]){
    const tilted=tilt(hand('thumbs-up'),a);
    assert.equal(classifyGesture([tilted]).kind,'heart',`tilt ${a}`);
    assert.equal(classifyGesture([mirror(tilted)]).kind,'heart',`mirrored tilt ${a}`);
  }
  assert.notEqual(classifyGesture([tilt(hand('thumbs-up'),83)]).kind,'heart');
});
test('all four single-hand poses map to the right mode exactly once after confirmation',()=>{
  for(const [pose,mode] of [['fist','tree'],['open','galaxy'],['thumbs-up','heart'],['peace','ring']]){
    for(const variant of [hand(pose),mirror(hand(pose))]){
      const i=createGestureInterpreter(),actions=[];
      for(let t=0;t<800;t+=50)actions.push(...i.update([variant],t).actions);
      assert.deepEqual(actions,[{type:'mode',mode}],pose);
    }
  }
});
test('malformed landmarks are safely treated as absent',()=>{
  assert.equal(classifyGesture([[]]).kind,'none');
});
test('a mode action needs confirmation and is not repeated while held',()=>{
  const interpreter=createGestureInterpreter();
  const actions=[];
  for(let t=0;t<700;t+=50) actions.push(...interpreter.update([hand('fist')],t).actions);
  assert.deepEqual(actions,[{type:'mode',mode:'tree'}]);
});
test('a short accidental pinch does not trigger an action',()=>{
  const i=createGestureInterpreter();
  assert.equal(i.update([hand('pinch')],0).actions.length,0);
  assert.equal(i.update([],60).actions.length,0);
});
test('photo triggers once for a held pose and again only after release',()=>{
  const i=createGestureInterpreter();
  let out=[];
  const sample=(hands,from,to)=>{for(let t=from;t<to;t+=50)out.push(...i.update(hands,t).actions)};
  sample([hand('pinch')],0,700);
  sample([],700,1050);
  sample([mirror(hand('pinch'))],1050,1700);
  assert.deepEqual(out.map(a=>a.type),['photo','photo']);
  assert.ok(out.every(a=>Number.isFinite(a.x)&&Number.isFinite(a.y)));
  assert.ok(Math.abs(out[0].x+out[1].x-1)<1e-8);
});
test('photo event includes the normalized thumb/index midpoint in wide and portrait feeds',()=>{
  for(const aspect of [16/9,9/16]){
    for(const variant of [hand('pinch'),mirror(hand('pinch'))]){
      const input=variant.map(p=>({...p,x:.5+(p.x-.5)/aspect}));
      const i=createGestureInterpreter(),actions=[];
      for(let t=0;t<600;t+=50)actions.push(...i.update([input],t,aspect).actions);
      assert.equal(actions.length,1);
      assert.equal(actions[0].type,'photo');
      assert.ok(Math.abs(actions[0].x-(input[4].x+input[8].x)/2)<1e-8);
      assert.ok(Math.abs(actions[0].y-(input[4].y+input[8].y)/2)<1e-8);
    }
  }
});
test('pointing rotation is continuous but only follows confirmed movement',()=>{
  const i=createGestureInterpreter();
  const actions=[];
  for(let t=0;t<500;t+=50) actions.push(...i.update([hand('point',t/5000)],t).actions);
  assert.ok(actions.length>1);assert.ok(actions.every(a=>a.type==='rotate'&&Number.isFinite(a.delta)&&Math.abs(a.delta)<=.3));
});
test('heart switches scene only after hold',()=>{
  const i=createGestureInterpreter();
  const actions=[];
  for(let t=0;t<700;t+=50) actions.push(...i.update([hand('thumbs-up')],t).actions);
  assert.deepEqual(actions,[{type:'mode',mode:'heart'}]);
});
test('controller construction does not ask for a camera',()=>{
  let requests=0;
  const fake={getUserMedia(){requests++;}};
  const c=createGestureController({video:{},mediaDevices:fake,onStatus(){},onAction(){}});
  assert.equal(requests,0);
  c.stop();
  assert.equal(requests,0);
});
test('permission denied is reported and can be retried without audio',async()=>{
  const constraints=[];
  const statuses=[];
  const mediaDevices={async getUserMedia(value){
    constraints.push(value);
    throw Object.assign(new Error('denied'),{name:'NotAllowedError'});
  }};
  const c=createGestureController({video:{},mediaDevices,onStatus:s=>statuses.push(s)});
  assert.equal(await c.start(),false);
  assert.equal(await c.start(),false);
  assert.equal(constraints.length,2);
  assert.ok(constraints.every(o=>o.audio===false));
  assert.ok(statuses.at(-1).includes('未获授权'));
});
test('stopping pending camera permission releases a granted stream',async()=>{
  let grant,stops=0;
  const track={stop(){stops++}};
  const stream={getTracks:()=>[track],getVideoTracks:()=>[track]};
  const mediaDevices={getUserMedia:()=>new Promise(resolve=>{grant=resolve})};
  const video={};
  const c=createGestureController({video,mediaDevices});
  const promise=c.start();
  c.stop();
  grant(stream);
  assert.equal(await promise,false);
  assert.equal(stops,1);
  assert.equal(c.active,false);
  assert.equal(video.srcObject,undefined);
});
test('concurrent start calls share permission request',async()=>{
  let grant,requests=0,stops=0;
  const track={stop(){stops++}};
  const stream={getTracks:()=>[track],getVideoTracks:()=>[track]};
  const mediaDevices={getUserMedia:()=>{requests++;return new Promise(resolve=>{grant=resolve})}};
  const c=createGestureController({video:{},mediaDevices});
  const one=c.start(),two=c.start();
  assert.equal(one,two);
  assert.equal(requests,1);
  c.stop();grant(stream);
  await one;
  assert.equal(stops,1);
});
test('brief missing landmarks do not rearm photo action',()=>{
  const i=createGestureInterpreter();
  let out=[];
  for(let t=0;t<600;t+=50)out.push(...i.update([hand('pinch')],t).actions);
  out.push(...i.update([],600).actions);
  for(let t=650;t<1200;t+=50)out.push(...i.update([hand('pinch')],t).actions);
  assert.deepEqual(out.map(a=>a.type),['photo']);
  assert.ok(Number.isFinite(out[0].x)&&Number.isFinite(out[0].y));
});
test('a stopped startup does not cancel a newer startup',async()=>{
  const grants=[],video={};let stoppedFirst=0,stoppedSecond=0;
  const track1={stop(){stoppedFirst++}},track2={stop(){stoppedSecond++}};
  const streams=[{getTracks:()=>[track1],getVideoTracks:()=>[track1]},{getTracks:()=>[track2],getVideoTracks:()=>[track2]}];
  const mediaDevices={getUserMedia:()=>new Promise(resolve=>grants.push(resolve))};
  const c=createGestureController({video,mediaDevices});
  const a=c.start();c.stop();const b=c.start();
  grants[0](streams[0]);await a;
  assert.equal(stoppedFirst,1);assert.equal(stoppedSecond,0);
  c.stop();grants[1](streams[1]);await b;
  assert.equal(stoppedSecond,1);
});
test('landmark aspect correction retains gestures on wide or narrow video',()=>{
  const aspect=16/9;
  const notPinching=hand('pinch');
  notPinching[4]={x:.28,y:.381,z:0};
  const normalized=notPinching.map(p=>({...p,x:p.x/aspect}));
  assert.equal(classifyGesture([normalized],.5,aspect).kind,'open');
  const portrait=9/16;
  const skinny=hand('fist').map(p=>({...p,x:p.x/portrait}));
  assert.equal(classifyGesture([skinny],.5,portrait).kind,'fist');
});
