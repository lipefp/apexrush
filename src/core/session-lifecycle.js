// Session-scoped work. Invalidation is synchronous; stale callbacks cannot mutate a new race.
export function createSessionLifecycle({schedule=setTimeout,unschedule=clearTimeout}={}){
 let generation=0,scheduled=0,executed=0,cancelled=0;
 const pending=new Set();
 function later(fn,ms){
  if(typeof fn!=='function'||!Number.isFinite(ms)||ms<0)throw new TypeError('Invalid session task');
  const task={generation,handle:null};pending.add(task);scheduled++;
  task.handle=schedule(()=>{if(!pending.delete(task)||task.generation!==generation)return;executed++;fn();},ms);
  return ()=>{if(!pending.delete(task))return false;unschedule(task.handle);cancelled++;return true;};
 }
 function reset(){generation++;for(const task of pending){unschedule(task.handle);cancelled++;}pending.clear();}
 return {later,reset,report:()=>({generation,pending:pending.size,scheduled,executed,cancelled})};
}
// Reset transient per-driver state without modifying setup, ratings, physics coefficients or grid.
export function resetDriverSession(r,{lapIndex=0}={}){
 r.inLim=false;r.inBox=false;r.boxDone=false;r.pitT=0;r._pitDuration=0;
 r._v66LapStart=null;r._v66Best=Infinity;r._v66LapIndex=lapIndex;
}
