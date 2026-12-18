"""The admin lock of the docs site and the backoffice (shared/adminGate.ts) on the built site, against a fake Supabase Auth.

Run after building app/dist and its lobby, like test_access.py:
    npm run build --prefix app && LOBBY_AUTH=local node lobby/build.mjs app/dist/lobby && python3 lobby/test_admin.py
The pages run on 127.0.0.1, where the lock is off, so they are opened with ?admin-gate. Supabase is answered by this
script (Playwright routes): nothing leaves the machine. Screenshots in lobby/.shots/admin-*.png.
"""
import asyncio
import base64
import functools
import http.server
import json
from pathlib import Path
import threading
import time
from urllib.parse import parse_qs, urlparse
import uuid

from playwright.async_api import async_playwright, expect
from shot import Quiet, open_phone

ROOT = Path(__file__).resolve().parents[1] / 'app/dist'
SHOTS = Path(__file__).resolve().parent / '.shots'
PROJECT = json.loads((Path(__file__).resolve().parents[1] / 'shared/supabase.json').read_text())
REF = urlparse(PROJECT['url']).hostname.split('.')[0]
PASSWORD = 'admin-test-password'


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128  # the docs ask for many files at once; the default 5 refuses some on Windows

    def handle_error(self, request, client_address):
        pass  # a navigation drops the downloads of the page before it


def b64(value):
    return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip('=')


class FakeAuth:
    """Supabase Auth as the pages use it: sign-up, password and refresh-token grants, sign-out."""

    def __init__(self):
        self.users = {}  # e-mail → user
        self.refresh = {}  # refresh token → e-mail

    def admin(self, name, value=True):
        """What the project's owner does with the SQL line: the mark is in the next token."""
        user = next(u for u in self.users.values() if u['name'] == name)
        user['admin'] = value
        return user

    def session(self, user):
        meta = {'provider': 'email', **({'admin': True} if user['admin'] else {})}
        sid = str(uuid.uuid4())
        access = '.'.join([b64({'alg': 'ES256'}), b64({'sub': user['id'], 'email': user['email'], 'session_id': sid,
                                                       'role': 'authenticated', 'app_metadata': meta}), 'sig'])
        refresh = 'r-' + sid
        self.refresh[refresh] = user['email']
        return {'access_token': access, 'refresh_token': refresh, 'expires_at': int(time.time()) + 3600,
                'user': {'id': user['id'], 'email': user['email'], 'user_metadata': {'name': user['name']}}}

    async def handle(self, route):
        request = route.request
        url = urlparse(request.url)
        body = json.loads(request.post_data or '{}')
        path = url.path.split('/auth/v1/')[-1]
        grant = parse_qs(url.query).get('grant_type', [''])[0]
        status, answer = 200, {}
        if path == 'signup':
            if body['email'] in self.users:
                status, answer = 422, {'error_code': 'user_already_exists', 'msg': 'User already registered'}
            else:
                user = {'id': str(uuid.uuid4()), 'email': body['email'], 'name': body['data']['name'],
                        'password': body['password'], 'admin': False}
                self.users[body['email']] = user
                answer = self.session(user)
        elif path == 'token' and grant == 'password':
            user = self.users.get(body['email'])
            if not user or user['password'] != body['password']:
                status, answer = 400, {'error_code': 'invalid_credentials', 'msg': 'Invalid login credentials'}
            else:
                answer = self.session(user)
        elif path == 'token' and grant == 'refresh_token':
            email = self.refresh.pop(body.get('refresh_token'), None)
            if not email:
                status, answer = 400, {'error_code': 'refresh_token_not_found', 'msg': 'Invalid Refresh Token'}
            else:
                answer = self.session(self.users[email])
        elif path.startswith('logout'):
            status = 204
        else:
            status, answer = 404, {'msg': 'not faked: ' + path}
        await route.fulfill(status=status, content_type='application/json', body='' if status == 204 else json.dumps(answer))


async def check(base):
    SHOTS.mkdir(exist_ok=True)
    docs = base + 'index.html?admin-gate#/guide/lobby'
    office = base + 'lobby/backoffice/?admin-gate'
    auth = FakeAuth()
    async with async_playwright() as pw:
        browser, page, errors = await open_phone(pw, scale=1)
        try:
            page.set_default_timeout(20000)
            await page.route(PROJECT['url'].rstrip('/') + '/**', auth.handle)
            gate = page.locator('#admin-gate')
            heading = gate.locator('h1')

            # On this computer the docs stay open.
            await page.goto(base + 'index.html#/guide/lobby')
            await expect(page.locator('#content h1').first).to_be_visible()
            assert await gate.count() == 0, 'no gate on 127.0.0.1'
            print('  ✓ open on this computer')

            # Locked: nothing of the docs, the sign-in form.
            await page.goto(docs)
            await expect(heading).to_have_text('Вход за администратори')
            assert await page.locator('#content').inner_text() == '', 'the docs are not drawn under the gate'
            await page.screenshot(path=str(SHOTS / 'admin-1-login.png'))

            # A new profile: the form, a name that is too short, then the real one.
            await gate.get_by_role('button', name='Създай админ профил').click()
            await expect(heading).to_have_text('Нов админ профил')
            await gate.locator('[name=username]').fill('ад')
            await gate.locator('[name=password]').fill(PASSWORD)
            await gate.locator('[name=confirm]').fill(PASSWORD)
            await gate.locator('[type=submit]').click()
            await expect(gate.get_by_role('alert')).to_contain_text('3 до 24')
            await gate.locator('[name=username]').fill('Админ_1')
            await page.screenshot(path=str(SHOTS / 'admin-2-create.png'))
            await gate.locator('[type=submit]').click()

            # Signed in, no admin yet: the SQL for exactly this account and the link to the SQL Editor.
            await expect(heading).to_have_text('Още не си администратор')
            user = next(iter(auth.users.values()))
            sql = await gate.locator('textarea').input_value()
            assert f"where id = '{user['id']}';" in sql and '"admin": true' in sql, sql
            link = urlparse(await gate.get_by_role('link', name='Отвори Supabase ↗').get_attribute('href'))
            assert link.netloc == 'supabase.com' and link.path == f'/dashboard/project/{REF}/sql/new', link
            assert parse_qs(link.query)['content'][0] == sql, 'the link carries the SQL'
            await gate.get_by_role('button', name='Копирай').click()
            await expect(gate.get_by_role('status')).to_contain_text('Копирано')
            await gate.get_by_role('button', name='Провери').click()
            await expect(gate.get_by_role('status')).to_contain_text('Още не е администратор')
            assert await page.locator('#content').inner_text() == '', 'still locked'
            await page.screenshot(path=str(SHOTS / 'admin-3-pending.png'))
            print('  ✓ new profile → the SQL line for this account and the SQL Editor link')

            # The owner runs it: „Провери“ opens the docs, with the name and a sign-out in the header.
            auth.admin('Админ_1')
            await gate.get_by_role('button', name='Провери').click()
            await expect(gate).to_have_count(0)
            await expect(page.locator('#content h1').first).to_be_visible()
            exit_button = page.locator('.admin-exit')
            await expect(exit_button).to_have_text('Админ_1 · Изход')
            await page.screenshot(path=str(SHOTS / 'admin-4-docs.png'))
            await page.reload()
            await expect(page.locator('#content h1').first).to_be_visible()
            assert await gate.count() == 0, 'the sign-in is kept'
            print('  ✓ made admin → the docs open, also after a reload')

            # The same sign-in opens the backoffice; its „Изход“ signs out.
            await page.goto(office + '#Флагове')
            await expect(page.locator('[data-flag="ads"]')).to_be_visible()
            office_exit = page.locator('#exit')
            if not await office_exit.is_visible():
                await page.locator('#menu').click()
            await expect(office_exit).to_have_text('Изход (Админ_1)')
            await page.screenshot(path=str(SHOTS / 'admin-5-backoffice.png'))
            await office_exit.click()
            await expect(heading).to_have_text('Вход за администратори')
            assert not await page.locator('[data-flag="ads"]').is_visible(), 'locked again'
            print('  ✓ the backoffice opens with the same admin; „Изход“ locks it again')

            # Sign-in: a wrong password is refused, the right one opens.
            await gate.locator('[name=username]').fill('админ_1')
            await gate.locator('[name=password]').fill('not-the-password')
            await gate.locator('[type=submit]').click()
            await expect(gate.get_by_role('alert')).to_contain_text('Грешно')
            await gate.locator('[name=password]').fill(PASSWORD)
            await gate.locator('[type=submit]').click()
            await expect(page.locator('[data-flag="ads"]')).to_be_visible()
            print('  ✓ sign-in: wrong password refused, the right one opens (name in any letter case)')

            # ?admin=new opens the new-profile form; a taken name moves to sign-in; a player waits and is let in by itself.
            await page.locator('#exit').evaluate('button => button.click()')
            await expect(heading).to_have_text('Вход за администратори')
            await page.goto(office + '&admin=new')
            await expect(heading).to_have_text('Нов админ профил')
            for field, value in (('username', 'АДМИН_1'), ('password', PASSWORD), ('confirm', PASSWORD)):
                await gate.locator(f'[name={field}]').fill(value)
            await gate.locator('[type=submit]').click()
            await expect(heading).to_have_text('Вход за администратори')
            await expect(gate.get_by_role('alert')).to_contain_text('вече е заето')
            await gate.get_by_role('button', name='Създай админ профил').click()
            for field, value in (('username', 'Играч_02'), ('password', PASSWORD), ('confirm', PASSWORD)):
                await gate.locator(f'[name={field}]').fill(value)
            await gate.locator('[type=submit]').click()
            await expect(heading).to_have_text('Още не си администратор')
            auth.admin('Играч_02')
            await expect(gate).to_have_count(0, timeout=15000)
            await expect(page.locator('#list .item').first).to_be_visible()
            print('  ✓ ?admin=new, a taken name, and the page opening by itself once the account is an admin')

            # The refusals of the fake Auth (400, 422) are logged by the browser as failed loads.
            errors = [e for e in errors if 'status of 4' not in e]
            assert not errors, errors
            print('✓ admin lock of the docs and the backoffice')
        finally:
            await browser.close()


if __name__ == '__main__':
    if not (ROOT / 'index.html').is_file() or not (ROOT / 'lobby/backoffice/index.html').is_file():
        raise SystemExit('Run npm run build --prefix app and LOBBY_AUTH=local node lobby/build.mjs app/dist/lobby first')
    server = Server(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    asyncio.run(check(f'http://127.0.0.1:{server.server_address[1]}/'))
