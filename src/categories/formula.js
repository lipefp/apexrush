// Current formula profile: unchanged V12.12 simcade constants.
const VMAX = 88;          // m/s (~317 km/h)
const ACC = 26, BRAKE = 38, REV_ACC = 10, REV_MAX = 14;
const G0 = 24, G1 = 0.25; // aderência lateral: G0 + G1*v (downforce)
const RMIN = 7;           // raio mínimo de giro em baixa velocidade
const AI_BRAKE = 30;
const CO = 1.3, CD = 2.0; // colisão carro-carro: 2 círculos por carro (offset, diâmetro)
const DRS_V = 0.085, ERS_V = 0.06, SLIP_V = 0.06; // ganhos de velocidade máxima
const TYRE = [
  { n: 'MACIO', l: 'S', grip: 1.07, rate: 0.52, col: '#ff3b30' },
  { n: 'MÉDIO', l: 'M', grip: 1.0, rate: 0.26, col: '#ffd21a' },
  { n: 'DURO', l: 'H', grip: 0.94, rate: 0.15, col: '#f2f2f2' },
  { n: 'INTERMEDIÁRIO', l: 'I', grip: 0.9, rate: 0.3, col: '#2fd35b', rain: 1 },
  { n: 'CHUVA', l: 'W', grip: 0.82, rate: 0.34, col: '#2f7cff', rain: 2 }
];

export const FORMULA=Object.freeze({id:"formula",label:"Formula F26",model:"f26",physics:Object.freeze({VMAX,ACC,BRAKE,REV_ACC,REV_MAX,G0,G1,RMIN,AI_BRAKE,CO,CD,DRS_V,ERS_V,SLIP_V}),tyres:Object.freeze(TYRE.map(Object.freeze))});
