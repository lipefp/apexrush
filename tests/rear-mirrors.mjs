import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createMirrorBudget,glassUV,createRearMirrors} from '../src/render/rear-mirrors.js';
const b=createMirrorBudget(),args={now:0,driving:true,integrated:false,tier:0,diagnostic:false,frameMs:15};
assert(!b.decide(args).active);assert(b.decide({...args,now:2000}).active);
assert(!b.decide({...args,now:2100,frameMs:24}).active);assert(!b.decide({...args,now:12000}).active);
assert(!b.decide({...args,now:12100}).active);assert(b.decide({...args,now:14100}).active);
assert(!b.decide({...args,integrated:true}).active);assert(!b.decide({...args,diagnostic:true}).active);
assert(b.select('on'));assert.equal(b.decide({...args,integrated:true}).interval,250);assert(!b.decide({...args,driving:false}).active);assert(b.select('off'));assert(!b.decide(args).active);assert(!b.select('bogus'));
// Check real glass geometry in the shipped GLB, including UV projection bounds.
const buf=fs.readFileSync('public/assets/models/f26_url.glb'),len=buf.readUInt32LE(12),j=JSON.parse(buf.subarray(20,20+len)),bin=buf.subarray(28+len);
function posFor(name){const node=j.nodes.find(n=>n.name===name),a=j.accessors[j.meshes[node.mesh].primitives[0].attributes.POSITION],v=j.bufferViews[a.bufferView],offset=(v.byteOffset||0)+(a.byteOffset||0),stride=v.byteStride||12;return {count:a.count,getX:i=>bin.readFloatLE(offset+i*stride),getY:i=>bin.readFloatLE(offset+i*stride+4)};}
for(const n of ['mirror_glass_left','mirror_glass_right']){const p=posFor(n),uv=glassUV(p);assert.equal(uv.length,p.count*2);assert(uv.every(v=>v>=0&&v<=1&&Number.isFinite(v)));assert.equal(Math.min(...uv),0);assert.equal(Math.max(...uv),1);}
// Renderer/scene-graph mock: test allocation, alternating passes, restoration, disposal, failure safety.
let disposed=0,rendered=0,now=0,fail=false,errors=0;
class Vec {set(x,y,z){Object.assign(this,{x,y,z});return this;}normalize(){return this;}applyQuaternion(){return this;}addScaledVector(){return this;}copy(){return this;}add(){return this;}}
class Cam {constructor(){this.position=new Vec();}lookAt(){}}
class Target {constructor(w,h){this.w=w;this.h=h;this.texture={};}dispose(){disposed++;}}
class Mat {constructor(o){Object.assign(this,o);}dispose(){disposed++;}}
const T={PerspectiveCamera:Cam,Vector3:Vec,Quaternion:class{},WebGLRenderTarget:Target,MeshBasicMaterial:Mat,BufferAttribute:class{constructor(a,n){this.array=a;this.itemSize=n;}},LinearFilter:1,DoubleSide:2};
function node(name){const geometry={attributes:{position:posFor(name)},clone:()=>({setAttribute(){},dispose(){disposed++;}})};return {isMesh:true,geometry,material:{name},getWorldPosition(v){v.set(0,0,0);}};}
const left=node('mirror_glass_left'),right=node('mirror_glass_right'),leftMat=left.material,rightMat=right.material,leftGeo=left.geometry;
const group={visible:true,updateWorldMatrix(){},getWorldQuaternion(){}},model={userData:{apxModularF1:true},getObjectByName:n=>n.endsWith('left')?left:right},car={group,glbModel:model};
const originalTarget={name:'main'},renderer={target:originalTarget,shadowMap:{autoUpdate:true,needsUpdate:true},info:{render:{calls:0,triangles:0}},getRenderTarget(){return this.target;},setRenderTarget(t){this.target=t;},render(){assert(!group.visible);assert(!this.shadowMap.autoUpdate);assert(!this.shadowMap.needsUpdate);if(fail)throw Error('mock failure');rendered++;this.info.render.calls+=25;this.info.render.triangles+=1000;}};
const m=createRearMirrors(T,renderer,{}, {clock:()=>now,onError:()=>errors++});
const tick=(t,o={})=>{now=t;return m.tick({...args,now:t,car,...o});};
assert(!tick(0,{integrated:true}));assert.equal(m.report().allocated,0);m.select('on');assert(tick(1));assert.equal(m.report().ready,1);assert(!tick(100));assert(tick(126));assert.equal(m.report().ready,2);assert.equal(rendered,2);assert.equal(m.report().lastCalls,25);assert.equal(m.report().lastTriangles,1000);assert.equal(renderer.target,originalTarget);assert(group.visible);assert(renderer.shadowMap.autoUpdate&&renderer.shadowMap.needsUpdate);assert.notEqual(left.material,leftMat);assert.notEqual(right.material,rightMat);
assert(!tick(130,{driving:false}));assert.equal(left.material,leftMat);assert.equal(right.material,rightMat);assert.equal(left.geometry,leftGeo);
for(let i=0;i<20;i++){m.select('off');assert(!tick(150+i*300));m.select('on');assert(tick(151+i*300));assert.equal(m.report().allocated,2);}
fail=true;assert(!tick(7000));assert.equal(errors,1);assert(group.visible);assert.equal(renderer.target,originalTarget);assert(renderer.shadowMap.needsUpdate);assert.equal(left.material,leftMat);assert.equal(right.material,rightMat);assert(!tick(7300));assert.equal(errors,1);
m.dispose();assert.equal(disposed,6);assert.equal(m.report().allocated,0);m.resetStats(3000);assert(!m.ready(now+2999));assert(m.ready(now+3000));
console.log('OK: UV dos retrovisores do GLB real, orçamento automático, alternância, 20 ciclos, restauração e descarte (render mock).');
