// Base color is sRGB; normal/roughness are linear data. Keep existing UV layout.
export async function loadSurfaceMaps(THREE, base, aniso, timeoutMs=5000) {
 const loader=new THREE.TextureLoader(), loaded=[];let abandoned=false,timer;
 const keys=['track-color','track-normal','track-roughness','pit-color','pit-normal','pit-roughness'];
 try {
  const work=Promise.all(keys.map(async key=>{const t=await loader.loadAsync(new URL('assets/surfaces/'+key+'.jpg',base).href);if(abandoned){t.dispose();return null;}loaded.push(t);t.colorSpace=key.endsWith('-color')?THREE.SRGBColorSpace:THREE.NoColorSpace;t.wrapS=key.startsWith('track')?THREE.ClampToEdgeWrapping:THREE.RepeatWrapping;t.wrapT=THREE.RepeatWrapping;t.anisotropy=Math.min(4,aniso);t.needsUpdate=true;return t;}));
  const maps=await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('surface timeout')),timeoutMs);})]);
  return {track:maps.slice(0,3),pit:maps.slice(3)};
 }catch(error){abandoned=true;for(const t of loaded)t.dispose();console.warn('[Apex] PBR externo indisponível; usando mapas procedurais.',error);return null;}finally{clearTimeout(timer);}
}
