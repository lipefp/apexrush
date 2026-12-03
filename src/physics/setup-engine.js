// Relative simcade tuning, deliberately preserves the V12.7 neutral calibration.
// Not a measured aerodynamic model; coefficients are bounded and need track testing.
export const SETUP_SCHEMA = Object.freeze({
  fw:Object.freeze({min:1,max:11,default:6}), rw:Object.freeze({min:1,max:11,default:6}),
  tp:Object.freeze({min:19,max:26,default:22}), bb:Object.freeze({min:45,max:60,default:56}),
  bp:Object.freeze({min:70,max:100,default:100}), eb:Object.freeze({min:1,max:10,default:5}),
  dp:Object.freeze({min:10,max:100,default:50}), dc:Object.freeze({min:10,max:100,default:40}),
  sf:Object.freeze({min:1,max:20,default:10}), sr:Object.freeze({min:1,max:20,default:10}),
  af:Object.freeze({min:1,max:15,default:8}), ar:Object.freeze({min:1,max:15,default:8}),
  hf:Object.freeze({min:20,max:50,default:35}), hr:Object.freeze({min:30,max:80,default:55}),
  sc:Object.freeze({min:1,max:10,default:5}), se:Object.freeze({min:1,max:10,default:5})
});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function setupValue(key,value){
  const rule=Object.hasOwn(SETUP_SCHEMA,key)?SETUP_SCHEMA[key]:null;
  if(!rule)throw new RangeError('Unknown setup parameter');
  return typeof value==='number'&&Number.isFinite(value)?clamp(Math.round(value),rule.min,rule.max):rule.default;
}
export function normalizeSetup(input={}){return Object.fromEntries(Object.keys(SETUP_SCHEMA).map(k=>[k,setupValue(k,input?.[k])]));}
export function aeroAtSpeed(setup,speed){
  const v=Number.isFinite(speed)?Math.abs(speed):0;
  const q=Math.min(1.5,(v/60)**2);
  const front=1+.085*(setup.fw-6)/5*q;
  const rear=1+.085*(setup.rw-6)/5*q;
  return {front,rear,mean:(front+rear)*.5};
}
export const pressureGrip=s=>1-.01*(s.tp-22);
export const topSpeedFactor=s=>(1-.04*((s.fw+s.rw)/12-1))*(1+.002*(s.tp-22));
export const wearFactor=s=>1+.03*(s.tp-22);
export const brakePressureFactor=s=>s.bp/100;
export const engineBrakeFactor=s=>1+(s.eb-5)*.10;
