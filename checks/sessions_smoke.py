"""Local browser check with simulated session data and no external traffic."""
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1] / 'dist/DevVaultUI/browser'
ORIGIN = 'http://localhost'


def exercise(browser, width):
    page = browser.new_page(viewport={'width': width, 'height': 800}, timezone_id='Asia/Kolkata')
    page.set_default_timeout(60000)
    calls, errors = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    current = dict(id='a', provider='github', isCurrent=True,
                   createdAt='2026-12-20T16:28:23Z', expiresAt='2027-01-03T16:28:23Z',
                   userAgent='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36')
    other = dict(id='b', provider='google', isCurrent=False,
                 createdAt='2026-12-19T06:00:00Z', expiresAt='2027-01-02T06:00:00Z',
                 userAgent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1')
    fixtures = {
        'session-status': {},
        'refresh': {'accessToken': 'mock', 'user': {'id': 'u', 'username': 'developer'}},
        'sessions': [current], 'providers': {'providers': ['github']},
        'logout': {}, 'logout-all': {},
    }

    def respond(route):
        url = urlsplit(route.request.url)
        if url.hostname == 'localhost':
            asset = (ROOT / url.path.lstrip('/')).resolve()
            assert asset.is_relative_to(ROOT)
            return route.fulfill(path=str(asset if asset.is_file() else ROOT / 'index.html'))
        key = url.path.removeprefix('/api/auth/')
        assert key in fixtures, key
        calls.append(key)
        route.fulfill(json=fixtures[key], headers={
            'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Credentials': 'true'})

    def check():
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert not errors, errors

    page.route('**/*', respond)
    page.goto(ORIGIN + '/sessions')
    page.locator('.current').wait_for()
    page.evaluate('document.fonts.ready.then(() => true)')
    check()
    if os.getenv('SESSION_PREVIEW'):
        page.screenshot(path=f'../Sessions-{width}.png', full_page=True)
    fixtures['sessions'] = [other, current]
    page.get_by_text('Refresh', exact=True).click()
    page.get_by_text('Safari on iPhone').wait_for()
    assert 'Chrome on Windows' in page.locator('article').first.inner_text()
    if os.getenv('SESSION_PREVIEW'):
        page.screenshot(path=f'../Devices-{width}.png', full_page=True)
    page.locator('summary').first.click()
    check()
    page.locator('section .danger').click()
    page.get_by_text('Cancel', exact=True).click()
    assert 'logout-all' not in calls
    page.locator('section .danger').click()
    page.keyboard.press('Escape')
    page.locator('dialog').wait_for(state='hidden')
    assert 'logout-all' not in calls
    if width == 390:
        page.locator('.local').click()
        expected = 'logout'
    else:
        page.locator('section .danger').click()
        page.locator('dialog .danger').click()
        expected = 'logout-all'
    page.wait_for_url(ORIGIN + '/login')
    assert [key for key in calls if key.startswith('logout')] == [expected]
    assert not errors, errors
    page.close()
    print('Passed', width, flush=True)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        for width in (1366, 390, 320, 720):
            exercise(browser, width)
        browser.close()
