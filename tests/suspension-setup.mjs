import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeSetup} from '../src/physics/setup-engine.js';
import {suspensionCalibration as c,suspensionFactors as f,suspensionVisual as v,NEUTRAL_SUSPENSION} from '../src/physics/suspension-setup.js';
const n=c(normalizeSetup());assert.deepEqual(n,NEUTRAL_SUSPENSION);
for(const speed of [0,5,15,40,60,100])for(const steer of [-1,-.5,0,.5,1])for(const g of [-4,0,4])for(const kerb of [false,true])for(const offroad of [false,true]){
 const a=f(n,speed,steer,g,kerb,offroad);assert.equal(a.front,1);assert.equal(a.rear,1);assert.equal(a.yawResponse,1);
 for(const z of [c({sf:1,sr:20,af:1,ar:15,hf:20,hr:80,sc:1,se:10}),c({sf:20,sr:1,af:15,ar:1,hf:50,hr:30,sc:10,se:1})]){
  const b=f(z,speed,steer,g,kerb,offroad);assert(b.front>=.85&&b.front<=1.10);assert(b.rear>=.85&&b.rear<=1.10);assert(b.yawResponse>=.82&&b.yawResponse<=1.18);assert.deepEqual(b,f(z,speed,-steer,-g,kerb,offroad));
 }
}
assert.deepEqual(v(n,true,true),{spring:1,damping:1,pitch:1,roll:1});assert.deepEqual(v(n,false,false),{spring:1,damping:1,pitch:1,roll:1});
const hard=c({sf:20}),soft=c({sf:1});assert(f(hard,40,1,2,true).front<f(soft,40,1,2,true).front);assert.equal(f(hard,40,1,2,true).rear,1);assert(v(hard,true,true).spring>v(soft,true,true).spring);
assert(f(c({af:15}),40,1,2).front<f(c({af:1}),40,1,2).front);assert.equal(f(c({af:15}),40,1,2).rear,1);
assert(f(c({hf:30}),60,0,0).front>1);assert.equal(f(c({hf:30}),0,0,0).front,1);assert(f(c({hf:50}),60,0,0).front<1);
assert(v(c({sc:10}),true,true).damping>1);assert.equal(v(c({sc:10}),true,false).damping,1);
assert(v(c({se:10}),false,false).damping>1);assert.equal(v(c({se:10}),false,true).damping,1);
const game=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');for(const marker of ['suspension.front','suspension.rear','suspension.yawResponse','suspensionVisual(rideSetup','suspension:player.suspensionMeasured','...(apxNet.priorSetup||SETUP), bb: apxNet.priorSetup?.bb??brakeBias'])assert(game.includes(marker));
console.log('OK: 360 neutral scenarios, bounded axle effects, symmetry, ride-height proxy, spring/damper effects and integration contracts.');
