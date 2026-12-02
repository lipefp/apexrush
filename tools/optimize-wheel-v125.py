#!/usr/bin/env python3
"""Offline wheel simplification. Input V11.5.2 original, output compact GLB; requires numpy.
Original materials, transforms, textures and LCD retained; selected controls and grip mesh simplified with pinned bounds.
"""
import argparse, json, struct
from pathlib import Path
import numpy as np

def optimize(source, dest, report):
 b=Path(source).read_bytes(); l=struct.unpack_from('<I',b,12)[0]; j=json.loads(b[20:20+l]); data=b[28+l:]; arrays={}
 def acc(i):
  a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];d={5126:'<f4',5123:'<u2',5125:'<u4'}[a['componentType']];k={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']];s=np.dtype(d).itemsize
  return np.ndarray((a['count'],k),dtype=d,buffer=data,offset=v.get('byteOffset',0)+a.get('byteOffset',0),strides=(v.get('byteStride',k*s),s)).copy()
 world={}
 def walk(i,M):
  n=j['nodes'][i];m=np.array(n.get('matrix',np.eye(4).flatten()),float).reshape((4,4),order='F');w=M@m
  if 'mesh' in n:world[n['mesh']]=w
  for c in n.get('children',[]):walk(c,w)
 for i in j['scenes'][j['scene']]['nodes']:walk(i,np.eye(4))
 assert len(j['meshes'])==29 and j['meshes'][0]['name']=='Plane_maincase_0'
 ps=[]; repaired=0
 for i,m in enumerate(j['meshes']):
  pr=m['primitives'][0];p=acc(pr['attributes']['POSITION'])
  if i==0:
   for bad,mirror in [(45031,16132),(56560,27674)]:
    if abs(p[bad,0])>1e20:
     assert np.allclose(p[bad,1:],p[mirror,1:],atol=1e-5);p[bad,0]=-p[mirror,0];repaired+=1
   arrays[pr['attributes']['POSITION']]=p
  w=world[i];ps.append(p@w[:3,:3].T+w[:3,3])
 lo=np.min([p.min(0) for p in ps],axis=0);hi=np.max([p.max(0) for p in ps],axis=0);scale=.34/(hi[0]-lo[0]);stats=[]
 for i,m in enumerate(j['meshes']):
  pr=m['primitives'][0];ix=acc(pr['indices']).reshape(-1,3);before=len(ix);cell={0:.0035,3:.0016,6:.0015,10:.0025,11:.004,15:.0018,16:.0013,21:.0012,27:.005}.get(i)
  if not cell:stats.append({'name':m['name'],'before':before,'after':before,'maxVertexShiftMm':0});continue
  p=ps[i]*scale;n=acc(pr['attributes']['NORMAL']);uv=acc(pr['attributes']['TEXCOORD_0']);keys=np.concatenate([np.round(p/cell),np.round(n*5),np.round(uv*48),np.zeros((len(p),1))],axis=1).astype(np.int32)
  # Pin coordinate extrema in both local and transformed space, preserving silhouette bounds.
  raw=arrays.get(pr['attributes']['POSITION'],acc(pr['attributes']['POSITION']));ext=np.unique(np.r_[raw.argmin(0),raw.argmax(0),p.argmin(0),p.argmax(0)])
  keys[ext,-1]=ext+1
  _,reps,remap=np.unique(keys,axis=0,return_index=True,return_inverse=True);remap=remap.reshape(-1);q=remap[ix];q=q[(q[:,0]!=q[:,1])&(q[:,0]!=q[:,2])&(q[:,1]!=q[:,2])]
  # Remove duplicate oriented triangles without changing winding.
  canonical=np.take_along_axis(q,(q.argmin(1)[:,None]+np.arange(3))%3,axis=1);_,keep=np.unique(canonical,axis=0,return_index=True);q=q[np.sort(keep)]
  err=np.max(np.linalg.norm(p-p[reps[remap]],axis=1))*1000;assert err<=cell*1000*np.sqrt(3)+1e-6;assert len(q)>before*.15
  for k,a in pr['attributes'].items():arrays[a]=(raw if k=='POSITION' else acc(a))[reps]
  arrays[pr['indices']]=q.reshape(-1,1).astype('<u2' if len(reps)<=65536 else '<u4')
  stats.append({'name':m['name'],'before':before,'after':len(q),'maxVertexShiftMm':round(float(err),3)})
 # Repack each accessor and image into compact views. No material/image/node changes.
 oldviews=j['bufferViews'];newviews=[];buf=bytearray()
 def append(blob,target=None):
  buf.extend(b'\0'*(-len(buf)%4));v={'buffer':0,'byteOffset':len(buf),'byteLength':len(blob)}
  if target:v['target']=target
  newviews.append(v);buf.extend(blob);return len(newviews)-1
 for i,a in enumerate(j['accessors']):
  ar=arrays.get(i)
  if ar is None:ar=acc(i)
  old=oldviews[a['bufferView']];a['bufferView']=append(ar.tobytes(),old.get('target'));a.pop('byteOffset',None);a['count']=len(ar)
  if i in arrays:
   a['componentType']={'f':5126,'u':5123 if ar.dtype.itemsize==2 else 5125}[ar.dtype.kind]
   if 'min' in a:a['min']=ar.min(0).tolist()
   if 'max' in a:a['max']=ar.max(0).tolist()
 for im in j['images']:
  v=oldviews[im['bufferView']];o=v.get('byteOffset',0);im['bufferView']=append(data[o:o+v['byteLength']])
 j['bufferViews']=newviews;buf.extend(b'\0'*(-len(buf)%4));j['buffers']=[{'byteLength':len(buf)}]
 info={'sourceTriangles':sum(x['before'] for x in stats),'triangles':sum(x['after'] for x in stats),'repairedVertices':repaired,'meshes':stats,'sourceBytes':len(b)}
 j['asset'].setdefault('extras',{})['apexWheelOptimization']={k:v for k,v in info.items() if k!='meshes'}
 js=json.dumps(j,separators=(',',':')).encode();js+=b' '*(-len(js)%4);out=struct.pack('<4sII',b'glTF',2,12+8+len(js)+8+len(buf))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(buf),b'BIN\0')+buf
 Path(dest).write_bytes(out);info['bytes']=len(out);Path(report).write_text(json.dumps(info,indent=2));print({k:v for k,v in info.items() if k!='meshes'})
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('source');p.add_argument('dest');p.add_argument('report');a=p.parse_args();optimize(a.source,a.dest,a.report)
