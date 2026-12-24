import test from 'node:test';
import assert from 'node:assert/strict';
import {makeLetterLink,readLetterLink,limitLetter,MAX_LETTER_LENGTH} from '../dist/letter-share.mjs';
test('shared link contains only the user-authored letter in its fragment; Unicode and linebreaks roundtrip',()=>{
 const original='亲爱的你，\n雪落时愿你幸福。🎄';
 const link=makeLetterLink('https://example.test/?v=11#old',original);
 assert.equal(new URL(link).search,'?v=11');
 assert.match(new URL(link).hash,/^#letter=[A-Za-z0-9_-]+$/);
 assert.equal(readLetterLink(link),original);
});
test('bad or absent fragments remain safe and normal letters are bounded',()=>{
 assert.equal(readLetterLink('https://example.test/#letter=*&bad'),null);
 assert.equal(readLetterLink('https://example.test/'),null);
 assert.equal(Array.from(limitLetter('🎄'.repeat(1000))).length,MAX_LETTER_LENGTH);
 assert.equal(readLetterLink(makeLetterLink('https://example.test/', '<script>alert(1)</script>')), '<script>alert(1)</script>');
});
test('five local sample photos are available to try without uploading private pictures',async()=>{
 const {readFileSync,existsSync}=await import('node:fs');
 const app=readFileSync(new URL('../dist/app.mjs',import.meta.url),'utf8');
 const files=Array.from(app.matchAll(/\{file:'([^']+\.jpg)', name:'示例/g),m=>m[1]);
 assert.equal(files.length,5);
 for(const file of files)assert.ok(existsSync(new URL('../dist/samples/'+file,import.meta.url)));
});
test('recipient opens the shared letter automatically and can regenerate it',async()=>{
 const {setupPersonalLetter}=await import('../dist/letter-share.mjs');
 const elements={};for(const id of ['letter-content','letter-share','letter-compose','letter-count','letter-share-status'])elements[id]={value:'',textContent:'',events:{},addEventListener(type,fn){this.events[type]=fn;}};
 const preview={textContent:''},text='此刻想念你。🎄';
 const doc={getElementById:id=>elements[id],querySelector:()=>preview};
 let copied; const win={location:{href:makeLetterLink('https://example.test/',text)},navigator:{clipboard:{async writeText(link){copied=link;}}}};
 setupPersonalLetter({document:doc,window:win});
 assert.equal(elements['letter-content'].value,text);
 assert.equal(elements['letter-compose'].open,true);
 assert.equal(preview.textContent,text);
 assert.equal(elements['letter-count'].textContent,Array.from(text).length+'/300');
 await elements['letter-share'].events.click();
 assert.equal(readLetterLink(copied),text);
 assert.match(elements['letter-share-status'].textContent,/已复制/);
});
test('author credit is visible as exact requested attribution and anti-resale notice',async()=>{
 const {readFileSync}=await import('node:fs');
 const html=readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');
 assert.match(html,/<small class="creator-credit">由抖音九燚原创分享，禁止倒卖<\/small>/);
});
