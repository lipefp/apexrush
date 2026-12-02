// Latched road fallback also bounds wheel shading when renderer identity is masked.
export function lightCockpit(profile,auto){return !!(profile.integrated||(profile.mode==='auto'&&auto&&!profile.roadDetail));}
export function lcdInterval(camera,light){return camera===2?(light?160:90):(light?300:200);}
export function createWheelMaterials(root){
 const entries=[],clones=new Map();
 root.traverse(node=>{if(!node.isMesh||!node.material)return;const convert=m=>{
  if(!m.isMeshPhysicalMaterial||!(m.clearcoat>0))return m;
  if(!clones.has(m)){const copy=m.clone();clones.set(m,copy);entries.push({material:copy,clearcoat:copy.clearcoat});}
  return clones.get(m);
 };node.material=Array.isArray(node.material)?node.material.map(convert):convert(node.material);});
 let light=false,changes=0;
 function apply(next){next=!!next;if(next===light)return;light=next;for(const e of entries){e.material.clearcoat=light?0:e.clearcoat;e.material.needsUpdate=true;}changes++;}
 return {apply,report:()=>({light,clearcoatMaterials:entries.length,changes})};
}
// The LCD only uploads on changed visible values; cache is scoped to the actual texture.
export function createLcdCache(){const keys=new WeakMap();let skipped=0;return {changed(texture,values,force=false){const key=JSON.stringify(values);if(!force&&keys.get(texture)===key){skipped++;return false;}keys.set(texture,key);return true;},report:()=>({skipped})};}
