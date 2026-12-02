const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const approach=(a,b,s)=>a+clamp(b-a,-s,s);
// Session forecast is sampled once. Rain and surface water are independent.
export function createWeather(random=Math.random){
 let initial=false, plan=null, time=0, rain=0, water=0, wet=false, warned=false, changed=false;
 function restart(){time=0;rain=water=initial?1:0;wet=initial;warned=changed=false;}
 function configure(mode){initial=mode===1;plan=null;if(mode===2){initial=random()<.12;if(random()<.35)plan={at:120+random()*150,to:!initial};}restart();}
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
 return {configure,force,restart,step,forecast,get rain(){return rain},get water(){return water},get wet(){return wet},get time(){return time}};
}
