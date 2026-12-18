"""Run after building app/dist and its lobby in local profile mode. Uses an isolated browser."""
import asyncio
import functools
import http.server
from pathlib import Path
import threading
from urllib.parse import urljoin

from playwright.async_api import async_playwright, expect
from shot import Quiet, open_phone


async def check(base):
    lobby = base + 'lobby/'
    async with async_playwright() as pw:
        browser, page, errors = await open_phone(pw, scale=1)
        try:
            page.set_default_timeout(15000)
            await page.emulate_media(reduced_motion='reduce')
            await page.goto(lobby)
            dialog = page.locator('.account-dialog')
            submit = dialog.locator('[type=submit]')
            await page.locator('[data-page="all"] .spot-slide.is-active').click()
            await expect(dialog).to_be_visible()
            await expect(dialog.locator('.account-info')).to_contain_text('за да играеш')
            await dialog.get_by_role('button', name='Затвори').click()
            await expect(dialog).to_be_hidden()
            await expect(page).to_have_url(lobby)
            for path in ('sprint.html', 'carrot.html', 'wolf.html', 'showcase.html', 'play.html?game=belot&v=test'):
                await page.goto(base + path, wait_until='commit')
                await page.wait_for_url(lobby + '**')
                await expect(dialog).to_be_visible()
                await expect(submit).to_have_text('Влез')

            await dialog.locator('.account-switch').click()
            await dialog.locator('[name=username]').fill('Играч_01')
            secret = 'only used for testing'
            for field in ('password', 'confirm'):
                await dialog.locator('[name=' + field + ']').fill(secret)
            await submit.click()
            await page.wait_for_url(base + 'play.html?game=belot&v=test')
            await page.wait_for_function('!!window.game')
            other = await page.context.new_page()
            await other.goto(lobby)
            await other.locator('.account-name').click()
            await other.locator('.account-dialog [type=submit]').click()
            await page.wait_for_url(lobby + '**')
            await expect(dialog).to_be_visible()
            await dialog.get_by_role('button', name='Затвори').click()
            tile = page.locator('[data-page="all"] .tile[data-game="belot"]')
            target = urljoin(lobby, await tile.get_attribute('href'))
            await tile.click()
            await expect(dialog).to_be_visible()
            await dialog.locator('.account-choice').click()
            await dialog.locator('[name=password]').fill(secret)
            await submit.click()
            await page.wait_for_url(target)
            await page.wait_for_function('!!window.game')
            assert not errors, errors
            print('✓ guest blocked on banners and direct URLs, registration, return to game, cross-tab logout and login')
        finally:
            await browser.close()


if __name__ == '__main__':
    root = Path(__file__).resolve().parents[1] / 'app/dist'
    if not (root / 'lobby/version.json').is_file():
        raise SystemExit('Run npm run build --prefix app and LOBBY_AUTH=local node lobby/build.mjs app/dist/lobby first')
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(root)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    asyncio.run(check(f'http://127.0.0.1:{server.server_address[1]}/'))
