import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as ui from '../dist/ui.mjs';

const html = readFileSync(new URL('../dist/index.html', import.meta.url),'utf8');
const css = readFileSync(new URL('../dist/style.css', import.meta.url),'utf8');

test('raw capture video is invisible from initial HTML, with a separate black skeleton canvas',()=>{
  const video = html.match(/<video\b[^>]*id="camera-preview"[^>]*>/)?.[0];
  assert.ok(video);
  assert.match(video,/aria-hidden="true"/);
  assert.match(video,/style="[^"]*opacity:0/);
  assert.match(video,/pointer-events:none/);
  assert.match(video,/position:absolute/);
  assert.match(video,/disablepictureinpicture/);
  assert.doesNotMatch(video,/display:none/);
  assert.match(css,/\.camera-picture video\{[^}]*opacity:0/);
  assert.match(css,/#hand-skeleton\{[^}]*background:#000/);
  assert.match(html,/<canvas[^>]*id="hand-skeleton"[^>]*aria-label="[^"]*骨架[^"]*"/);
});

test('internal ring key is presented to the user as a Christmas peace apple',()=>{
  assert.match(html,/data-mode="ring" aria-label="平安果"[^>]*><svg><use href="#i-apple"\/><\/svg><span>平安果<\/span>/);
  assert.match(html,/单手比耶 · 平安果/);
  assert.match(html,/竖拇指 · 爱心/);
  assert.doesNotMatch(html,/V 字星环/);
});

function fakeContext(){
  const calls=[];
  const ctx={calls,fillStyle:'',strokeStyle:''};
  for(const method of ['save','restore','beginPath','rect','clip','moveTo','lineTo','arc','stroke','fill']){
    ctx[method]=(...args)=>calls.push([method,...args]);
  }
  ctx.fillRect=(...args)=>calls.push(['fillRect',ctx.fillStyle,...args]);
  ctx.drawImage=()=>assert.fail('skeleton preview must never present source imagery');
  return ctx;
}

test('no valid hand landmarks produce a black blank preview only',()=>{
  const ctx=fakeContext();
  assert.equal(typeof ui.drawHandSkeleton,'function');
  ui.drawHandSkeleton(ctx,[],200,150,640,480);
  assert.deepEqual(ctx.calls,[['fillRect','#000',0,0,200,150]]);
});

test('hand points are mirrored, source aspect is letterboxed, and joints use geometry only',()=>{
  const ctx=fakeContext();
  const hand=Array.from({length:21},()=>({x:.75,y:.5}));
  hand[0]={x:.1,y:.25};hand[1]={x:.2,y:.75};
  ui.drawHandSkeleton(ctx,[hand],200,200,640,480);
  assert.deepEqual(ctx.calls.find(call=>call[0]==='rect'),['rect',0,25,200,150]);
  assert.deepEqual(ctx.calls.find(call=>call[0]==='moveTo'),['moveTo',180,62.5]);
  assert.deepEqual(ctx.calls.find(call=>call[0]==='lineTo'),['lineTo',160,137.5]);
  assert.equal(ctx.calls.filter(call=>call[0]==='arc').length,21);
});

test('sample photos have explicit clear/reload controls and are identified as samples',()=>{
  const script=readFileSync(new URL('../dist/ui.mjs', import.meta.url),'utf8');
  assert.match(html,/<button[^>]*id="sample-clear"[^>]*hidden[^>]*>清除示例<\/button>/);
  assert.match(html,/<button[^>]*id="sample-load"[^>]*>载入示例<\/button>/);
  assert.match(script,/photo\.sample === true/);
  assert.match(script,/emit\('clear-samples'\)/);
  assert.match(script,/emit\('load-samples'\)/);
});
