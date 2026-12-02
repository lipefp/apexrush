// One thermal multiplier per wheel, with continuous transitions. Game calibration, not measured tyre data.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function tyreThermalGrip(temp,compound=1){
 const t=Number.isFinite(temp)?temp:65;
 const lo=compound>=3?50:75, hi=compound>=3?85:105;
 if(t<lo)return 1-.14*clamp((lo-t)/(lo-20),0,1);
 return 1-.10*clamp((t-hi)/30,0,1);
}
export function axleThermalGrip(temps,compound){
 const a=temps.map(t=>tyreThermalGrip(t,compound));return [(a[0]+a[1])*.5,(a[2]+a[3])*.5];
}
