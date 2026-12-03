import assert from 'node:assert/strict';
import {normalizeSetup,setSetupParameter,pressureGrip,wearFactor} from '../src/physics/setup-engine.js';
import {tyreSetupCalibration as cal,tyreSetupFactors as f,tyreWearAt,tyreHeatAt} from '../src/physics/tyre-setup.js';
const s=normalizeSetup();const c=cal(s);
assert.deepEqual(c.pressures,[22,22,22,22]);assert.deepEqual(c.grip,[1,1,1,1]);assert.equal(pressureGrip(s),1);assert.equal(wearFactor(s),1);
for(let v=0;v<=100;v+=5)for(let steer=-1;steer<=1;steer+=.25){const r=f(c,v,steer);for(const k of ['front','rear','frontBrake','rearBrake','yaw','drag'])assert.equal(r[k],1);}
for(let i=0;i<4;i++){assert.equal(tyreWearAt(c,i),1);assert.equal(tyreHeatAt(c,i),0);}
const old=normalizeSetup({tp:24});assert.deepEqual(cal(old).pressures,[24,24,24,24]);
setSetupParameter(old,'pfl',19.3);assert.equal(old.pfl,19.3);assert.equal(old.pfr,24);assert.deepEqual(normalizeSetup(JSON.parse(JSON.stringify(old))),old);
const d=cal(old);assert.notEqual(f(d,60,.8,3).front,f(d,60,.8,-3).front);assert.notEqual(d.grip[0],d.grip[1]);assert(tyreHeatAt(d,0)>tyreHeatAt(d,1));assert.notEqual(f(d,60,.8).front,f(d,60,.8).rear);
setSetupParameter(old,'tp',23);assert.deepEqual(cal(old).pressures,[23,23,23,23]);
const cam=cal(normalizeSetup({cf:-3.5}));assert(f(cam,60,1).front>1);assert(f(cam,60,0).frontBrake<1);assert.equal(f(cam,60,1).rear,1);
const toe=cal(normalizeSetup({tf:.2}));assert(f(toe,60,1).yaw>1);assert(f(toe,60,1).drag<1);
let count=0;for(const p of [19,22,26])for(const cf of [-3.5,-2.5,-1])for(const cr of [-2.5,-1.5,-.5])for(const tf of [0,.05,.2])for(const tr of [0,.15,.3])for(const v of [0,20,60,100]){const x=cal(normalizeSetup({pfl:p,pfr:26,prl:19,prr:p,cf,cr,tf,tr}));for(const k of Object.values(f(x,v,1,3)))assert(Number.isFinite(k)&&k>=0&&k<=1.11);count++;}
console.log(`OK: tyre setup, neutral factors, save migration, individual pressures, axle geometry, ${count} bounded scenarios.`);

const {readFileSync}=await import("node:fs");const game=readFileSync(new URL("../src/game.js",import.meta.url),"utf8");for(const marker of ["tyreTuning.front","tyreTuning.rear","tyreTuning.frontBrake","tyreTuning.rearBrake","tyreWearAt(tyreSetupCache,wi)","tyreHeatAt(tyreSetupCache,i)","normalizeSetup(c)","setSetupParameter(SETUP,s,v)","coldPressurePsi:"])assert(game.includes(marker));
