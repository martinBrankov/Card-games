"""The profile page (profile.html) after `node lobby/check.mjs`: in this browser's own profiles and, on a pretended
gamuko.com with a pretended server, with the friends. Pictures in lobby/.shots/profile-*.png."""
import json
import mimetypes
import time
from urllib.parse import quote, urlsplit

from playwright.sync_api import sync_playwright, expect
from shot import SHOTS, SITE, serve
from browser import chrome_path

PHONE = {'width': 390, 'height': 844}
WIDE = {'width': 1280, 'height': 800}
SECRET = 'only used for testing'
LIVE = 'https://gamuko.com/lobby/'


def watch(page):
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    return errors


def fits(page):
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'the page is wider than the screen'


def check_local(browser):
    context = browser.new_context(viewport=PHONE, reduced_motion='reduce')
    page = context.new_page()
    errors = watch(page)
    base = serve()
    # a guest signs in first and comes back to the profile
    page.goto(base + 'profile.html#settings')
    dialog = page.locator('.account-dialog')
    expect(dialog).to_be_visible()
    dialog.locator('.account-switch').click()
    dialog.locator('[name=username]').fill('Играч_01')
    for field in ('password', 'confirm'):
        dialog.locator(f'[name={field}]').fill(SECRET)
    dialog.locator('[type=submit]').click()
    page.wait_for_url(base + 'profile.html#settings')
    expect(page.get_by_role('heading', level=1)).to_have_text('Играч_01')
    expect(page.locator('#friends')).to_have_count(0)  # friends need our server

    sound = page.get_by_role('switch', name='Звук в игрите')
    expect(sound).to_be_checked()
    sound.click()
    assert page.evaluate("localStorage.getItem('card-games:muted')") == '1', 'the games read this key'
    page.reload()
    expect(sound).not_to_be_checked()
    sound.click()
    assert page.evaluate("localStorage.getItem('card-games:muted')") == '0'
    expect(page.locator('#settings a')).to_have_attribute('href', 'privacy.html#ads')
    fits(page)

    page.get_by_role('link', name='Към игрите').click()
    page.locator('.account-profile').click()
    other = context.new_page()
    other.goto(base + 'profile.html')
    other.get_by_role('button', name='Изход').click()
    expect(other.locator('.account-login')).to_be_visible()
    expect(page.locator('.account-login')).to_be_visible()  # the other tab leaves the profile too
    assert not errors, errors
    context.close()
    print('  ✓ a guest signs in and comes back, the sound is kept for the games, signing out leaves the profile in every tab')


def check_online(browser):
    for name, size in (('phone', PHONE), ('wide', WIDE)):
        context = browser.new_context(viewport=size, reduced_motion='reduce')
        session = {'access': 'a', 'refresh': 'r', 'expires': time.time() + 9999, 'name': 'Играч_01', 'sid': 's'}
        context.add_cookies([{'name': 'gamuko_session', 'value': quote(json.dumps(session)), 'domain': '.gamuko.com', 'path': '/', 'secure': True}])
        state = {'friends': [{'id': 'p1', 'name': 'Ани', 'seen': 100000}, {'id': 'p2', 'name': 'Гошо_77', 'seen': 1}],
                 'requests': [{'id': 'p3', 'name': 'Мими', 'seen': 1}], 'invites': [], 'inGame': False, 'now': 100001}
        asked = []
        down = [True]

        def answer(route):
            url = urlsplit(route.request.url)
            if url.hostname == 'gamuko.com' and url.path.startswith('/lobby/'):
                file = SITE / (url.path[len('/lobby/'):] or 'index.html')
                body = file.read_bytes()
                if file.suffix == '.html':
                    body = body.replace(b'data-auth="local"', b'data-auth="supabase"')
                return route.fulfill(body=body, content_type=mimetypes.guess_type(file.name)[0] or 'text/plain')
            headers = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*'}
            if url.path.endswith('/social') and route.request.method == 'POST':
                body = route.request.post_data_json
                asked.append(body)
                if down[0]:
                    return route.fulfill(status=503, headers=headers, body='{}')
                return route.fulfill(headers=headers, json=state if body['action'] == 'sync' else {})
            return route.fulfill(status=204, headers=headers)

        context.route('**/*', answer)
        page = context.new_page()
        errors = watch(page)
        page.goto(LIVE + 'profile.html')
        invites = page.get_by_role('switch', name='Покани по време на игра')
        expect(invites).to_be_disabled()  # unknown until the server answers
        down[0] = False
        page.locator('#settings').get_by_role('button', name='Опитай пак').click()
        expect(invites).to_be_enabled()
        page.reload()
        expect(invites).to_be_enabled()
        invites.click()
        expect(invites).to_be_enabled()
        assert {'action': 'settings', 'inGame': True} in asked, asked
        expect(page.locator('#friends')).to_contain_text('Приятели · 2')
        page.locator('#friends').get_by_role('button', name='Приеми').click()
        expect(page.locator('#friends')).to_contain_text('Ани')
        assert {'action': 'accept', 'player': 'p3'} in asked, asked
        fits(page)
        SHOTS.mkdir(exist_ok=True)
        page.screenshot(path=str(SHOTS / f'profile-{name}.png'), full_page=True)
        assert not errors, errors
        context.close()
    print('  ✓ on gamuko.com: friends and the invitations setting on the page, a server that does not answer is retried')


expect.set_options(timeout=20000)  # a busy machine


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=chrome_path())
        check_local(browser)
        check_online(browser)
        browser.close()
    print('✓ profile page')
