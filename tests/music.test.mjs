import test from 'node:test';
import assert from 'node:assert/strict';
import {setupMusic} from '../dist/music.mjs';
function fixture(){
 const listeners={};let plays=0,pauses=0;
 const audio={volume:1,paused:true,muted:false,loop:false,
  play(){plays++;this.paused=false;return Promise.resolve()},pause(){pauses++;this.paused=true}};
 const mk=()=>({attrs:{},setAttribute(k,v){this.attrs[k]=v},addEventListener(k,f){this[k]=f}});
 const open=mk(),toggle=mk(),volume=mk(),output=mk();
 let nodes={'winter-music':audio,'opening-music':open,'music-toggle':toggle,'music-volume':volume,'music-volume-value':output};
 const doc={getElementById:id=>nodes[id],addEventListener:(k,f)=>listeners[k]=f};
 const api=setupMusic(doc);
 return {audio,open,toggle,volume,output,api,plays:()=>plays,pauses:()=>pauses,click:id=>listeners.click?.({target:{closest:()=>({id})}}),key:key=>listeners.keydown?.({key})};
}
test('music waits for manual opening and keeps looping',()=>{let f=fixture();assert.equal(f.plays(),0);assert.equal(f.audio.loop,true);f.click('opening-enter');assert.equal(f.plays(),1);f.click('opening-skip');assert.equal(f.plays(),1)});
test('muting before opening prevents playback; toggling later resumes',()=>{let f=fixture();f.open.click();f.click('opening-envelope');assert.equal(f.plays(),0);f.toggle.click();assert.equal(f.plays(),1);f.toggle.click();assert.equal(f.pauses(),1);assert.equal(f.audio.muted,true)});
test('volume and accessibility state are synchronized',()=>{let f=fixture();assert.equal(f.audio.volume,.45);f.volume.value='.2';f.volume.input();assert.equal(f.audio.volume,.2);assert.equal(f.output.textContent,'20%');f.toggle.click();assert.equal(f.toggle.attrs['aria-pressed'],'false')});
