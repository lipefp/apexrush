// Only explicitly owned resources are disposed. GLB geometry/textures shared by clones are never traversed and destroyed blindly.
export function createOwnedResources(){
 const owners=new WeakMap(),refs=new WeakMap();let allocated=0,released=0,active=0,disposals=0,errors=0;
 function own(owner,resource){if(!owner||!resource?.dispose)return resource;let set=owners.get(owner);if(!set){set=new Set();owners.set(owner,set);}if(!set.has(resource)){set.add(resource);refs.set(resource,(refs.get(resource)||0)+1);allocated++;active++;}return resource;}
 function owns(owner,resource){return owners.get(owner)?.has(resource)||false;}
 function release(owner,resource){const set=owners.get(owner);if(!set?.delete(resource))return false;released++;active--;const n=(refs.get(resource)||1)-1;if(n>0)refs.set(resource,n);else{refs.delete(resource);try{resource.dispose();disposals++;}catch(e){errors++;console.warn('[Apex Rush] resource dispose',e);}}if(!set.size)owners.delete(owner);return true;}
 function dispose(owner){const set=owners.get(owner);if(!set)return;for(const r of [...set])release(owner,r);}
 return {own,owns,release,dispose,report:()=>({allocated,released,active}),diagnostics:()=>({disposals,errors})};
}
// Clone only mutable materials; preserve template geometry and texture sharing.
export function isolateMeshMaterials(mesh,owner,registry){
 if(!mesh?.material)return;
 const clone=m=>!m?.clone||registry.owns(owner,m)?m:registry.own(owner,m.clone());
 mesh.material=Array.isArray(mesh.material)?mesh.material.map(clone):clone(mesh.material);
}
export function restoreDamageVisual(cache,registry){
 if(!cache)return;
 for(const q of Object.values(cache.parts)){q.o.visible=q.visible;q.o.position.copy(q.p);q.o.rotation.copy(q.rot);q.o.scale.copy(q.scale);}
 for(const a of cache.wheels){const w=a.w;w.pivot.position.copy(a.p);w.pivot.rotation.copy(a.rot);if(a.tire&&w.tireMesh)w.tireMesh.scale.copy(a.tire);if(a.cable){a.cable.removeFromParent();registry.release(cache.model,a.cable.geometry);registry.release(cache.model,a.cable.material);a.cable=null;}}
 cache.broken.clear();cache.last=0;
}
