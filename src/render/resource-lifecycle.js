// Only explicitly owned resources are disposed. GLB geometry/textures shared by clones are never traversed and destroyed blindly.
export function createOwnedResources(){
 const owners=new WeakMap();let allocated=0,released=0,active=0;
 function own(owner,resource){if(!owner||!resource?.dispose)return resource;let set=owners.get(owner);if(!set){set=new Set();owners.set(owner,set);}if(!set.has(resource)){set.add(resource);allocated++;active++;}return resource;}
 function owns(owner,resource){return owners.get(owner)?.has(resource)||false;}
 function release(owner,resource){const set=owners.get(owner);if(!set?.delete(resource))return false;resource.dispose();released++;active--;return true;}
 function dispose(owner){const set=owners.get(owner);if(!set)return;for(const r of [...set])release(owner,r);owners.delete(owner);}
 return {own,owns,release,dispose,report:()=>({allocated,released,active})};
}
export function restoreDamageVisual(cache,registry){
 if(!cache)return;
 for(const q of Object.values(cache.parts)){q.o.visible=q.visible;q.o.position.copy(q.p);q.o.rotation.copy(q.rot);q.o.scale.copy(q.scale);}
 for(const a of cache.wheels){const w=a.w;w.pivot.position.copy(a.p);w.pivot.rotation.copy(a.rot);if(a.tire&&w.tireMesh)w.tireMesh.scale.copy(a.tire);if(a.cable){a.cable.removeFromParent();registry.release(cache.model,a.cable.geometry);registry.release(cache.model,a.cable.material);a.cable=null;}}
 cache.broken.clear();cache.last=0;
}
