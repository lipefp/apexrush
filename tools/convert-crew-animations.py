import sys, json, struct, hashlib
from pathlib import Path
import numpy as np
from scipy.spatial.transform import Rotation as R
from fbx_animation_reader import parse,props
root=Path(sys.argv[1]); assets=root/'public/assets/crew';assets.mkdir(parents=True,exist_ok=True)
b=(root/'public/assets/models/kneel_url.glb').read_bytes(); src=json.loads(b[20:20+struct.unpack_from('<I',b,12)[0]])
j={k:src[k] for k in ('nodes','scenes','scene')};j.update(asset={'version':'2.0','generator':'Apex Rush offline FBX animation extraction'},accessors=[],bufferViews=[],animations=[],buffers=[])
blob=bytearray()
def acc(a,kind,bounds=False):
 a=np.asarray(a,dtype='<f4'); off=len(blob);blob.extend(a.tobytes());v=len(j['bufferViews']);j['bufferViews'].append({'buffer':0,'byteOffset':off,'byteLength':a.nbytes});i=len(j['accessors']);d={'bufferView':v,'componentType':5126,'count':len(a),'type':kind};
 if bounds:d.update(min=[float(a.min())],max=[float(a.max())])
 j['accessors'].append(d);return i
meta=[]
for filename,name in [('Walking.fbx','Walk'),('Kneeling.fbx','Kneel'),('Carrying.fbx','Carry'),('Sitting Idle.fbx','SittingIdle'),('Driving.fbx','Driving')]:
 r=parse(Path(sys.argv[2])/filename);obj={n.p[0]:n for n in r.get('Objects').c};cs=[n.p for n in r.get('Connections').c];models={n.p[1].split('\x00')[0]:n for n in obj.values() if n.n=='Model' and n.p[2]=='LimbNode'};clip={'name':name,'samplers':[],'channels':[]};maxerr=0;maxtrans=0;duration=0
 for idx,node in enumerate(j['nodes']):
  m=models.get(node['name']);
  if not m:continue
  p=props(m);pre=R.from_euler('xyz',p.get('PreRotation',[0,0,0]),degrees=True);post=R.from_euler('xyz',p.get('PostRotation',[0,0,0]),degrees=True).inv();rest=pre*R.from_euler('xyz',p.get('Lcl Rotation',[0,0,0]),degrees=True)*post
  maxerr=max(maxerr,(rest.inv()*R.from_quat(node.get('rotation',[0,0,0,1]))).magnitude());maxtrans=max(maxtrans,float(np.linalg.norm(np.array(p.get('Lcl Translation',[0,0,0]))*.01-node.get('translation',[0,0,0]))))
  assert p.get('RotationOrder',[0])==[0]
  for prop,path in [('Lcl Rotation','rotation'),('Lcl Translation','translation')]:
   if path=='translation' and 'Hips' not in node['name']:continue
   cn=next((obj[c[1]] for c in cs if c[0]=='OP' and c[2]==m.p[0] and c[3]==prop),None)
   if cn is None:continue
   curves={c[3][-1]:obj[c[1]] for c in cs if c[0]=='OP' and c[2]==cn.p[0] and obj[c[1]].n=='AnimationCurve'}
   if not curves:continue
   times=np.unique(np.concatenate([v.get('KeyTime').p[0] for v in curves.values()]))/46186158000; duration=max(duration,float(times[-1])); vals=[]
   for axis in 'XYZ':
    v=curves.get(axis); default=props(cn).get('d|'+axis,[0])[0]
    if v: vals.append(np.interp(times,v.get('KeyTime').p[0]/46186158000,v.get('KeyValueFloat').p[0]))
    else: vals.append(np.full(len(times),default))
   vals=np.array(vals).T
   if path=='rotation':
    vals=(pre*R.from_euler('xyz',vals,degrees=True)*post).as_quat()
    for k in range(1,len(vals)):
     if np.dot(vals[k-1],vals[k])<0:vals[k]*=-1
   else:
    vals*=.01; vals[:,0]=node['translation'][0]; vals[:,2]=node['translation'][2]
   # constant channels can be represented with 2 keys (duration retained); keep all other sampled keys.
   if np.max(np.abs(vals-vals[0]))<1e-7:times=times[[0,-1]] if len(times)>1 else times;vals=np.repeat(vals[:1],len(times),axis=0)
   sampler=len(clip['samplers']);clip['samplers'].append({'input':acc(times,'SCALAR',True),'output':acc(vals,'VEC4' if path=='rotation' else 'VEC3'),'interpolation':'LINEAR'});clip['channels'].append({'sampler':sampler,'target':{'node':idx,'path':path}})
 assert len(clip['channels'])==53 and maxerr<.001 and maxtrans<1e-5
 j['animations'].append(clip);meta.append({'name':name,'source':filename,'duration':round(duration,5),'channels':len(clip['channels']),'bindErrorDegrees':round(maxerr*180/np.pi,6),'bindErrorMeters':maxtrans})
 print(meta[-1])
j['buffers']=[{'byteLength':len(blob)}];js=json.dumps(j,separators=(',',':')).encode();js+=b' '*(-len(js)%4);blob+=b'\0'*(-len(blob)%4);out=struct.pack('<4sII',b'glTF',2,28+len(js)+len(blob))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(blob),b'BIN\0')+blob
(assets/'pit-motion.glb').write_bytes(out);(assets/'manifest.json').write_text(json.dumps({'file':'pit-motion.glb','bytes':len(out),'sha256':hashlib.sha256(out).hexdigest(),'clips':meta},indent=2)); print('bytes',len(out))
