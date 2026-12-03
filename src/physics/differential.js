// Relative limited-slip differential approximation for the existing single-track solver.
// No individual wheel angular velocity/torque solver. Defaults are exactly neutral.
import {setupValue} from './setup-engine.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const unit=v=>Number.isFinite(v)?clamp(v,0,1):0;
const finite=v=>Number.isFinite(v)?v:0;
export function differentialFactors(setup, speed, throttle, brake, steer, lateralG, reversing=false){
  const power=(setupValue('dp',setup?.dp)-50)/50;
  const coast=(setupValue('dc',setup?.dc)-40)/60;
  const v=Math.abs(finite(speed));
  const corner=unit(Math.max(Math.abs(finite(steer)),Math.abs(finite(lateralG))/3));
  // Gate out standstill/reverse and straight-line changes. Blend off/on power smoothly.
  const activity=reversing?0:unit((v-2)/10)*corner;
  const on=unit(throttle)*(1-unit(brake))*activity;
  const off=(1-unit(throttle))*activity;
  const exit=on*power, entry=off*coast;
  return {
    yaw:1-.075*exit-.095*entry,
    rearGrip:1-.06*exit+.055*entry,
    // Lower locking can lose effective drive at the unloaded inside tyre; higher locking
    // improves traction relative to neutral but trades away rotation/lateral capacity.
    drive:1+.045*exit,
    on,off
  };
}
