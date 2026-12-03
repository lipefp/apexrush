import asyncio, sys, time
from pathlib import Path
from aiohttp import ClientSession, web, WSMsgType
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'server'))
import rooms

async def expect(ws, kind):
    for _ in range(20):
        m=await ws.receive_json(timeout=3)
        if m['type']==kind:return m
    raise AssertionError(kind)

async def main():
    runner=web.AppRunner(rooms.create_app());await runner.setup();site=web.TCPSite(runner,'127.0.0.1',0);await site.start();port=site._server.sockets[0].getsockname()[1];base=f'http://127.0.0.1:{port}'
    try:
        async with ClientSession() as c:
            async with c.get(base+'/healthz') as r: assert (await r.json())['rooms']==0
            async with c.get(base+'/') as r: assert r.status==200 and 'V12.10' in await r.text()
            async with c.get(base+'/src/net/sync.js') as r: assert r.status==200
            async with c.get(base+'/server/rooms.py') as r: assert r.status==404
            async def connect():return await c.ws_connect(base+'/ws')
            async def join(w,create,code='',track=7,laps=3):await w.send_json(dict(type='join',version='12.10',create=create,room=code,name='Test <>&',track=track,laps=laps,team=1))
            a,b,d=await connect(),await connect(),await connect()
            await a.send_json(dict(type='ping',sent=rooms.now()));assert 'serverAt' in await expect(a,'pong')
            await join(a,True);wa=await expect(a,'welcome');code=wa['room'];assert len(code)==8 and wa['slot']==0;await expect(a,'room_state')
            await join(d,True);wd=await expect(d,'welcome');assert wd['room']!=code;await expect(d,'room_state')
            wrong=await connect();await join(wrong,False,code,5,2);assert 'Circuito' in (await expect(wrong,'error'))['message'];await wrong.close()
            await join(b,False,code);wb=await expect(b,'welcome');assert wb['slot']==1 and wa['id']!=wb['id'];await expect(a,'room_state');await expect(b,'room_state')
            full=await connect();await join(full,False,code);assert 'cheia' in (await expect(full,'error'))['message'];await full.close()
            await a.send_json(dict(type='ready',ready=True));await expect(a,'room_state');await expect(b,'room_state')
            await b.send_json(dict(type='ready',ready=True));sa=await expect(a,'race_start');sb=await expect(b,'race_start');assert sa['startAt']==sb['startAt'] and sa['startAt']>rooms.now()
            snap=dict(x=12,z=34,h=0,dist=-8,speed=0,lat=0,steer=0,throttle=0,brake=0,gear=1,comp=1,wear=0,finishTime=0,trackLimitWarnings=0,timePenalty=0,pitT=0,hb=False,drs=False,finished=False,id='spoof')
            await a.send_json(dict(type='snapshot',player=snap));relay=await expect(b,'snapshot');assert relay['player']['id']==wa['id'] and relay['player']['x']==12
            assert rooms.clean_snapshot({**snap,'speed':float('inf')}) is None
            try: await d.receive(timeout=.15);raise AssertionError('cross-room leak')
            except asyncio.TimeoutError:pass
            await asyncio.sleep(max(0,(sa['startAt']-rooms.now())/1000)+.05)
            snap.update(speed=30,finished=True,finishTime=1,dist=100)
            await a.send_json(dict(type='snapshot',player=snap));await expect(b,'snapshot')
            await b.send_json(dict(type='snapshot',player=snap));await expect(a,'snapshot');await expect(a,'race_end');await expect(b,'race_end')
            await a.send_json(dict(type='leave'));await expect(b,'player_left');await a.close();await b.close();await d.close();await asyncio.sleep(.15)
            async with c.get(base+'/healthz') as r: assert (await r.json())['rooms']==0
            print('OK: HTTP, WebSocket, two independent rooms, invite codes, track mismatch, full room, clock ping, same start timestamp, validated snapshots, finish, cleanup.')
    finally:await runner.cleanup()
if __name__=='__main__':asyncio.run(main())
