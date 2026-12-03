import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRacecraft,planRacecraft,snapshotTraffic,trackGap} from '../src/ai/racecraft.js';
const L=5000, ratings={racecraft:90,aggression:85}, dt=1/120;
const car=(dist,lat,v,pit=false)=>({dist,lat,v,latV:0,pit,finished:false});
const decide=(s,t,opts={})=>planRacecraft(s,t,0,L,opts.dt??dt,opts.base??0,5.6,opts.ratings??ratings,opts.neutral??false,opts.disabled??false,opts.wet??false,opts.allowDefense??true);
assert.equal(trackGap(4995,5004,L),9);assert.equal(trackGap(4995,4,L),9);assert.equal(trackGap(4,4995,L),-9);
let t=[car(4990,0,60),car(5015,0,45)],s=createRacecraft();decide(s,t);assert.equal(s.mode,'pass');assert.equal(s.passes,1);const lane=s.lane;for(let i=0;i<120;i++){t[1].lat=Math.sin(i/12)*.2;decide(s,t);assert.equal(s.lane,lane);assert.equal(s.passes,1);}
t[0].dist=5025;decide(s,t);assert.equal(s.completed,1);assert.equal(s.mode,'line');
s=createRacecraft();t=[car(100,0,60),car(120,0,45),car(106,-3.1,58),car(107,3.1,58)];decide(s,t);assert.equal(s.mode,'line');assert(s.limit<60);
s=createRacecraft();t=[car(100,0,60),car(120,0,45),car(106,-3.1,58)];decide(s,t);assert.equal(s.mode,'pass');assert(s.lane>0);
s=createRacecraft();t=[car(100,0,40),car(80,1.4,45)];decide(s,t);assert.equal(s.mode,'defend');assert.equal(s.defenses,1);for(let i=0;i<700;i++)decide(s,t);assert.equal(s.defenses,1);
s=createRacecraft();decide(s,t,{ratings:{racecraft:75,aggression:60}});assert.equal(s.mode,'line');
s=createRacecraft();decide(s,t,{allowDefense:false});assert.equal(s.mode,'line');
s=createRacecraft();t=[car(100,0,50),car(102,2.2,52),car(99,-2.2,52)];decide(s,t,{base:5});assert.equal(s.lat,0);assert.equal(s.mode,'line');
s=createRacecraft();t=[car(100,0,45),car(120,0,25)];decide(s,t,{neutral:true});assert.equal(s.mode,'line');assert(s.limit<45);decide(s,t);assert.equal(s.mode,'pass');decide(s,t,{neutral:true});assert.equal(s.mode,'line');assert.equal(s.aborts,1);
s=createRacecraft();t=[car(100,0,60),car(115,0,0,true)];decide(s,t);assert.equal(s.mode,'line');assert.equal(s.limit,Infinity);
s=createRacecraft();t=[car(100,0,60),car(115,0,30)];const dry=decide(s,t).limit;const rain=decide(createRacecraft(),t,{wet:true}).limit;assert(rain<dry);assert(dry<60);
s=createRacecraft();t=[car(100,0,45),car(5090,1,60)];decide(s,t);assert.equal(s.mode,'yield');assert(s.lat<0);
const source=[{dist:10,lat:0,v:12},{dist:20,lat:1,v:20,pitting:true}],out=[];snapshotTraffic(source,out);source[0].dist=80;assert.equal(out[0].dist,10);const ref=out[0];snapshotTraffic(source,out);assert.equal(out[0],ref);assert.equal(out[0].dist,80);assert(out[1].pit);
// Stress test: finite bounded targets and nonnegative caps under varied traffic.
let rng=7;const random=()=>((rng=Math.imul(rng,1664525)+1013904223|0)>>>0)/4294967296;
s=createRacecraft();for(let i=0;i<10000;i++){const cars=Array.from({length:12},()=>car(random()*100,random()*11.2-5.6,random()*85));decide(s,cars,{base:random()*16-8,neutral:i%11===0,wet:i%3===0});assert(Number.isFinite(s.lat)&&Math.abs(s.lat)<=5.6);assert(s.limit>=0);}
const game=fs.readFileSync('src/game.js','utf8');assert(game.includes('snapshotTraffic(QUALI.active?racers.filter(r=>!QUALI.eliminated.has(r.name)):racers,trafficSnapshot);\n    for (const a of ais) stepAI(a, h);'));assert(game.includes('a.racecraft=createRacecraft();'));assert(game.includes('vt=Math.min(vt,limit)'));assert(!game.includes('applyAIPersonality('));assert(game.includes('racecraft: {drivers:'));
console.log('OK: costura de volta, compromisso de faixa, terceiro carro, defesa única, lado a lado, SC, pit, chuva, retardatário, snapshot reutilizado e 10 mil casos sintéticos.');
