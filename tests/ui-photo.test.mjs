import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as ui from '../dist/ui.mjs';

const deferred = () => {
  let resolve;
  const promise=new Promise(r=>{resolve=r});
  return {promise,resolve};
};
function widget(){
  const events=new Map(), classes=new Set(), animations=[];
  const element={
    open:false, hidden:false, disabled:false, src:'', textContent:'', alt:'', animations,
    classList:{add:x=>classes.add(x),remove:x=>classes.delete(x),contains:x=>classes.has(x)},
    addEventListener(type,fn){if(!events.has(type))events.set(type,[]);events.get(type).push(fn)},
    fire(type,event={}){for(const fn of events.get(type)||[])fn({target:this,preventDefault(){},stopPropagation(){},...event})},
    showModal(){this.open=true}, close(){this.open=false;this.fire('close')},
    getBoundingClientRect(){return {left:10,top:10,width:500,height:400}},
    animate(frames,options){const d=deferred();const a={frames,options,finished:d.promise,finish:d.resolve,cancel:d.resolve};animations.push(a);return a},
    focus(){this.focused=true}, decode(){return Promise.resolve()}, isConnected:true
  };
  return element;
}
function harness(reduce=false){
  assert.equal(typeof ui.createPhotoViewer,'function');
  const dialog=widget(), primary=widget(), incoming=widget(), caption=widget(), prev=widget(), next=widget(), stage=widget(), closeButton=widget(), trigger=widget(), messages=[];
  const viewer=ui.createPhotoViewer({dialog,primary,incoming,caption,prev,next,stage,closeButton,emit:(name)=>messages.push(name),reducedMotion:()=>reduce,activeElement:()=>trigger,readStyle:()=>({opacity:'1',transform:'none'})});
  viewer.setPhotoCount(3);
  return {viewer,dialog,primary,incoming,caption,prev,next,stage,closeButton,trigger,messages};
}
const a={id:'a',url:'blob:a',name:'A'}, b={id:'b',url:'blob:b',name:'B'}, c={id:'c',url:'blob:c',name:'C'};
const flush=()=>new Promise(resolve=>setImmediate(resolve));

test('opening and closing use the current projected scene anchor and restore focus',async()=>{
  const h=harness();
  let anchor={x:10,y:20,width:50,height:40};
  const calls=[];
  h.viewer.setPhotoAnchorResolver(id=>{calls.push(id);return anchor;});
  h.viewer.show(a);
  assert.equal(h.dialog.open,true);
  assert.equal(h.primary.src,a.url);
  assert.match(h.dialog.animations[0].frames[0].transform,/translate\(-225px,-170px\) scale\(0.1\)/);
  anchor={x:100,y:300,width:60,height:48};
  const closing=h.viewer.closePhoto();
  assert.match(h.dialog.animations.at(-1).frames.at(-1).transform,/translate\(-130px,114px\) scale\(0.12\)/);
  assert.deepEqual(calls,['a','a']);
  assert.equal(h.dialog.open,true);
  assert.equal(h.viewer.isPhotoOpen(),false);
  h.dialog.animations.at(-1).finish();
  await closing;
  assert.equal(h.dialog.open,false);
  assert.equal(h.trigger.focused,true);
});

test('photo switch decodes first, retracts old to its anchor, then expands new from its own anchor',async()=>{
  const h=harness();
  const calls=[];
  h.viewer.setPhotoAnchorResolver(id=>{
    calls.push(id);
    return id==='a'?{x:10,y:20,width:50,height:40}:{x:400,y:300,width:60,height:48};
  });
  h.viewer.show(a);
  const load=deferred();
  h.incoming.decode=()=>load.promise;
  const changing=h.viewer.show(b);
  assert.equal(h.primary.src,a.url);
  assert.equal(h.dialog.animations.length,1);
  load.resolve();await flush();await flush();
  assert.equal(h.primary.src,a.url);
  assert.match(h.dialog.animations.at(-1).frames.at(-1).transform,/translate\(-225px,-170px\) scale\(0.1\)/);
  h.dialog.animations.at(-1).finish();
  await flush();await flush();
  assert.equal(h.primary.src,b.url);
  assert.match(h.dialog.animations.at(-1).frames[0].transform,/translate\(170px,114px\) scale\(0.12\)/);
  h.dialog.animations.at(-1).finish();
  await changing;
  assert.equal(h.caption.textContent,b.name);
  assert.equal(h.incoming.hidden,true);
  assert.deepEqual(calls,['a','a','b']);
});

test('a rapid new photo cancels a stale animation and reduced motion skips animation',async()=>{
  const h=harness();
  h.viewer.show(a);const closing=h.viewer.closePhoto();
  const next=h.viewer.show(c);await flush();await flush();
  h.dialog.animations.at(-1).finish();await flush();await flush();
  h.dialog.animations.at(-1).finish();
  await next;await closing;
  assert.equal(h.dialog.open,true);assert.equal(h.primary.src,c.url);
  const r=harness(true);
  r.viewer.show(a);await r.viewer.show(b);
  assert.equal(r.primary.src,b.url);assert.equal(r.dialog.animations.length,0);
  await r.viewer.closePhoto();assert.equal(r.dialog.open,false);
});

test('buttons and left/right keys route navigation without an independent photo index',()=>{
  const h=harness(true);
  h.viewer.show(a);
  h.next.fire('click');h.prev.fire('click');
  h.dialog.fire('keydown',{key:'ArrowRight'});h.dialog.fire('keydown',{key:'ArrowLeft'});
  assert.deepEqual(h.messages,['photo-next','photo-prev','photo-next','photo-prev']);
  h.viewer.setPhotoCount(1);assert.equal(h.next.disabled,true);assert.equal(h.prev.disabled,true);
});

test('a superseded image decode cannot overwrite a newer photo',async()=>{
  const h=harness(true);
  h.viewer.show(a);
  const first=deferred(),second=deferred();
  h.incoming.decode=()=>first.promise;
  const bRequest=h.viewer.show(b);
  h.incoming.decode=()=>second.promise;
  const cRequest=h.viewer.show(c);
  second.resolve();await cRequest;
  assert.equal(h.primary.src,c.url);
  first.resolve();await bRequest;
  assert.equal(h.primary.src,c.url);
});

test('touch swipes navigate only horizontal drags; keyboard Escape closes',async()=>{
  const h=harness(true);
  h.viewer.show(a);
  h.stage.fire('pointerdown',{pointerType:'touch',pointerId:1,clientX:100,clientY:100});
  h.stage.fire('pointerup',{pointerId:1,clientX:35,clientY:102});
  h.stage.fire('pointerdown',{pointerType:'touch',pointerId:2,clientX:50,clientY:100});
  h.stage.fire('pointerup',{pointerId:2,clientX:54,clientY:25});
  assert.deepEqual(h.messages,['photo-next']);
  h.dialog.fire('keydown',{key:'Escape'});
  await flush();await flush();
  assert.equal(h.dialog.open,false);
});
