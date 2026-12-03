"""Apex Rush online alpha: bounded, in-memory, same-origin WebSocket relay."""
import asyncio, json, math, os, secrets, string, time
from pathlib import Path
from urllib.parse import urlsplit
from aiohttp import web

VERSION = '12.13'
CONFIG = json.loads(Path(__file__).with_name('race-config.json').read_text())
TRACKS = [t['laps'] for t in CONFIG['tracks']]
TRACK_IDS = [t['id'] for t in CONFIG['tracks']]
SETUP = CONFIG['setup']
NEUTRAL_SETUP = {k:r['default'] for k,r in SETUP.items()}
COLORS = ['#e15a45','#53a6ee']
ROOT = Path(__file__).resolve().parent.parent

def now(): return int(time.time()*1000)
def integer(x,lo,hi): return type(x) is int and lo <= x <= hi
def number(x,lo,hi): return type(x) in (int,float) and lo <= x <= hi and math.isfinite(x)

def clean_snapshot(p):
    if not isinstance(p,dict): return None
    bounds = {'x':(-50000,50000),'z':(-50000,50000),'h':(-100,100),'dist':(-1000,200000),'speed':(0,150),'lat':(-50000,50000),'steer':(-2,2),'throttle':(0,1),'brake':(0,1),'gear':(0,8),'comp':(0,4),'wear':(0,1),'finishTime':(0,86400),'trackLimitWarnings':(0,999),'timePenalty':(0,300),'pitT':(0,600)}
    if any(not number(p.get(k),*b) for k,b in bounds.items()): return None
    if any(type(p.get(k)) is not bool for k in ('hb','drs','finished')): return None
    return {k:p[k] for k in (*bounds,'hb','drs','finished')}

def clean_setup(value):
    if not isinstance(value,dict) or set(value)!=set(SETUP): return None
    if any(not number(value[k],r['min'],r['max']) for k,r in SETUP.items()): return None
    # Accept only the same slider increments as the client, with float tolerance.
    if any(abs(value[k]/r.get('step',1)-round(value[k]/r.get('step',1)))>1e-6 for k,r in SETUP.items()): return None
    result=dict(value)
    result['tp']=math.floor(sum(result[k] for k in ('pfl','pfr','prl','prr'))/4+.5)
    return result

def classification(room):
    rows=[]
    for p in room['players'].values():
        snap=p.get('snapshot') or {}; result=p.get('result')
        rows.append(dict(id=p['info']['id'],name=p['info']['name'],slot=p['info']['slot'],dist=snap.get('dist',-(p['info']['slot']+1)*8),finished=result is not None,finishTime=result['finishTime'] if result else 0,penalty=result['timePenalty'] if result else 0))
    rows.sort(key=lambda r:(0,r['finishTime']+r['penalty'],r['slot']) if r['finished'] else (1,-r['dist'],r['slot']))
    for i,r in enumerate(rows):
        r['position']=i+1;r['gapMeters']=max(0,rows[0]['dist']-r['dist'])
    return rows

class Hub:
    def __init__(self): self.rooms={}; self.sockets=set()
    async def send(self,ws,msg):
        if not ws.closed:
            try: await asyncio.wait_for(ws.send_json(msg),1)
            except (ConnectionError,RuntimeError,asyncio.TimeoutError):
                await ws.close(code=1011)
    async def broadcast(self,r,msg,skip=None):
        await asyncio.gather(*(self.send(w,msg) for w in list(r['players']) if w is not skip))
    async def state(self,r):
        await self.broadcast(r,{'type':'room_state','room':r['code'],'track':r['track'],'laps':r['laps'],'phase':r['phase'],'category':'formula','trackId':TRACK_IDS[r['track']],'setupMode':r['setupMode'],'players':[dict(p['info'],ready=p['ready']) for p in r['players'].values()]})
    async def leave(self,r,ws):
        if not r or ws not in r['players']: return
        r['players'].pop(ws)
        if not r['players'] or r['phase']!='lobby':
            self.rooms.pop(r['code'],None)
            if r['players']:
                await self.broadcast(r,{'type':'player_left','message':'Sala encerrada: piloto desconectado.'})
                await asyncio.gather(*(w.close(code=1000) for w in list(r['players'])))
            return
        for p in r['players'].values(): p['ready']=False; p['info']['role']='host';p['info']['slot']=0;p['info']['color']=COLORS[0]
        await self.state(r)
    async def websocket(self,request):
        origin=request.headers.get('Origin')
        if origin and urlsplit(origin).netloc.lower()!=request.host.lower(): raise web.HTTPForbidden(text='Origem diferente do servidor.')
        if len(self.sockets)>=128: raise web.HTTPServiceUnavailable(text='Servidor cheio.')
        ws=web.WebSocketResponse(heartbeat=15,max_msg_size=4096,compress=False);await ws.prepare(request);self.sockets.add(ws)
        r=None; window=time.monotonic(); count=0; last_snapshot=0
        async def error(message): await self.send(ws,{'type':'error','message':message})
        try:
            while not ws.closed:
                try: frame=await ws.receive(timeout=90 if r else 12)
                except asyncio.TimeoutError: break
                if frame.type!=web.WSMsgType.TEXT: break
                t=time.monotonic()
                if t-window>=1: window=t; count=0
                count+=1
                if count>60: await ws.close(code=1008,message=b'rate limit');break
                try: m=json.loads(frame.data)
                except (ValueError,RecursionError): continue
                if not isinstance(m,dict): continue
                kind=m.get('type')
                if kind=='ping' and number(m.get('sent'),0,1e15):
                    await self.send(ws,{'type':'pong','sent':m['sent'],'serverAt':now()});continue
                if kind=='join' and r is None:
                    if m.get('version')!=VERSION: await error('Versao de rede incompatível. Use V12.13.');break
                    track=m.get('track');laps=m.get('laps');name=m.get('name');setup=clean_setup(m.get('setup'))
                    if m.get('category')!='formula' or setup is None: await error('Categoria ou setup inválido.');break
                    if not integer(track,0,len(TRACKS)-1) or not integer(laps,1,10) or laps!=TRACKS[track] or m.get('trackId')!=TRACK_IDS[track] or not isinstance(name,str): await error('Configuração inválida.');break
                    name=''.join(c for c in name if c.isprintable() and c not in '<>&\"\'').strip()[:24] or 'Piloto'
                    if m.get('create') is True:
                        mode=m.get('setupMode')
                        if mode not in ('free','fixed'): await error('Regra de setup inválida.');break
                        if len(self.rooms)>=64: await error('Limite de salas atingido.');break
                        code=''.join(secrets.choice(string.ascii_uppercase+string.digits) for _ in range(8))
                        while code in self.rooms: code=''.join(secrets.choice(string.ascii_uppercase+string.digits) for _ in range(8))
                        r={'code':code,'track':track,'laps':laps,'players':{},'phase':'lobby','startAt':0,'setupMode':mode,'revision':0};self.rooms[code]=r
                    else:
                        code=m.get('room');r=self.rooms.get(code) if isinstance(code,str) else None
                        if not r: await error('Sala não encontrada.');break
                        if len(r['players'])>=2 or r['phase']!='lobby': await error('Sala cheia ou corrida em andamento.');break
                        if (track,laps)!=(r['track'],r['laps']): await error('Circuito diferente. Abra o link de convite da sala.');break
                    slot=len(r['players']);
                    if any(v['info']['name'].casefold()==name.casefold() for v in r['players'].values()): name=name[:20]+' (2)'
                    p={'info':{'id':secrets.token_hex(8),'name':name,'role':'host' if slot==0 else 'guest','slot':slot,'color':COLORS[slot],'team':m.get('team') if integer(m.get('team'),0,5) else slot},'ready':False,'finished':False,'setup':setup,'snapshot':None,'result':None};r['players'][ws]=p
                    await self.send(ws,{'type':'welcome',**p['info'],'room':r['code'],'serverAt':now()});await self.state(r);continue
                if not r or ws not in r['players']: continue
                p=r['players'][ws]
                if kind=='leave': break
                if kind=='ready' and r['phase']=='lobby' and type(m.get('ready')) is bool:
                    if m['ready']:
                        setup=clean_setup(m.get('setup'))
                        if setup is None or not integer(m.get('team'),0,5): await error('Setup ou equipe inválidos.');continue
                        p['setup']=setup;p['info']['team']=m['team']
                    p['ready']=m['ready']
                    if len(r['players'])==2 and all(v['ready'] for v in r['players'].values()):
                        r['phase']='race';r['startAt']=now()+5500
                        await self.state(r);await self.broadcast(r,{'type':'race_start','startAt':r['startAt'],'serverAt':now(),'track':r['track'],'laps':r['laps'],'setupMode':r['setupMode'],'setups':{v['info']['id']:NEUTRAL_SETUP if r['setupMode']=='fixed' else v['setup'] for v in r['players'].values()}})
                        await self.broadcast(r,{'type':'classification','revision':r['revision'],'rows':classification(r)})
                    else: await self.state(r)
                elif kind=='snapshot' and r['phase']=='race' and t-last_snapshot>=.035:
                    snap=clean_snapshot(m.get('player'))
                    if snap is None: continue
                    last_snapshot=t
                    if now()<r['startAt'] and (snap['speed']>1 or snap['finished']): continue
                    if p['result'] is None and snap['finished']:
                        if snap['finishTime']<=0 or snap['dist']<=0: continue
                        p['result']={'finishTime':snap['finishTime'],'timePenalty':snap['timePenalty']}
                    if p['result'] is not None:
                        if p['finished'] and p['snapshot'] is not None: continue
                        p['finished']=True;snap.update(p['result']);snap['finished']=True
                    p['snapshot']=snap
                    # Commit one immutable revision before the first await; another socket may run while sending.
                    r['revision']+=1; revision=r['revision']; rows=classification(r)
                    complete=all(v['finished'] for v in r['players'].values())
                    if complete: r['phase']='finished'
                    await self.broadcast(r,{'type':'snapshot','player':{**snap,**p['info']},'serverAt':now()},skip=ws)
                    await self.broadcast(r,{'type':'classification','revision':revision,'rows':rows})
                    if complete: await self.broadcast(r,{'type':'race_end','revision':revision,'rows':rows})
        finally:
            await self.leave(r,ws);self.sockets.discard(ws);await ws.close()
        return ws

def create_app():
    hub=Hub();app=web.Application(client_max_size=4096);app['hub']=hub
    app.router.add_get('/ws',hub.websocket)
    async def health(request): return web.json_response({'status':'ok','version':VERSION,'rooms':len(hub.rooms)})
    app.router.add_get('/healthz',health)
    root=ROOT/'dist' if (ROOT/'dist/index.html').is_file() else ROOT
    async def static(request):
        rel=request.match_info.get('path','') or 'index.html'
        if any(x in ('.','..') or x.startswith('.') for x in rel.split('/')): raise web.HTTPNotFound()
        if root==ROOT:
            if rel.startswith(('assets/','ui-icons/')) or rel=='boot.js': rel='public/'+rel
            if not (rel=='index.html' or rel.startswith(('src/','public/assets/','public/ui-icons/')) or rel=='public/boot.js'): raise web.HTTPNotFound()
        f=(root/rel).resolve()
        if not f.is_relative_to(root) or not f.is_file() or any(x.startswith('.') for x in Path(rel).parts): raise web.HTTPNotFound()
        return web.FileResponse(f,headers={'Cache-Control':'public, max-age=3600' if '/assets/' in str(f) else 'no-cache','X-Content-Type-Options':'nosniff'})
    app.router.add_get('/{path:.*}',static)
    async def shutdown(app): await asyncio.gather(*(w.close(code=1001) for w in list(hub.sockets)))
    app.on_shutdown.append(shutdown);return app

if __name__=='__main__': web.run_app(create_app(),host=os.getenv('HOST','127.0.0.1'),port=int(os.getenv('PORT','4173')))
