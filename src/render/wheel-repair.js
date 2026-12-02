// Repair the two invalid X coordinates in the shipped wheel mesh, not its shape.
// Opposite-side vertices have matching Y/Z, and the surrounding triangles confirm the sign.
export function repairWheelGeometry(root){
 let repaired=0;const seen=new Set();
 root.traverse(o=>{if(o.name!=='Plane_maincase_0'||!o.geometry||seen.has(o.geometry))return;
 const g=o.geometry,p=g.attributes.position;if(!p||p.count!==57801)return;seen.add(g);
 for(const [bad,mirror] of [[45031,16132],[56560,27674]]){
  const x=p.getX(bad),mx=p.getX(mirror);
  if(Math.abs(x)>1e20&&Number.isFinite(mx)&&mx>.97&&mx<1.01&&Math.abs(p.getY(bad)-p.getY(mirror))<1e-5&&Math.abs(p.getZ(bad)-p.getZ(mirror))<1e-5){p.setX(bad,-mx);repaired++;}
 }
 if(repaired){p.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere();}
 });return repaired;
}
