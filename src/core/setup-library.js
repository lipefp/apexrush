import {normalizeSetup,SETUP_SCHEMA} from '../physics/setup-engine.js';
const make=(id,label,description,patch)=>Object.freeze({id,label,description,setup:Object.freeze(normalizeSetup(patch))});
export const PRESETS=Object.freeze([
 make('balanced','Equilibrado','Referência neutra do solver.',{}),
 make('speed','Velocidade máxima','Menor carga e arrasto; menos margem em curvas rápidas.',{fw:3,rw:3,dp:55,dc:42,sf:12,sr:11,hf:32,hr:48,tf:.03,tr:.10}),
 make('downforce','Alta carga aerodinâmica','Mais carga em curva; sacrifica velocidade final.',{fw:10,rw:10,dp:48,dc:38,sf:12,sr:11,af:9,ar:8,hf:32,hr:52}),
 make('traction','Tração e frenagem','Saídas lentas e estabilidade na frenagem.',{fw:6,rw:8,dp:57,dc:48,sf:9,sr:7,af:7,ar:6,bb:55,bp:96}),
 make('wet','Chuva','Maior estabilidade traseira e respostas suaves.',{fw:9,rw:10,dp:35,dc:45,sf:6,sr:6,af:5,ar:5,hf:42,hr:65,bp:88,eb:4,bb:55}),
 make('endurance','Preservação dos pneus','Ajustes conservadores de geometria e transferência de carga.',{fw:7,rw:8,dp:45,dc:45,sf:8,sr:8,af:6,ar:6,cf:-2.3,cr:-1.4,tf:.03,tr:.10,bp:94})
]);
const tracks={ 'Circuito Atlântico':['balanced',{}], 'Serra Técnica':['traction',{fw:8,rw:9}], 'Xangai':['balanced',{fw:6,rw:7}], 'Interlagos':['traction',{fw:7,rw:8}], 'Monza':['speed',{fw:2,rw:3}], 'Spa-Francorchamps':['balanced',{fw:5,rw:6}], 'Silverstone':['downforce',{fw:9,rw:9}], 'Red Bull Ring':['traction',{fw:5,rw:6}], 'Zandvoort':['downforce',{fw:10,rw:11}], 'Montreal':['speed',{fw:4,rw:5,bb:55}]};
export function trackPreset(track,mode='race',wet=false){const [id,patch]=Object.hasOwn(tracks,track)?tracks[track]:['balanced',{}];const base=PRESETS.find(p=>p.id===(wet?'wet':id));return make('recommended','Recomendado · '+track,wet?'Referência para pista molhada.':'Referência por circuito · '+(mode==='quali'?'classificação':mode==='practice'?'treino':'corrida'),{...base.setup,...(wet?{}:patch),...(mode==='quali'&&!wet?{bp:100}: {})});}
export function cleanName(name){return String(name??'').trim().slice(0,64);}
export function validateSetup(input){if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Setup inválido.');for(const [k,r] of Object.entries(SETUP_SCHEMA)){if(!Object.hasOwn(input,k)||typeof input[k]!=='number'||!Number.isFinite(input[k])||input[k]<r.min||input[k]>r.max)throw Error('Parâmetro inválido: '+k);}return normalizeSetup(input);}
export function encodeSetup(name,setup){return JSON.stringify({format:'apex-rush-setup',version:1,name:cleanName(name)||'Personalizado',setup:validateSetup(setup)},null,2);}
export function decodeSetup(text){if(typeof text!=='string'||text.length>12000)throw Error('Arquivo de setup inválido ou muito grande.');const d=JSON.parse(text);if(d?.format!=='apex-rush-setup'||d.version!==1)throw Error('Formato de setup incompatível.');return {name:cleanName(d.name)||'Importado',setup:validateSetup(d.setup)};}
export const LIBRARY_KEY='apex_setup_library_v1';
export function readLibrary(storage){try{const v=JSON.parse(storage.getItem(LIBRARY_KEY)||'[]');if(!Array.isArray(v))return [];return v.slice(0,100).flatMap(x=>{try{if(typeof x.id!=='string'||!cleanName(x.name)||typeof x.track!=='string'||!['race','quali','practice'].includes(x.mode))return [];return [{id:x.id.slice(0,80),name:cleanName(x.name),track:x.track.slice(0,100),mode:x.mode,setup:validateSetup(x.setup)}];}catch{return [];}});}catch{return [];}}
export function writeLibrary(storage,records){storage.setItem(LIBRARY_KEY,JSON.stringify(records.slice(0,100)));}
