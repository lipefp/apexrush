import assert from 'node:assert/strict';
import {terrainTiles,asphaltPixels} from '../src/track/surfaces.js';
import {createBenchmark} from '../src/core/benchmark.js';
const nx=111,nz=103,CS=5,x0=-200,z0=-100,g=Float32Array.from({length:nx*nz},(_,i)=>Math.sin(i%nx/17)*5+Math.cos(Math.floor(i/nx)/13)*2);
const tiles=terrainTiles({nx,nz,CS,x0,z0,g});let triangles=0;const vertices=new Map();
for(const t of tiles){triangles+=t.index.length/3;assert(t.index.every(i=>i<t.position.length/3));for(let i=0;i<t.position.length/3;i++){const [x,y,z]=t.position.slice(i*3,i*3+3);const ix=(x-x0)/CS,iz=(z-z0)/CS;assert(Math.abs(y-(g[iz*nx+ix]-.22))<1e-6);const a=[y,...t.normal.slice(i*3,i*3+3),...t.uv.slice(i*2,i*2+2)];const k=x+','+z;if(vertices.has(k))assert.deepEqual(vertices.get(k),a);else vertices.set(k,a);}}
assert.equal(triangles,(nx-1)*(nz-1)*2);assert.equal(vertices.size,nx*nz);
const plain=asphaltPixels(128,64),rubber=asphaltPixels(128,64,true);assert.deepEqual(plain,asphaltPixels(128,64));assert(plain.every((v,i)=>i%4!==3||v===255));assert(rubber.every((v,i)=>v<=plain[i]));assert(rubber.some((v,i)=>v<plain[i]));
const b=createBenchmark();b.reset();for(let i=0;i<4000;i++)b.sample(i<400?30:12,{zone:i<400?'pit':'S1',calls:100,triangles:200});const q=b.report().current;assert.equal(q.over25ms,400);assert.equal(q.windowOver25ms,0);assert.equal(q.byZone.pit.over25ms,400);assert.equal(q.byZone.S1.frames,3600);
console.log('OK: terreno por setores sem costuras, alturas/índices preservados, texturas opacas determinísticas, benchmark por setor e contadores de janela.');
