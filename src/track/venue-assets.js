// Venue props: independently cached, bounded loading and spatial instancing.
import {addEnvironmentBatch} from './environment-assets.js';
export function venueFiles(profile){
 return ['toolbox','wrench',...(profile.buildings||profile.forest?['building-k','building-s','shipping-container-a']:[]),...(profile.treeType==='palm'?['palm']:profile.forest?['tropical']:[])];
}
export function fitVenue(size,height){const s=height/size.y;return {sx:s,sy:s,sz:s};}
export async function loadVenueAssets(THREE,Loader,profile){
 const result={parts:{},failures:[]};if(!Loader)return result;
 const base=new URL('assets/venue/',document.baseURI).href;
 await Promise.all(venueFiles(profile).map(async name=>{
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6000);
  try{
   const response=await fetch(base+name+'.glb',{signal:controller.signal});if(!response.ok)throw Error('HTTP '+response.status);
   const gltf=await new Loader().parseAsync(await response.arrayBuffer(),base);const root=gltf.scene;root.updateMatrixWorld(true);
   const box=new THREE.Box3().setFromObject(root),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());center.y=box.min.y;
   if(!Number.isFinite(size.y)||size.y<=0)throw Error('invalid bounds');
   const parts=[],sourceGeos=new Set();root.traverse(o=>{if(!o.isMesh||Array.isArray(o.material))return;const geometry=o.geometry.clone();geometry.applyMatrix4(o.matrixWorld);geometry.translate(-center.x,-center.y,-center.z);geometry.computeBoundingSphere();sourceGeos.add(o.geometry);parts.push({geometry,material:o.material});});
   sourceGeos.forEach(g=>g.dispose());if(!parts.length)throw Error('no mesh');result.parts[name]={parts,size};
  }catch(e){result.failures.push(name+': '+String(e.message||e));}finally{clearTimeout(timer);}
 }));return result;
}
export function addVenue(THREE,parent,asset,items){
 if(!asset||!items.length)return 0;
 return addEnvironmentBatch(THREE,parent,asset.parts,items.map(({height,...t})=>({...t,...fitVenue(asset.size,height)})));
}
