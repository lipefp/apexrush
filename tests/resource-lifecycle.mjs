import assert from 'node:assert/strict';
import {createOwnedResources,restoreDamageVisual} from '../src/render/resource-lifecycle.js';
let freed=0;const registry=createOwnedResources(),shared={dispose(){throw Error('shared resource must not be disposed')}};
const resource=()=>({dispose(){freed++}}),vec=v=>({v,copy(q){this.v=q.v;return this;}});
const model={},base={v:0},wing={visible:false,position:vec(5),rotation:vec(9),scale:vec(3)},tire={scale:vec(4)},pivot={position:vec(5),rotation:vec(5)};
for(let i=0;i<20;i++){
 const geo=registry.own(model,resource()),mat=registry.own(model,resource());let removed=false;
 const wheel={w:{pivot,tireMesh:tire},p:base,rot:base,tire:{v:1},cable:{geometry:geo,material:mat,removeFromParent(){removed=true;}}};
 const cache={model,parts:{wing:{o:wing,p:base,rot:base,scale:{v:1},visible:true}},wheels:[wheel],broken:new Set(['wing']),last:1};
 restoreDamageVisual(cache,registry);assert(removed);assert.equal(wheel.cable,null);assert.equal(wing.visible,true);assert.equal(wing.rotation.v,0);assert.equal(tire.scale.v,1);assert.equal(cache.broken.size,0);assert.equal(registry.report().active,0);restoreDamageVisual(cache,registry);
}
assert.equal(freed,40);assert(!registry.release(model,shared));const mat=registry.own(model,resource());registry.own(model,mat);assert(registry.owns(model,mat));assert.equal(registry.report().active,1);registry.dispose(model);registry.dispose(model);assert.equal(freed,41);assert.deepEqual(registry.report(),{allocated:41,released:41,active:0});
console.log('OK: 20 ciclos de reparo e descarte de cabos; restauração de peças; recursos compartilhados preservados (mock).');
import {createBenchmark} from '../src/core/benchmark.js';
const b=createBenchmark();b.reset();const gen=b.generation;for(let i=1;i<=30;i++)b.sample(50+i,{camera:i%3,zone:'S1',calls:i});assert.equal(b.report().current.worstFrames.length,12);assert.equal(b.report().current.worstFrames[0].ms,80);assert.equal(b.report().current.worstFrames[11].ms,69);b.reset();assert.equal(b.generation,gen+1);assert.equal(b.report().previous[0].worstFrames.length,12);assert.equal(b.report().current.worstFrames.length,0);console.log('OK: histórico limitado dos 12 piores frames e geração do benchmark.');
