"""After npm run build, run python checks/demo.py with Playwright Chromium installed."""
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1] / 'dist/DevVaultUI/browser'
ORIGIN = 'http://localhost'


def exercise(browser, width):
    page = browser.new_page(viewport={'width': width, 'height': 600})
    page.set_default_timeout(30000)
    expect.set_options(timeout=30000)
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    active = False

    def respond(route):
        url = urlsplit(route.request.url)
        if url.hostname == 'localhost' and not url.path.startswith('/api/'):
            asset = (ROOT / url.path.lstrip('/')).resolve()
            assert asset.is_relative_to(ROOT)
            return route.fulfill(path=asset if asset.is_file() else ROOT / 'index.html')
        if active or url.path not in ['/api/auth/refresh', '/api/auth/providers']:
            errors.append(url.path)
            return route.abort()
        return route.fulfill(status=401 if url.path.endswith('refresh') else 200,
                             json={'providers': ['github', 'google']},
                             headers={'Access-Control-Allow-Origin': ORIGIN,
                                      'Access-Control-Allow-Credentials': 'true'})

    page.route('**/*', respond)
    page.goto(ORIGIN + '/login')
    expect(page.get_by_text('Continue with GitHub')).to_be_visible()
    assert page.evaluate('document.documentElement.scrollHeight <= innerHeight')
    active = True
    page.locator('.demo-link').click()
    expect(page.locator('.demo-info')).to_be_visible()
    expect(page).to_have_url(ORIGIN + '/demo/workspace')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    expect(page.locator('app-github-import, a[href*="sessions"]')).to_have_count(0)
    page.get_by_role('button', name='+ Project').click()
    page.get_by_placeholder('DevVault API').fill('Demo project')
    page.get_by_role('button', name='Create', exact=True).click()
    expect(page.locator('select option', has_text='Demo project')).to_have_count(1)
    page.get_by_label('Target project').select_option(value='')
    page.locator('#generate').click()
    expect(page.locator('.draft-pre')).to_contain_text('New sign-in flow')
    page.get_by_label('Release title').fill('Local demo test')
    page.get_by_text('Commit to vault').click()
    expect(page.locator('.row').first).to_contain_text('Local demo test')
    page.locator('nav a[href="/demo/history"]').click()
    expect(page.locator('.entry')).to_have_count(4)
    page.get_by_text('Career impact', exact=True).click()
    page.locator('dialog button[type=submit]').click()
    expect(page.locator('dialog')).to_contain_text('4 releases')
    page.reload()
    expect(page.locator('.entry')).to_have_count(3)
    page.goto(ORIGIN + '/demo/sessions')
    expect(page).to_have_url(ORIGIN + '/demo/workspace')
    expect(page.locator('.demo-info')).to_be_visible()
    assert not errors, errors
    active = False
    page.locator('.exit-demo').click()
    expect(page.locator('.demo-link')).to_be_visible()
    page.close()
    print(width, 'passed')


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    for size in (1366, 390):
        exercise(browser, size)
    browser.close()
