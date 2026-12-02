// Render-only cadence. No timers, no extra RAF, no catch-up bursts.
export function createVisualCadence(){
 const last=new Map(),counts=new Map();
 function due(key,now,interval,enabled=true){
  if(!enabled){last.delete(key);return false;}
  const previous=last.get(key);
  if(previous!==undefined&&now>=previous&&now-previous<interval)return false;
  last.set(key,now);counts.set(key,(counts.get(key)||0)+1);return true;
 }
 return {due,reset(){last.clear();counts.clear();},report:()=>Object.fromEntries(counts)};
}
export function decorativeEffectsAllowed(profile,auto,tier,quality){
 return !!quality&&!profile.integrated&&!(auto&&!profile.diagnostic&&tier>=1);
}
// Draw only the racing ribbon ahead of the player. Indices are duplicated once
// at build time, allowing one contiguous drawRange across the start/finish seam.
export function ribbonWindow(distance,length,segments,lookAhead=320){
 if(!(length>0&&Number.isInteger(segments)&&segments>1))throw new RangeError('Invalid ribbon');
 const s=((distance%length)+length)%length,step=length/segments;
 const first=Math.min(segments-1,Math.floor(s/step));
 const count=Math.min(segments,Math.ceil(lookAhead/step)+1);
 return {first,count,offset:first*6,indexCount:count*6,step,s};
}
export function ribbonAhead(k,window){return (window.first+k)*window.step-window.s;}
export function ribbonAlpha(ahead,lookAhead=320){return Math.max(0,Math.min(1,(lookAhead-ahead)/35));}
