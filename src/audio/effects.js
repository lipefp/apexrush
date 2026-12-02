// Shared master bus, bounded voices, no timers or animation loops.
export const EFFECTS={"click": ["click_002", "click_004"], "confirm": ["confirmation_001"], "light": ["impactGeneric_light_000", "impactMetal_light_001"], "medium": ["impactMetal_medium_000", "impactPlate_medium_002"], "heavy": ["impactMetal_heavy_001", "impactMetal_heavy_003"], "break": ["impactPlate_light_001", "impactPlate_medium_003"]};
export function impactBand(vol){return vol<.32?'light':vol<.55?'medium':'heavy';}
export function createEffects(ctx,master,base,{fetcher=fetch,random=Math.random,maxVoices=5}={}) {
 const bank=new Map(), last=new Map();let active=0,status='loading';
 const ready=(async()=>{for(const [kind,names] of Object.entries(EFFECTS)){const buffers=await Promise.all(names.map(async name=>{try{const r=await fetcher(new URL('assets/sfx/'+name+'.ogg',base).href);if(!r.ok)return null;return await ctx.decodeAudioData(await r.arrayBuffer());}catch{return null;}}));bank.set(kind,buffers.filter(Boolean));}status=Object.entries(EFFECTS).every(([k,n])=>bank.get(k).length===n.length)?'ready':[...bank.values()].some(b=>b.length)?'partial':'unavailable';})();
 function play(kind,volume=.25){const variants=bank.get(kind);if(!variants?.length||ctx.state!=='running')return false;const now=ctx.currentTime,cd=kind==='break'?.22:kind==='click'||kind==='confirm'?.065:.10;if(now-(last.get(kind)??-Infinity)<cd||active>=maxVoices)return true;
  let source,gain;try{source=ctx.createBufferSource();gain=ctx.createGain();source.buffer=variants[Math.min(variants.length-1,Math.floor(random()*variants.length))];source.playbackRate.value=.94+random()*.12;gain.gain.value=Math.max(0,Math.min(.65,volume));source.connect(gain);gain.connect(master);source.onended=()=>{active=Math.max(0,active-1);source.disconnect();gain.disconnect();};source.start();active++;last.set(kind,now);return true;}catch{source?.disconnect();gain?.disconnect();return false;}
 }
 return {ready,play,report:()=>({status,active,loaded:[...bank.values()].reduce((n,b)=>n+b.length,0)})};
}
