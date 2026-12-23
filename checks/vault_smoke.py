"""Exercise the production build with an in-memory vault. No external requests."""
import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1] / 'dist/DevVaultUI/browser'
ORIGIN = 'http://localhost'


def exercise(browser, width):
    page = browser.new_page(viewport={'width': width, 'height': 860})
    page.set_default_timeout(60000)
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

    fixtures['/api/projects'] = [{'id':'p','name':'DevVault API'},{'id':'u','name':'DevVault UI'}]
    for i,(title,version,p,tags) in enumerate([
        ('Session rotation and secure sign-in','Minor','p',['auth','security','sessions']),
        ('Redesigned release workspace','Major','u',['editor','ui']),
        ('GitHub import timeout fix','Patch','p',['github','resilience']),
        ('Markdown changelog exports','Minor','u',['markdown','exports']),
        ('Project activity filters','Minor','u',['search'])]):
        releases.append(dict(id=str(i), title=title, semanticVersion=version,projectId=p,tags=tags,createdAt=f'2026-12-{19-i:02}T12:00:00Z',
            markdownNotes='## Authentication updates\n- Rotate refresh tokens when a session is renewed.\n- Exchange a one-time code after GitHub or Google sign-in.\n\n## Session controls\nUsers can review their signed-in devices and revoke individual sessions.' if not i else '## Changes\n'+title,
            executiveSummary='Updated the sign-in flow.',socialPost='New session controls.',rawInput='+ createSession()'))
    fixtures['/api/career/impact']={'source':{'releaseCount':5,'from':'2026-12-15','to':'2026-12-19'},
        'draft':{'appraisalSummary':'I delivered a more reliable release workflow.','resumeBullets':['Added session rotation.', 'Built release exports.'],
        'starStories':[dict(situation='Developers had to write multiple versions of the same release notes by hand.',task='Make one set of code changes useful to both engineers and project leads.',action='I built a workspace that converts a diff into technical notes, an executive summary and a social post.',result='Teams can review all three drafts together and retrieve them later by project or tag.')]}}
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
        if url.path.startswith('/api/vault/') and route.request.method == 'PATCH':
            return route.fulfill(json={**releases[int(url.path.split('/')[-1])],**route.request.post_data_json},headers={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Credentials':'true'})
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

    page.goto(ORIGIN + '/history')
    check('.entry')
    check('.draft-pre')
    if os.getenv('VAULT_PREVIEW'):
        page.screenshot(path=f'../Vault-{width}.png',full_page=True)
    entries = page.locator('.entry')
    search = page.get_by_label('Search releases or tags')
    release_type = page.get_by_label('Release type')
    reset = page.get_by_text('Reset filters', exact=True).first

    def expect_one_release(title):
        expect(entries).to_have_count(1, timeout=10000)
        expect(entries.locator('strong')).to_have_text(title, timeout=10000)
        expect(page.locator('h2')).to_contain_text(title, timeout=10000)

    def expect_reset():
        expect(search).to_have_value('')
        expect(release_type).to_have_value('')
        expect(entries).to_have_count(len(releases), timeout=10000)

    expect_reset()
    search.fill('devices')
    expect_one_release('Session rotation and secure sign-in')
    search.fill('')
    expect_reset()
    release_type.select_option('Patch')
    expect_one_release('GitHub import timeout fix')
    check('h2')
    reset.click()
    expect_reset()
    page.get_by_label('Filter by #auth', exact=True).click()
    expect(search).to_have_value('#auth')
    expect_one_release('Session rotation and secure sign-in')
    reset.click()
    expect_reset()
    entries.filter(has_text='Redesigned release workspace').click()
    expect(page.locator('h2')).to_contain_text('Redesigned release workspace')
    page.get_by_text('Original input',exact=True).click()
    check('pre')
    page.get_by_text('Edit',exact=True).click()
    page.get_by_label('Release title').fill('New workspace')
    page.get_by_text('Save changes').click()
    page.locator('h2').filter(has_text='New workspace').wait_for()
    page.get_by_text('Career impact',exact=True).click()
    check('dialog[open]')
    page.get_by_text('Generate impact draft').click()
    check('.results')
    page.get_by_text('Résumé bullets',exact=True).first.click()
    check('.block li')
    page.get_by_text('STAR stories',exact=True).click()
    check('.part')
    assert page.evaluate("document.querySelector('.dialog').scrollWidth <= document.querySelector('.dialog').clientWidth")
    if os.getenv('VAULT_PREVIEW'):
        page.screenshot(path=f'../Impact-{width}.png')
    with page.expect_download() as download:
        page.get_by_text('Download all .md').click()
    assert download.value.suggested_filename=='career-impact.md'
    page.get_by_text('Change settings').click()
    page.get_by_text('Back to draft').click()
    page.keyboard.press('Escape')
    page.locator('dialog[open]').wait_for(state='hidden')
    assert not errors,errors
    page.close()
    print('Passed',width,flush=True)

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        for width in (1366,390,320,990,720):
            exercise(browser,width)
        browser.close()
