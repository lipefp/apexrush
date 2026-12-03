// Relative suspension model for the existing single-track solver.
// Not a four-corner force/ride-height solver. The default is exactly V12.9.
import {setupValue} from './setup-engine.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const finite=v=>Number.isFinite(v)?v:0;
const delta=(s,k,base,range)=>(setupValue(k,s?.[k])-base)/range;
export function suspensionCalibration(s){
 return {
  frontSpring:delta(s,'sf',10,10),rearSpring:delta(s,'sr',10,10),
  frontBar:delta(s,'af',8,7),rearBar:delta(s,'ar',8,7),
  frontHeight:delta(s,'hf',35,15),rearHeight:delta(s,'hr',55,25),
  compression:delta(s,'sc',5,5),rebound:delta(s,'se',5,5)
 };
}
export const NEUTRAL_SUSPENSION=Object.freeze(suspensionCalibration({}));
export function suspensionFactors(c,speed,steer,lateralG,kerb=false,offroad=false){
 const v=Math.abs(finite(speed)), q=clamp((v/60)**2,0,1.5);
 const corner=clamp(Math.max(Math.abs(finite(steer)),Math.abs(finite(lateralG))/3),0,1)*clamp(v/10,0,1);
 const rough=(offroad?1:kerb?.8:0)*clamp(v/12,0,1);
 // Lower height improves the reference underfloor factor up to an illustrative optimum;
 // extreme low height loses margin (not an explicit bottoming/contact simulation).
 const height=x=>-.045*x-.075*Math.max(0,-x-.45)**2;
 const axle=(spring,bar,h)=>clamp(1+q*height(h)-.018*corner*bar-.012*corner*spring-.05*rough*spring-.022*rough*(c.compression+c.rebound)/2-.016*q*Math.max(0,-spring),.85,1.10);
 return {front:axle(c.frontSpring,c.frontBar,c.frontHeight),rear:axle(c.rearSpring,c.rearBar,c.rearHeight),
  yawResponse:clamp(1+.12*c.frontSpring*corner+.06*c.compression*corner,.82,1.18),
  roughness:rough,corner};
}
export function suspensionVisual(c,front,compressing){
 const spring=front?c.frontSpring:c.rearSpring,bar=front?c.frontBar:c.rearBar;
 return {spring:1+.5*spring,damping:1+.45*(compressing?c.compression:c.rebound),pitch:1-.35*spring,roll:1-.30*bar};
}
