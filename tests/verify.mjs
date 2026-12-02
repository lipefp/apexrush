import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
const manifest=JSON.parse(fs.readFileSync('public/assets/manifest.json','utf8'));
assert.equal(manifest.length,17);
for(const a of manifest){const b=fs.readFileSync('public/assets/'+a.path);assert.equal(b.length,a.bytes);assert.equal(crypto.createHash('sha256').update(b).digest('hex'),a.sha256);if(a.path.endsWith('.glb'))assert.equal(b.toString('ascii',0,4),'glTF');}
for(const f of ['src/game.js','src/main.js','src/assets.js','public/boot.js','serve.mjs','vite.config.js','src/core/scheduler.js'])execFileSync(process.execPath,['--check',f]);
const game=fs.readFileSync('src/game.js','utf8');assert(!/data:[^,]+;base64,/.test(game));assert(!game.includes('requestAnimationFrame(rlLoop)'));assert(!game.includes('requestAnimationFrame(crewLoop)'));
console.log('OK: 17 assets íntegros; sintaxe JS; sem base64; loops auxiliares integrados.');

assert(!game.includes('setInterval('));
const {createFrameScheduler}=await import('../src/core/scheduler.js');
let t=0, hits=0, errors=0;
const timer=createFrameScheduler({now:()=>t,onError:()=>errors++});
const id=timer.every(()=>hits++,100);
t=99;timer.tick();assert.equal(hits,0);
t=100;timer.tick();assert.equal(hits,1);
t=5000;timer.tick();assert.equal(hits,2); // no burst after suspended tab
timer.tick();assert.equal(hits,2);timer.cancel(id);t=9000;timer.tick();assert.equal(hits,2);
timer.every(()=>{throw Error('test');},10);timer.every(()=>hits++,10);t+=10;timer.tick();assert.equal(errors,1);assert.equal(hits,3);
console.log('OK: scheduler, cancelamento, isolamento de falha e retomada sem rajada.');
