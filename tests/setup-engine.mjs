import assert from 'node:assert/strict';
import {normalizeSetup,setupValue,aeroAtSpeed,pressureGrip,topSpeedFactor,wearFactor,brakePressureFactor,engineBrakeFactor} from '../src/physics/setup-engine.js';
import {garageScreen,setupIndicators} from '../src/ui/screens/garage.js';
const n=normalizeSetup();
assert.deepEqual(n,{fw:6,rw:6,tp:22,bb:56,bp:100,eb:5,dp:50,dc:40,sf:10,sr:10,af:8,ar:8,hf:35,hr:55,sc:5,se:5,pfl:22,pfr:22,prl:22,prr:22,cf:-2.5,cr:-1.5,tf:.05,tr:.15});
for(let speed=0;speed<=100;speed++)assert.deepEqual(aeroAtSpeed(n,speed),{front:1,rear:1,mean:1});
for(const factor of [pressureGrip,topSpeedFactor,wearFactor,brakePressureFactor,engineBrakeFactor])assert.equal(factor(n),1);
const a=normalizeSetup({fw:10,rw:2}),b=normalizeSetup({fw:2,rw:10});
assert.equal(topSpeedFactor(a),topSpeedFactor(b));assert.equal(aeroAtSpeed(a,60).mean,aeroAtSpeed(b,60).mean);
assert(aeroAtSpeed(a,60).front>aeroAtSpeed(b,60).front);assert(aeroAtSpeed(a,60).rear<aeroAtSpeed(b,60).rear);
assert.equal(aeroAtSpeed(a,0).front,1);assert(aeroAtSpeed(a,30).front<aeroAtSpeed(a,60).front);
assert.equal(normalizeSetup({bp:-50,eb:99,fw:NaN,rw:'6'}).bp,70);assert.equal(setupValue('eb',99),10);assert.equal(setupValue('fw',NaN),6);assert.throws(()=>setupValue('__proto__',1));
assert.equal(brakePressureFactor(normalizeSetup({bp:70})),.7);assert(engineBrakeFactor(normalizeSetup({eb:10}))>1);assert(engineBrakeFactor(normalizeSetup({eb:1}))<1);
for(let fw=1;fw<=11;fw++)for(let rw=1;rw<=11;rw++)for(let v=0;v<=120;v+=5){const x=aeroAtSpeed(normalizeSetup({fw,rw}),v);assert(x.front>=.87&&x.front<=1.13&&x.rear>=.87&&x.rear<=1.13);}
console.log('OK: setup neutro, limites, asas independentes, pressão de freio e freio-motor.');
