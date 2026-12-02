// Local-space collision classification. Parameters are game tuning, not crash-test data.
export const DAMAGE_LIMITS=Object.freeze({frontWing:.60,rearWing:.70,part:.38,suspension:.82});
export const newDamage=()=>({front:[0,0],rear:[0,0],floor:[0,0],pod:[0,0],wheel:[0,0,0,0],pressure:[1,1,1,1]});
export function impactPlan(speed,wx,wz,heading=0,axle=0){
 if(![speed,wx,wz,heading].every(Number.isFinite)||speed<=2.5||Math.hypot(wx,wz)<1e-6)return null;
 const x=wx*Math.cos(heading)-wz*Math.sin(heading),z=wx*Math.sin(heading)+wz*Math.cos(heading);
 const side=x>=0?0:1,energy=Math.min(1.4,Math.max(0,(speed-2.5)/34)),longitudinal=Math.abs(z)>=Math.abs(x)*.85;
 const front=axle!==0?axle>0:z>=0;
 const plan={energy,side,front,longitudinal,frontWing:[0,0],rearWing:[0,0],floor:[0,0],pod:[0,0],wheel:[0,0,0,0]};
 if(longitudinal){
  // Straight hits load both sides, while offset hits concentrate damage.
  const offset=Math.min(1,Math.abs(x)/Math.max(.00001,Math.abs(z)));
  const weights=[0,0];weights[side]=.86+.14*offset;weights[1-side]=.86*(1-offset);
  for(let i=0;i<2;i++){if(front)plan.frontWing[i]=energy*.92*weights[i];else plan.rearWing[i]=energy*.76*weights[i];if(speed>19)plan.wheel[(front?0:2)+i]=energy*(front?.38:.42)*weights[i];}
 }else{
  plan.pod[side]=energy*.67;plan.floor[side]=energy*.53;
  // A wall normal alone does not identify an axle. Avoid always damaging the front wheel.
  if(speed>9){const f=axle===0?Math.max(.2,Math.min(.8,.5+z/(2*Math.max(.00001,Math.abs(x))))):(front?1:0);const k=speed>34?1.05:.72;
   if(axle===0){plan.wheel[side]=energy*k*f;plan.wheel[2+side]=energy*k*(1-f);}else{plan.wheel[(front?0:2)+side]=energy*k;if(speed>28)plan.wheel[(front?2:0)+side]=energy*.20;}}
  if(speed>10&&front&&axle>0)plan.frontWing[side]=energy*.65;
  else if(speed>10&&axle===0&&z>Math.abs(x)*.22)plan.frontWing[side]=energy*.42;
 }
 return plan;
}
export function applyImpactPlan(d,p){if(!p)return;for(const [field,src] of [['rear','rearWing'],['floor','floor'],['pod','pod'],['wheel','wheel']])for(let i=0;i<d[field].length;i++)d[field][i]=Math.min(1,d[field][i]+p[src][i]);}
export function damageState(r){const d=r?._v610Damage;const front=Math.max(r?.fwd||0,...(d?.front||[0,0])),rear=Math.max(...(d?.rear||[0,0]));return {frontLost:front>=DAMAGE_LIMITS.frontWing,rearLost:rear>=DAMAGE_LIMITS.rearWing,criticalWheels:(d?.wheel||[0,0,0,0]).map(x=>x>=DAMAGE_LIMITS.suspension),front,rear};}
export const drsFunctional=r=>{const rear=r?._v610Damage?.rear;return !rear||Math.max(rear[0],rear[1])<DAMAGE_LIMITS.rearWing;};
