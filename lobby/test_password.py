"""Local password change, exception scope and persistence. Uses a fresh browser context."""
import secrets
from playwright.sync_api import sync_playwright, expect
from shot import serve
from browser import chrome_path


expect.set_options(timeout=20000)  # a busy machine


def check():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=chrome_path())
        page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, reduced_motion='reduce')
        page.goto(serve())
        bar = page.locator('.account-bar')
        dialog = page.locator('.account-dialog')
        submit = dialog.locator('[type=submit]')
        error = dialog.get_by_role('alert')
        old = secrets.token_hex(10)
        short = secrets.token_hex(6)[:9]

        def fill(value):
            dialog.locator('[name=password]').fill(value)
            dialog.locator('[name=confirm]').fill(value)
            submit.click()

        for name in ['ДругИграч', 'Martin']:
            bar.get_by_text('Регистрация').click()
            dialog.locator('[name=username]').fill(name)
            fill(short)
            expect(error).to_contain_text('12 знака')
            fill(old)
            bar.get_by_role('link', name='Профил ' + name).click()
            expect(page.get_by_role('heading', level=1)).to_have_text(name)
            change = page.locator('.profile-password')
            alert = change.get_by_role('alert')

            def replace(value, repeat=None):
                change.locator('[name=password]').fill(value)
                change.locator('[name=confirm]').fill(repeat or value)
                change.locator('[type=submit]').click()

            change.locator('summary').click()
            if name == 'ДругИграч':
                replace(short)
                expect(alert).to_contain_text('12 знака')
            else:
                replace(short[:-1])
                expect(alert).to_contain_text('9 знака')
                replace(short, old)
                expect(alert).to_contain_text('не съвпадат')
                replace(short)
                expect(page.get_by_text('Паролата е сменена')).to_be_visible()
                expect(change.locator('[name=password]')).to_be_hidden()
            page.get_by_role('button', name='Изход').click()
            expect(bar).to_contain_text('Вход')

        page.reload()
        bar.get_by_text('Вход').click()
        dialog.locator('[name=username]').fill('martin')
        dialog.locator('[name=password]').fill(old)
        submit.click()
        expect(error).to_contain_text('Паролата не съвпада')
        dialog.locator('[name=password]').fill(short)
        submit.click()
        expect(bar.locator('.account-name')).to_have_text('Martin')
        page.reload()
        expect(bar.locator('.account-name')).to_have_text('Martin')
        browser.close()
        print('✓ authenticated change, minimums, rejected old password, sign-in and reload')


if __name__ == '__main__':
    check()
