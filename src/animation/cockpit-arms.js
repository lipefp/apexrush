// Procedural two-segment cockpit arms. Coordinates are in the neutral wheel frame;
// inverse steering keeps shoulders fixed relative to the car while wrists follow grips.
const rotateBack=(p,c,s)=>[p[0]*c+p[1]*s,-p[0]*s+p[1]*c,p[2]];
export function armPose(side,angle){
 const c=Math.cos(angle),s=Math.sin(angle),shoulder=rotateBack([side*.21,-.20,-.42],c,s),wrist=[side*.152,-.025,-.05];
 const d=wrist.map((v,i)=>v-shoulder[i]),dist=Math.hypot(...d),axis=d.map(v=>v/Math.max(dist,1e-8));
 const pole=rotateBack([side*.6,-1,0],c,s),dot=pole.reduce((a,v,i)=>a+v*axis[i],0),perp=pole.map((v,i)=>v-dot*axis[i]),pn=Math.hypot(...perp);
 // Equal links; when the stylized wheel/seat spacing exceeds reach, extend minimally.
 const length=Math.max(.245,dist*.5+.001),height=Math.sqrt(Math.max(0,length*length-dist*dist*.25));
 const elbow=shoulder.map((v,i)=>v+d[i]*.5+perp[i]/Math.max(pn,1e-8)*height);
 return {shoulder,elbow,wrist,length};
}
export function createCockpitArms(T,pivot,suit){
 const records=[],geo=new T.CylinderGeometry(1,1,1,10),jointGeo=new T.SphereGeometry(.026,10,8);
 const a=new T.Vector3(),b=new T.Vector3(),dir=new T.Vector3(),up=new T.Vector3(0,1,0);
 for(const side of [-1,1]){
  const upper=new T.Mesh(geo,suit),lower=new T.Mesh(geo,suit),elbow=new T.Mesh(jointGeo,suit);
  pivot.add(upper,lower,elbow);records.push({side,upper,lower,elbow});
 }
 let last=NaN,updates=0;
 function segment(mesh,p,q,r){a.fromArray(p);b.fromArray(q);dir.subVectors(b,a);const len=dir.length();mesh.position.copy(a).add(b).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(up,dir.multiplyScalar(1/Math.max(len,1e-8)));mesh.scale.set(r,len,r);}
 function update(angle){if(!Number.isFinite(angle)||Math.abs(angle-last)<.002)return false;last=angle;for(const rec of records){const p=armPose(rec.side,angle);segment(rec.upper,p.shoulder,p.elbow,.030);segment(rec.lower,p.elbow,p.wrist,.024);rec.elbow.position.fromArray(p.elbow);}updates++;return true;}
 update(0);return {update,report:()=>({mode:'procedural-two-segment',updates})};
}
