// Optional track environment: local GLBs, one-time setup, no per-frame geometry rebuilds.
export function environmentTriangles(geometry) {
  return Math.floor((geometry.index?.count ?? geometry.attributes.position.count)/3);
}
export function selectedPines(count) { return Math.min(32,Math.floor(count/6)); }
export function shouldUseDayHDR(time,water,currentHDR) {
  return time==='day' && water < (currentHDR ? .48 : .32);
}
const base='/assets/environment/';
async function fetchBuffer(file) {
  const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),6000);
  try { const response=await fetch(base+file,{signal:controller.signal}); if(!response.ok)throw Error('HTTP '+response.status); return await response.arrayBuffer(); }
  finally {clearTimeout(timeout);}
}
function normalizedParts(THREE,root) {
  root.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(root);
  const center=bounds.getCenter(new THREE.Vector3());center.y=bounds.min.y;
  const parts=[];
  root.traverse(obj=>{
    if(!obj.isMesh || Array.isArray(obj.material))return;
    const geometry=obj.geometry.clone();
    geometry.applyMatrix4(obj.matrixWorld);geometry.translate(-center.x,-center.y,-center.z);
    geometry.computeBoundingSphere();
    obj.material.roughness=.86;obj.material.metalness=0;
    parts.push({geometry,material:obj.material});
  });
  return parts;
}
function pineParts(THREE,root) {
  const result=[];
  root.traverse(obj=>{
    if(!obj.isMesh || Array.isArray(obj.material))return;
    const geo=obj.geometry;geo.computeBoundingBox();
    const box=geo.boundingBox, size=box.getSize(new THREE.Vector3());
    if(size.y<4 || result.length>=3)return;
    const geometry=geo.clone();
    geometry.translate(-(box.min.x+box.max.x)/2,-box.min.y,-(box.min.z+box.max.z)/2);
    geometry.computeBoundingSphere();
    const mat=obj.material;mat.transparent=false;mat.depthWrite=true;mat.opacity=1;mat.roughness=1;mat.metalness=0;mat.needsUpdate=true;
    result.push({geometry,material:mat,height:size.y});
  });
  return result;
}
export async function loadEnvironmentAssets(THREE,GLTFLoader,{pines=false}={}) {
  const result={stand:[],rail:[],red:[],white:[],pines:[],failures:[]};
  if(!GLTFLoader){result.failures.push('GLTFLoader indisponível');return result;}
  const files={stand:'grandStandCovered.glb',rail:'rail.glb',red:'barrierRed.glb',white:'barrierWhite.glb',...(pines?{pines:'pinetrees.glb'}:{})};
  await Promise.all(Object.entries(files).map(async ([key,file])=>{
    try{
      const gltf=await new GLTFLoader().parseAsync(await fetchBuffer(file),base);
      result[key]=key==='pines'?pineParts(THREE,gltf.scene):normalizedParts(THREE,gltf.scene);
      if(!result[key].length)throw Error('sem geometria utilizável');
      const kept=new Set(result[key].map(p=>p.material)), geometries=new Set(),materials=new Set();
      gltf.scene.traverse(o=>{if(o.isMesh){geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);}});
      geometries.forEach(g=>g.dispose());materials.forEach(m=>{if(!kept.has(m))m.dispose();});
    }catch(e){result[key]=[];result.failures.push(file+': '+String(e.message||e));}
  }));
  return result;
}
export function addEnvironmentBatch(THREE,parent,parts,transforms) {
  if(!parts.length||!transforms.length)return 0;
  const dummy=new THREE.Object3D();let triangles=0;
  for(const part of parts){
    const batch=new THREE.InstancedMesh(part.geometry,part.material,transforms.length);
    transforms.forEach((t,i)=>{dummy.position.set(t.x,t.y,t.z);dummy.rotation.set(0,t.rot||0,0);dummy.scale.set(t.sx,t.sy,t.sz);dummy.updateMatrix();batch.setMatrixAt(i,dummy.matrix);});
    batch.instanceMatrix.needsUpdate=true;batch.computeBoundingBox();batch.computeBoundingSphere();batch.castShadow=false;batch.receiveShadow=false;
    parent.add(batch);triangles+=environmentTriangles(part.geometry)*transforms.length;
  }
  return triangles;
}
export async function loadDayEnvironment(THREE,renderer) {
  let loader;
  try{loader=(await Promise.race([import('three/addons/loaders/RGBELoader.js'),new Promise((_,reject)=>setTimeout(()=>reject(Error('timeout RGBELoader')),6000))])).RGBELoader;}
  catch(e){return {target:null,error:'RGBELoader indisponível: '+String(e.message||e)};}
  let source,pm;
  try{
    // Parse from a bounded local fetch. No HDR image shown as a background.
    const parsed=new loader().setDataType(THREE.HalfFloatType).parse(await fetchBuffer('belfast_farmhouse_512.hdr'));
    source=new THREE.DataTexture(parsed.data,parsed.width,parsed.height,THREE.RGBAFormat,parsed.type);
    source.colorSpace=THREE.LinearSRGBColorSpace;source.mapping=THREE.EquirectangularReflectionMapping;
    source.minFilter=source.magFilter=THREE.LinearFilter;source.generateMipmaps=false;source.flipY=true;source.needsUpdate=true;
    pm=new THREE.PMREMGenerator(renderer);
    return {target:pm.fromEquirectangular(source),error:null};
  }catch(e){return {target:null,error:String(e.message||e)};}
  finally{source?.dispose();pm?.dispose();}
}
