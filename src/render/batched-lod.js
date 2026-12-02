import {reduceIndexed} from './mesh-reduction.js';
// Shared immutable distant geometry. Indexed, clustered per mesh/material; close model untouched.
export async function buildBatchedCar(THREE,root,yieldTask=()=>new Promise(r=>setTimeout(r,0)),cell=.065){
 root.updateMatrixWorld(true);const inverse=root.matrixWorld.clone().invert(),groups=new Map(),meshes=[];
 const skip=/^(AR_.*(?:Wishbone|Damper|TieRod)|cascade_hanger_|flap_pivot_|centerlock_|brake_caliper_|mirror_stay_|cooling_louvres_)/i;
 root.traverseVisible(o=>{if(o.isMesh&&!o.isSkinnedMesh&&o.geometry?.attributes.position&&!skip.test(o.name))meshes.push(o);});
 let sourceTriangles=0,processed=0;
 for(const o of meshes){
  const g=o.geometry,p=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv,idx=g.index;
  const materials=Array.isArray(o.material)?o.material:[o.material];
  const runs=Array.isArray(o.material)&&g.groups.length?g.groups:[{start:0,count:idx?idx.count:p.count,materialIndex:0}];
  const matrix=inverse.clone().multiply(o.matrixWorld),normalMatrix=new THREE.Matrix3().getNormalMatrix(matrix),flip=matrix.determinant()<0;
  const v=new THREE.Vector3(),nv=new THREE.Vector3();
  for(const run of runs){const m=materials[run.materialIndex];if(!m||m.transparent)continue;
   const key=[m.name,m.color?.getHex(),m.map?.uuid,m.normalMap?.uuid,m.roughnessMap?.uuid,m.metalnessMap?.uuid,m.roughness,m.metalness,m.side,m.clearcoat,m.clearcoatRoughness,m.emissive?.getHex(),m.emissiveIntensity].join('|');
   let b=groups.get(key);if(!b){b={source:m,p:[],n:[],uv:[],indices:[]};groups.set(key,b);}
   const end=Math.min(run.start+run.count,idx?idx.count:p.count),pp=[],nn=[],tt=[],ii=[],vertexMap=new Map();
   for(let k=run.start;k+2<end;k+=3)for(const j of flip?[0,2,1]:[0,1,2]){const i=idx?idx.getX(k+j):k+j;let local=vertexMap.get(i);if(local===undefined){local=pp.length/3;vertexMap.set(i,local);v.fromBufferAttribute(p,i).applyMatrix4(matrix);pp.push(v.x,v.y,v.z);if(n)nv.fromBufferAttribute(n,i).applyNormalMatrix(normalMatrix);else nv.set(0,1,0);nn.push(nv.x,nv.y,nv.z);tt.push(uv?uv.getX(i):0,uv?uv.getY(i):0);}ii.push(local);}
   sourceTriangles+=ii.length/3;
   const q=ii.length>=180?reduceIndexed(pp,nn,tt,ii,cell):{p:pp,n:nn,uv:tt,indices:ii};const offset=b.p.length/3;
   for(const x of q.p)b.p.push(x);for(const x of q.n)b.n.push(x);for(const x of q.uv)b.uv.push(x);for(const x of q.indices)b.indices.push(x+offset);
  }
  if(++processed%6===0)await yieldTask();
 }
 const result=[...groups.values()].map(b=>{const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(b.p,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(b.n,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(b.uv,2));geometry.setIndex(b.indices);geometry.computeBoundingSphere();return {geometry,source:b.source};});
 result.sourceTriangles=sourceTriangles;result.triangles=result.reduce((a,b)=>a+b.geometry.index.count/3,0);return result;
}

// A second shared LOD, built from the existing distant meshes, never from the player's car.
// Same materials and UV/normal seams. Small or non-reducible batches keep their original geometry.
export async function buildFarCarLOD(THREE,batches,yieldTask=()=>new Promise(r=>setTimeout(r,0)),cell=.19){
 let count=0;
 for(const b of batches){const g=b.geometry,p=g.attributes.position.array,n=g.attributes.normal.array,uv=g.attributes.uv.array,indices=g.index.array;
  const q=indices.length>=180?reduceIndexed(p,n,uv,indices,cell):{indices};
  if(q.indices.length<indices.length){const far=new THREE.BufferGeometry();far.setAttribute('position',new THREE.Float32BufferAttribute(q.p,3));far.setAttribute('normal',new THREE.Float32BufferAttribute(q.n,3));far.setAttribute('uv',new THREE.Float32BufferAttribute(q.uv,2));far.setIndex(q.indices);far.computeBoundingSphere();b.farGeometry=far;}
  count+=(b.farGeometry||g).index.count/3;await yieldTask();
 }
 batches.farTriangles=count;return batches;
}
export function farCarDistance(profile,auto,tier){
 if(profile.mode==='integrated')return 145;
 if(profile.diagnostic||!auto)return Infinity;
 if(profile.integrated)return 145;
 return [Infinity,250,200,160][Math.max(0,Math.min(3,tier))];
}
export function farCarActive(d2,threshold,wasFar){return Number.isFinite(threshold)&&d2>(threshold*(wasFar?.8:1))**2;}
