import assert from 'node:assert/strict';
import fs from 'node:fs';
import {QUALIFYING_FORMATS,QUALIFYING_BREAKS,createQualiLap,invalidateQualiLap,crossQualiLine,rankQuali,knockout,finalQualiOrder,storeQualiTime} from '../src/core/qualifying.js';
import {sessionSnapshot,resultsScreen} from '../src/ui/screens/season.js';
const lap=createQualiLap(),times={};const cross=(now,dist,opts={})=>crossQualiLine(lap,{now,dist,length:5000,maxSpeed:95,...opts});
assert.equal(cross(5,0,{onTrack:false}).kind,'outlap');assert.equal(lap.start,null);
assert.equal(cross(10,0).kind,'outlap');assert.equal(lap.start,10);
assert(invalidateQualiLap(lap,'LIMITES DE PISTA'));assert(!invalidateQualiLap(lap,'PIT LANE'));
assert(!storeQualiTime(times,'P',cross(75,5000)));assert.equal(times.P,undefined);
assert(storeQualiTime(times,'P',cross(155,10000)));assert.equal(times.P,80);
assert.equal(cross(160,15000).kind,'invalid');assert.equal(times.P,80);
assert.equal(cross(240,15030).kind,'invalid');assert.equal(times.P,80);
assert.equal(cross(241,15020,{forward:false}).kind,'ignored');
assert(storeQualiTime(times,'P',cross(310,20030,{canStart:false})));assert.equal(times.P,70);assert.equal(lap.start,null);
assert.equal(cross(390,25030,{canStart:false}).kind,'outlap');assert.equal(lap.start,null);
assert(!storeQualiTime(times,'P',{kind:'valid',seconds:Infinity}));
const names=Array.from({length:12},(_,i)=>'D'+i);const q1=Object.fromEntries(names.slice(0,10).map((n,i)=>[n,80+i]));
const r1=knockout(names,q1,4);assert.equal(r1.advance.length,8);assert.deepEqual(r1.eliminated,['D8','D9','D10','D11']);
const q2=Object.fromEntries(r1.advance.slice().reverse().map((n,i)=>[n,83+i]));const r2=knockout(r1.advance,q2,2);assert.equal(r2.advance.length,6);
const q3={D7:90,D6:87,D5:86,D4:84,D3:85,D2:88};const order=finalQualiOrder(rankQuali(r2.advance,q3),[r1,r2]);assert.equal(new Set(order).size,12);assert.deepEqual(order.slice(-6),['D1','D0','D8','D9','D10','D11']);assert.equal(order[0],'D4');
assert.deepEqual(QUALIFYING_FORMATS[0],[480,360,300]);assert.deepEqual(QUALIFYING_BREAKS,[30,20]);
const rounds=[{session:1,times:q1,eliminated:r1.eliminated},{session:2,times:q2,eliminated:r2.eliminated},{session:3,times:q3,eliminated:[]}];const snap=sessionSnapshot({kind:'quali',track:'Spa',drivers:names.map(name=>({name,best:(q3[name]??q2[name]??q1[name]??Infinity)})),order,rounds,playerName:'D11'});assert.equal(snap.pos,12);assert.equal(snap.rows[0].gap,0);assert.match(resultsScreen(snap),/<th scope="col">Q1<\/th>/);assert.match(resultsScreen(snap),/<th scope="col">Q3<\/th>/);
const game=fs.readFileSync('src/game.js','utf8');assert(game.includes("if(QUALI.active){qualiCross(p,onLane,p.v>0);return;}"));assert(game.includes("if(QUALI.active)qualiAIProgress(a)"));assert(game.includes("QUALI.phase='flag'"));assert(game.includes("QUALI.phase='break'"));assert(!game.includes('simAIQuali'));assert(game.includes("QUALI.pending.delete(r.name)"));
console.log('OK: outlap, track limits/pit invalidation, no false best, direction/distance/minimum time, chequered flag, 12→8→6, no-time drivers, stage-specific results, UI contracts.');
const code=game.slice(game.indexOf('const QUALI = {'),game.indexOf('// showUI já foi atualizada',game.indexOf('const QUALI = {')));
const integration=new Function('deps',`const {QUALIFYING_FORMATS,QUALIFYING_BREAKS,createQualiLap,invalidateQualiLap,crossQualiLine,rankQuali,knockout,finalQualiOrder,storeQualiTime}=deps;
 const racers=Array.from({length:12},(_,i)=>({name:'D'+i,dist:0,v:50})),player=racers[0],ais=racers.slice(1),NSEC=3,L=5000,VMAX=95,ST={PLAYING:1,PAUSED:2};let state=1,clock=0,raceTime=0,raceMode='race',QUALI_NEXT_GRID=null,bestLap=Infinity,secBest=[],secFastest=[],secStart=0,lastSecTime=-1,lastSecIdx=-1,pbT=0,lapStart=0;
 const apxNet={connected:false,raceStarted:false},localStorage={getItem:()=>0},window={__apxSpawnTimedBox:()=>{for(const r of racers)r.dist=0;player.lap=0;},__apxSpreadTimedAI:()=>{}},audio={beep(){}},sessionLifecycle={later(){}},$=()=>null,startRace=()=>{},radio=()=>{},showMsg=()=>{},clearKeys=()=>{},fmtTime=t=>String(t),raceControlCarFullyOutside=()=>false;
 ${code}
 return {startQuali,stepQuali,qualiCross,qualiInvalidate,QUALI,racers,player,getBest:()=>bestLap,getGrid:()=>QUALI_NEXT_GRID,advance:(r,now,dist)=>{clock=now;raceTime=now;r.dist=dist;qualiCross(r,false,true);}};` )({QUALIFYING_FORMATS,QUALIFYING_BREAKS,createQualiLap,invalidateQualiLap,crossQualiLine,rankQuali,knockout,finalQualiOrder,storeQualiTime});
const g=integration;g.startQuali();assert.equal(g.QUALI.phase,'run');g.advance(g.player,10,0);g.qualiInvalidate(g.player,'LIMITES DE PISTA');g.advance(g.player,70,5000);assert.equal(g.getBest(),Infinity);g.advance(g.player,145,10000);assert.equal(g.getBest(),75);
for(let i=1;i<12;i++){g.advance(g.racers[i],10,0);g.advance(g.racers[i],90+i,5000);g.qualiInvalidate(g.racers[i],'PIT LANE');}
g.stepQuali(480);assert.equal(g.QUALI.phase,'flag');assert(g.QUALI.pending.has(g.player.name));g.advance(g.player,220,15000);g.stepQuali(1);assert.equal(g.QUALI.phase,'break');assert.equal(g.QUALI.session,2);assert.equal(g.QUALI.eliminated.size,4);assert.equal(g.getBest(),Infinity);assert.equal(Object.keys(g.QUALI.sess).length,0);
g.stepQuali(30);assert.equal(g.QUALI.phase,'run');assert.equal(g.QUALI.timeLeft,360);
for(const r of g.racers.filter(r=>!g.QUALI.eliminated.has(r.name))){g.advance(r,230,0);g.advance(r,310+Number(r.name.slice(1)),5000);g.qualiInvalidate(r,'PIT LANE');}
g.stepQuali(360);g.stepQuali(1);assert.equal(g.QUALI.session,3);assert.equal(g.QUALI.eliminated.size,6);assert.equal(g.QUALI.phase,'break');g.stepQuali(20);
for(const r of g.racers.filter(r=>!g.QUALI.eliminated.has(r.name))){g.advance(r,400,0);g.advance(r,480+Number(r.name.slice(1)),5000);g.qualiInvalidate(r,'PIT LANE');}
g.stepQuali(300);g.stepQuali(1);assert.equal(g.QUALI.phase,'done');assert.equal(g.getGrid().length,12);assert.equal(g.QUALI.rounds.length,3);assert.equal(g.getGrid()[0],'D0');
console.log('OK: actual qualifying controller (mock engine), invalid then valid lap, flag completion, both intervals, stage resets, 12-driver final grid.');
