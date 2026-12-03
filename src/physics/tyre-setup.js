// Bounded relative tyre tuning for the single-track simcade solver.
// Pressure is a cold setup value; no gas-law, contact patch or 3-D suspension solver.
import {PRESSURE_KEYS,setupValue} from './setup-engine.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function tyreSetupCalibration(s){
 const pressures=PRESSURE_KEYS.map(k=>setupValue(k,Number.isFinite(s?.[k])?s[k]:s?.tp));
 const delta=pressures.map(p=>p-22);
 // Both very low and very high pressures trade away grip and durability.
 const grip=delta.map(d=>1-.0025*d*d-.002*d);
 const wear=delta.map(d=>1+.014*d*d+.006*d);
 const heat=delta.map(d=>-1.15*d+.12*d*d);
 const camber=[(-setupValue('cf',s?.cf)-2.5),(-setupValue('cr',s?.cr)-1.5)];
 const toe=[(setupValue('tf',s?.tf)-.05), (setupValue('tr',s?.tr)-.15)];
 return {pressures,grip,wear,heat,camber,toe};
}
export function tyreSetupFactors(c,speed,steer,lateralG=0){
 const v=Number.isFinite(speed)?Math.abs(speed):0;
 const corner=clamp(Math.max(Math.abs(Number.isFinite(steer)?steer:0),Math.abs(Number.isFinite(lateralG)?lateralG:0)/3),0,1)*clamp(v/12,0,1);
 const axle=(i)=>{
  const cam=c.camber[i], toe=c.toe[i];
  const g=Number.isFinite(lateralG)?lateralG:0;
  const shift=.18*clamp(g/3.2,-1,1);
  const p=c.grip[i*2]*(.5-shift)+c.grip[i*2+1]*(.5+shift);
  const straightP=(c.grip[i*2]+c.grip[i*2+1])*.5;
  const straight=1-.022*cam-.006*cam*cam-.10*Math.abs(toe);
  const lateral=1+.026*cam-.013*cam*cam-.09*Math.abs(toe);
  return {grip:clamp(p*(straight+(lateral-straight)*corner),.83,1.10),brake:clamp(straightP*straight,.83,1.10)};
 };
 const f=axle(0),r=axle(1);
 return {front:f.grip,rear:r.grip,frontBrake:f.brake,rearBrake:r.brake,yaw:clamp(1+corner*(.35*c.toe[0]-.22*c.toe[1]),.9,1.1),drag:1-.035*(Math.abs(c.toe[0])+Math.abs(c.toe[1])),corner};
}
export function tyreWearAt(c,i){return c.wear[i]*(1+.018*Math.abs(c.camber[i<2?0:1])+.12*Math.abs(c.toe[i<2?0:1])) ;}
export function tyreHeatAt(c,i){return c.heat[i]+1.8*Math.abs(c.camber[i<2?0:1])+10*Math.abs(c.toe[i<2?0:1]);}
