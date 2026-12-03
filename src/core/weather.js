const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const approach=(a,b,s)=>a+clamp(b-a,-s,s);
// Session forecast is sampled once. Rain and surface water are independent.
export function createWeather(random=Math.random){
 let initial=false, plan=null, time=0, rain=0, water=0, wet=false, warned=false, changed=false;
 function restart(){time=0;rain=water=initial?1:0;wet=initial;warned=changed=false;}
 function configure(mode,prepared){initial=mode===1;plan=null;if(mode===2){if(prepared){initial=!!prepared.initial;plan=prepared.plan?{...prepared.plan}:null;}else{initial=random()<.12;if(random()<.35)plan={at:120+random()*150,to:!initial};}}restart();}
 function planSnapshot(){return {initial,plan:plan?{...plan}:null};}
 // Read-only projection with rounded time bands, not a second random forecast.
 function outlook(offsets=[0,60,180,300,600]){let t=time,r=rain,w=water;const points=[];for(const seconds of offsets){const targetTime=time+Math.max(0,seconds);if(targetTime<t){t=time;r=rain;w=water;}while(t<targetTime){const dt=Math.min(1,targetTime-t);t+=dt;const target=(plan&&t>=plan.at?plan.to:initial)?1:0;r=approach(r,target,dt/(target?45:30));w=approach(w,r,dt/(r>w?65:100));}points.push({seconds,rain:r,water:w,condition:r>.65?'Chuva':r>.02?'Garoa':w>.18?'Secando':'Seco'});}return points;}
 function force(on){initial=!!on;plan=null;restart();}
 function step(dt){if(!(dt>0))return [];time+=dt;const events=[];
   if(plan&&!warned&&time>=plan.at-35){warned=true;events.push(plan.to?'rain-forecast':'dry-forecast');}
   if(plan&&!changed&&time>=plan.at){changed=true;events.push(plan.to?'rain-start':'rain-stop');}
   const target=(changed&&plan?plan.to:initial)?1:0;
   rain=approach(rain,target,dt/(target?45:30));
   water=approach(water,rain,dt/(rain>water?65:100));
   const prior=wet;wet=wet?water>.18:water>=.32;
   if(wet!==prior)events.push(wet?'wet-track':'dry-track');return events;
 }
 function forecast(){if(plan&&!changed)return `${plan.to?'Chuva prevista':'Chuva deve aliviar'} em cerca de ${Math.max(0,Math.ceil((plan.at-time)/15)*15)} s.`;if(rain>.02&&water<.9)return 'A água está se acumulando na pista.';if(rain<.02&&water>.05)return 'A pista está secando gradualmente.';return 'Sem mudança de tempo prevista nesta sessão.';}
 return {configure,force,restart,step,forecast,planSnapshot,outlook,get rain(){return rain},get water(){return water},get wet(){return wet},get time(){return time}};
}
