import assert from 'node:assert/strict';
import {clockSync,interpolatePose} from '../src/net/sync.js';
const c=clockSync();c.sample(1000,1130,1060);assert.equal(c.now(2000),2100);c.sample(2000,2500,2400);assert.equal(c.now(3000),3100);assert.equal(c.report().rttMs,60);
const list=[{at:100,x:0,z:4,h:3.1},{at:200,x:10,z:14,h:-3.1}];const p=interpolatePose(list,275);assert.equal(p.x,5);assert.equal(p.z,9);assert(Math.abs(p.h-Math.PI)<.01);assert.equal(interpolatePose(list,1000).x,10);assert.equal(interpolatePose([],0),null);console.log('OK: clock offset, RTT selection, interpolation, heading wrap, bounded extrapolation.');
