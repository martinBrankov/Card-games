"""After node lobby/check.mjs, restart Chromium with an isolated disk profile."""
from datetime import datetime, timedelta, timezone
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright, expect
from shot import serve
from browser import chrome_path

NAME = 'Играч_01'
SECRET = 'only used for testing'


def check(base):
    with TemporaryDirectory() as profile, sync_playwright() as pw:
        def restart(days):
            context = pw.chromium.launch_persistent_context(
                profile, executable_path=chrome_path(), is_mobile=True, has_touch=True,
                viewport={'width': 390, 'height': 844}, reduced_motion='reduce')
            page = context.pages[0]
            page.clock.set_fixed_time(datetime.now(timezone.utc) + timedelta(days=days))
            page.goto(base)
            return page

        def sign_in(page, register=False):
            page.locator('.account-bar').get_by_text('Регистрация' if register else 'Вход').click()
            page.locator('[name=username]').fill(NAME)
            page.locator('[name=password]').fill(SECRET)
            if register:
                page.locator('[name=confirm]').fill(SECRET)
            page.locator('.account-dialog [type=submit]').click()
            expect(page.locator('.account-name')).to_have_text(NAME)

        page = restart(0)
        sign_in(page, register=True)
        page.context.close()

        page = restart(30)
        expect(page.locator('.account-name')).to_have_text(NAME)
        page.locator('.account-name').click()
        page.locator('.account-dialog [type=submit]').click()
        expect(page.locator('.account-login')).to_be_visible()
        page.context.close()

        page = restart(31)
        expect(page.locator('.account-login')).to_be_visible()
        sign_in(page)
        page.context.close()

        page = restart(800)
        expect(page.locator('.account-name')).to_have_text(NAME)
        page.context.close()
        print('✓ remembered registration and login across browser restarts, explicit logout persisted')


if __name__ == '__main__':
    check(serve())
