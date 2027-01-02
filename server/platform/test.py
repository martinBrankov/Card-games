"""Local multi-process integration test. Uses disposable keys and SQLite."""
import json
import os
import secrets
import subprocess
import tempfile
import time
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs
from urllib.request import Request, urlopen
from urllib.error import HTTPError

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parent
base = 22000 + secrets.randbelow(9000)
host = f'http://127.0.0.1:{base}'
auth = f'http://127.0.0.1:{base+1}'
keys = {op: secrets.token_hex(32) for op in 'XZN'}
admin = secrets.token_hex(32)
children = []


def service(name, **options):
    child = subprocess.Popen(['node', name], cwd=root, env={**env, **options})
    children.append(child)
    return child


def call(url, key, data=None, expected=200, method=None):
    req = Request(url, None if data is None else json.dumps(data).encode(),
                  {'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'}, method=method)
    try:
        with urlopen(req, timeout=4) as response:
            assert response.status == expected
            return json.load(response)
    except HTTPError as error:
        assert error.code == expected, (url, error.code, expected)
        return None


def go(ui, view):
    """Opens an operator section of the backoffice; on a phone the menu first."""
    ui.locator('#shell').wait_for(timeout=5000)
    if ui.locator('#menu').is_visible() and ui.locator('#menu').get_attribute('aria-expanded') != 'true':
        ui.locator('#menu').click()
    ui.locator(f'nav [data-go="{view}"]').click()


def pick(ui, op):
    """Chooses an operator in the menu, between the global and the operator sections; on a phone the menu first."""
    if ui.locator('#menu').is_visible() and ui.locator('#menu').get_attribute('aria-expanded') != 'true':
        ui.locator('#menu').click()
    ui.locator('#operator').select_option(op)


# The two services of the games (games.mjs).
PORTS = {'flight': 14}


def launch(op, game='associations', expected=200, player='same-id'):
    return call(auth + '/v1/launch', keys[op], {'game': game, 'player': player, 'operator': 'X', 'name': op + '_' + player}, expected)


def connect(browser, op, game='associations', player='same-id'):
    port = base + PORTS.get(game, 13)
    url = f'http://127.0.0.1:{port}/games/{game}'
    ticket = launch(op, game, player=player)['ticket']
    page = browser.new_page()
    response = page.request.post(url, headers={'authorization': 'Bearer ' + ticket})
    assert response.ok
    call(url, ticket, {}, 403)
    # Give the socket its allowed origin without loading the editor's CSP.
    page.goto(client+'/associations/version.json' if '--web' in sys.argv else host+'/probe')
    page.evaluate("""url => new Promise((ok, fail) => {
        window.framesReceived = [];
        const ws = window.sock = new WebSocket(url);
        ws.onopen = () => ok(true);
        ws.onerror = () => fail(Error("WS failed"));
        ws.onmessage = e => framesReceived.push(JSON.parse(e.data));
    })""", url.replace('http:', 'ws:'))
    return page


def send(page, command, **payload):
    request = {'type': command, 'payload': payload, 'id': secrets.token_hex(5)}
    page.evaluate('r=>sock.send(JSON.stringify(r))', request)
    return page.wait_for_function('id=>framesReceived.find(f=>f.replyTo===id)',
                                  arg=request['id'], timeout=4000).json_value()


def check_client(browser, game):
    port = base + PORTS.get(game, 13)
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    errors, replies = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('response', lambda r: errors.append(r.url) if r.status >= 400 else None)
    page.on('websocket', lambda ws: ws.on('framereceived', lambda f: replies.append(json.loads(f))))
    ticket = launch('X', game, player='client')['ticket']
    rivals = [connect(browser, 'Z', game, f'rival{i}') for i in range({'chess': 1, 'belot': 3}.get(game, 0))]
    for rival in rivals:
        assert 'error' not in send(rival, game+':join')
    page.goto(f'http://127.0.0.1:{port}/games/{game}/enter#{ticket}')
    page.wait_for_url('**/play.html?**')
    page.wait_for_selector('canvas', state='attached', timeout=10000)  # Belot's own table covers it
    for _ in range(60):
        if any(f.get('replyTo') and not f.get('error') for f in replies):
            break
        page.wait_for_timeout(200)
    else:
        raise AssertionError((game, errors, replies[:2]))
    for rival in rivals:
        rival.wait_for_function("framesReceived.some(f=>f.type==='match:found')",timeout=5000)
        assert 'error' not in send(rival,'match:answer',yes=True)
    if rivals:
        page.get_by_role('button',name='Приемам').click()
    if game in ('belot','chess'):
        for _ in range(25):
            if any(f.get('type')==game+':view' for f in replies):
                break
            page.wait_for_timeout(200)
        assert any(f.get('type')==game+':view' for f in replies)
        page.wait_for_timeout(450)
    page.screenshot(path=str(root / f'.build/{game}.png'))
    assert not errors, errors
    page.close()
    print('OK standalone launch', game)


def casino_check(ui, xf):
    endpoint = host + '/v1/networks'
    config = call(endpoint, admin)
    config['rows'].extend({'operator': 'X', 'game': g, 'pool': ''} for g in ['slots','roulette'])
    call(endpoint, admin, config, method='PUT')
    xf.wait_for_function("framesReceived.some(f=>f.type==='wallet:balance' && f.payload.balance===1000)", timeout=5000)
    xf.wait_for_function("""framesReceived.filter(f=>f.type==='flight:view').at(-1).payload.phase==='betting'""", timeout=90000)
    assert 'error' not in send(xf, 'flight:bet', amount=20, auto=1.01)
    assert 'error' in send(xf, 'flight:bet', amount=20, auto=1.01)
    # A loss moves escrow to the house. It does not increment the player's balance twice.
    deadline=time.monotonic()+12
    while True:
        rows=call(host+'/v1/report',admin,{'operator':'X'})['wagers']
        if any(w['game']=='flight' and w['status'] in ['win','loss'] for w in rows):
            break
        assert time.monotonic()<deadline, rows
        xf.wait_for_timeout(150)
    integration=f'http://127.0.0.1:{base+8}'
    def start(game, provider):
        ticket=launch('X',game)['ticket']
        return call(integration+'/launch',provider,{'ticket':ticket})['session']
    alpha, beta=provider_keys.values()
    a=start('roulette',alpha)
    b=start('slots',beta)
    callback=integration+'/callback'
    debit=dict(gameCode='RLT01',currency='CHIP',type='BET',roundId='r1',value=50,transactionId='t1',session=a)
    call(callback,beta,debit,403)
    result=call(callback,alpha,debit)
    assert result['status']=='open'
    assert call(callback,alpha,debit)==result
    call(callback,alpha,dict(debit,value=70),409)
    other=dict(product=781,unit='DEMO',operation='DEBIT',spin='s1',sum='0.25',ref='b1',session=b)
    assert call(callback,beta,other)['state']=='OPEN'
    xf.wait_for_function("framesReceived.filter(f=>f.type==='wallet:balance').at(-1).payload.balance<=925",timeout=5000)
    assert call(callback,beta,dict(other,operation='CREDIT',sum='0.00',ref='b2'))['state']=='CLOSED'
    assert call(callback,alpha,dict(debit,type='WIN',value=100,transactionId='t2'))['status']=='closed'
    go(ui, 'wallet')
    ui.locator('#enabled').uncheck()
    ui.locator('#save').click()
    ui.get_by_text('Запазено за оператор X.').wait_for(timeout=4000)
    assert not call(host+'/v1/report',admin,{'operator':'X'})['routes'][0]['enabled']
    assert call(host+'/v1/report',admin,{'operator':'N'})['routes'][0]['enabled']
    ui.locator('#enabled').check()
    ui.locator('#save').click()
    ui.get_by_text('Запазено за оператор X.').wait_for(timeout=4000)
    go(ui, 'players')
    ui.locator('[data-player]').first.wait_for(timeout=5000)
    assert call(host+'/v1/sessions',admin,{'operator':'X'})['sessions']
    call(host+'/v1/sessions',keys['X'],{'operator':'X'},401)
    pick(ui, 'N')
    ui.get_by_text('Няма играчи със залози.').wait_for(timeout=4000)
    pick(ui, 'X')
    ui.locator('[data-player]').first.click()
    ui.locator('#history article').first.wait_for(timeout=4000)
    ui.locator('#history button').first.click()
    ui.locator('#step').wait_for(timeout=4000)
    for _ in range(3):
        ui.locator('#step').click()
    ui.locator('#playback').scroll_into_view_if_needed()
    ui.screenshot(path=str(root / '.build/finance.png'))
    print('OK live Flight, cross-game balance, two provider formats, financial replay')


def belot_check(browser):
    pages=[connect(browser,op,'belot','seat'+str(i)) for i,op in enumerate('XZXZ')]
    for page in pages:
        send(page,'belot:join')
    for page in pages:
        page.wait_for_function("framesReceived.some(f=>f.type==='match:found')",timeout=3000)
        assert 'error' not in send(page,'match:answer',yes=True)
    def view(page,revision):
        return page.wait_for_function("""n=>framesReceived.filter(f=>f.type==='belot:view')
            .map(f=>f.payload).find(v=>v.revision===n)""",arg=revision,timeout=5000).json_value()
    hands=[]
    for page in pages:
        first=view(page,1)
        assert not any(key in first for key in ['stock','hands','dealQueue','shuffle'])
        assert len(first['hand'])==5
        hands.extend((c['suit'],c['rank']) for c in first['hand'])
    assert len(set(hands))==20
    assert send(pages[1],'belot:bid',call='S',revision=1)['error']=='turn'
    for i,player in enumerate(pages):
        assert 'error' not in send(player,'belot:bid',call='S' if not i else 'PASS',revision=i+1)
    rev=5
    for _ in range(8):
        for _ in range(4):
            states=[view(page,rev) for page in pages]
            active=[i for i,s in enumerate(states) if s['turn']=='south']
            assert len(active)==1
            index=active[0]
            card=states[index]['playable'][0]
            assert 'error' not in send(pages[index],'belot:play',card=card,revision=rev)
            rev+=1
        rev+=1
    final=[view(page,rev) for page in pages]
    assert all(v['phase']=='handOver' and not v['hand'] for v in final)
    assert final[0]['points']==final[2]['points']
    assert final[0]['points']['us']==final[1]['points']['them']
    assert final[0]['score']['gamePoints']['us']==final[1]['score']['gamePoints']['them']==final[0]['points']['us']
    # The names from the tickets, seen from every seat, and a clock on every turn.
    assert hands and final[0]['names']=={'east':'Z_seat1','north':'X_seat2','west':'Z_seat3'}, final[0]['names']
    assert view(pages[2],1)['clock']['total']==30000
    # The next deal comes when all four have read the score.
    for page in pages:
        assert not page.evaluate("n=>framesReceived.some(f=>f.payload?.revision===n)",rev+1)
        assert 'error' not in send(page,'belot:next',revision=rev)
    assert len(view(pages[3],rev+1)['hand'])==5
    # One leaves: looks for another table, and the server plays for them at the old one.
    assert 'error' not in send(pages[0],'belot:leave')
    pages[0].wait_for_function("framesReceived.filter(f=>f.type==='belot:waiting').at(-1)?.payload.count===1",timeout=3000)
    pages[0].close()
    pages[1].wait_for_function("framesReceived.some(f=>f.payload?.away?.includes('west'))",timeout=3000)
    print('OK Belot 4 seats, private hands, 32 legal plays, team scores, next deal, names, leaving the table')


def roster(filter='all', name=None):
    rows=call(host+'/v1/roster',admin,{'filter':filter})['rows']
    return next((r for r in rows if r['name']==name), None) if name else rows


def rated(name, test, timeout=6):
    """Waits until the chess rating of a person in the backoffice's list (`{rating, games, …}`) passes `test`."""
    end=time.time()+timeout
    row=None
    while time.time()<end:
        row=roster('people', name)
        if row and 'chess' in row['ratings'] and test(row['ratings']['chess']):
            return row
        time.sleep(0.3)
    raise AssertionError('rating of '+name+': '+json.dumps(row))


def bot_check(ui,browser,nch):
    endpoint=host+'/v1/bots'
    call(endpoint,keys['N'],{'operator':'N'},401)
    def config(game,version=1,enabled=True,**extra):
        return dict(operator='N',game=game,enabled=enabled,delay=1,version=version,**extra)
    call(endpoint,admin,config('flight'),400)
    # The games of X and Z were rated, both people, by Elo: X resigned the first, Z left the second unfinished.
    x=rated('X_same-id', lambda r: r['games']==2)['ratings']['chess']
    z=rated('Z_same-id', lambda r: r['games']==2)['ratings']['chess']
    assert (x['wins'],x['losses'],z['wins'],z['losses'])==(1,1,1,1) and x['rating']>1200>z['rating'], (x,z)
    assert (x['leaves'],z['leaves'])==(0,1), (x,z)
    call(host+'/v1/roster',keys['N'],{'filter':'all'},401)
    # The player keeps waiting (the bots' delay of 10 s counts from now), then the operator switches bots on.
    assert 'error' not in send(nch,'chess:wait')
    go(ui, 'bots')
    pick(ui, 'N')
    chess=ui.locator('[data-bot="chess"]')
    assert chess.locator('.bot-persona').is_checked()
    chess.locator('.bot-wait').fill('10')
    chess.locator('.toggle').click()
    chess.get_by_text('Спри ботовете').wait_for(timeout=5000)
    call(endpoint,admin,config('chess'),409)
    rules={r['game']:r['enabled'] for r in call(endpoint,admin,{'operator':'X'})['settings']}
    # off until the operator allows them; at the common tables on from the start (the player is asked first)
    assert not any(rules[g] for g in ['chess','belot','associations']) and rules['santase'] and rules['billiards'], rules
    # A bot-player sits down like a person: a name and a rating, no „Бот“, no question first; the two meet like people.
    met=nch.wait_for_function("framesReceived.find(f=>f.type==='match:found')?.payload",timeout=9000).json_value()
    assert isinstance(met['players'][0]['record']['wins'],int), met
    assert 'error' not in send(nch,'match:answer',yes=True)
    nch.wait_for_function("framesReceived.some(f=>f.type==='chess:view' && f.payload.opponentName)",timeout=9000)
    v=nch.evaluate("framesReceived.find(f=>f.type==='chess:view').payload")
    assert not v.get('opponentBot') and isinstance(v.get('opponentRating'),int) and v.get('rating')==1200, v
    assert not nch.evaluate("framesReceived.some(f=>f.type==='chess:botOffer')")
    assert v['context']['rules']['playerColor']=='w'
    bot=roster('bots', v['opponentName'])
    assert bot and bot['bot'] and bot['online'] and bot['busy']=='person' and bot['game']=='chess', bot
    assert not roster('people', v['opponentName']), 'a bot-player is no person in the list'
    assert 'error' not in send(nch,'chess:move',**{'from':12,'to':28,'revision':0})
    nch.wait_for_function("framesReceived.some(f=>f.payload?.revision===2)",timeout=20000)
    assert 'error' not in send(nch,'chess:resign',revision=2)
    rated('N_same-id', lambda r: r['losses']==1 and r['rating']<=1200)
    # After the game it leaves the table or asks for another game, like a person.
    nch.wait_for_function("framesReceived.some(f=>f.payload?.opponentLeft || f.payload?.rematch==='b')",timeout=8000)
    # With bot-players switched off (or none free), the player is asked first, and gets a „Бот“.
    call(endpoint,admin,config('chess',2,persona=False))
    assert 'error' not in send(nch,'chess:leave')
    nch.wait_for_function("framesReceived.some(f=>f.type==='chess:botOffer')",timeout=7000)
    assert not nch.evaluate("framesReceived.some(f=>f.payload?.opponentBot)")
    assert 'error' not in send(nch,'chess:bot')
    nch.wait_for_function("framesReceived.some(f=>f.payload?.opponentBot)",timeout=7000)
    call(endpoint,admin,config('chess',3,False))
    assert 'error' not in send(nch,'chess:move',**{'from':12,'to':28,'revision':0})
    nch.wait_for_function("framesReceived.some(f=>f.payload?.revision===2)",timeout=6000)
    send(nch,'chess:resign',revision=2)
    call(endpoint,admin,config('associations'))
    lobby=connect(browser,'N','associations','owner')
    send(lobby,'room:create',name='Maria')
    lobby.wait_for_function("framesReceived.some(f=>f.payload?.players?.filter(p=>p.bot).length>=2)",timeout=7000)
    assert 'error' not in send(lobby,'room:start')
    lobby.close()
    # Belot: three bot-players sit with a person alone, like people.
    call(endpoint,admin,config('belot'))
    alone=connect(browser,'N','belot','alone')
    send(alone,'belot:join')
    alone.wait_for_function("framesReceived.some(f=>f.type==='match:found')",timeout=12000)
    assert 'error' not in send(alone,'match:answer',yes=True)
    v=alone.wait_for_function("framesReceived.find(f=>f.type==='belot:view')?.payload",timeout=12000).json_value()
    assert v['bots']=={} and len(v['names'])==3 and len(v['ratings'])==4 and v['ratings']['south']==1200, v
    assert not alone.evaluate("framesReceived.some(f=>f.type==='belot:botOffer')")
    alone.close()
    call(endpoint,admin,config('belot',2,persona=False))
    ui.locator('#refresh').click()
    ui.locator('[data-bot="belot"]').get_by_text('Спри ботовете').wait_for()
    ui.set_viewport_size({'width':1360,'height':940})
    ui.wait_for_function("!document.querySelector('output').textContent")
    ui.get_by_label('Статус',exact=True).select_option('bots')
    ui.screenshot(path=str(root/'.build/bots.png'),full_page=True)
    solo=connect(browser,'N','belot','solo')
    send(solo,'belot:join')
    # Plain bots only after the player agreed.
    solo.wait_for_function("framesReceived.some(f=>f.type==='belot:botOffer')",timeout=7000)
    assert not solo.evaluate("framesReceived.some(f=>f.type==='belot:view')")
    assert 'error' not in send(solo,'belot:bot')
    rev=0
    for _ in range(60):
        v=solo.wait_for_function("""rev=>framesReceived.find(f=>f.type==='belot:view'&&f.payload.revision>rev)?.payload""",
            arg=rev,timeout=8000).json_value()
        assert len(set(v['bots'].values()))==3 and 'south' not in v['bots']
        rev=v['revision']
        if v['phase']=='handOver':
            break
        if v['turn']=='south':
            if v['phase']=='bidding':
                reply=send(solo,'belot:bid',call='S' if rev==1 else 'PASS',revision=rev)
            else:
                reply=send(solo,'belot:play',card=v['playable'][0],revision=rev)
            assert 'error' not in reply
    assert v['phase']=='handOver'
    solo.close()
    # The main admins' list of everyone: bot-players marked, their sittings today.
    go(ui, 'roster')
    ui.locator('#rosterList .tag.warn').first.wait_for(timeout=5000)
    ui.screenshot(path=str(root/'.build/roster.png'),full_page=True)
    go(ui, 'bots')
    ui.locator('[data-bot="belot"]').wait_for(timeout=5000)
    print('OK bots: admin control, operator isolation, bot-players as people with ratings, stop, chess reply, associations lobby, full Belot hand')


def operator_check(ui):
    catalog=call(host+'/v1/networks',admin)['games']
    assert len(catalog)>100 and all(g['name'] for g in catalog)
    assert ui.locator('[data-entry]').count()==len(catalog)
    go(ui, 'operators')
    ui.locator('#newOp [name=name]').fill('Тестов партньор')
    ui.locator('#newOp [name=code]').fill('test-77')
    ui.locator('#newOp button').click()
    token=ui.get_by_label('API ключ',exact=True).input_value(timeout=6000)
    assert len(token)==64
    ui.locator('#dismiss').click()
    call(host+'/v1/operators',admin,{'name':'Other','id':'Test-77'},409)
    call(host+'/v1/operators',keys['X'],{'name':'Other'},401)
    payload={'game':'chess','operator':'X','player':'new'}
    call(auth+'/v1/launch',token,payload,403)
    assert not any(rule['enabled'] for rule in call(host+'/v1/bots',admin,{'operator':'test-77'})['settings'] if rule['game'] in ['chess','belot','associations'])
    if '--casino' in sys.argv:
        assert not call(host+'/v1/report',admin,{'operator':'test-77'})['routes'][0]['enabled']
    go(ui, 'games')
    ui.get_by_label('Търси игра').fill('шах')
    assert ui.locator('[data-entry="chess"]').is_visible()
    assert not ui.locator('#save').is_enabled()
    ui.locator('[data-game="chess"] input[type=checkbox]').check()
    ui.locator('#save').click()
    ui.get_by_text('Запазено за оператор test-77.').wait_for(timeout=5000)
    assert call(auth+'/v1/launch',token,payload)['ticket']
    # Another key (the old one stops at once), then the operator stopped and going on again.
    go(ui, 'operators')
    line=ui.locator('[data-operator="test-77"]')
    assert ui.locator('[data-operator="X"] [data-renew]').count()==0, 'the demo operators have their keys in a file'
    ui.once('dialog', lambda d: d.accept())
    line.get_by_text('Нов ключ').click()
    ui.get_by_text('Нов ключ за Тестов партньор').wait_for(timeout=5000)
    renewed=ui.get_by_label('API ключ',exact=True).input_value()
    assert len(renewed)==64 and renewed!=token
    ui.screenshot(path=str(root/'.build/operators.png'),full_page=True)
    call(auth+'/v1/launch',token,payload,401)
    assert call(auth+'/v1/launch',renewed,payload)['ticket']
    for button,tag,status in [('Спри оператора','Спрян',401),('Пусни оператора','Работи',200)]:
        ui.once('dialog', lambda d: d.accept())
        line.get_by_text(button).click()
        line.locator('.tag').get_by_text(tag).wait_for(timeout=5000)
        call(auth+'/v1/launch',renewed,payload,status)
    print('OK complete catalog, search, operator creation, credential, isolated permissions, a new key, stopping')


def site_check(ui):
    """The settings sections of the same backoffice: the global flags, then an operator's own lobby."""
    if ui.locator('#menu').is_visible():
        ui.locator('#menu').click()
    ui.locator('#global-nav [data-site="flags"]').click()
    ui.locator('[data-flag="ads"]').wait_for(timeout=4000)
    assert 'Глобални настройки' in ui.locator('#crumb').inner_text()
    if ui.locator('#menu').is_visible():
        ui.locator('#menu').click()
    ui.locator('#operator-nav [data-site="lobby"]').click()
    ui.locator('#list img').first.wait_for(timeout=4000)
    assert ui.locator('#operator-box').get_attribute('hidden') is None, 'the operator choice is there (in the menu on a phone)'
    assert ui.evaluate("[...document.images].filter(i => i.complete).every(i => i.naturalWidth > 0)"), 'banner pictures from lobby/banners'
    go(ui, 'games')
    ui.locator('[data-game="associations"]').wait_for(timeout=4000)
    print('OK one backoffice: global and operator settings beside the platform sections')


def check(browser):
    endpoint = host + '/v1/networks'
    call(endpoint, keys['X'], expected=401)
    launch('X', expected=403)
    ui = browser.new_page(viewport={'width': 390, 'height': 844})
    ui.goto(host)
    ui.get_by_label('Административен ключ').fill(admin)
    ui.get_by_text('Вход', exact=True).click()
    go(ui, 'games')
    for op in 'XZN':
        pick(ui, op)
        ui.locator('[data-game="associations"] input[type=checkbox]').check(timeout=4000)
        if op != 'N':
            ui.get_by_label('Група associations').fill('EU')
        ui.locator('#save').click()
        ui.get_by_text('Запазено за оператор '+op+'.').wait_for(timeout=4000)
    pick(ui, 'X')
    ui.get_by_text('С оператори Z').wait_for(timeout=4000)
    assert ui.evaluate("document.documentElement.scrollWidth <= innerWidth")
    ui.screenshot(path=str(root / '.build/networks.png'))
    site_check(ui)
    ui.locator('[data-game="associations"] input[type=checkbox]').uncheck()
    ui.once('dialog', lambda d: d.dismiss())
    pick(ui, 'N')
    assert ui.locator('#operator').input_value() == 'X', 'unsaved changes keep the operator'
    ui.once('dialog', lambda d: d.accept())
    go(ui, 'home')
    ui.locator('.stats').wait_for(timeout=4000)
    cfg = call(endpoint, admin)
    assert not cfg['blocks']
    assert len(cfg['rows']) == 3
    call(endpoint, admin, dict(cfg, version=1), 409, 'PUT')
    call(endpoint, admin, dict(cfg, rows=cfg['rows'] * 2), 400, 'PUT')
    # The global settings switch a game, then its category, off for one operator: no tickets for it, the others go on.
    category = next(g['category'] for g in cfg['games'] if g['id'] == 'associations')
    for rules in [{'games': {'associations': {'all': True, 'operators': {'X': False}}}, 'categories': {}},
                  {'games': {}, 'categories': {category: {'all': False, 'operators': {'Z': True}}}}]:
        version = call(host + '/v1/site/global', admin)['rules']['version']
        call(host + '/v1/site/global', admin, {'name': 'rules', 'value': rules, 'version': version}, method='PUT')
        launch('X', expected=403)
        assert 'associations' in call(endpoint, admin)['banned']['X']
        version = call(host + '/v1/site/global', admin)['rules']['version']
        call(host + '/v1/site/global', admin, {'name': 'rules', 'value': {'games': {}, 'categories': {}}, 'version': version}, method='PUT')
    launch('Z')
    launch('X', 'flight', 403)
    ticket = launch('X')['ticket']
    call(f'http://127.0.0.1:{base+14}/games/flight', ticket, {}, 403)
    print('OK admin, default deny, revision conflict, duplicate rows, altered game')
    x, z, n = [connect(browser, op) for op in 'XZN']
    created = send(x, 'room:create', name='Anna')['payload']
    code = created['code']
    assert send(z, 'room:list')['payload'][0]['code'] == code
    assert send(n, 'room:list')['payload'] == []
    assert send(n, 'room:join', code=code, name='N')['error'] == 'notFound'
    assert send(z, 'room:resume', token=created['token'])['error'] == 'expired'
    assert 'error' not in send(z, 'room:join', code=code, name='Z')
    other = connect(browser, 'X')
    assert send(other, 'room:resume', token=created['token'])['payload']['player'] == created['player']
    print('OK pool isolation, direct join, player-bound resume and single-use tickets')
    rows = [r for r in cfg['rows'] if r['operator'] != 'Z']
    rows.extend(dict(r, game='flight') for r in cfg['rows'])
    rows.extend(dict(r, game='belot') for r in cfg['rows'])
    rows.extend(dict(r, game='chess') for r in cfg['rows'])
    call(endpoint, admin, dict(cfg, rows=rows), method='PUT')
    launch('Z', expected=403)
    z.wait_for_function('sock.readyState===3', timeout=6000)
    xf, zf, nf = [connect(browser, op, 'flight') for op in 'XZN']
    for op, page in zip('XZN', [xf, zf, nf]):
        assert 'error' not in send(page, 'flight:join', name=op)
    for page, expected in [(xf, ['X','Z']), (nf, ['N'])]:
        page.wait_for_function("""names => framesReceived.some(f=>f.type==='flight:view' &&
            JSON.stringify(f.payload.seats.filter(s=>!s.bot).map(s=>s.name))===JSON.stringify(names))""",
            arg=expected, timeout=3000)
    print('OK revocation, per-game access and flight grouping')
    xch, nch, zch = [connect(browser, op, 'chess') for op in 'XNZ']
    for page in [xch, nch, zch]:
        assert 'error' not in send(page, 'chess:join')
    # The two who were found see each other's record and accept.
    for page in [xch, zch]:
        page.wait_for_function("framesReceived.some(f=>f.type==='match:found')", timeout=3000)
        met = page.evaluate("framesReceived.find(f=>f.type==='match:found').payload")
        assert met['players'][0]['record'] == {'rating':1200,'wins':0,'losses':0,'leaves':0,'drops':0}, met
        assert not page.evaluate("framesReceived.some(f=>f.type==='chess:view')")
    for page in [xch, zch]:
        assert 'error' not in send(page, 'match:answer', yes=True)
    assert nch.evaluate("framesReceived.some(f=>f.type==='chess:waiting') && !framesReceived.some(f=>f.type==='chess:view')")
    def move(page, start, end, revision):
        return send(page, 'chess:move', **{'from':start, 'to':end, 'revision':revision})
    assert move(zch,52,36,0)['error']=='turn'
    assert move(xch,12,44,0)['error']=='move'
    assert zch.evaluate("framesReceived.find(f=>f.type==='chess:view').payload.opponentName") == 'X_same-id', 'the opponent\'s name from the ticket'
    assert 'error' not in move(xch,12,28,0)
    assert move(xch,12,28,0)['error']=='stale'
    assert 'error' not in move(zch,52,36,1)
    xch.close()
    xch=connect(browser, 'X', 'chess')
    send(xch,'chess:join')
    assert xch.evaluate("framesReceived.find(f=>f.type==='chess:view').payload.revision") == 2
    assert 'error' not in send(xch,'chess:resign',revision=2)
    zch.wait_for_function("framesReceived.some(f=>f.payload?.context?.result?.winner==='b')",timeout=3000)
    # The finished game stays at the table: both ask for a new one, which starts with the colours swapped.
    last = "framesReceived.filter(f=>f.type==='chess:view').at(-1).payload"
    assert 'error' not in send(xch, 'chess:rematch', revision=xch.evaluate(last + '.revision'))
    zch.wait_for_function("framesReceived.some(f=>f.payload?.rematch==='w')", timeout=3000)
    assert 'error' not in send(zch, 'chess:rematch', revision=zch.evaluate(last + '.revision'))
    zch.wait_for_function(f"(() => {{ const v = {last}; return !v.context.result && v.context.rules.playerColor === 'w'; }})()", timeout=3000)
    # Leaving the table is a loss: the opponent is asked about a bot, the player who left waits for a new one.
    assert 'error' not in send(zch, 'chess:leave')
    xch.wait_for_function("framesReceived.some(f=>f.type==='match:left' && f.payload.won)", timeout=3000)
    assert 'error' not in send(xch, 'match:bot', yes=False)
    xch.wait_for_function("framesReceived.some(f=>f.payload?.opponentLeft)", timeout=3000)
    assert zch.evaluate("framesReceived.filter(f=>f.type!=='chess:view' && !f.replyTo).at(-1).type") == 'chess:waiting'
    print('OK Chess pool, legal moves, side, revision, reconnect, resignation, new game by both, leaving the table')
    if '--casino' in sys.argv:
        casino_check(ui, xf)
    belot_check(browser)
    bot_check(ui,browser,nch)
    operator_check(ui)
    if '--web' in sys.argv:
        # whoever still waits from the checks before would meet these players
        for page in [p for context in browser.contexts for p in context.pages if p != ui]:
            page.close()
        for game in ['associations', 'flight', 'chess', 'belot']:
            check_client(browser, game)


class Clients(SimpleHTTPRequestHandler):
    """The clients of single games, a folder each, as one site: /play.html?game=chess is /chess/play.html."""
    def do_GET(self):
        page, _, query = self.path.partition('?')
        game = parse_qs(query).get('game', [''])[0]
        if page != '/play.html' or not game:
            return super().do_GET()
        self.send_response(302)
        self.send_header('Location', f'/{game}{self.path}')
        self.end_headers()


if __name__ == '__main__':
    subprocess.run(['node', 'build.mjs'], cwd=root, check=True)
    client = f'http://127.0.0.1:{base+4}'
    if '--web' in sys.argv:
        handler = partial(Clients, directory=root / '.build/web')
        httpd = ThreadingHTTPServer(('127.0.0.1', base+4), handler)
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
    with tempfile.TemporaryDirectory() as temp:
        env = dict(os.environ, SESSION_CHECK_MS='3000', NETWORK_DB=str(Path(temp) / 'test.db'), FRIENDS_DB=str(Path(temp) / 'friends.db'), SITE_SQLITE=str(Path(temp) / 'site.sqlite'), ADMIN_KEY=admin,
                   GATEWAY_PORT=str(base), AUTH_PORT=str(base+1), SETTINGS_PORT=str(base+16), FRIENDS_PORT=str(base+17), OPERATOR_KEYS=json.dumps(keys),
                   SERVICE_KEY=secrets.token_hex(32), CLIENT_URL=host, GAMES='associations,flight,chess,belot')
        schema='test_'+secrets.token_hex(8)
        databases=[]
        finance, wallet, casino, replay, report = [secrets.token_hex(32) for _ in range(5)]
        provider_keys={'alpha':secrets.token_hex(32),'beta':secrets.token_hex(32)}
        bot_admin=secrets.token_hex(32)
        players_admin=secrets.token_hex(32)
        env.update(BOT_PORT=str(base+12), BOT_KEY=secrets.token_hex(32), PLAYERS_PORT=str(base+15), PLAYERS_KEY=secrets.token_hex(32), PERSONA_PACE='0.05', PERSONA_SEARCH_MS='300-600')
        options={'BOT_ADMIN':bot_admin}
        try:
            if '--casino' in sys.argv:
                env.update(GAMES='associations,flight,chess,belot,roulette,slots', FINANCE_PORT=str(base+5), CASINO_PORT=str(base+6),
                           REPLAY_PORT=str(base+7), WALLET_PORT=str(base+10))
                for name in ['finance','casino']:
                    subprocess.run(['node','test/fixture.mjs',name,schema,'create'],cwd=root,check=True)
                    databases.append(name)
                def cfg(name):
                    data=json.loads((root/'.local'/(name+'.json')).read_text())
                    return json.dumps(dict(data,options='-c search_path='+schema))
                service('finance/simulator.mjs',WALLET_KEY=wallet,SIM_DB=str(Path(temp)/'sim.sqlite'))
                service('finance/main.mjs',DB_CONFIG=cfg('finance'),FINANCE_KEY=finance,WALLET_KEY=wallet,
                        REPORT_KEY=report,OPERATORS=json.dumps(list(keys)))
                service('casino/main.mjs',DB_CONFIG=cfg('casino'),FINANCE_KEY=finance,GAME_KEY=casino,REPLAY_KEY=replay)
                service('replay/main.mjs',REPLAY_KEY=replay,REPORT_KEY=report)
                service('providers/main.mjs',PROVIDER_KEYS=json.dumps(provider_keys),PROVIDER_PORT=str(base+8),
                        PROVIDER_DB=str(Path(temp)/'provider.sqlite'),GAME_KEY=casino)
                options['REPORT_KEY']=report
            service('../players/main.mjs',PLAYERS_DB=str(Path(temp)/'players.db'),PLAYERS_ADMIN=players_admin)
            service('.build/bots.mjs',BOT_DB=str(Path(temp)/'bots.db'),BOT_ADMIN=bot_admin,OPERATORS=json.dumps(list(keys)),
                    PLAYERS_ADMIN=players_admin,PERSONAS='200',PERSONA_FLOOR='40')
            service('../settings/main.mjs', OPERATORS=json.dumps(list(keys)))
            service('../friends/main.mjs')
            service('../auth/main.mjs')
            service('../gateway/main.mjs', **options)
            url = client + '/' if '--web' in sys.argv else host
            for i, name in [(13,'tables'),(14,'arcade')]:
                service(f'.build/{name}.mjs', GAME_PORT=str(base+i), CLIENT_URL=url, GAME_KEY=casino,
                        SETTLEMENT_DB=str(Path(temp)/'flight.sqlite') if name=='arcade' and '--casino' in sys.argv else '')
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
                check(browser)
                browser.close()
        finally:
            for proc in children:
                proc.terminate()
                proc.wait()
            for name in databases:
                subprocess.run(['node','test/fixture.mjs',name,schema,'drop'],cwd=root,check=True)
