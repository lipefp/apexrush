// Visual only: timing derives from the existing simulated pit service, not a second clock.
const clamp01 = n => Math.min(1, Math.max(0, n));
export function crewPose(role, remaining, duration, animated = true) {
  if (!animated || role === 4 || role === 5) return {phase:'work', offset:0, turn:0};
  const total = Math.max(0, Number(duration)||0), left = Math.max(0, Math.min(total, Number(remaining)||0));
  const approach = Math.min(.55, total*.19), retreat = Math.min(.55, total*.19);
  if (approach>0 && total-left<approach) return {phase:'approach',offset:.85*clamp01(1-(total-left)/approach),turn:0};
  if (retreat>0 && left<retreat) {
    const t=clamp01(1-left/retreat);
    return {phase:'retreat',offset:.85*t,turn:Math.PI*clamp01(t/.30)};
  }
  return {phase:'work',offset:0,turn:0};
}
export function selectCrewClips(clips, root) {
  const names=new Set(); root.traverse(n=>names.add(n.name));
  const compatible=c=>c?.tracks?.length>0 && c.tracks.every(t=>names.has(t.name.slice(0,t.name.lastIndexOf('.'))));
  const available = Object.fromEntries((clips||[]).filter(compatible).map(c=>[c.name,c]));
  return {walk:available.Walk||null, kneel:available.Kneel||null, carry:available.Carry||null, sitting:available.SittingIdle||null, driving:available.Driving||null};
}
export function setCrewAction(rec, phase) {
  const next=phase==='work' ? rec.work : (rec.walk||rec.work);
  if (next===rec.action && rec.phase!==null) {rec.phase=phase;return;}
  const previous=rec.action;
  next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
  if(previous && previous!==next && rec.phase!==null) next.crossFadeFrom(previous,.16,false);
  else if(previous && previous!==next) previous.stop();
  rec.action=next;rec.phase=phase;
}
