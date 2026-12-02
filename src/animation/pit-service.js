// Pit choreography uses the solver's service clock. No independent timer or physics changes.
const clamp01=x=>Math.max(0,Math.min(1,x));
const ease=x=>{x=clamp01(x);return x*x*(3-2*x);};
export function servicePose(remaining,duration){
 const total=Math.max(0,Number(duration)||0), left=Math.max(0,Math.min(total,Number(remaining)||0));
 const approach=Math.min(.55,total*.19), retreat=approach;
 const work=total>0?clamp01((total-left-approach)/Math.max(.001,total-approach-retreat)):0;
 return {work,phase:total<=0?'idle':total-left<approach?'approach':left<=retreat?'retreat':work<.30?'remove':work<.45?'transfer':work<.78?'install':'check',
   oldTravel:ease((work-.08)/.31),newTravel:1-ease((work-.45)/.33),
   removed:work>=.08,installing:work>=.45,installed:work>=.78};
}
// The disc and caliper belong to the hub, not the removable wheel.
export const removableWheelPart=name=>/^(wheel_|rim_|centerlock_|V34_TyreCompoundMarker_)/i.test(name||'');
export function createPitServiceVisual(THREE,scene){
 let current=null, fallback=false;
 const report={phase:'idle',wheels:0,removed:0,installed:0,wingRepairs:[],completed:0,unsupported:0};
 const outward=new THREE.Vector3(),forward=new THREE.Vector3();
 function cloneVisual(source){const o=source.clone(true);o.traverse(n=>{if(n.isMesh){n.castShadow=false;n.receiveShadow=false;}});return o;}
 function copyWorld(source,target){source.updateWorldMatrix(true,false);source.matrixWorld.decompose(target.position,target.quaternion,target.scale);}
 function clear(completed=false){
  if(current){for(const e of current.wheels){for(const [o,visible] of e.parts)o.visible=visible;scene.remove(e.old,e.fresh);}for(const e of current.wings){e.source.visible=e.visible;scene.remove(e.old,e.fresh);}current=null;if(completed)report.completed++;}
  fallback=false;report.phase='idle';report.wheels=0;report.removed=0;report.installed=0;report.wingRepairs=[];
 }
 function begin(car,racer){
  clear();if(!car?._apxModularWheels||!car.glbModel||car.spins?.length!==4){report.unsupported++;return false;}
  current={car,model:car.glbModel,wheels:[],wings:[]};
  for(let i=0;i<4;i++){
   const spin=car.spins[i],wheel=car.wheelSuspension[i];
   const parts=spin.children.filter(n=>removableWheelPart(n.name)).map(n=>[n,n.visible]);
   if(!parts.length||!wheel?.tireMesh)continue;
   const old=new THREE.Group(),fresh=new THREE.Group();
   for(const [node,visible] of parts){const a=cloneVisual(node),b=cloneVisual(node);a.visible=visible;b.visible=true;old.add(a);fresh.add(b);if(node===wheel.tireMesh&&wheel.baseTireScale)b.scale.copy(wheel.baseTireScale);}
   old.visible=fresh.visible=false;scene.add(old,fresh);current.wheels.push({spin,wheel,parts,old,fresh});
  }
  const cache=car._v610Visual,d=racer._v610Damage;
  for(const [name,amount,sign] of [['Front_Aero_Group',Math.max(racer.fwd||0,racer.dmgL||0,racer.dmgR||0),1],['Rear_Aero_Group',Math.max(0,...(d?.rear||[])),-1]]){
   const q=cache?.parts?.[name];if(!q||amount<=.05)continue;
   const source=q.o,old=cloneVisual(source),fresh=cloneVisual(source);old.visible=fresh.visible=false;
   // Restore cached intact transforms/visibility in the replacement only.
   for(const [part,base] of Object.entries(cache.parts)){const n=fresh.getObjectByName(part);if(n&&n!==fresh){n.position.copy(base.p);n.rotation.copy(base.rot);n.scale.copy(base.scale);n.visible=base.visible;}}
   scene.add(old,fresh);current.wings.push({source,old,fresh,visible:source.visible,sign,name});
  }
  report.wheels=current.wheels.length;report.wingRepairs=current.wings.map(w=>w.name);return true;
 }
 function update(car,racer,remaining,duration){
  if(!(remaining>0)){clear();return;}
  if(current&&(current.car!==car||current.model!==car.glbModel))clear();
  if(!current){
   if(!car?._apxModularWheels||!car.glbModel||car.spins?.length!==4){if(!fallback)report.unsupported++;fallback=true;report.phase="fallback";return;}
   if(!begin(car,racer))return;
  }
  const pose=servicePose(remaining,duration);report.phase=pose.phase;report.removed=pose.removed&&!pose.installed?current.wheels.length:0;report.installed=pose.installed?current.wheels.length:0;
  forward.set(Math.sin(racer.h),0,Math.cos(racer.h));
  for(const e of current.wheels){
   const side=e.wheel.x>=0?1:-1;outward.set(forward.z*side,0,-forward.x*side);
   for(const [node,visible] of e.parts)node.visible=visible&&!pose.removed;
   copyWorld(e.spin,e.old);copyWorld(e.spin,e.fresh);
   e.old.position.addScaledVector(outward,pose.oldTravel*1.05).addScaledVector(forward,-pose.oldTravel*.40);e.old.position.y+=Math.sin(pose.oldTravel*Math.PI)*.07;
   e.fresh.position.addScaledVector(outward,pose.newTravel*1.05).addScaledVector(forward,pose.newTravel*.40);e.fresh.position.y+=Math.sin(pose.newTravel*Math.PI)*.07;
   e.old.visible=pose.removed&&pose.phase!=='retreat';e.fresh.visible=pose.installing;
  }
  for(const e of current.wings){
   e.source.visible=e.visible&&!pose.removed;
   copyWorld(e.source,e.old);copyWorld(e.source,e.fresh);
   outward.set(forward.z,0,-forward.x);
   e.old.position.addScaledVector(outward,-pose.oldTravel*.7).addScaledVector(forward,e.sign*pose.oldTravel*1.25);e.old.position.y+=pose.oldTravel*.12;
   e.fresh.position.addScaledVector(outward,pose.newTravel*.7).addScaledVector(forward,e.sign*pose.newTravel*1.25);e.fresh.position.y+=pose.newTravel*.12;
   e.old.visible=e.visible&&pose.removed&&pose.phase!=='retreat';e.fresh.visible=pose.installing;
  }
 }
 return {update,clear,report};
}
