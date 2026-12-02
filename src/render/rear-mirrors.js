// Physical F26 rear-view surfaces. One auxiliary pass at most per scheduled frame.
// All owned resources are isolated from the shared GLB template and disposed on rebind.
export const MIRROR_MODES=Object.freeze(['auto','off','on']);
export function createMirrorBudget(mode='auto'){
 let selected=MIRROR_MODES.includes(mode)?mode:'auto', goodSince=null, active=false, cooldownUntil=0;
 function select(value){if(!MIRROR_MODES.includes(value))return false;selected=value;goodSince=null;active=false;cooldownUntil=0;return true;}
 function decide({now,driving,integrated,tier,diagnostic,frameMs}){
  const stop=reason=>{goodSince=null;active=false;return {active:false,reason,interval:0};};
  if(selected==='off')return stop('desligado');
  if(!driving)return stop('fora-do-cockpit');
  if(selected==='on')return {active:true,reason:'manual',interval:integrated||tier>=2?250:125};
  if(diagnostic)return stop('teste-A/B');
  if(integrated)return stop('GPU-integrada');
  if(tier>=2||!Number.isFinite(frameMs)||frameMs>23){if(active)cooldownUntil=now+10000;return stop('orcamento-de-frame');}
  if(now<cooldownUntil)return stop('resfriamento-de-carga');
  if(active)return {active:true,reason:'auto',interval:125};
  if(frameMs>18){goodSince=null;return {active:false,reason:'aguardando-folga',interval:0};}
  goodSince??=now;
  if(now-goodSince>=2000)active=true;
  return {active,reason:active?'auto':'aguardando-folga',interval:active?125:0};
 }
 return {select,decide,get mode(){return selected;}};
}
// Use local glass X/Y bounds, not its baked material UVs. +X is driver's left:
// in a rear-facing camera +X is image-right, yielding the mirror's horizontal reversal.
export function glassUV(position){
 let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity;
 for(let i=0;i<position.count;i++){const x=position.getX(i),y=position.getY(i);xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);}
 if(!(xmax-xmin>1e-7&&ymax-ymin>1e-7))throw Error('Superfície de retrovisor inválida');
 const uv=new Float32Array(position.count*2);
 for(let i=0;i<position.count;i++){uv[i*2]=(position.getX(i)-xmin)/(xmax-xmin);uv[i*2+1]=(position.getY(i)-ymin)/(ymax-ymin);}
 return uv;
}
export function createRearMirrors(T,renderer,scene,{mode='auto',clock=()=>performance.now(),onError=()=>{}}={}){
 const budget=createMirrorBudget(mode),width=192,height=64,cam=new T.PerspectiveCamera(27,width/height,.12,160),worldQ=new T.Quaternion(),direction=new T.Vector3(),aim=new T.Vector3();
 let model=null,parts=[],last=-Infinity,index=0,failed=false,shown=false,ema=16.7,readyAt=0;
 const stats={refreshes:0,lastCalls:0,lastTriangles:0,submitMs:0,reason:'aguardando',active:false};
 function restore(){for(const p of parts){p.node.material=p.originalMaterial;p.node.geometry=p.originalGeometry;p.ready=false;}shown=false;}
 function release(){restore();for(const p of parts){p.geometry?.dispose();p.material?.dispose();p.target?.dispose();}parts=[];model=null;last=-Infinity;index=0;failed=false;stats.active=false;}
 function bind(next){if(model===next)return;release();model=next;if(!next)return;
  for(const [name,side] of [['mirror_glass_left',1],['mirror_glass_right',-1]]){
   const node=next.getObjectByName(name);if(!node?.isMesh||!node.geometry?.attributes?.position)continue;
   parts.push({node,side,originalMaterial:node.material,originalGeometry:node.geometry,geometry:null,material:null,target:null,ready:false});
  }
 }
 function allocate(p){if(p.target)return;try{
  p.geometry=p.originalGeometry.clone();p.geometry.setAttribute('uv',new T.BufferAttribute(glassUV(p.originalGeometry.attributes.position),2));
  p.target=new T.WebGLRenderTarget(width,height,{depthBuffer:true,stencilBuffer:false,generateMipmaps:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
  p.target.texture.generateMipmaps=false;
  p.material=new T.MeshBasicMaterial({map:p.target.texture,side:T.DoubleSide,toneMapped:true});
 }catch(e){p.geometry?.dispose();p.material?.dispose();p.target?.dispose();p.geometry=p.material=p.target=null;throw e;}}
 function tick({now,car,driving,integrated,tier,diagnostic,frameMs}){
  try{
   // Menu, pit cameras, pause and non-F26 models do not allocate or render mirrors.
   bind(car?.glbModel?.userData?.apxModularF1?car.glbModel:null);
   if(!driving)ema=16.7;else if(Number.isFinite(frameMs))ema+=(Math.min(100,Math.max(0,frameMs))-ema)*.08;
   const plan=budget.decide({now,driving,integrated,tier,diagnostic,frameMs:ema});
   stats.reason=failed?'falha':parts.length!==2?'modelo-sem-retrovisores':plan.reason;
   stats.active=plan.active&&!failed&&parts.length===2;
   if(!stats.active){if(shown)restore();last=-Infinity;return false;}
   if(now-last<plan.interval)return false;
   const p=parts[index%parts.length];allocate(p);
   car.group.updateWorldMatrix(true,true);p.node.getWorldPosition(cam.position);
   car.group.getWorldQuaternion(worldQ);
   // Look backwards, slightly outboard, so each side sees its own adjacent traffic.
   direction.set(p.side*.23,.035,-1).normalize().applyQuaternion(worldQ);
   cam.position.addScaledVector(direction,.06);aim.copy(cam.position).add(direction);cam.lookAt(aim);
   const savedTarget=renderer.getRenderTarget(),savedCube=renderer.getActiveCubeFace?.()??0,savedMip=renderer.getActiveMipmapLevel?.()??0;
   const oldVisible=car.group.visible,oldAuto=renderer.shadowMap.autoUpdate,oldNeeds=renderer.shadowMap.needsUpdate;
   const calls=renderer.info.render.calls,triangles=renderer.info.render.triangles,start=clock();
   try{
    // No mirror recursion or high-poly cockpit in the reflection. Use cached shadow map only.
    car.group.visible=false;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=false;
    renderer.setRenderTarget(p.target);renderer.render(scene,cam);
   }finally{
    car.group.visible=oldVisible;renderer.shadowMap.autoUpdate=oldAuto;renderer.shadowMap.needsUpdate=oldNeeds;
    renderer.setRenderTarget(savedTarget,savedCube,savedMip);
   }
   p.node.geometry=p.geometry;p.node.material=p.material;p.ready=true;shown=true;last=now;index++;
   stats.refreshes++;stats.lastCalls=renderer.info.render.calls-calls;stats.lastTriangles=renderer.info.render.triangles-triangles;stats.submitMs=+(clock()-start).toFixed(2);return true;
  }catch(e){failed=true;stats.active=false;stats.reason='falha';restore();onError(e);return false;}
 }
 function select(next){if(!budget.select(next))return false;restore();failed=false;last=-Infinity;return true;}
 function resetStats(warmup=0){readyAt=clock()+warmup;stats.refreshes=0;stats.lastCalls=0;stats.lastTriangles=0;stats.submitMs=0;}
 function report(){return {...stats,mode:budget.mode,surfaces:parts.length,ready:parts.filter(p=>p.ready).length,allocated:parts.filter(p=>p.target).length,resolution:[width,height],maxCombinedHz:8,maxPerMirrorHz:4,samplingReady:clock()>=readyAt,frameMeanMs:+ema.toFixed(2)};}
 return {tick,select,report,resetStats,get active(){return stats.active;},ready:now=>now>=readyAt,dispose:release};
}
