"""Run after node lobby/check.mjs. Use an isolated Chromium profile and the local lobby build."""
import asyncio
from playwright.async_api import async_playwright, expect
from shot import serve, open_phone


async def check(base, *, server=False):
    async with async_playwright() as pw:
        browser, page, errors = await open_phone(pw, scale=1)
        try:
            await page.goto(base + '#cards')
            bar = page.locator('.account-bar')
            dialog = page.locator('.account-dialog')
            submit = dialog.locator('[type=submit]')
            alert = dialog.get_by_role('alert')
            username = dialog.locator('[name=username]')
            password = dialog.locator('[name=password]')
            confirm = dialog.locator('[name=confirm]')
            secret = 'only used for testing'
            await bar.get_by_text('Вход').click()
            await dialog.get_by_text('Нямаш профил? Регистрирай се').click()
            await username.fill('Играч_01')
            await password.fill(secret)
            await confirm.fill('mismatch')
            await submit.click()
            await expect(alert).to_have_text('Паролите не съвпадат.')
            await confirm.fill(secret)
            await submit.click()
            await expect(bar.locator('.account-name')).to_have_text('Играч_01')
            await page.reload()
            await bar.get_by_text('Играч_01').click()
            await page.wait_for_url(base + 'profile.html')
            await page.get_by_role('button', name='Изход').click()
            await page.wait_for_url(base)
            await expect(bar).to_contain_text('Вход')
            await page.goto(base + '#cards')
            await page.reload()
            await bar.get_by_text('Регистрация').click()
            await username.fill('играч_01')
            await password.fill(secret)
            await confirm.fill(secret)
            await submit.click()
            if server:
                await expect(alert).to_contain_text('Името е заето')
                await dialog.get_by_text('Имаш профил? Влез').click()
                await expect(dialog.locator('.account-choice')).to_have_count(0)
            else:
                await expect(submit).to_have_text('Влез')
                await expect(dialog.locator('.account-info')).to_contain_text('вече съществува')
                await expect(username).to_have_value('играч_01')
                await expect(password).to_have_value(secret)
                await expect(bar).to_contain_text('Вход')
            await password.fill('wrong test password')
            await submit.click()
            if server:
                await expect(alert).to_contain_text('Грешно потребителско име или парола.')
                await password.fill(secret)
            else:
                await expect(alert).to_contain_text('Паролата не съвпада')
                await dialog.get_by_role('button', name='Затвори').click()
                await bar.get_by_text('Вход').click()
                await username.fill('NoSuchName')
                await password.fill(secret)
                await submit.click()
                await expect(alert).to_contain_text('няма профил с това име')
                await dialog.get_by_role('button', name='Играч_01').click()
                await expect(username).to_have_value('Играч_01')
                await expect(password).to_have_value('')
                await expect(password).to_be_focused()
                await dialog.get_by_text('Покажи').click()
                await expect(password).to_have_attribute('autocapitalize', 'none')
                await expect(password).to_have_attribute('autocorrect', 'off')
                await password.fill(' ' + secret + ' ')
            await password.press('Enter')
            await expect(bar.locator('.account-name')).to_have_text('Играч_01')
            assert await page.evaluate('lobby.page.tab') == 'cards'
            if server:
                # The two intentional HTTP errors above also appear in Chromium's console.
                for code in ('409 (Conflict)', '401 (Unauthorized)'):
                    errors.remove('console.error: Failed to load resource: the server responded with a status of ' + code)
            assert not errors, errors
            print('✓ lobby profile: registration, reload, logout, duplicate, wrong password, login and retained tab')
        finally:
            await browser.close()


if __name__ == '__main__':
    asyncio.run(check(serve()))
