// V12.3: traffic decisions on the fixed physics clock, no DOM or Three.js.
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
export function trackGap(a,b,length){let d=(b-a)%length;if(d>length/2)d-=length;else if(d<-length/2)d+=length;return d;}
export function createRacecraft(){return {mode:'line',target:-1,lane:0,side:0,age:0,cooldown:0,defended:-1,clear:0,limit:Infinity,lat:0,passes:0,completed:0,defenses:0,aborts:0};}
export function snapshotTraffic(racers,out){
  for(let k=0;k<racers.length;k++){const r=racers[k],o=out[k]||(out[k]={});o.dist=r.dist;o.lat=r.lat;o.v=Number.isFinite(r.v)?r.v:0;o.latV=Number.isFinite(r.latV)?r.latV:0;o.pit=!!(r.pitting||r.inLim||r.inBox||r.pitT>0);o.finished=!!r.finished;}
  out.length=racers.length;return out;
}
// A lane change must not cross an overlapping car, or target a lane occupied
// by a third car within the projected overtaking interval.
function laneRoom(traffic,id,target,lane,length){const a=traffic[id];let score=10;
  for(let k=0;k<traffic.length;k++){if(k===id||k===target)continue;const b=traffic[k];if(b.pit!==a.pit)continue;const g=trackGap(a.dist,b.dist,length),p=g+(b.v-a.v)*.65;
    if(Math.min(g,p)>22||Math.max(g,p)<-10)continue;
    const bl=b.lat+clamp(b.latV*.35,-1.1,1.1),d=Math.abs(bl-lane);
    if(d<2.45||((Math.abs(g)<7||Math.abs(p)<7)&&bl>Math.min(a.lat,lane)-1.9&&bl<Math.max(a.lat,lane)+1.9))return -Infinity;
    score=Math.min(score,d);
  }return score;
}
function end(s,cooldown,complete=false){if(s.mode==='pass'){if(complete)s.completed++;else s.aborts++;}s.mode='line';s.target=-1;s.age=0;s.cooldown=Math.max(s.cooldown,cooldown);}
export function planRacecraft(s,traffic,id,length,dt,base,maxLat,ratings,neutral=false,disabled=false,wet=false,allowDefense=true){
  const a=traffic[id],ag=clamp(ratings?.aggression??75,0,100),craft=clamp(ratings?.racecraft??75,0,100);
  s.age+=dt;s.cooldown=Math.max(0,s.cooldown-dt);s.lat=clamp(base,-maxLat,maxLat);s.limit=Infinity;
  if(disabled||a.pit){if(s.mode!=='line')end(s,.7);return s;}
  let lead=-1,leadGap=Infinity,threat=-1,threatGap=-Infinity,blue=-1,blueGap=-Infinity;
  for(let k=0;k<traffic.length;k++){if(k===id)continue;const b=traffic[k];if(b.pit!==a.pit)continue;const g=trackGap(a.dist,b.dist,length),dl=Math.abs(b.lat-a.lat);
    if(g>0&&g<leadGap&&g<75&&dl<2.65){lead=k;leadGap=g;}
    if(!b.finished&&g<-8&&g>-30&&g>threatGap&&b.v>a.v+1.2&&dl<3.6){threat=k;threatGap=g;}
    if(!b.finished&&b.dist-a.dist>length*.5&&g<0&&g>-42&&g>blueGap){blue=k;blueGap=g;}
  }
  if(s.defended!==-1){const b=traffic[s.defended],g=b?trackGap(a.dist,b.dist,length):100;if(g<-42||g>10||b?.pit){s.clear+=dt;if(s.clear>1.5){s.defended=-1;s.clear=0;}}else s.clear=0;}
  if(neutral){if(s.mode!=='line')end(s,1);s.lat=clamp(base,-maxLat,maxLat);}
  else if(blue>=0){if(s.mode!=='yield'||s.target!==blue){if(s.mode!=='line')end(s,.7);s.mode='yield';s.target=blue;s.age=0;s.lane=clamp(traffic[blue].lat+(traffic[blue].lat>=a.lat?-3.1:3.1),-maxLat,maxLat);}s.lat=s.lane;}
  else {
    if(s.mode==='yield')end(s,.5);
    if(s.mode==='pass'){
      const b=traffic[s.target],g=b?trackGap(a.dist,b.dist,length):100;
      if(g < -7 && g > -60)end(s,1,true);
      else if(!b||b.pit||g>65||g<-60||(s.age>7&&g>7)||(g>8&&laneRoom(traffic,id,s.target,s.lane,length)===-Infinity))end(s,1.1);
      else s.lat=s.lane;
    }else if(s.mode==='defend'){
      const b=traffic[s.target],g=b?trackGap(a.dist,b.dist,length):100;
      if(!b||b.pit||g>7||g<-38||s.age>2.2)end(s,.9);else s.lat=s.lane;
    }
    if(s.mode==='line'&&s.cooldown===0&&lead>=0){const b=traffic[lead],dv=a.v-b.v;
      const reach=clamp(16+Math.max(0,dv)*1.1+craft*.14,25,62);
      if(leadGap>5&&leadGap<reach&&(dv>1.0+(75-ag)*.035||b.v<5)){
        const offset=3.0+(100-craft)*.004+(wet?.25:0);let best=-Infinity,lane=0,side=0;
        for(const sign of [-1,1]){const c=b.lat+sign*offset;if(Math.abs(c)>maxLat)continue;const room=laneRoom(traffic,id,lead,c,length);const score=room*(.6+craft*.004)-Math.abs(c-a.lat)*.35+(maxLat-Math.abs(c))*.2;if(score>best){best=score;lane=c;side=sign;}}
        if(Number.isFinite(best)){s.mode='pass';s.target=lead;s.lane=lane;s.side=side;s.age=0;s.passes++;s.lat=lane;}
      }
    }
    if(allowDefense&&s.mode==='line'&&s.cooldown===0&&threat>=0&&s.defended!==threat&&ag>=70&&craft>=76){const b=traffic[threat];
      // One modest defensive move while the attacker is still behind; no reactive weave.
      const lane=clamp(a.lat+clamp(b.lat-a.lat,-1.25,1.25),-maxLat,maxLat);
      if(Math.abs(lane-a.lat)>.25&&laneRoom(traffic,id,-1,lane,length)>0){s.mode='defend';s.target=threat;s.defended=threat;s.clear=0;s.lane=lane;s.age=0;s.defenses++;s.lat=lane;}
    }
  }
  // Reserve lateral room for ALL overlapping cars. Combine bounds instead of
  // overwriting the steering target in iteration order.
  let lo=-maxLat,hi=maxLat;
  for(let k=0;k<traffic.length;k++){if(k===id)continue;const b=traffic[k];if(b.pit!==a.pit)continue;const g=trackGap(a.dist,b.dist,length),dl=b.lat-a.lat;
    if(Math.abs(g)<6.5&&Math.abs(dl)<3.6&&Math.abs(dl)>.12){if(dl>0)hi=Math.min(hi,b.lat-2.25);else lo=Math.max(lo,b.lat+2.25);}
  }
  s.lat=lo<=hi?clamp(s.lat,lo,hi):clamp(a.lat,-maxLat,maxLat);
  // A faster car cannot accelerate through the cap. Use a following distance
  // that grows with speed, and allow passing only after physical lateral clearance.
  for(let k=0;k<traffic.length;k++){if(k===id)continue;const b=traffic[k];if(b.pit!==a.pit)continue;const g=trackGap(a.dist,b.dist,length);
    if(g<=0||g>75)continue;const dl=Math.abs(b.lat-a.lat),future=Math.abs(b.lat-s.lat);
    if(dl>=2.45&&(future>=2.45||g>15)&&!neutral)continue;
    if(neutral&&Math.abs(b.dist-a.dist)>length*.5)continue;
    const desired=6.2+Math.max(0,a.v)*(wet?.24:.16),gapError=g-desired;
    const speed=Math.max(0,b.v+gapError*(gapError<0?1.15:.55));
    s.limit=Math.min(s.limit,speed);
  }
  return s;
}
