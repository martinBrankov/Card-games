"""Gamuko Coins on the built site, on a pretended gamuko.com with a pretended coins' service: the shop on the profile page,
the balance in the lobby, the player's skin, no ads, and what „Подсказка“ costs after the free ones.

Run after building app/dist and its lobby (npm run build --prefix app && node lobby/build.mjs app/dist/lobby):
    python3 lobby/test_coins.py
Pictures in lobby/.shots/coins-*.png. The rules of the service itself: server/coins/test.
"""
import json
import mimetypes
from pathlib import Path
import time
from urllib.parse import quote, urlsplit

from playwright.sync_api import sync_playwright, expect
from shot import SHOTS
from browser import chrome_path

SITE = Path(__file__).resolve().parents[1] / 'app' / 'dist'
ROOT = 'https://gamuko.com/'
PHONE = {'width': 390, 'height': 844}
OFFERS = {'ads-1': {'price': 50, 'days': 1}, 'ads-7': {'price': 250, 'days': 7}, 'ads-30': {'price': 800, 'days': 30},
          'skin-glass': {'price': 150, 'skin': 'glass'}, 'skin-classic': {'price': 150, 'skin': 'classic'},
          'hint': {'price': 5, 'help': True}, 'undo': {'price': 1, 'help': True}}


class Service:
    def __init__(self, balance, on=True):
        self.on, self.asked, self.down = on, [], False
        self.state = {'balance': balance, 'adsUntil': 0, 'owned': [], 'skin': None, 'ad': {'coins': 10, 'left': 10}, 'offers': OFFERS}

    def answer(self, body):
        """(status, reply)"""
        self.asked.append(body)
        if self.down:
            return 503, {}
        action = body['action']
        if action == 'adStart':
            return 200, {'id': 'x' * 24}
        if action == 'adDone':
            self.state['balance'] += 10
            self.state['ad']['left'] -= 1
        if action == 'wear':
            self.state['skin'] = body['skin']
        if action == 'buy':
            offer = OFFERS[body['item']]
            if self.state['balance'] < offer['price']:
                return 402, {}
            self.state['balance'] -= offer['price']
            if 'days' in offer:
                self.state['adsUntil'] = time.time() * 1000 + offer['days'] * 86_400_000
            if 'skin' in offer:
                self.state['owned'].append(offer['skin'])
                self.state['skin'] = offer['skin']
        return 200, {**self.state, 'now': time.time() * 1000}


def visit(browser, service, signed=True, size=PHONE):
    context = browser.new_context(viewport=size, device_scale_factor=2, reduced_motion='reduce', has_touch=True)
    if signed:
        session = {'access': 'a', 'refresh': 'r', 'expires': time.time() + 9999, 'name': 'Играч_01', 'sid': 's'}
        context.add_cookies([{'name': 'gamuko_session', 'value': quote(json.dumps(session)), 'domain': '.gamuko.com', 'path': '/', 'secure': True}])

    def answer(route):
        url = urlsplit(route.request.url)
        headers = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*'}
        if url.hostname == 'gamuko.com':
            file = SITE / (url.path.lstrip('/') + ('index.html' if url.path.endswith('/') else ''))
            if not file.is_file():
                return route.fulfill(status=404)
            return route.fulfill(body=file.read_bytes(), content_type=mimetypes.guess_type(file.name)[0] or 'application/octet-stream')
        if url.path == '/site/flags.json':
            flags = json.loads((SITE / 'flags.json').read_text())
            flags['flags']['coins'] = {'all': service.on, 'groups': {}, 'categories': {}, 'games': {}}
            return route.fulfill(headers=headers, json=flags)
        if url.path.endswith('/v1/coins') and route.request.method == 'POST':
            status, reply = service.answer(route.request.post_data_json)
            return route.fulfill(status=status, headers=headers, json=reply)
        if url.path.endswith('/v1/social') and route.request.method == 'POST':
            return route.fulfill(headers=headers, json={'friends': [], 'requests': [], 'invites': [], 'inGame': False, 'now': 1})
        return route.fulfill(status=204, headers=headers)

    context.route('**/*', answer)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    return context, page, errors


def play(page, game, query=''):
    page.goto(ROOT + f'play.html?game={game}{query}', wait_until='commit')
    page.wait_for_function("!document.body.classList.contains('game-loading') && !!window.game", timeout=60000)


def watch_ad(page, button):
    button.click()
    ad = page.locator('dialog.reward-ad')
    expect(ad).to_be_visible()
    take = ad.locator('button.gold')
    expect(take).to_be_disabled()
    page.screenshot(path=str(SHOTS / 'coins-ad.png'))
    expect(take).to_be_enabled(timeout=30000)
    take.click()
    expect(ad).to_have_count(0)


def check_shop(browser):
    for name, size in (('phone', PHONE), ('wide', {'width': 1280, 'height': 900})):
        service = Service(195)
        context, page, errors = visit(browser, service, size=size)
        page.goto(ROOT + 'lobby/')
        badge = page.locator('.account-coins')
        expect(badge).to_have_text('195')
        page.screenshot(path=str(SHOTS / f'coins-lobby-{name}.png'))
        badge.click()
        shop = page.locator('#coins')
        expect(shop.locator('.coin-balance')).to_contain_text('195 монети')
        watch = shop.get_by_role('button', name='+10')
        # a player who gives up gets nothing
        watch.click()
        page.locator('dialog.reward-ad').get_by_role('button', name='Откажи').click()
        expect(shop.get_by_role('status')).to_contain_text('докрай')
        assert 'adDone' not in [a['action'] for a in service.asked]
        expect(watch).to_be_enabled()
        watch_ad(page, watch)
        expect(shop.locator('.coin-balance')).to_contain_text('205 монети')
        # the first press asks, the second pays
        glass = shop.locator('.profile-row', has_text='Стъкло').get_by_role('button')
        glass.click()
        assert not [a for a in service.asked if a['action'] == 'buy']
        glass.click()
        expect(shop.locator('.profile-row', has_text='Стъкло')).to_contain_text('Избрана')
        day = shop.locator('.profile-row', has_text='1 ден').get_by_role('button')
        day.click()
        day.click()
        expect(shop).to_contain_text('Нямаш реклами до')
        expect(shop.locator('.coin-balance')).to_contain_text('5 монети')
        week = shop.locator('.profile-row', has_text='7 дни').get_by_role('button')
        week.click()
        expect(shop.get_by_role('status')).to_have_text('Нямаш достатъчно монети.')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.screenshot(path=str(SHOTS / f'coins-shop-{name}.png'), full_page=True)
        if name == 'phone':
            # the game has the skin, and no ads although the page asks for ours
            play(page, 'belot', '&ads=house')
            expect(page.locator('dialog.house-break')).to_have_count(0)
            page.wait_for_timeout(1500)
            page.screenshot(path=str(SHOTS / 'coins-belot.png'))
        assert not errors, errors
        context.close()
    print('  ✓ the shop: the balance in the lobby, an ad for coins, days without ads, a skin that the game has')


PRESS = """(id) => { const bar = window.game.p.tools; bar.output.emit('action', id); }"""
HINTS = """window.hints = 0; window.game.p.tools.output.on('action').subscribe(() => window.hints++)"""


def check_hints(browser):
    service = Service(7)
    context, page, errors = visit(browser, service)
    play(page, 'klondike', '&ads=off')
    page.evaluate(HINTS)
    for _ in range(5):
        page.evaluate(PRESS, 'HINT')
    assert page.evaluate('window.hints') == 5, 'free ones'
    page.evaluate(PRESS, 'HINT')
    window = page.locator('dialog.game-setup')
    expect(window).to_contain_text('Имаш 7 монети')
    expect(window.get_by_role('button', name='Гледай реклама · +10 монети')).to_be_enabled(timeout=15000)
    page.screenshot(path=str(SHOTS / 'coins-hint.png'))
    assert page.evaluate('window.hints') == 5
    window.get_by_role('button', name='Вземи за 5 монети').click()
    expect(window).to_have_count(0)
    page.wait_for_function('window.hints === 6')
    # the next one is paid at once; there are only 2 coins: the window offers an ad
    page.evaluate(PRESS, 'HINT')
    expect(window).to_contain_text('Имаш 2 монети')
    watch_ad(page, window.get_by_role('button', name='Гледай реклама · +10 монети'))
    window.get_by_role('button', name='Вземи за 5 монети').click()
    page.wait_for_function('window.hints === 7')
    page.evaluate(PRESS, 'HINT')
    page.wait_for_function('window.hints === 8')
    assert service.state['balance'] == 2, service.state
    service.down = True
    page.evaluate(PRESS, 'HINT')
    page.wait_for_function('window.hints === 9')  # the service is away: nobody waits for it
    assert not errors, errors
    context.close()

    for signed, on, text in ((False, True, 'С профил печелиш монети'), (True, False, None)):
        context, page, errors = visit(browser, Service(0, on=on), signed=signed)
        play(page, 'klondike', '&ads=off')
        page.evaluate(HINTS)
        for _ in range(6):
            page.evaluate(PRESS, 'HINT')
        if text:
            expect(page.locator('dialog.game-setup')).to_contain_text(text)
            page.screenshot(path=str(SHOTS / 'coins-guest.png'))
        assert page.evaluate('window.hints') == (5 if text else 6)
        assert not errors, errors
        context.close()
    print('  ✓ hints: five a day free, then coins or an ad; a guest may sign in; free without the flag or the service')


expect.set_options(timeout=20000)
if __name__ == '__main__':
    SHOTS.mkdir(exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=chrome_path(), args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
        check_shop(browser)
        check_hints(browser)
        browser.close()
    print('✓ Gamuko Coins')
