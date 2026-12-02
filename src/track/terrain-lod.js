// Render-only terrain index LOD. Keep every block boundary vertex, including tile seams.
// A residual range bound guarantees the two piecewise-linear surfaces differ by <= tolerance.
export function coarseTerrainIndices(tile,{block=8,tolerance=.18,protectedVertices=null}={}){
 const {position:p,width:w,height:h}=tile;
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<2||h<2)throw Error('terrain grid dimensions');
 const out=[];let simplified=0,maxErrorBound=0;
 const id=(x,z)=>z*w+x, y=(x,z)=>p[id(x,z)*3+1];
 function fine(x,z,bw,bh){for(let j=z;j<z+bh;j++)for(let i=x;i<x+bw;i++){const k=id(i,j);out.push(k,k+w,k+1,k+1,k+w,k+w+1);}}
 function visit(x,z,bw,bh){
  if(bw<4||bh<4){fine(x,z,bw,bh);return;}
  const base=y(x,z),sx=(y(x+bw,z)-base)/bw,sz=(y(x,z+bh)-base)/bh;let lo=0,hi=0,protect=false;
  for(let j=0;j<=bh;j++)for(let i=0;i<=bw;i++){
   const k=id(x+i,z+j),r=y(x+i,z+j)-base-i*sx-j*sz;lo=Math.min(lo,r);hi=Math.max(hi,r);
   if(protectedVertices?.[k])protect=true;
  }
  // All vertices of both triangulations lie within [lo,hi] of the same plane.
  // Affine interpolation therefore bounds the difference EVERYWHERE, not just at grid nodes.
  if(!protect&&hi-lo<=tolerance){
   const c=id(x+Math.floor(bw/2),z+Math.floor(bh/2)),edge=[];
   for(let j=0;j<bh;j++)edge.push(id(x,z+j));
   for(let i=0;i<bw;i++)edge.push(id(x+i,z+bh));
   for(let j=bh;j>0;j--)edge.push(id(x+bw,z+j));
   for(let i=bw;i>0;i--)edge.push(id(x+i,z));
   for(let i=0;i<edge.length;i++)out.push(c,edge[i],edge[(i+1)%edge.length]);
   simplified++;maxErrorBound=Math.max(maxErrorBound,hi-lo);return;
  }
  if(bw>=8&&bh>=8){const a=Math.floor(bw/2),b=Math.floor(bh/2);visit(x,z,a,b);visit(x+a,z,bw-a,b);visit(x,z+b,a,bh-b);visit(x+a,z+b,bw-a,bh-b);}
  else fine(x,z,bw,bh);
 }
 for(let z=0;z<h-1;z+=block)for(let x=0;x<w-1;x+=block)visit(x,z,Math.min(block,w-1-x),Math.min(block,h-1-z));
 return {index:new Uint16Array(out),simplified,maxErrorBound};
}
export function terrainNearDistance(profile,auto,tier,quality){
 if(profile.mode==='integrated')return 130;
 if(profile.diagnostic)return Infinity; // A/B profiles retain identical geometry
 if(!auto)return quality?Infinity:200;
 if(profile.integrated)return 130;
 return [Infinity,260,200,150][Math.max(0,Math.min(3,tier))];
}
export function tileDistance2(bounds,x,z){const dx=Math.max(bounds.minX-x,0,x-bounds.maxX),dz=Math.max(bounds.minZ-z,0,z-bounds.maxZ);return dx*dx+dz*dz;}
export function createTerrainLOD(){
 const tiles=[];let full=0,coarse=0,active=0,selected=0,changes=0,maxErrorBound=0;
 function add(mesh,tile,plan){
  const n=tile.index.length,m=plan.index.length,p=tile.position;let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
  for(let i=0;i<p.length;i+=3){minX=Math.min(minX,p[i]);maxX=Math.max(maxX,p[i]);minZ=Math.min(minZ,p[i+2]);maxZ=Math.max(maxZ,p[i+2]);}
  const entry={mesh,bounds:{minX,minZ,maxX,maxZ},n,m,far:false};tiles.push(entry);full+=n/3;coarse+=m/3;selected+=n/3;maxErrorBound=Math.max(maxErrorBound,plan.maxErrorBound);
  mesh.geometry.setDrawRange(0,n);
 }
 function update(x,z,near){
  if(!Number.isFinite(x)||!Number.isFinite(z))return;
  for(const t of tiles){const limit=t.far?near*.8:near;const far=t.m<t.n&&Number.isFinite(near)&&tileDistance2(t.bounds,x,z)>limit*limit;if(far===t.far)continue;t.far=far;t.mesh.geometry.setDrawRange(far?t.n:0,far?t.m:t.n);active+=far?1:-1;selected+=(far?1:-1)*(t.m-t.n)/3;changes++;}
 }
 return {add,update,get savedTriangles(){return full-selected;},get coarseTiles(){return active;},report:()=>({tiles:tiles.length,coarseTiles:active,fullTriangles:full,allCoarseTriangles:coarse,selectedTriangles:selected,savedTriangles:full-selected,changes,maxErrorBound:+maxErrorBound.toFixed(4)})};
}
