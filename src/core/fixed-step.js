// Fixed outer game tick, with two 120 Hz physics substeps in the legacy solver.
export function createFixedStep({ hz=60, maxSteps=5, maxElapsed=.10 }={}) {
  const step=1/hz; let acc=0, ticks=0, dropped=0;
  return {
    step, get alpha(){return Math.min(1,acc/step)}, get ticks(){return ticks}, get droppedSeconds(){return dropped},
    reset(){acc=0;ticks=0;dropped=0}, suspend(){acc=0},
    advance(elapsed,run){
      const raw=Number.isFinite(elapsed)?Math.max(0,elapsed):0;
      const bounded=Math.min(raw,maxElapsed); dropped+=raw-bounded;acc+=bounded;
      let count=0;
      while(acc+1e-10>=step&&count<maxSteps){acc=Math.max(0,acc-step);ticks++;count++;if(run(step)===false){acc=0;break;}}
      if(acc>=step){const skip=Math.floor(acc/step)*step;dropped+=skip;acc-=skip;}
      return count;
    }
  };
}
export const mixAngle=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
