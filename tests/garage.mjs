import assert from 'node:assert/strict';
import {garageScreen,setupSummary,setupIndicators} from '../src/ui/screens/garage.js';
import {paddockScreen,teamsScreen} from '../src/ui/screens/paddock.js';
const team={name:'Apex & Racing',code:'AX',overall:79,motor:80,aero:70,reliability:80,strategy:90,city:'Brasil',css:'#f80',titleSponsor:'Voltex',tyreSupplier:'Draper Tyre',pilots:[{number:26,name:'Jogador'},{number:27,name:'D. Almeida'}]};
const setup={fw:6,rw:6,tp:22,bb:56,grip:1,top:1,wear:1,referenceTop:330};
const neutral=setupSummary(setup);assert.equal(neutral.speed,330);assert.equal(neutral.aero,1);assert.equal(neutral.grip,'+0.0%');assert.equal(neutral.tendency,'Equilibrado');assert.match(setupIndicators({...setup,fw:11,grip:1.05}),/\+5.0%/);
const args={team,track:{n:'Interlagos'},setup,compounds:['Macio','Médio','Duro','Inter','Chuva'].map(name=>({name,color:'#fff'})),compound:2,laps:3,qualiLabel:'Completa'};
for(const mode of ['race','practice','quali']){const h=garageScreen({...args,mode});for(const k of ['fw','rw','tp','bb','bp','eb','dp','dc','sf','sr','af','ar','hf','hr','sc','se','pfl','pfr','prl','prr','cf','cr','tf','tr']){assert(h.includes(`id="apxV_${k}"`));assert(h.includes(`data-sl="${k}"`));}assert(h.includes('id="apxDerived"'));assert(h.includes(`data-v6-mode="${mode}" aria-pressed="true"`));assert(h.includes('data-seg="comp" data-v="2" aria-pressed="true"'));assert(h.includes(mode==='race'?'Ir para o grid':'Sair dos boxes'));}
assert(paddockScreen({team,track:args.track,teams:[team],laps:3}).includes('Apex &amp; Racing'));
assert(teamsScreen({team,teams:[team],index:0}).includes('data-v6-team="0"'));
console.log('OK: telas do paddock e garagem, contratos de ações, setup neutro, compostos e três sessões.');
