import assert from 'node:assert/strict';
import {PARTS,damageState,tyreValues,recommendation,percent} from '../src/ui/hud/mfd.js';
import {RADIO_CATEGORIES,radioQuestions,cycleCategory} from '../src/ui/hud/radio.js';
assert.equal(PARTS.length,9);assert.equal(damageState(.9).label,'Grave');assert.equal(damageState(.65,true).label,'Perdido');assert.equal(damageState(0).label,'Intacto');assert.equal(damageState(NaN).label,'—');
assert.deepEqual(tyreValues(74.4,.49,1),{temp:'74 °C',wear:49,life:51,pressure:100});assert.equal(tyreValues(null,undefined,NaN).life,null);assert.equal(percent(2),100);
const s={damage:PARTS.map(([id])=>({id,value:0,lost:false})),water:0,comp:{rain:0},wear:[0,0,0,0]};assert.match(recommendation(s),/Sem necessidade/);assert.match(recommendation({...s,water:.5}),/molhada/);assert.match(recommendation({...s,wear:[0,0,.7,0]}),/Desgaste/);s.damage[0].lost=true;assert.match(recommendation(s),/Dano grave/);
const qs=RADIO_CATEGORIES.flatMap(c=>c.ids).map(id=>[id,id,()=>id]);assert.equal(new Set(qs.map(q=>q[0])).size,11);assert.equal(radioQuestions(qs,0).length,4);assert.equal(radioQuestions(qs,2).length,3);assert.equal(cycleCategory(0,-1),2);assert.equal(cycleCategory(2,1),0);console.log('OK: MFD — conversão de pneus, níveis e perda estrutural, recomendações, categorias do rádio.');
