import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as opening from '../dist/opening.mjs';

test('initial envelope is fully visible, then opens, sheds particles and reveals the real scene',()=>{
  const first=opening.openingState(0);
  assert.equal(first.envelopeAlpha,1);assert.equal(first.flap,0);assert.equal(first.backgroundAlpha,1);
  const opened=opening.openingState(2.3);
  assert.ok(opened.flap>.9);assert.ok(opened.letter>.5);assert.ok(opened.glow>.25);
  const final=opening.openingState(opening.OPENING_DURATION);
  assert.equal(final.envelopeAlpha,0);assert.equal(final.backgroundAlpha,0);assert.equal(final.finished,true);
});
test('closed envelope waits indefinitely until explicitly clicked; normal speed and skip are idempotent',()=>{
  const clock=opening.createOpeningPlayback();
  clock.advance(60000);assert.equal(clock.seconds,0);assert.equal(clock.started,false);
  clock.start();clock.advance(1000);assert.equal(clock.seconds,1);
  clock.start();clock.advance(1500);assert.equal(clock.seconds,2.5);
  clock.skip();assert.equal(clock.seconds,opening.OPENING_DURATION);
  clock.advance(1000);assert.equal(clock.seconds,opening.OPENING_DURATION);
  assert.ok(opening.OPENING_DURATION>=9);
});
test('star follows the real spiral and settles on the crown, lighting particles from bottom to top',()=>{
  const frame={scene:{x:0,y:0,width:1200,height:800},envelope:{x:390,y:280,width:420,height:250}};
  const bottom=opening.openingStarAt(3.5,frame),middle=opening.openingStarAt(5.8,frame),top=opening.openingStarAt(9,frame);
  assert.ok(bottom.y>middle.y&&middle.y>top.y);
  assert.ok(bottom.progress<.1&&middle.progress>.25&&middle.progress<.75&&top.progress>.95);
  const lower=opening.openingRevealAt(4.5),upper=opening.openingRevealAt(8.5);
  assert.ok(lower.progress>.1&&lower.progress<.4);assert.ok(upper.progress>=.99);
  assert.equal(opening.openingRevealAt(0).progress,0);
  assert.equal(opening.openingRevealAt(9.2).crownVisibility,1);
  assert.deepEqual(opening.openingRevealAt(10).crownPoint,[0,2.7,0]);
});
test('opening uses main-scene viewport projection rather than a second camera',()=>{
  const point=[0,2.7,0];
  const frame={scene:{x:0,y:0,width:1200,height:800},envelope:{x:390,y:280,width:420,height:250},project(p){return {x:530+p[0]*100,y:410-p[1]*100,scale:100}}};
  const star=opening.openingStarAt(9.2,frame);
  assert.equal(star.x,530);assert.equal(star.y,140);
});
test('intro markup covers scene on initial paint and has explicit rapid open and skip controls',()=>{
  const html=readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');
  assert.match(html,/<link rel="stylesheet" href="\.\/opening\.css">/);
  assert.match(html,/<section id="letter-opening"[^>]*style="[^"]*position:fixed[^"]*"/);
  assert.ok(html.indexOf('id="letter-opening"')<html.indexOf('class="experience"'));
  assert.match(html,/<div class="experience" inert>/);
  assert.match(html,/id="opening-enter"[^>]*>拆开来信/);
  assert.match(html,/id="opening-skip"[^>]*>跳过片头/);
  assert.match(html,/<audio id="winter-music"[^>]*loop/);
  assert.doesNotMatch(html,/<audio[^>]*autoplay/);
});
test('reduced-motion retains manual opening then reveals scene without animation',()=>{
  const overlay={hidden:false,style:{setProperty(){}},setAttribute(){},contains(){return false;}};
  const experience={inert:true,removeAttribute(name){assert.equal(name,'inert');this.inert=false;}};
  let click; const enter={addEventListener(type,fn){if(type==='click')click=fn;}};
  const doc={getElementById(id){return id==='letter-opening'?overlay:id==='opening-enter'?enter:null;},querySelector:s=>s==='.experience'?experience:null,body:{dataset:{opening:'true'}},activeElement:null};
  const win={matchMedia:()=>({matches:true}),requestAnimationFrame:()=>assert.fail('reduced motion must not animate')};
  const controller=opening.startOpening({document:doc,window:win});
  assert.equal(overlay.hidden,false);assert.equal(experience.inert,true);assert.equal(controller.finished,false);
  click();assert.equal(overlay.hidden,true);assert.equal(experience.inert,false);assert.equal(controller.finished,true);
});
