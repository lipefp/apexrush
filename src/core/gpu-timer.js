// Asynchronous GPU timing where WebGL2 exposes disjoint timer queries. Never wait on GPU.
export function createGpuTimer(gl){
 let ext=null;try{ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');}catch{}
 let enabled=!!ext&&typeof gl.createQuery==='function',active=null,pending=[],values=[],counter=0,discarded=0;
 const clear=()=>{for(const q of pending)gl.deleteQuery(q);pending=[];};
 function poll(){if(!enabled)return;try{if(gl.getParameter(ext.GPU_DISJOINT_EXT)){discarded+=pending.length;clear();values=[];return;}while(pending.length&&gl.getQueryParameter(pending[0],gl.QUERY_RESULT_AVAILABLE)){const q=pending.shift(),v=gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6;gl.deleteQuery(q);if(Number.isFinite(v)&&v>=0){values.push(v);if(values.length>120)values.shift();}}}catch{enabled=false;try{clear();}catch{}}}
 function begin(){if(!enabled)return false;poll();if(!enabled||++counter%10!==0||pending.length>=4||active)return false;try{active=gl.createQuery();if(!active)return false;gl.beginQuery(ext.TIME_ELAPSED_EXT,active);return true;}catch{if(active)gl.deleteQuery(active);active=null;enabled=false;return false;}}
 function end(){if(!active)return;try{gl.endQuery(ext.TIME_ELAPSED_EXT);pending.push(active);}catch{gl.deleteQuery(active);enabled=false;}finally{active=null;}}
 function report(){const n=values.length,a=values.slice().sort((x,y)=>x-y);return {supported:enabled,samples:n,meanMs:n?+(a.reduce((x,y)=>x+y,0)/n).toFixed(2):null,p95Ms:n?+a[Math.ceil(n*.95)-1].toFixed(2):null,disjointDiscarded:discarded};}
 function reset(){values=[];counter=0;discarded=0;try{clear();}catch{enabled=false;}}
 return {begin,end,report,reset};
}
