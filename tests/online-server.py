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
            async with c.get(base+'/') as r: assert r.status==200 and 'V12.13' in await r.text()
            async with c.get(base+'/src/net/sync.js') as r: assert r.status==200
            async with c.get(base+'/server/rooms.py') as r: assert r.status==404
            async def connect():return await c.ws_connect(base+'/ws')
            async def join(w,create,code='',track=7,laps=3,mode='fixed',setup=None):await w.send_json(dict(type='join',version='12.13',category='formula',create=create,room=code,name='Test <>&',track=track,trackId=rooms.TRACK_IDS[track],laps=laps,team=1,setupMode=mode,setup=setup or rooms.NEUTRAL_SETUP))
            a,b,d=await connect(),await connect(),await connect()
            await a.send_json(dict(type='ping',sent=rooms.now()));assert 'serverAt' in await expect(a,'pong')
            await join(a,True);wa=await expect(a,'welcome');code=wa['room'];assert len(code)==8 and wa['slot']==0;await expect(a,'room_state')
            await join(d,True,mode='free');wd=await expect(d,'welcome');assert wd['room']!=code;await expect(d,'room_state')
            wrong=await connect();await join(wrong,False,code,5,2);assert 'Circuito' in (await expect(wrong,'error'))['message'];await wrong.close()
            await join(b,False,code);wb=await expect(b,'welcome');assert wb['slot']==1 and wa['id']!=wb['id'] and wa['name']!=wb['name'];await expect(a,'room_state');await expect(b,'room_state')
            full=await connect();await join(full,False,code);assert 'cheia' in (await expect(full,'error'))['message'];await full.close()
            await a.send_json(dict(type='ready',ready=True,team=1,setup={**rooms.NEUTRAL_SETUP,'fw':10}));await expect(a,'room_state');await expect(b,'room_state')
            await b.send_json(dict(type='ready',ready=True,team=1,setup={**rooms.NEUTRAL_SETUP,'fw':10}));sa=await expect(a,'race_start');sb=await expect(b,'race_start');assert sa['startAt']==sb['startAt'] and sa['startAt']>rooms.now();assert sa['setups']==sb['setups']=={wa['id']:rooms.NEUTRAL_SETUP,wb['id']:rooms.NEUTRAL_SETUP}
            snap=dict(x=12,z=34,h=0,dist=-8,speed=0,lat=0,steer=0,throttle=0,brake=0,gear=1,comp=1,wear=0,finishTime=0,trackLimitWarnings=0,timePenalty=0,pitT=0,hb=False,drs=False,finished=False,id='spoof')
            await a.send_json(dict(type='snapshot',player=snap));relay=await expect(b,'snapshot');assert relay['player']['id']==wa['id'] and relay['player']['x']==12
            assert rooms.clean_snapshot({**snap,'speed':float('inf')}) is None
            try: await d.receive(timeout=.15);raise AssertionError('cross-room leak')
            except asyncio.TimeoutError:pass
            await asyncio.sleep(max(0,(sa['startAt']-rooms.now())/1000)+.05)
            snap.update(speed=30,finished=True,finishTime=1,dist=100)
            await a.send_json(dict(type='snapshot',player={**snap,'finishTime':10,'timePenalty':5}));await expect(b,'snapshot')
            await asyncio.sleep(.06)
            await a.send_json(dict(type='snapshot',player={**snap,'finishTime':1,'timePenalty':0}));await asyncio.sleep(.06)
            await b.send_json(dict(type='snapshot',player={**snap,'finishTime':12}));await expect(a,'snapshot');ra=await expect(a,'race_end');rb=await expect(b,'race_end');assert ra['rows']==rb['rows'];assert ra['rows'][0]['id']==wb['id'] and ra['rows'][1]['finishTime']==10 and ra['rows'][1]['penalty']==5
            await a.send_json(dict(type='leave'));await expect(b,'player_left');await a.close();await b.close()
            e=await connect();await join(e,False,wd['room']);we=await expect(e,'welcome');await expect(d,'room_state');await expect(e,'room_state')
            await d.send_json(dict(type='ready',ready=True,team=0,setup={**rooms.NEUTRAL_SETUP,'fw':99}));assert 'inválido' in (await expect(d,'error'))['message']
            await d.send_json(dict(type='ready',ready=True,team=0,setup={**rooms.NEUTRAL_SETUP,'fw':3}));await expect(d,'room_state');await expect(e,'room_state')
            await e.send_json(dict(type='ready',ready=True,team=1,setup={**rooms.NEUTRAL_SETUP,'fw':9}));sd=await expect(d,'race_start');se=await expect(e,'race_start');assert sd['setups']==se['setups'];assert sd['setupMode']=='free' and sd['setups'][wd['id']]['fw']==3 and sd['setups'][we['id']]['fw']==9
            await d.close();await e.close();await asyncio.sleep(.15)
            async with c.get(base+'/healthz') as r: assert (await r.json())['rooms']==0
            assert rooms.clean_setup({**rooms.NEUTRAL_SETUP,'fw':100}) is None
            assert rooms.clean_setup({**rooms.NEUTRAL_SETUP,'cf':-2.55}) is None
            print('OK: fixed setup, same classification, immutable first finish, penalties, unique names. HTTP, WebSocket, two independent rooms, invite codes, track mismatch, full room, clock ping, same start timestamp, validated snapshots, finish, cleanup.')
    finally:await runner.cleanup()
if __name__=='__main__':asyncio.run(main())
