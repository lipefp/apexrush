"""Offline GLB repacker: Pillow + numpy. Use only on original V10.6 assets.
Wheel indices are lossless; F26 textures are resampled, all non-image views unchanged.
"""
from pathlib import Path
import json,struct,hashlib,io
from PIL import Image
import numpy as np
ROOT=Path(__file__).resolve().parents[1]/'public/assets'
def parse(path):
 b=path.read_bytes(); n=struct.unpack_from('<I',b,12)[0]; assert b[:4]==b'glTF'; j=json.loads(b[20:20+n]); start=20+n; l,kind=struct.unpack_from('<II',b,start); assert kind==0x004e4942
 return j,b[start+8:start+8+l]
def write(path,j,views):
 chunks=bytearray()
 for v, data in zip(j['bufferViews'],views):
  chunks.extend(b'\0'*(-len(chunks)%4)); v['byteOffset']=len(chunks);v['byteLength']=len(data);chunks.extend(data)
 chunks.extend(b'\0'*(-len(chunks)%4));j['buffers'][0]['byteLength']=len(chunks)
 js=json.dumps(j,separators=(',',':'),ensure_ascii=False).encode();js+=b' '*(-len(js)%4)
 path.write_bytes(struct.pack('<4sII',b'glTF',2,28+len(js)+len(chunks))+struct.pack('<II',len(js),0x4e4f534a)+js+struct.pack('<II',len(chunks),0x004e4942)+chunks)
def getviews(j,b):return [b[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']] for v in j['bufferViews']]
report=[]
for name in ['f26_url','wheel_url']:
 path=ROOT/'models'/f'{name}.glb';old=path.read_bytes();j,b=parse(path);views=getviews(j,b);changes=[]
 if name=='f26_url':
  for im in j['images']:
   v=im['bufferView'];img=Image.open(io.BytesIO(views[v]));
   if max(img.size)<=2048:continue
   size=img.size;img=img.resize((2048,2048),Image.Resampling.LANCZOS)
   if 'Normal' in im.get('name',''):
    a=np.array(img);n=a[:,:,:3].astype(np.float32)/127.5-1;norm=np.linalg.norm(n,axis=2,keepdims=True);n/=np.maximum(norm,1e-5);a[:,:,:3]=np.clip(np.rint((n+1)*127.5),0,255).astype(np.uint8);img=Image.fromarray(a)
   out=io.BytesIO();img.save(out,format='PNG',optimize=True);views[v]=out.getvalue();changes.append({'texture':im.get('name'),'from':list(size),'to':list(img.size)})
 else:
  for k,v in enumerate(j['bufferViews']):
   aa=[a for a in j['accessors'] if a.get('bufferView')==k]
   if v.get('target')!=34963 or not aa or not all(a['componentType']==5125 and a['type']=='SCALAR' and not a.get('sparse') for a in aa):continue
   arr=np.frombuffer(views[k],dtype='<u4');assert arr.max()<65536
   for a in aa:
    a['componentType']=5123;a['byteOffset']=a.get('byteOffset',0)//2
   views[k]=arr.astype('<u2').tobytes();changes.append({'indexCount':len(arr),'maxIndex':int(arr.max()),'fromBits':32,'toBits':16})
 if changes:write(path,j,views)
 report.append({'asset':name+'.glb','before':len(old),'after':path.stat().st_size,'originalSha256':hashlib.sha256(old).hexdigest(),'changes':changes})
manifest=json.loads((ROOT/'manifest.json').read_text())
for a in manifest:
 data=(ROOT/a['path']).read_bytes();a['bytes']=len(data);a['sha256']=hashlib.sha256(data).hexdigest()
(ROOT/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
(ROOT/'optimization-report.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2))
