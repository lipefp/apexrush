import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createSessionLifecycle,resetDriverSession} from '../src/core/session-lifecycle.js';
import {createOwnedResources,isolateMeshMaterials} from '../src/render/resource-lifecycle.js';
let id=0;const tasks=new Map(),stale=[];
const scope=createSessionLifecycle({schedule(fn){tasks.set(++id,fn);stale.push(fn);return id;},unschedule(i){tasks.delete(i);}});
let fired=0;
for(let i=0;i<100;i++){
 scope.later(()=>fired++,8000);const cancel=scope.later(()=>fired++,500);assert(cancel());assert(!cancel());
 scope.reset();assert.equal(tasks.size,0);assert.equal(scope.report().pending,0);
}
for(const f of stale)f();assert.equal(fired,0);
scope.later(()=>fired++,1);stale.at(-1)();stale.at(-1)();assert.equal(fired,1);assert.deepEqual(scope.report(),{generation:100,pending:0,scheduled:201,executed:1,cancelled:200});
const driver={inLim:true,inBox:true,boxDone:true,pitT:5,_pitDuration:8,_v66LapStart:30,_v66Best:67,_v66LapIndex:4,comp:2,skill:.8};resetDriverSession(driver,{lapIndex:-1});assert.deepEqual(driver,{inLim:false,inBox:false,boxDone:false,pitT:0,_pitDuration:0,_v66LapStart:null,_v66Best:Infinity,_v66LapIndex:-1,comp:2,skill:.8});
const registry=createOwnedResources();let disposed=0;const shared={dispose(){disposed++;}},a={},b={};registry.own(a,shared);registry.own(b,shared);registry.dispose(a);assert.equal(disposed,0);registry.dispose(b);assert.equal(disposed,1);
const template={glow:0,clone(){return {...this}},dispose(){disposed++;}},car1={material:template},car2={material:template};
for(let i=0;i<100;i++){isolateMeshMaterials(car1,a,registry);isolateMeshMaterials(car2,b,registry);const m=car1.material;isolateMeshMaterials(car1,a,registry);assert.equal(car1.material,m);car1.material.glow=1;assert.equal(car2.material.glow,0);assert.equal(template.glow,0);registry.dispose(a);registry.dispose(b);car1.material=car2.material=template;assert.equal(registry.report().active,0);}
assert.equal(disposed,201);assert.equal(registry.diagnostics().disposals,201);
const source=fs.readFileSync('src/game.js','utf8');const reset=source.slice(source.indexOf('function resetRace()'),source.indexOf('function showUI()'));for(const token of ['sessionLifecycle.reset()','closePitOverlay()','rearMirrors.dispose()','resetDriverSession(p)','resetDriverSession(a,'])assert(reset.includes(token));assert(source.includes('isolateMeshMaterials(disc,model,ownedResources)'));assert(source.includes('ownedResources.dispose(c.glbModel)'));assert(source.includes('sessionLifecycle.later(() => { if (state === ST.PLAYING && !QUALI.active)'));
console.log('OK: 100 resets, 200 callbacks antigos cancelados, 100 ciclos de materiais isolados, referências compartilhadas e integração estática do reset.');
