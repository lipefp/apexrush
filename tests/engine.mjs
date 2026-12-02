import assert from 'node:assert/strict';
import {createFixedStep,mixAngle} from '../src/core/fixed-step.js';
import {createWeather} from '../src/core/weather.js';
import {execFileSync} from 'node:child_process';
for(const f of ['src/core/fixed-step.js','src/core/weather.js','src/render/batched-lod.js'])execFileSync(process.execPath,['--check',f]);
// Equivalent tick totals and solver results under different render schedules.
function trial(hz){let x=0,v=0;const c=createFixedStep();for(let i=0;i<hz*10;i++)c.advance(1/hz,dt=>{for(let n=0;n<2;n++){const h=dt/2;v+=h*(7-v*.2);x+=v*h;}});return {x,v,ticks:c.ticks};}
const base=trial(60);for(const hz of [30,50,75,120,144,240])assert.deepEqual(trial(hz),base);assert.equal(base.ticks,600);
const c=createFixedStep();let count=0;c.advance(10,()=>count++);assert.equal(count,5);assert(c.droppedSeconds>9);c.suspend();assert.equal(c.alpha,0);assert.equal(c.ticks,5);c.reset();assert.equal(c.ticks,0);assert.equal(c.droppedSeconds,0);assert(Math.abs(mixAngle(3.13,-3.13,.5)-Math.PI)<.02);
console.log('OK: acumulador 30/50/60/75/120/144/240 Hz, limite de catch-up, pausa e interpolação angular. Teste isolado, não é teste de condução completa.');
function scripted(values){return createWeather(()=>values.shift()??0);}
const dry=scripted([]);dry.configure(0);for(let i=0;i<1000;i++)dry.step(1);assert.equal(dry.water,0);assert(!dry.wet);
const rain=scripted([.5,.1,0]);rain.configure(2);const events=[];for(let i=0;i<250;i++){events.push(...rain.step(1));if(i===120){assert(rain.rain<.05);assert(!rain.wet);}}assert.deepEqual(events,['rain-forecast','rain-start','wet-track']);assert(rain.wet);assert(rain.water>.95);
rain.restart();assert.equal(rain.water,0);assert(rain.forecast().includes('Chuva prevista'));
const drying=scripted([0,.1,0]);drying.configure(2);assert(drying.wet);let seq=[];for(let i=0;i<400;i++)seq.push(...drying.step(1));assert.deepEqual(seq,['dry-forecast','rain-stop','dry-track']);assert(!drying.wet);assert.equal(drying.water,0);
console.log('OK: clima seco, aviso antecipado, chuva progressiva, secagem com histerese, reinício.');
