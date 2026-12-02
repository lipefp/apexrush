import assert from 'node:assert/strict';
import fs from 'node:fs';
import {steeringCurve,inverseSteeringCurve,yawTarget,brakeBalanceLimit,createDrivingLoad,updateDrivingLoad,tyreCornerLoad,wheelCornerWear} from '../src/physics/driver-dynamics.js';
import {createFixedStep} from '../src/core/fixed-step.js';
for(const speed of [0,5,20,60,88,100])for(let i=-100;i<=100;i++){
 const s=i/100;assert(Math.abs(inverseSteeringCurve(steeringCurve(s,speed),speed)-s)<1e-12);
 const y=yawTarget(s,speed,28,7,1.06),max=Math.min(speed/7,.97*28/Math.max(speed,1));assert(Math.abs(y)<=max+1e-12);assert(Math.abs(y+yawTarget(-s,speed,28,7,1.06))<1e-12);
}
assert.equal(steeringCurve(1,88),1);assert(yawTarget(1,60,14,7)<yawTarget(1,60,28,7));assert.equal(yawTarget(1,20,28,7,1,true),-yawTarget(1,20,28,7));
for(const bias of [.45,.52,.56,.60]){const a=brakeBalanceLimit(.56,bias);assert(a>0&&a<=1.03);assert(brakeBalanceLimit(.56,bias,.5,.5)<a);}
assert(wheelCornerWear(2,1)>wheelCornerWear(2,0));assert(wheelCornerWear(-2,0)>wheelCornerWear(-2,1));assert.equal(wheelCornerWear(0,0),1);assert.equal(wheelCornerWear(0,1),1);assert.equal(tyreCornerLoad(0).amount,0);
function trial(hz){const load=createDrivingLoad(),clock=createFixedStep();let x=0,z=0,wear=[0,0,0,0];for(let i=0;i<hz*5;i++)clock.advance(1/hz,()=>{for(let j=0;j<2;j++){const dt=1/120,ox=x,oz=z;x+=9.81*dt;z-=4.905*dt;updateDrivingLoad(load,ox,oz,x,z,0,1,dt);for(let k=0;k<4;k++)wear[k]+=wheelCornerWear(load.lateralG,k)*dt;}});return {load,wear,ticks:clock.ticks};}
const base=trial(60);for(const hz of [30,50,144,240])assert.deepEqual(trial(hz),base);assert(Math.abs(base.load.lateralG-1)<1e-8);assert(Math.abs(base.load.longitudinalG+.5)<1e-8);
const game=fs.readFileSync('src/game.js','utf8'),body=game.slice(game.indexOf('function stepPlayer('),game.indexOf('function stepAI('));assert(body.includes('updateDrivingLoad(p.drivingLoad'));assert(body.includes('wheelCornerWear(p.drivingLoad.lateralG'));assert(!body.includes('Number(gLat)'));assert(body.includes('yawTarget(p.steer'));assert(body.includes('brakeBalanceLimit(frontLoadShare'));assert(!game.includes('steerSmooth * maxSteer'));
console.log('OK: curva de direção/inversa, limite de guinada, equilíbrio de frenagem, carga lateral por roda, cadência fixa 30–240 Hz (modelo de teste isolado), integração estática.');
