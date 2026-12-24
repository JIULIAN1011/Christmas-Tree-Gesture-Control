import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const app=readFileSync(new URL('../dist/app.mjs',import.meta.url),'utf8');
test('opening initialized after starting main tree scene, independent of camera',()=>{
 assert.match(app,/import\s*\{\s*startOpening\s*\}\s*from '\.\/opening\.mjs'/);
 const init=app.indexOf('startOpening({renderer:scene});');
 assert.ok(init>app.indexOf("ui.setMode('tree');"));
 assert.ok(init>app.indexOf('scene=createScene'));
 assert.doesNotMatch(app.slice(init,init+100),/gesture\.start\(/);
});
test('opaque opening avoids continuously painting the hidden particle scene',()=>{
 const scene=readFileSync(new URL('../dist/scene.mjs',import.meta.url),'utf8');
 const intro=readFileSync(new URL('../dist/opening.mjs',import.meta.url),'utf8');
 assert.equal((scene.match(/if\(document\.body\?\.dataset\.opening==='true'\)return;/g)||[]).length,2);
 assert.match(intro,/state\.backgroundAlpha<1.*dataset\.opening='revealing'/);
});

test('opening forwards reveal directly to the existing renderer, never draws a second tree',()=>{
 const intro=readFileSync(new URL('../dist/opening.mjs',import.meta.url),'utf8');
 assert.match(intro,/renderer\?\.setOpeningReveal\?\.\(/);
 assert.match(intro,/renderer\?\.getOpeningProjection/);
 assert.doesNotMatch(intro,/createOpeningParticles|openingParticleAt/);
 assert.match(intro,/renderer\?\.setOpeningReveal\?\.\(null\)/);
});
