"""Exercise the built Angular application with simulated server responses."""
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1] / 'dist/DevVaultUI/browser'
ORIGIN = 'http://localhost'


def exercise(browser, width):
    page = browser.new_page(viewport={'width': width, 'height': 740})
    page.set_default_timeout(60000)
    errors, deletes = [], []
    revoked = False
    page.on('pageerror', lambda error: errors.append(str(error)))
    release = dict(id='a', title='Session rotation and secure sign-in', semanticVersion='Minor',
                   createdAt='2026-12-20', tags=['auth'], markdownNotes='## Authentication updates',
                   rawInput='+ createSession()', socialPost='Update')
    fixtures = {
        '/api/auth/refresh': {'accessToken': 'mock', 'user': {'id': 'u', 'username': 'developer'}},
        '/api/auth/session-status': None,
        '/api/auth/providers': {'providers': ['github']},
        '/api/projects': [],
        '/api/vault/history': [release],
    }

    def respond(route):
        url = urlsplit(route.request.url)
        if url.hostname == 'localhost':
            asset = (ROOT / url.path.lstrip('/')).resolve()
            assert asset.is_relative_to(ROOT)
            return route.fulfill(path=str(asset if asset.is_file() else ROOT / 'index.html'))
        headers = {'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Credentials': 'true'}
        if route.request.method == 'DELETE':
            deletes.append(url.path)
            return route.fulfill(status=204, headers=headers)
        if revoked and url.path in ('/api/auth/refresh', '/api/auth/session-status', '/api/projects'):
            return route.fulfill(status=401, headers=headers)
        assert url.path in fixtures, url.path
        route.fulfill(json=fixtures[url.path], headers=headers)

    page.route('**/*', respond)
    page.goto(ORIGIN + '/history')
    trigger = page.locator('#release-detail .danger')
    trigger.click()
    page.locator('dialog[open]').wait_for()
    assert 'Session rotation' in page.locator('dialog').inner_text()
    assert page.evaluate("document.querySelector('dialog').scrollWidth <= document.querySelector('dialog').clientWidth")
    if os.getenv('PREVIEW'):
        page.screenshot(path=f'../Confirm-{width}.png')
    page.keyboard.press('Escape')
    trigger.click()
    page.get_by_text('Cancel', exact=True).click()
    assert not deletes
    trigger.click()
    page.locator('dialog .danger').click()
    page.get_by_text('Your vault is empty').wait_for()
    assert deletes == ['/api/vault/a']
    revoked = True
    if width == 390:
        page.locator('nav a[href="/workspace"]').click()
    else:
        page.evaluate("window.dispatchEvent(new Event('focus'))")
    page.wait_for_url(ORIGIN + '/login')
    assert not errors, errors
    page.close()
    print('Passed', width, flush=True)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        for width in (1366, 390):
            exercise(browser, width)
        browser.close()
