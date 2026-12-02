// Simcade calibration. No dependence on renderer, frame rate or DOM.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function steeringCurve(input,speed){
 const x=clamp(input,-1,1),e=1+.22*clamp(Math.abs(speed)/60,0,1);
 return Math.sign(x)*Math.pow(Math.abs(x),e);
}
export function inverseSteeringCurve(input,speed){
 const x=clamp(input,-1,1),e=1+.22*clamp(Math.abs(speed)/60,0,1);
 return Math.sign(x)*Math.pow(Math.abs(x),1/e);
}
export function yawTarget(input,speed,frontGrip,radius,entryMultiplier=1,reverse=false){
 const v=Math.abs(speed),max=Math.min(v/radius,.97*Math.max(0,frontGrip)/Math.max(v,1));
 return clamp(steeringCurve(input,v)*entryMultiplier,-1,1)*max*(reverse?-1:1);
}
export function brakeBalanceLimit(frontLoad,frontBias,frontFactor=1,rearFactor=1){
 const bias=clamp(frontBias,.45,.60),load=clamp(frontLoad,.52,.61);
 return clamp(Math.min(load/bias*frontFactor,(1-load)/(1-bias)*rearFactor),0,1.03);
}
export function createDrivingLoad(){return {lateralG:0,longitudinalG:0,rawLateralG:0,rawLongitudinalG:0};}
export function updateDrivingLoad(load,oldX,oldZ,newX,newZ,fx,fz,dt){
 if(!(dt>0))return load;
 // Local +X is the left side of the F26. Inertial load transfers to the opposite side.
 const ax=(newX-oldX)/dt,az=(newZ-oldZ)/dt;
 load.rawLateralG=clamp((ax*fz-az*fx)/9.81,-5,5);
 load.rawLongitudinalG=clamp((ax*fx+az*fz)/9.81,-5,5);
 const a=1-Math.exp(-dt/.10);
 load.lateralG+=(load.rawLateralG-load.lateralG)*a;
 load.longitudinalG+=(load.rawLongitudinalG-load.longitudinalG)*a;
 return load;
}
export function tyreCornerLoad(g){return {amount:clamp(Math.abs(g)/3.2,0,1),outside:g>0?1:0};}
export function wheelCornerWear(g,wheel){const {amount,outside}=tyreCornerLoad(g);return (wheel%2===outside)?1+.28*amount:1-.07*amount;}
