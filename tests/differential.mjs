import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeSetup} from '../src/physics/setup-engine.js';
import {differentialFactors as f} from '../src/physics/differential.js';
const neutral=normalizeSetup(),lo=normalizeSetup({dp:10,dc:10}),hi=normalizeSetup({dp:100,dc:100});
for(const v of [0,2,5,15,40,80,100])for(const t of [0,.2,.5,1])for(const b of [0,.5,1])for(const steer of [-1,-.5,0,.5,1])for(const g of [-4,0,4]){
 const n=f(neutral,v,t,b,steer,g);assert.equal(n.yaw,1);assert.equal(n.rearGrip,1);assert.equal(n.drive,1);
 for(const s of [lo,hi]){const x=f(s,v,t,b,steer,g);assert(x.yaw>=.90&&x.yaw<=1.07);assert(x.rearGrip>=.94&&x.rearGrip<=1.06);assert(x.drive>=.96&&x.drive<=1.05);assert.deepEqual(x,f(s,v,t,b,-steer,-g));const r=f(s,v,t,b,steer,g,true);assert.equal(r.yaw,1);assert.equal(r.rearGrip,1);assert.equal(r.drive,1);}
}
const a=f(lo,40,1,0,1,2),b=f(hi,40,1,0,1,2);assert(b.drive>a.drive&&b.yaw<a.yaw&&b.rearGrip<a.rearGrip);
const c=f(lo,40,0,1,1,2),d=f(hi,40,0,1,1,2);assert.equal(c.drive,d.drive);assert(d.yaw<c.yaw&&d.rearGrip>c.rearGrip);
for(const s of [lo,hi]){const n=f(s,40,1,0,0,0);assert.equal(n.drive,1);assert.equal(n.yaw,1);assert.equal(n.rearGrip,1);}
assert.deepEqual(f({},NaN,NaN,NaN,NaN,NaN),{yaw:1,rearGrip:1,drive:1,on:0,off:0});
const game=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');for(const marker of ['differential.yaw','differential.rearGrip','differential.drive','...(apxNet.priorSetup||SETUP), bb: apxNet.priorSetup?.bb??brakeBias','differential:player.differentialMeasured'])assert(game.includes(marker));
console.log('OK: 1260 neutral scenarios; bounded power/coast factors, symmetry, straight/reverse neutrality and integration contracts.');
