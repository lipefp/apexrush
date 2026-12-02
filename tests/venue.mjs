import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {venueFiles,fitVenue} from '../src/track/venue-assets.js';
const dir='public/assets/venue/';const manifest=JSON.parse(fs.readFileSync(dir+'manifest.json'));assert.equal(manifest.length,7);
for(const f of manifest){const b=fs.readFileSync(dir+f.file);assert.equal(b.length,f.bytes);assert.equal(crypto.createHash('sha256').update(b).digest('hex'),f.sha256);assert.equal(b.toString('ascii',0,4),'glTF');assert.equal(b.readUInt32LE(8),b.length);const n=b.readUInt32LE(12),j=JSON.parse(b.subarray(20,20+n));assert(j.buffers[0].byteLength<=b.length-28-n);assert(j.images.every(i=>i.bufferView!==undefined && !i.uri));for(const v of j.bufferViews)assert((v.byteOffset||0)+v.byteLength<=j.buffers[0].byteLength);for(const m of j.meshes)for(const p of m.primitives)assert.equal(j.accessors[p.indices].count%3,0);if(['palm.glb','tropical.glb'].includes(f.file)){assert.equal(j.materials[0].alphaMode,'MASK');assert.equal(j.materials[0].doubleSided,true);}}
assert.deepEqual(venueFiles({treeType:'pine'}),['toolbox','wrench']);assert(venueFiles({forest:true}).includes('tropical'));assert(venueFiles({treeType:'palm'}).includes('palm'));assert(venueFiles({buildings:true}).includes('building-k'));assert.deepEqual(fitVenue({y:2},4),{sx:2,sy:2,sz:2});
console.log('OK: 7 GLBs, hashes e buffers, alpha mask, perfis e escala uniforme.');
