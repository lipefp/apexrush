// Timed knockout qualifying: only complete, legal flying laps are eligible.
export const QUALIFYING_FORMATS = Object.freeze([
  Object.freeze([480,360,300]), Object.freeze([300,240,180]), Object.freeze([240])
]);
export const QUALIFYING_BREAKS = Object.freeze([30,20]);
export function createQualiLap(){return {start:null,dist:0,invalid:null,sectors:[],attempts:0,valid:0};}
export function invalidateQualiLap(lap,reason){if(lap.start===null||lap.invalid)return false;lap.invalid=reason;return true;}
export function crossQualiLine(lap,{now,dist,length,maxSpeed,canStart=true,onTrack=true,forward=true}){
  if(!forward||!Number.isFinite(now)||!Number.isFinite(dist))return {kind:'ignored'};
  let result={kind:'outlap'};
  if(lap.start!==null){
    const seconds=now-lap.start, progress=dist-lap.dist;
    const reason=lap.invalid||(!onTrack?'PIT LANE':null)||(progress<length*.95?'VOLTA INCOMPLETA':null)||(!Number.isFinite(seconds)||seconds<length/(maxSpeed*1.15)?'TEMPO INVÁLIDO':null);
    lap.attempts++;
    if(reason)result={kind:'invalid',reason,seconds};
    else {lap.valid++;result={kind:'valid',seconds,sectors:lap.sectors.slice()};}
  }
  lap.start=canStart&&onTrack?now:null;lap.dist=dist;lap.invalid=null;lap.sectors=[];
  return result;
}
export function rankQuali(names,times){return names.slice().sort((a,b)=>((times[a]??Infinity)-(times[b]??Infinity))||0);}
export function knockout(names,times,count){const order=rankQuali(names,times),n=Math.min(Math.max(0,count),Math.max(0,order.length-1));return {advance:order.slice(0,order.length-n),eliminated:order.slice(order.length-n),order};}
export function finalQualiOrder(last,rounds){return [...last,...rounds.slice().reverse().flatMap(r=>r.eliminated)];}
export function storeQualiTime(times,name,result){if(result.kind!=='valid'||!Number.isFinite(result.seconds)||result.seconds<=0)return false;times[name]=Math.min(times[name]??Infinity,result.seconds);return true;}
