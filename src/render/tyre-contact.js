// A circular lathe's support along the terrain normal, accounting for the
// actual world transform (including scale, camber, steer and chassis pitch).
export function tyreSupport(m,profile,nx=0,nz=0){
 const x=m[1]-nx*m[0]-nz*m[2], y=m[5]-nx*m[4]-nz*m[6], z=m[9]-nx*m[8]-nz*m[10];
 const radial=Math.hypot(y,z);let support=0;
 for(const [r,a] of profile) support=Math.max(support,r*radial-a*x);
 return support;
}
export function contactCorrection(m,parent,profile,ground,surfaceOffset=.02){
 const x=m[12],y=m[13],z=m[14],e=.25;
 const sx=(ground(x+e,z)-ground(x-e,z))/(2*e),sz=(ground(x,z+e)-ground(x,z-e))/(2*e);
 const clearance=y-ground(x,z)-surfaceOffset-tyreSupport(m,profile,sx,sz);
 const along=parent[5]-sx*parent[4]-sz*parent[6];
 return {clearance,delta:Math.abs(along)>.1?Math.max(-.18,Math.min(.18,-clearance/along)):0};
}
export function groundCarTyres(car,r,ground,surfaceOffset){
 if(!car._apxModularWheels)return;
 const wheels=car.wheelSuspension;
 for(let i=0;i<wheels.length;i++){
  const w=wheels[i], tyre=w.tireMesh, profile=tyre?.geometry?.userData?.contactProfile;
  if(!profile||!w.pivot.parent||(r._v610Damage?.wheel[i]||0)>.25)continue;
  tyre.updateWorldMatrix(true,false);
  const c=contactCorrection(tyre.matrixWorld.elements,w.pivot.parent.matrixWorld.elements,profile,ground,surfaceOffset);
  w.pivot.position.y+=c.delta; w.contactGap=c.clearance; w.contactCorrection=c.delta;
 }
}
