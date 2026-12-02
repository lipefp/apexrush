// Diagnostic controls isolate shader costs without changing resolution or simulation.
export const PROFILES = Object.freeze({auto:'Auto FPS',base:'Referência',shadow:'Sem sombras',road:'Asfalto leve',both:'Sem sombras + asfalto leve',integrated:'GPU integrada'});
export function createPerformanceProfile({integrated=false}={}){
 let mode='auto', shadowFallback=integrated, roadFallback=integrated, readyAt=0;
 const original=new WeakMap();
 function select(next,now=0){if(!Object.hasOwn(PROFILES,next))return false;mode=next;if(next==='auto'){shadowFallback=integrated;roadFallback=integrated;}readyAt=now+3000;return true;}
 function resetQuality(auto=true){mode='auto';shadowFallback=integrated&&auto;roadFallback=integrated&&auto;readyAt=0;}
 function observe(auto,tier){if(mode!=='auto'||!auto)return false;if(tier>=2)shadowFallback=true;if(tier>=3&&!roadFallback){roadFallback=true;return true;}return false;}
 function settings(auto,tier){const diagnostic=mode!=='auto';return {mode,label:PROFILES[mode],diagnostic,integrated:mode==='integrated'||(mode==='auto'&&auto&&integrated),shadows:diagnostic?mode!=='shadow'&&mode!=='both'&&mode!=='integrated':!(auto&&shadowFallback),roadDetail:mode==='auto'?!(auto&&roadFallback):mode!=='road'&&mode!=='both'&&mode!=='integrated',shadowPeriod:diagnostic?83:auto?[0,33,50,83][Math.max(0,Math.min(3,tier))]:0,shadowFallback,readyAt};}
 function applyRoad(materials,auto=true){const detail=settings(auto,0).roadDetail;for(const m of materials){if(!m)continue;if(!original.has(m))original.set(m,{normal:m.normalMap||null,rough:m.roughnessMap||null});const o=original.get(m),n=detail?o.normal:null,r=detail?o.rough:null;if(m.normalMap!==n||m.roughnessMap!==r){m.normalMap=n;m.roughnessMap=r;m.needsUpdate=true;}}}
 return {select,resetQuality,observe,settings,applyRoad,ready:now=>now>=readyAt};
}
