"""Run with Python Playwright after npm run build."""
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1] / 'dist/DevVaultUI/browser'
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    for width, success in [(1366, True), (360, True), (390, False)]:
        page = browser.new_page(viewport={'width': width, 'height': 600})
        pending = []
        scripts = []
        def respond(route):
            url = urlsplit(route.request.url)
            if url.hostname == 'localhost':
                asset = (root / url.path.lstrip('/')).resolve()
                assert asset.is_relative_to(root)
                if asset.name.startswith('main-') and asset.suffix == '.js':
                    scripts.append((route, asset))
                    return
                return route.fulfill(path=asset if asset.is_file() else root / 'index.html')
            if url.path == '/api/auth/exchange':
                pending.append(route)
                return
            route.fulfill(json={'providers':['github']} if url.path.endswith('/providers') else [],
                          headers={'Access-Control-Allow-Origin':'http://localhost',
                                   'Access-Control-Allow-Credentials':'true'})
        page.route('**/*', respond)
        page.add_init_script("""new MutationObserver(() => {
          if(location.pathname === '/auth/callback' && document.querySelector('app-navbar,footer'))
            window.chromeFlash = true;
        }).observe(document, {subtree:true,childList:true})""")
        page.goto('http://localhost/auth/callback?code=mock', wait_until='commit')
        expect(page.locator('#dv-start .dv-signing')).to_be_visible()
        expect(page.locator('#dv-start .dv-opening')).to_be_hidden()
        page.evaluate("window.initialSplash = document.querySelector('#dv-start')")
        for _ in range(100):
            if scripts:
                break
            page.wait_for_timeout(50)
        assert scripts
        for request, path in scripts:
            request.fulfill(path=path)
        for _ in range(100):
            if pending:
                break
            page.wait_for_timeout(50)
        assert page.evaluate("window.initialSplash.isConnected")
        expect(page.get_by_text('Signing you in…')).to_be_visible()
        page.wait_for_timeout(450)
        assert not page.evaluate('window.chromeFlash')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert len(pending) == 1
        pending[0].fulfill(status=200 if success else 400,
            json={'accessToken':'mock','user':{'id':'u','username':'developer'}} if success else {},
            headers={'Access-Control-Allow-Origin':'http://localhost','Access-Control-Allow-Credentials':'true'})
        page.wait_for_url('**/workspace' if success else '**/login?error=exchange_failed', timeout=5000)
        expect(page.locator('#dv-start')).to_have_count(0)
        assert len(pending) == 1
        expect(page.locator('app-navbar')).to_have_count(int(success))
        print(width, success, 'passed')
        page.close()
    browser.close()
