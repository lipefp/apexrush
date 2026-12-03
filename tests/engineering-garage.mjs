import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PRESETS,trackPreset,encodeSetup,decodeSetup,readLibrary,writeLibrary,validateSetup} from '../src/core/setup-library.js';
import {normalizeSetup,SETUP_SCHEMA} from '../src/physics/setup-engine.js';
import {createWeather} from '../src/core/weather.js';
import {weatherPanel,libraryPanel,comparePanel} from '../src/ui/screens/engineering.js';
const tracks=['Circuito Atlântico','Serra Técnica','Xangai','Interlagos','Monza','Spa-Francorchamps','Silverstone','Red Bull Ring','Zandvoort','Montreal'];
assert.equal(PRESETS.length,6);assert.deepEqual(PRESETS[0].setup,normalizeSetup());
for(const p of PRESETS)assert.deepEqual(validateSetup(p.setup),p.setup);
for(const t of tracks)for(const m of ['practice','quali','race'])for(const wet of [true,false])assert.deepEqual(validateSetup(trackPreset(t,m,wet).setup),trackPreset(t,m,wet).setup);
assert(trackPreset('Monza').setup.fw<trackPreset('Silverstone').setup.fw);
const setup=trackPreset('Monza').setup;const text=encodeSetup('Monza',setup);assert.deepEqual(decodeSetup(text),{name:'Monza',setup});assert.throws(()=>decodeSetup('{}'));assert.throws(()=>decodeSetup(text.replace('"fw": 2','"fw": 900')));assert.throws(()=>validateSetup({...setup,pfl:'22'}));assert.throws(()=>validateSetup({}));
const memory=new Map(),storage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};const saved=[{id:'1',name:'<test>',track:'Monza',mode:'race',setup}];writeLibrary(storage,saved);assert.deepEqual(readLibrary(storage),saved);
assert(libraryPanel({recommended:trackPreset('Monza'),saved}).includes('&lt;test&gt;'));assert(!libraryPanel({saved}).includes('<test>'));assert(comparePanel(setup,saved[0],[['fw','Asa']]).includes('&lt;test&gt;'));
const values=[.5,.1,0],pre=createWeather(()=>values.shift());pre.configure(2);const outlook=pre.outlook([0,60,180,300]);assert.equal(pre.time,0);assert.equal(pre.rain,0);assert(outlook[2].rain>.9);const live=createWeather(()=>{throw Error('must not reroll');});live.configure(2,pre.planSnapshot());assert.deepEqual(live.outlook([0,60,180,300]),outlook);for(let i=0;i<180;i++)live.step(1);assert.equal(live.rain,outlook[2].rain);assert.equal(live.water,outlook[2].water);assert(weatherPanel({points:outlook,rain:0,water:0,forecast:pre.forecast()}).includes('PREVISÃO DA SESSÃO'));assert.equal(pre.time,0);
for(const mode of [0,1]){const w=createWeather();w.configure(mode);assert(w.outlook().every(p=>p.water===mode));}
const g=fs.readFileSync('src/game.js','utf8');assert(g.includes('weather.configure(wxMode,getPreparedWeather().planSnapshot())'));assert(g.includes('engineering:engineeringView(mode)'));assert(g.includes('window.__apxQualiEngineering?.()'));assert(g.includes('!QUALI.eliminated.has(player.name)&&!apxNet.connected'));assert(!g.includes('setC(player, 3)'));assert.equal(Object.keys(SETUP_SCHEMA).length,24);
console.log('OK: 6 presets, 60 circuit/session/weather configurations, strict JSON, persistence, escaped UI, forecast reuse and read-only projection, qualifying edit guard.');
