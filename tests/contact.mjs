import assert from 'node:assert/strict';
import {tyreThermalGrip,axleThermalGrip} from '../src/physics/tyre-grip.js';
import {tyreSupport,contactCorrection} from '../src/render/tyre-contact.js';
import {createBenchmark} from '../src/core/benchmark.js';
for(let c=0;c<5;c++){for(let t=-20;t<160;t+=.25){const g=tyreThermalGrip(t,c);assert(g>=.86&&g<=1);assert(Math.abs(g-tyreThermalGrip(t+.25,c))<.004);}}
assert(tyreThermalGrip(65)>.97);assert.equal(tyreThermalGrip(90),1);assert.deepEqual(axleThermalGrip([90,90,90,90],1),[1,1]);
const profile=[[.34,-.1],[.34,.1]];const parent=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
const matrix=parent.slice();matrix[13]=.42;assert(Math.abs(tyreSupport(matrix,profile)-.34)<1e-12);
let q=contactCorrection(matrix,parent,profile,()=>0,.02);assert(Math.abs(q.delta+.06)<1e-12);matrix[13]+=q.delta;assert(Math.abs(contactCorrection(matrix,parent,profile,()=>0,.02).clearance)<1e-12);
for(const a of [-.04,0,.04]){const m=parent.slice();m[0]=Math.cos(a);m[1]=Math.sin(a);m[4]=-Math.sin(a);m[5]=Math.cos(a);m[13]=.40;const ground=(x,z)=>.03*x+.02*z;let q=contactCorrection(m,parent,profile,ground,.02);m[13]+=q.delta;assert(Math.abs(contactCorrection(m,parent,profile,ground,.02).clearance)<1e-12);}
const b=createBenchmark();b.reset();for(let i=0;i<60;i++)b.sample(1000/60,{calls:10,triangles:100,geometries:4,textures:2});assert.equal(b.report().current.meanFPS,60);b.sample(60,{calls:20,triangles:200,geometries:5,textures:3});b.reset();assert.equal(b.report().previous[0].over50ms,1);assert.equal(b.report().previous[0].peak.calls,20);
console.log('OK: curva térmica, contato plano/inclinado e histórico de benchmark (testes unitários).');
