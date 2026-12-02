import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {selectedPines,shouldUseDayHDR,environmentTriangles,addEnvironmentBatch,loadEnvironmentAssets} from '../src/track/environment-assets.js';
const dir='public/assets/environment/';
const files=JSON.parse(fs.readFileSync(dir+'manifest.json'));
assert.equal(files.length,6);
for(const f of files){
  const b=fs.readFileSync(dir+f.file);
  assert.equal(b.length,f.bytes);assert.equal(crypto.createHash('sha256').update(b).digest('hex'),f.sha256);
  if(f.file.endsWith('.glb')){
    assert.equal(b.toString('ascii',0,4),'glTF');assert.equal(b.readUInt32LE(4),2);assert.equal(b.readUInt32LE(8),b.length);
    const n=b.readUInt32LE(12),doc=JSON.parse(b.subarray(20,20+n)),bin=b.subarray(28+n);
    assert.equal(b.readUInt32LE(20+n),bin.length);
    assert(doc.buffers[0].byteLength<=bin.length);
    for(const v of doc.bufferViews)assert((v.byteOffset||0)+v.byteLength<=bin.length);
    for(const mesh of doc.meshes)for(const p of mesh.primitives){
      assert(doc.accessors[p.attributes.POSITION].count>0);
      if(p.indices!==undefined)assert.equal(doc.accessors[p.indices].count%3,0);
    }
    if(f.file==='pinetrees.glb')assert(doc.materials.every(m=>m.alphaMode==='OPAQUE'));
  }else assert(b.subarray(0,80).toString('ascii').includes('-Y 256 +X 512'));
}
assert.equal(selectedPines(245),32);assert.equal(selectedPines(60),10);assert.equal(selectedPines(0),0);
assert(shouldUseDayHDR('day',0,false));assert(!shouldUseDayHDR('night',0,true));assert(!shouldUseDayHDR('sunset',0,true));assert(!shouldUseDayHDR('day',.5,true));assert(shouldUseDayHDR('day',.4,true));assert(!shouldUseDayHDR('day',.4,false));
assert.equal(environmentTriangles({index:{count:300},attributes:{position:{count:1000}}}),100);
assert.equal(environmentTriangles({attributes:{position:{count:9}}}),3);
const batches=[];
class Dummy{constructor(){this.position={set:(...a)=>this.p=a};this.rotation={set:(...a)=>this.r=a};this.scale={set:(...a)=>this.s=a};}updateMatrix(){this.matrix=[this.p,this.r,this.s];}}
class Batch{constructor(g,m,n){this.geometry=g;this.material=m;this.count=n;this.instanceMatrix={};this.transforms=[];}setMatrixAt(i,m){this.transforms[i]=m;}computeBoundingBox(){}computeBoundingSphere(){}}
const parts=[{geometry:{index:{count:300}},material:{}}];
const transforms=[{x:2,y:3,z:4,sx:1,sy:2,sz:3,rot:1},{x:5,y:6,z:7,sx:2,sy:2,sz:2}];
assert.equal(addEnvironmentBatch({Object3D:Dummy,InstancedMesh:Batch},{add:b=>batches.push(b)},parts,transforms),200);
assert.equal(batches.length,1);assert.equal(batches[0].count,2);assert.deepEqual(batches[0].transforms[0],[[2,3,4],[0,1,0],[1,2,3]]);assert.equal(batches[0].castShadow,false);
assert.equal((await loadEnvironmentAssets({},null)).failures.length,1);
execFileSync(process.execPath,['--check','src/track/environment-assets.js']);
console.log('OK: 6 novos assets, GLB íntegros, HDR 512x256, limite de vegetação, fallback, histerese e batches instanciados (mock).');
