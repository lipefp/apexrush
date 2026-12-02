// Explicit, reversible budget for older Intel integrated graphics; no resolution changes.
export function isLowEndIntegrated(gl){
 try{const e=gl.getExtension('WEBGL_debug_renderer_info');if(!e)return false;const name=String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)||'');return /intel/i.test(name)&&(/\b(?:UHD|HD)\s*(?:Graphics|[0-9])/i.test(name)||/\b(?:Coffee|Comet|Kaby|Skylake|Whiskey)\s*Lake\b/i.test(name));}catch{return false;}
}
export function displayInterval(camera,light){return camera===2?(light?125:90):200;}
export function distanceThreshold(auto,tier,light){return light?55:auto?[125,105,85,70][Math.max(0,Math.min(3,tier))]:160;}
export function prepareShaders(renderer,scene,camera,wheel,report){
 if(!renderer.compileAsync||!renderer.getContext().getExtension('KHR_parallel_shader_compile')){report.status='unsupported';return Promise.resolve(false);}
 const visible=wheel?.visible;let task;
 try{if(wheel)wheel.visible=true;report.status='compiling';task=renderer.compileAsync(scene,camera);}catch(e){report.status='failed';report.error=String(e);return Promise.resolve(false);}finally{if(wheel)wheel.visible=visible;}
 return Promise.resolve(task).then(()=>{report.status='ready';return true;},e=>{report.status='failed';report.error=String(e);return false;});
}
