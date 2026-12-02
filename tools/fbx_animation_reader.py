import struct,zlib, numpy as np
from pathlib import Path
class Node:
 def __init__(self,n,p,c): self.n=n;self.p=p;self.c=c
 def get(self,n):return next((x for x in self.c if x.n==n),None)
def parse(path):
 b=Path(path).read_bytes(); ver=struct.unpack_from('<I',b,23)[0]; wide=ver>=7500; fmt='<QQQB' if wide else '<IIIB'; hdr=struct.calcsize(fmt)
 def prop(i):
  t=chr(b[i]);i+=1
  if t in 'YICFDL':
   f={'Y':'h','I':'i','C':'?','F':'f','D':'d','L':'q'}[t];return struct.unpack_from('<'+f,b,i)[0],i+struct.calcsize(f)
  if t in 'SR':
   l=struct.unpack_from('<I',b,i)[0];v=b[i+4:i+4+l];return (v.decode('utf8','replace') if t=='S' else v),i+4+l
  if t in 'fdlibc':
   n,enc,l=struct.unpack_from('<III',b,i);v=b[i+12:i+12+l];v=zlib.decompress(v) if enc else v;return np.frombuffer(v,dtype={'f':'<f4','d':'<f8','l':'<i8','i':'<i4','b':'u1','c':'u1'}[t]),i+12+l
  raise ValueError(t)
 def node(i):
  end,n,plen,nlen=struct.unpack_from(fmt,b,i)
  if not end:return None,i+hdr
  i+=hdr;name=b[i:i+nlen].decode();i+=nlen;p=[]
  for _ in range(n):v,i=prop(i);p.append(v)
  c=[]
  while i<end-hdr:
   v,i=node(i)
   if not v:break
   c.append(v)
  return Node(name,p,c),end
 r=[];i=27
 while i<len(b)-hdr:
  v,i=node(i)
  if not v:break
  r.append(v)
 return Node('root',[],r)
def props(n):
 return {p.p[0]:p.p[4:] for p in (n.get('Properties70').c if n.get('Properties70') else []) if p.n=='P'}
if __name__=='__main__':
 import sys,collections
 for f in sys.argv[1:]:
  r=parse(f);o=r.get('Objects').c;print(f,collections.Counter(n.n for n in o)); print('settings',props(r.get('GlobalSettings')))
  for n in o:
   if n.n=='Model' and any(x in str(n.p[1]) for x in ('Hips','LeftArm','LeftUpLeg','Spine','RightLeg')):print(n.p,props(n))
  print('connections', [n.p for n in r.get('Connections').c if n.p[0]=='OP'][:15]);print('stacks',[(n.p,props(n)) for n in o if n.n=='AnimationStack']);
