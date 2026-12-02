import assert from 'node:assert/strict';
import fs from 'node:fs';
import {armPose} from '../src/animation/cockpit-arms.js';
import {lightCockpit,lcdInterval,createWheelMaterials,createLcdCache} from '../src/render/cockpit-detail.js';
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
for(const side of [-1,1])for(let i=-1300;i<=1300;i++){
 const angle=i/1000,p=armPose(side,angle),c=Math.cos(angle),s=Math.sin(angle),[x,y,z]=p.shoulder;
 assert(dist([x*c-y*s,x*s+y*c,z],[side*.21,-.20,-.42])<1e-9);
 assert.deepEqual(p.wrist,[side*.152,-.025,-.05]);
 assert(Math.abs(dist(p.shoulder,p.elbow)-p.length)<1e-9);assert(Math.abs(dist(p.elbow,p.wrist)-p.length)<1e-9);
 assert(p.length<.30);assert([...p.elbow,...p.shoulder].every(Number.isFinite));
}
assert(lightCockpit({mode:'auto',roadDetail:false},true));assert(!lightCockpit({mode:'auto',roadDetail:true},true));assert(!lightCockpit({mode:'both',roadDetail:false},true));assert(lightCockpit({mode:'integrated',integrated:true},false));assert.equal(lcdInterval(2,true),160);assert.equal(lcdInterval(1,true),300);
const material={isMeshPhysicalMaterial:true,clearcoat:.7,clone(){return {...this}}},other={isMeshStandardMaterial:true},a={isMesh:true,material},b={isMesh:true,material:[material,other]};const root={traverse(fn){fn(a);fn(b);}};const ctl=createWheelMaterials(root);assert.notEqual(a.material,material);assert.equal(a.material,b.material[0]);assert.equal(b.material[1],other);ctl.apply(true);ctl.apply(true);assert.equal(a.material.clearcoat,0);assert.equal(material.clearcoat,.7);ctl.apply(false);assert.equal(a.material.clearcoat,.7);assert.equal(ctl.report().changes,2);
const lcd=createLcdCache(),t={},u={};assert(lcd.changed(t,[1,'N']));assert(!lcd.changed(t,[1,'N']));assert(lcd.changed(t,[1,'N'],true));assert(lcd.changed(u,[1,'N']));assert(lcd.changed(t,[2,'N']));assert.equal(lcd.report().skipped,1);
const buf=fs.readFileSync('public/assets/models/wheel_url.glb'),j=JSON.parse(buf.subarray(20,20+buf.readUInt32LE(12))),r=JSON.parse(fs.readFileSync('docs/wheel-optimization-v125.json'));assert.equal(r.triangles,j.asset.extras.apexWheelOptimization.triangles);assert(r.triangles<211359*.85);assert.equal(r.meshes.find(m=>m.name==='Plane.014_screen_0').before,r.meshes.find(m=>m.name==='Plane.014_screen_0').after);assert.equal(r.meshes.length,29);
console.log(`OK: ${5202} poses analíticas, ombros fixos, punhos no volante, materiais reversíveis e cache LCD; ${r.triangles} triângulos reais no GLB. Não é validação visual.`);
