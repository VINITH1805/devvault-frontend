"""Run against the production build with mocked API responses and a browser clock."""
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1] / 'dist/DevVaultUI/browser'
ORIGIN = 'http://localhost'
CORS = {'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Credentials': 'true'}


def exercise(browser, width):
    page = browser.new_page(viewport={'width': width, 'height': 600})
    page.clock.install()
    calls = []
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    responses = [503, 503, 503, 503, 200, 429, 200, 0, 200, 403, 200]

    def serve(route):
        url = urlsplit(route.request.url)
        if url.hostname == 'localhost':
            asset = (ROOT / url.path.lstrip('/')).resolve()
            assert asset.is_relative_to(ROOT)
            return route.fulfill(path=asset if asset.is_file() else ROOT / 'index.html')
        calls.append(url.path)
        if url.path == '/api/auth/refresh':
            if len(calls) == 1:
                # The splash can render before Angular sends its initial request.
                # Advance time only while the first refresh is actually in flight.
                assert route.request.method == 'POST'
                demo = page.locator('#dv-start a[href="/demo"]')
                expect(demo).to_be_visible()
                page.clock.fast_forward(55000)
                expect(page.locator('.dv-opening')).to_contain_text('minute')
                expect(demo).to_be_visible()
                assert calls == ['/api/auth/refresh'], (calls, errors)
            return route.fulfill(status=401, json={}, headers=CORS)
        assert url.path == '/api/auth/providers', url.path
        status = responses.pop(0)
        if status == 0:
            return route.abort('failed')
        headers = dict(CORS)
        if status == 429:
            headers.update({'Retry-After': '12', 'Access-Control-Expose-Headers': 'Retry-After'})
        return route.fulfill(status=status, json={'providers': ['github']}, headers=headers)

    page.route('**/*', serve)
    page.goto(ORIGIN + '/login', wait_until='domcontentloaded')
    for attempt, delay in enumerate([5000, 15000, 45000], 1):
        expect(page.locator('app-login [role=status]')).to_contain_text(f'retry {attempt} of 3')
        expect(page.locator('.demo-link')).to_be_visible()
        page.clock.fast_forward(delay + 100)
    retry = page.get_by_role('button', name='Try again')
    expect(retry).to_be_visible()
    assert page.evaluate('document.documentElement.scrollHeight <= innerHeight')
    page.clock.fast_forward(100000)
    assert calls == ['/api/auth/refresh'] + ['/api/auth/providers'] * 4
    retry.click()
    github = page.get_by_role('button', name='Continue with GitHub')
    expect(github).to_be_visible()
    expect(page.get_by_text('Continue with Google')).to_have_count(0)
    page.reload()
    expect(page.locator('.provider-btn')).to_be_disabled()
    page.clock.fast_forward(13000)
    expect(retry).to_be_enabled()
    retry.click()
    expect(github).to_be_visible()
    page.reload()
    expect(page.locator('app-login [role=status]')).to_contain_text('retry 1 of 3')
    page.clock.fast_forward(5100)
    expect(github).to_be_visible()
    page.reload()
    expect(retry).to_be_visible()
    assert responses == [200]
    page.locator('.demo-link').click()
    expect(page.locator('.demo-info')).to_be_visible()
    assert responses == [200] and not errors, (responses, errors)
    page.close()
    print(width, 'slow startup, bounded retries, recovery, cooldown and demo passed')


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    for size in (1366, 390):
        exercise(browser, size)
    browser.close()
