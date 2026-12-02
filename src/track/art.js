// Original procedural PBR maps, no external textures or additional material passes.
export function roadDetailPixels(w,h){
 const height=new Float32Array(w*h),normal=new Uint8ClampedArray(w*h*4),rough=new Uint8ClampedArray(w*h*4);let seed=123518;
 const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<height.length;i++)height[i]=rand()*.75+rand()*.25;
 const at=(x,y)=>height[((y+h)%h)*w+(x+w)%w];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const dx=(at(x+1,y)-at(x-1,y))*.22,dy=(at(x,y+1)-at(x,y-1))*.22,l=Math.hypot(dx,dy,1),i=(y*w+x)*4;
  normal.set([Math.round(127.5*(1-dx/l)),Math.round(127.5*(1+dy/l)),Math.round(127.5*(1+1/l)),255],i);
  const lane=14*((x+.5)/w-.5),rubber=Math.exp(-(((lane-.81)/.44)**2))+Math.exp(-(((lane+.81)/.44)**2));const r=Math.round(238-22*rubber+height[y*w+x]*12);rough.set([r,r,r,255],i);
 }return {normal,rough};
}
export const circuitArt=(kind)=>({
 coast:{wall:[0x556b7b,0xe1e4df],kerb:[0xb5332b,0xebe5d9],escape:[0x667d64,0xd5dbcf]},
 dunes:{wall:[0x777d82,0xdedbd1],kerb:[0xc33d28,0xe9e6df],escape:[0xada48c,0xd9d1b7]},
 alpine:{wall:[0x53666b,0xdde1df],kerb:[0xc43b32,0xe9e6df],escape:[0x46644e,0xd0d5cd]},
 forest:{wall:[0x64736d,0xe3e4df],kerb:[0xc6a229,0x367b4e],escape:[0x477e50,0xd5dcd0]},
 urban:{wall:[0x6e818e,0xdde1e4],kerb:[0xb53a31,0xe6e7e4],escape:[0x547b80,0xdce0dd]},
 'urban-park':{wall:[0x646c73,0xd7dbdb],kerb:[0xbc332c,0xebe7e0],escape:[0x677a66,0xd8dcd5]},
 countryside:{wall:[0x5e6468,0xdededa],kerb:[0xb6342a,0xe9e6df],escape:[0x45674f,0xd9ded9]},
 mountain:{wall:[0x626863,0xd9dbd5],kerb:[0xb83c32,0xe9e6df],escape:[0x6c7d58,0xd8d9c8]}
}[kind]||{wall:[0x696f72,0xe1e0da],kerb:[0xc43b32,0xe9e6df],escape:[0x47714f,0xd9dcd5]});
// Merge only immutable ribbon meshes with identical material/render flags and identity transform.
// Circuit ribbons are low triangle count; splitting them into dozens of objects increases draw calls.
export function concatenateAttributes(entries){
 const out={};for(const [name,first] of Object.entries(entries[0])){const n=entries.reduce((sum,e)=>sum+e[name].array.length,0),array=new first.array.constructor(n);let off=0;for(const e of entries){array.set(e[name].array,off);off+=e[name].array.length;}out[name]={array,itemSize:first.itemSize,normalized:first.normalized||false};}return out;
}
export function mergeRoadRibbons(THREE,scene){const groups=new Map();let before=0,after=0;
 for(const mesh of scene.children.slice()){
 const g=mesh.geometry;if(!g?.userData?.trackRibbon||g.index||!mesh.visible)continue;
 if(mesh.position.lengthSq()||mesh.quaternion.x||mesh.quaternion.y||mesh.quaternion.z||mesh.quaternion.w!==1||mesh.scale.x!==1||mesh.scale.y!==1||mesh.scale.z!==1)continue;
 const key=[mesh.material.uuid,mesh.receiveShadow,mesh.castShadow,mesh.renderOrder,Object.keys(g.attributes).sort().join(',')].join('|');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(mesh);before++;
 }
 for(const meshes of groups.values()){
 after++;if(meshes.length<2)continue;const first=meshes[0],geo=new THREE.BufferGeometry();for(const [name,a] of Object.entries(concatenateAttributes(meshes.map(m=>m.geometry.attributes))))geo.setAttribute(name,new THREE.BufferAttribute(a.array,a.itemSize,a.normalized));geo.computeBoundingSphere();const m=new THREE.Mesh(geo,first.material);m.receiveShadow=first.receiveShadow;m.castShadow=first.castShadow;m.renderOrder=first.renderOrder;m.name='TrackRibbonBatch';scene.add(m);for(const old of meshes){scene.remove(old);old.geometry.dispose();}
 }return {before,after};}
