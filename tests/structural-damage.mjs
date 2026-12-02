import assert from 'node:assert/strict';
import {newDamage,impactPlan,applyImpactPlan,damageState,drsFunctional} from '../src/physics/structural-damage.js';
assert.equal(impactPlan(2,0,1),null);assert.equal(impactPlan(30,NaN,1),null);assert.equal(impactPlan(30,0,0),null);
const f=impactPlan(40,0,1);assert.equal(f.frontWing[0],f.frontWing[1]);assert(f.frontWing[0]>.6);assert.deepEqual(f.rearWing,[0,0]);
const rear=impactPlan(40,0,-1);assert.equal(rear.rearWing[0],rear.rearWing[1]);assert(rear.rearWing[0]>.7);assert.deepEqual(rear.frontWing,[0,0]);
const side=impactPlan(45,1,0);assert.equal(side.wheel[0],side.wheel[2]);assert.equal(side.wheel[1],0);assert.equal(side.wheel[3],0);assert.deepEqual(side.frontWing,[0,0]);
const hit=impactPlan(45,-1,0,0,-1);assert(hit.wheel[3]>.82);assert(hit.wheel[1]<.4);assert.equal(hit.wheel[0],0);
assert.deepEqual(impactPlan(40,1,0,Math.PI/2).frontWing.map(x=>Math.round(x*100)),f.frontWing.map(x=>Math.round(x*100)));
const r={_v610Damage:newDamage(),fwd:0};assert(drsFunctional(r));applyImpactPlan(r._v610Damage,rear);assert(damageState(r).rearLost);assert(!drsFunctional(r));applyImpactPlan(r._v610Damage,hit);assert(damageState(r).criticalWheels[3]);r._v610Damage=null;assert(drsFunctional(r));assert(!damageState(r).criticalWheels.some(Boolean));
for(let i=0;i<1000;i++){const d=newDamage(),a=i*.618;const p=impactPlan(3+i%75,Math.cos(a),Math.sin(a),i*.019,i%3-1);for(let j=0;j<5;j++)applyImpactPlan(d,p);assert(Object.values(d).flat().every(x=>Number.isFinite(x)&&x>=0&&x<=1));}
console.log('OK: impactos frontal/traseiro simétricos, colisão lateral por eixo, DRS indisponível após perda, reparo, 1000 impactos isolados.');
// Validate the legacy engine's actual glue, not just the standalone arithmetic.
import fs from 'node:fs';
import {DAMAGE_LIMITS} from '../src/physics/structural-damage.js';
const source=fs.readFileSync('src/game.js','utf8');
const legacy=source.slice(source.indexOf('function addDamage('),source.indexOf('function v610Diagnosis('));
const player={h:0,pitT:0,drs:true,drsElig:true},messages=[];
const engine=new Function('newDamage','impactPlan','applyImpactPlan','damageState','player','radio','showMsg','spawnDebris',legacy+'\nreturn {v610Impact,v610Effects,v610Peak};')(newDamage,impactPlan,applyImpactPlan,damageState,player,(m)=>messages.push(m),()=>{},()=>{});
const healthy=engine.v610Effects(player);assert.equal(healthy.front,1);assert.equal(healthy.rear,1);engine.v610Impact(player,40,0,1,1);assert.equal(player.dmgL,player.dmgR);assert(player.fwd>=DAMAGE_LIMITS.frontWing);assert(engine.v610Effects(player).front<healthy.front);engine.v610Impact(player,40,0,-1,-1);assert.equal(player.drs,false);assert.equal(player.drsElig,false);assert(damageState(player).rearLost);engine.v610Impact(player,45,1,0,1);assert(messages.some(m=>m.includes('Suspensão quebrada')));assert(engine.v610Effects(player).cap<=8);console.log('OK: integração real das funções extraídas do game.js, danos, bloqueio DRS, efeito de grip e aviso de suspensão.');
