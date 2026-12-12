"""Local multi-process integration test. Uses disposable keys and SQLite."""
import json
import os
import secrets
import subprocess
import tempfile
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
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


def launch(op, game='associations', expected=200):
    return call(auth + '/v1/launch', keys[op], {'game': game, 'player': 'same-id', 'operator': 'X'}, expected)


def connect(browser, op, game='associations'):
    port = base + (2 if game == 'associations' else 3)
    url = f'http://127.0.0.1:{port}/games/{game}'
    ticket = launch(op, game)['ticket']
    page = browser.new_page()
    response = page.request.post(url, headers={'authorization': 'Bearer ' + ticket})
    assert response.ok
    call(url, ticket, {}, 403)
    page.goto((client if '--web' in sys.argv else host) + '/missing')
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
    port = base + (2 if game == 'associations' else 3)
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    errors, replies = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('response', lambda r: errors.append(r.url) if r.status >= 400 else None)
    page.on('websocket', lambda ws: ws.on('framereceived', lambda f: replies.append(json.loads(f))))
    ticket = launch('X', game)['ticket']
    page.goto(f'http://127.0.0.1:{port}/enter#{ticket}')
    page.wait_for_url('**/play.html?**')
    page.wait_for_selector('canvas', timeout=10000)
    for _ in range(60):
        if any(f.get('replyTo') and not f.get('error') for f in replies):
            break
        page.wait_for_timeout(200)
    else:
        raise AssertionError((game, errors, replies[:2]))
    page.screenshot(path=str(root / f'.build/{game}.png'))
    assert not errors, errors
    page.close()
    print('OK standalone launch', game)


def check(browser):
    endpoint = host + '/v1/networks'
    call(endpoint, keys['X'], expected=401)
    launch('X', expected=403)
    ui = browser.new_page(viewport={'width': 390, 'height': 844})
    ui.goto(host)
    ui.get_by_label('Административен ключ').fill(admin)
    ui.get_by_text('Зареди').click()
    for i, op in enumerate('XZN'):
        ui.get_by_role('checkbox').nth(i).check(timeout=3000)
        if op != 'N':
            ui.get_by_label('Група ' + op).fill('EU')
    ui.get_by_text('Запази промените').click()
    ui.get_by_text('Промените са запазени.').wait_for(timeout=3000)
    ui.locator('form input').fill('')
    ui.screenshot(path=str(root / '.build/networks.png'))
    cfg = call(endpoint, admin)
    assert len(cfg['rows']) == 3
    call(endpoint, admin, dict(cfg, version=1), 409, 'PUT')
    call(endpoint, admin, dict(cfg, rows=cfg['rows'] * 2), 400, 'PUT')
    launch('X', 'flight', 403)
    ticket = launch('X')['ticket']
    call(f'http://127.0.0.1:{base+3}/games/flight', ticket, {}, 403)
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
    if '--web' in sys.argv:
        for game in ['associations', 'flight']:
            check_client(browser, game)


if __name__ == '__main__':
    subprocess.run(['node', 'build.mjs'], cwd=root, check=True)
    client = f'http://127.0.0.1:{base+4}'
    if '--web' in sys.argv:
        handler = partial(SimpleHTTPRequestHandler, directory=root / '.build/web')
        httpd = ThreadingHTTPServer(('127.0.0.1', base+4), handler)
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
    with tempfile.TemporaryDirectory() as temp:
        env = dict(os.environ, POLICY_DB=str(Path(temp) / 'test.db'), ADMIN_KEY=admin,
                   POLICY_PORT=str(base), AUTH_PORT=str(base+1), OPERATOR_KEYS=json.dumps(keys),
                   SERVICE_KEY=secrets.token_hex(32), CLIENT_URL=host, GAMES='associations,flight')
        try:
            service('policy.mjs', OPERATORS=json.dumps(list(keys)))
            service('auth.mjs')
            for i, game in enumerate(['associations', 'flight']):
                url = client + '/' + game + '/' if '--web' in sys.argv else host
                service(f'.build/{game}.mjs', GAME_PORT=str(base+2+i), CLIENT_URL=url)
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
                check(browser)
                browser.close()
        finally:
            for proc in children:
                proc.terminate()
                proc.wait()
