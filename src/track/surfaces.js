// Render-only track utilities. The original sampled spline and collision surfaces remain untouched.
export function terrainTiles(hg, tileCells=48){
 const tiles=[];const {nx,nz,CS,x0,z0,g}=hg;
 for(let z=0;z<nz-1;z+=tileCells)for(let x=0;x<nx-1;x+=tileCells){
  const w=Math.min(tileCells,nx-1-x)+1,h=Math.min(tileCells,nz-1-z)+1;
  const position=new Float32Array(w*h*3),uv=new Float32Array(w*h*2),normal=new Float32Array(w*h*3),index=new Uint16Array((w-1)*(h-1)*6);
  let k=0;
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
   const gx=x+i,gz=z+j,id=gz*nx+gx,px=x0+gx*CS,pz=z0+gz*CS,p=j*w+i;
   position.set([px,g[id]-.22,pz],p*3);uv.set([px/5000+.5,.5-pz/5000],p*2);
   const ax=Math.max(0,gx-1),bx=Math.min(nx-1,gx+1),az=Math.max(0,gz-1),bz=Math.min(nz-1,gz+1);
   const dx=(g[gz*nx+bx]-g[gz*nx+ax])/((bx-ax)*CS),dz=(g[bz*nx+gx]-g[az*nx+gx])/((bz-az)*CS),len=Math.hypot(dx,1,dz);
   normal.set([-dx/len,1/len,-dz/len],p*3);
   if(i<w-1&&j<h-1){index.set([p,p+w,p+1,p+1,p+w,p+w+1],k);k+=6;}
  }
  const protectedVertices=hg.protectedVertices?new Uint8Array(w*h):null;
  if(protectedVertices)for(let j=0;j<h;j++)for(let i=0;i<w;i++)protectedVertices[j*w+i]=hg.protectedVertices[(z+j)*nx+x+i];
  tiles.push({position,uv,normal,index,width:w,height:h,protectedVertices});
 }
 return tiles;
}
// Seamless micro-grain, long-scale wear, and rubber baked into the opaque road texture.
export function asphaltPixels(w,h,withRubber=false){
 const out=new Uint8ClampedArray(w*h*4);let seed=183716;
 const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const u=(x+.5)/w,v=(y+.5)/h;
  // Periodic wave modulation avoids obvious square noise blocks at tile edges.
  const mottling=3*Math.sin(2*Math.PI*(u*3+v*2))+2*Math.cos(2*Math.PI*(u*7-v*3));
  const lateral=14*(u-.5); // track width in metres; track UV spans the full width
  const rubber=withRubber?(Math.exp(-(((lateral-.81)/.34)**2))+Math.exp(-(((lateral+.81)/.34)**2)))*(12+2*Math.cos(v*2*Math.PI)):0;
  const speck=(rnd()+rnd()-1)*37;
  const c=158+mottling+speck-rubber;
  const i=(y*w+x)*4;out[i]=c;out[i+1]=c+1;out[i+2]=c+3;out[i+3]=255;
 }
 return out;
}
export function drawAsphalt(ctx,w,h,rubber){const img=ctx.createImageData(w,h);img.data.set(asphaltPixels(w,h,rubber));ctx.putImageData(img,0,0);}
