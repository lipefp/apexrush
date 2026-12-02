// Distant-only vertex clustering. Keeps separate material/mesh runs and normal/UV seams.
// Inputs in car-space metres. Returns indexed triangles, never mutates the source.
export function reduceIndexed(p,n,uv,indices,cell=0.055){
 const map=new Map(), remap=new Int32Array(p.length/3).fill(-1), pos=[],norm=[],tex=[],counts=[],out=[];
 for(let k=0;k<indices.length;k++){
  const i=indices[k];if(remap[i]>=0)continue;
  const a=i*3,b=i*2;
  const key=[Math.round(p[a]/cell),Math.round(p[a+1]/cell),Math.round(p[a+2]/cell),Math.round(n[a]*2),Math.round(n[a+1]*2),Math.round(n[a+2]*2),Math.round(uv[b]*8),Math.round(uv[b+1]*8)].join(',');
  let id=map.get(key);if(id===undefined){id=counts.length;map.set(key,id);pos.push(0,0,0);norm.push(0,0,0);tex.push(0,0);counts.push(0);}
  remap[i]=id;counts[id]++;for(let j=0;j<3;j++){pos[id*3+j]+=p[a+j];norm[id*3+j]+=n[a+j];}tex[id*2]+=uv[b];tex[id*2+1]+=uv[b+1];
 }
 for(let i=0;i<counts.length;i++){const c=counts[i],a=i*3,b=i*2;for(let j=0;j<3;j++)pos[a+j]/=c;const l=Math.hypot(norm[a],norm[a+1],norm[a+2])||1;for(let j=0;j<3;j++)norm[a+j]/=l;tex[b]/=c;tex[b+1]/=c;}
 const seen=new Set();for(let i=0;i+2<indices.length;i+=3){const a=remap[indices[i]],b=remap[indices[i+1]],c=remap[indices[i+2]];if(a===b||b===c||a===c)continue;const key=a<b&&a<c?`${a}/${b}/${c}`:b<c?`${b}/${c}/${a}`:`${c}/${a}/${b}`;if(seen.has(key))continue;seen.add(key);out.push(a,b,c);}
 // Small components and thin surfaces that collapse remain at original fidelity.
 if(out.length<indices.length*.08||out.length>=indices.length*.96)return {p,n,uv,indices};
 return {p:pos,n:norm,uv:tex,indices:out};
}
