"""Exercise the production build with an in-memory vault. No external requests."""
import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1] / 'dist/DevVaultUI/browser'
ORIGIN = 'http://localhost'


def exercise(browser, width):
    page = browser.new_page(viewport={'width': width, 'height': 860})
    page.set_default_timeout(30000)
    errors, releases = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    fixtures = {
        '/api/auth/session-status': {},
        '/api/auth/refresh': {'accessToken': 'mock', 'user': {'id': 'u', 'username': 'developer'}},
        '/api/projects': [{'id': 'p', 'name': 'Project'}],
        '/api/vault/history': releases,
        '/api/generate': {'markdownNotes': '## Updates\n- Test notes', 'semanticVersion': 'Minor', 'socialPost': 'Post'},
        '/api/auth/sessions': [],
        '/api/auth/providers': {'providers': ['github']},
        '/api/auth/logout': {},
    }

    def respond(route):
        url = urlsplit(route.request.url)
        if url.hostname == 'api.github.com' and url.path == '/repos/org/repo/pulls/1':
            assert 'authorization' not in route.request.headers
            return route.fulfill(body='diff --git a/file b/file\n+example',
                                 headers={'Access-Control-Allow-Origin': '*'})
        if url.hostname == 'localhost':
            asset = (ROOT / url.path.lstrip('/')).resolve()
            assert asset.is_relative_to(ROOT)
            return route.fulfill(path=str(asset if asset.is_file() else ROOT / 'index.html'))
        if url.path == '/api/vault' and route.request.method == 'POST':
            result = dict(route.request.post_data_json, id='1', createdAt='2026-11-01')
            releases.append(result)
        elif url.path in fixtures:
            result = fixtures[url.path]
        else:
            errors.append('Unexpected request ' + url.path)
            return route.abort()
        route.fulfill(json=result, headers={
            'Access-Control-Allow-Origin': ORIGIN,
            'Access-Control-Allow-Credentials': 'true',
        })

    def check(selector):
        page.locator(selector).first.wait_for()
        page.evaluate('document.fonts.ready.then(() => true)')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (width, selector)
        assert not errors, errors

    page.route('**/*', respond)
    page.goto(ORIGIN + '/dashboard')
    check('textarea')
    assert page.url == ORIGIN + '/workspace'
    page.get_by_text('Try a sample diff', exact=False).click()
    check('.plus')
    page.get_by_text('Clear', exact=True).click()
    check('.state')
    account = page.get_by_label('Account menu')
    account.click()
    check('.profile')
    assert 'developer' in page.locator('.profile').inner_text()
    page.keyboard.press('Escape')
    assert not page.locator('.profile').is_visible()
    account.click()
    page.locator('textarea').click()
    assert not page.locator('.profile').is_visible()
    page.get_by_text('+ Project', exact=True).click()
    check('dialog[open]')
    page.keyboard.press('Escape')
    page.get_by_text('Import GitHub').click()
    check('dialog[open]')
    page.locator('input[type=url]').fill('https://github.com/org/repo/pull/1')
    page.get_by_text('Import diff', exact=True).click()
    page.locator('dialog[open]').wait_for(state='hidden')
    assert '+example' in page.locator('textarea').input_value()
    assert not page.locator('.draft-pre').count()
    page.get_by_text('Load sample').click()
    page.locator('#generate').click()
    check('.draft-pre')
    expect(page.locator('.draft-pre h3')).to_have_text(
    'Updates',
    timeout=10000
)
    page.get_by_text('View source', exact=True).click()
    expect(page.locator('.draft-pre .code')).to_have_text(
    '## Updates\n- Test notes',
    timeout=10000
)
    page.get_by_text('Preview', exact=True).click()
    page.locator('.tabs button').nth(1).click()
    expect(
    page.get_by_text('Copy text', exact=True)
).to_be_disabled(timeout=10000)
    page.locator('.tabs button').nth(2).click()
    expect(page.locator('.draft-pre')).to_have_text(
    'Post',
    timeout=10000
)
    page.locator('.tabs button').first.click()
    with page.expect_download() as download:
        page.get_by_text('Download .md').click()
    assert download.value.suggested_filename == 'release.md'
    page.get_by_placeholder('auth, security, api').fill('auth, api')
    page.get_by_text('Commit to vault').click()
    check('.row')
    assert len(releases) == 1 and releases[0]['markdownNotes'] == '## Updates\n- Test notes'
    page.locator('nav a[href="/history"]').click()
    check('.entry')
    assert releases[0]['tags'] == ['auth', 'api']
    page.get_by_text('Career impact', exact=True).click()
    check('dialog[open]')
    page.locator('.close-btn').click()
    page.locator('a[href="/sessions"]').click()
    check('.sessions-page')
    account.click()
    page.get_by_text('Logout', exact=True).click()
    check('.provider-btn')
    page.close()
    print(f'Passed at {width}px')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        for width in (360, 1280):
            exercise(browser, width)
        browser.close()
