import assert from 'node:assert/strict';
import {terrainTiles} from '../src/track/surfaces.js';
import {coarseTerrainIndices,terrainNearDistance,tileDistance2,createTerrainLOD} from '../src/track/terrain-lod.js';
import {farCarActive,farCarDistance,buildFarCarLOD} from '../src/render/batched-lod.js';
const nx=111,nz=103,CS=5,x0=-200,z0=-100;
const protectedVertices=new Uint8Array(nx*nz);for(let z=0;z<nz;z++)for(let x=50;x<60;x++)protectedVertices[z*nx+x]=1;
const g=Float32Array.from({length:nx*nz},(_,i)=>Math.sin(i%nx/47)*.8+Math.cos(Math.floor(i/nx)/37)*.7);
const tiles=terrainTiles({nx,nz,CS,x0,z0,g,protectedVertices});
let full=0,reduced=0;
const lod=createTerrainLOD(),meshes=[];
for(const tile of tiles){const {width:w,height:h,position:p}=tile,plan=coarseTerrainIndices(tile,{protectedVertices:tile.protectedVertices});full+=tile.index.length/3;reduced+=plan.index.length/3;assert(plan.maxErrorBound<=.18+1e-9);assert(plan.index.length<=tile.index.length);
 // Coverage, positive winding, valid indices, and every perimeter segment appears exactly once.
 const edges=new Map(),key=(a,b)=>a<b?`${a}/${b}`:`${b}/${a}`;let area=0;const used=new Set();
 for(let k=0;k<plan.index.length;k+=3){const [a,b,c]=plan.index.slice(k,k+3);assert(Math.max(a,b,c)<w*h);const ax=a%w,az=Math.floor(a/w),bx=b%w,bz=Math.floor(b/w),cx=c%w,cz=Math.floor(c/w);const cross=(bz-az)*(cx-ax)-(bx-ax)*(cz-az);assert(cross>0);area+=cross/2;for(const [i,j] of [[a,b],[b,c],[c,a]]){const id=key(i,j);edges.set(id,(edges.get(id)||0)+1);}used.add(a);used.add(b);used.add(c);}
 assert.equal(area,(w-1)*(h-1));for(let i=0;i<w-1;i++){assert.equal(edges.get(key(i,i+1)),1);assert.equal(edges.get(key((h-1)*w+i,(h-1)*w+i+1)),1);}for(let j=0;j<h-1;j++){assert.equal(edges.get(key(j*w,(j+1)*w)),1);assert.equal(edges.get(key(j*w+w-1,(j+1)*w+w-1)),1);}for(const [k,c] of edges)assert(c===1||c===2);assert.equal([...edges.values()].filter(c=>c===1).length,2*(w+h-2));
 for(let i=0;i<w*h;i++)if(tile.protectedVertices[i])assert(used.has(i));
 const mesh={geometry:{setDrawRange(start,count){this.start=start;this.count=count;}}};meshes.push(mesh);lod.add(mesh,tile,plan);
}
assert(reduced<full*.6);lod.update(10000,10000,150);assert.equal(lod.report().selectedTriangles,reduced);assert(lod.report().coarseTiles>0);lod.update(10000,10000,Infinity);assert.equal(lod.report().selectedTriangles,full);assert(meshes.every(m=>m.geometry.start===0));
assert.equal(tileDistance2({minX:0,minZ:0,maxX:10,maxZ:10},13,14),25);
assert.equal(terrainNearDistance({mode:'base',diagnostic:true},true,3,1),Infinity);assert.equal(terrainNearDistance({mode:'integrated',diagnostic:true},true,3,1),130);assert.equal(terrainNearDistance({mode:'auto'},true,3,1),150);
assert.equal(farCarDistance({mode:'auto'},true,3),160);assert(!farCarActive(150**2,160,false));assert(farCarActive(150**2,160,true));assert(!farCarActive(500**2,Infinity,true));
// Strongly curved surface and fully protected blocks must retain exact original indices.
const rough=terrainTiles({nx:9,nz:9,CS:5,x0:0,z0:0,g:Float32Array.from({length:81},(_,i)=>(i%2)*4)})[0];const canonical=a=>Array.from({length:a.length/3},(_,i)=>Array.from(a.slice(i*3,i*3+3)).join(',')).sort();assert.deepEqual(canonical(coarseTerrainIndices(rough).index),canonical(rough.index));
const flat=terrainTiles({nx:9,nz:9,CS:5,x0:0,z0:0,g:new Float32Array(81),protectedVertices:new Uint8Array(81).fill(1)})[0];assert.deepEqual(canonical(coarseTerrainIndices(flat,{protectedVertices:flat.protectedVertices}).index),canonical(flat.index));
// Use mock Three buffers to verify far geometry shares original and never changes source arrays.
class Attr{constructor(a,n){this.array=Float32Array.from(a);this.itemSize=n;this.count=a.length/n;}}
class Geo{attributes={};setAttribute(k,v){this.attributes[k]=v;}setIndex(a){this.index={array:Uint32Array.from(a),count:a.length};}computeBoundingSphere(){this.bounded=true;}}
const geo=new Geo(),p=[],n=[],uv=[],idx=[];for(let z=0;z<=40;z++)for(let x=0;x<=40;x++){p.push(x/40,0,z/40);n.push(0,1,0);uv.push(x/40,z/40);if(x<40&&z<40){const a=z*41+x;idx.push(a,a+41,a+1,a+1,a+41,a+42);}}
geo.setAttribute('position',new Attr(p,3));geo.setAttribute('normal',new Attr(n,3));geo.setAttribute('uv',new Attr(uv,2));geo.setIndex(idx);const b=[{geometry:geo,source:{}}];await buildFarCarLOD({BufferGeometry:Geo,Float32BufferAttribute:Attr},b,()=>Promise.resolve());assert(b.farTriangles<idx.length/3);assert(b[0].farGeometry.bounded);assert.deepEqual([...geo.index.array],idx);
console.log(`OK: terreno sintético protegido, ${full} -> ${reduced} triângulos (${(100*(1-reduced/full)).toFixed(1)}% no cenário totalmente distante); costuras, cobertura, limite vertical, restauração e LOD distante.`);
