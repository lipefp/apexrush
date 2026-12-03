// Server order is shared; no local pass-time buckets for online gaps.
export function onlineOrder(racers,rows,idOf){const ranks=new Map(rows.map(r=>[r.id,r.position]));return [...racers].sort((a,b)=>(ranks.get(idOf(a))??Infinity)-(ranks.get(idOf(b))??Infinity));}
export function onlineGap(rows,id){const r=rows.find(x=>x.id===id);if(!r)return '—';if(r.finished)return 'FIM';if(r.position===1)return 'LÍDER';return '+'+Math.round(r.gapMeters)+' m';}
