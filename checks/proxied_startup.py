"""Exercise the Netlify production path locally. All HTTP requests are intercepted."""
import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1] / "dist/DevVaultUI/browser"
SITE = "https://preview-test--thedevvault.netlify.app"
API = "https://devvault-api-i9p3.onrender.com"
CORS = {"Access-Control-Allow-Origin": SITE, "Access-Control-Allow-Credentials": "true"}
HEALTH = "/api/health"
PROVIDERS = "/api/auth/providers"
REFRESH = "/api/auth/refresh"
EXCHANGE = "/api/auth/exchange"


def exercise(browser, width):
    page = browser.new_page(viewport={"width": width, "height": 600})
    page.clock.install()
    calls, errors, replies = [], [], []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def serve(route):
        req = route.request
        url = urlsplit(req.url)
        origin = f"{url.scheme}://{url.netloc}"
        if origin == SITE and not url.path.startswith("/api/"):
            asset = (ROOT / url.path.lstrip("/")).resolve()
            assert asset.is_relative_to(ROOT)
            return route.fulfill(path=asset if asset.is_file() else ROOT / "index.html")
        calls.append(url.path)
        if url.path == HEALTH:
            assert origin == SITE and req.method == "GET" and not url.query
            assert "authorization" not in req.headers and "cookie" not in req.all_headers()
            status = replies.pop(0)
            if status == 0:
                return route.abort()
            if status == "html":
                return route.fulfill(status=200, content_type="text/html", body="<html>Healthy</html>")
            return route.fulfill(status=status, content_type="text/plain; charset=utf-8",
                                 body="Healthy" if status == 200 else "Unavailable")
        assert origin == API, req.url
        if url.path == PROVIDERS:
            return route.fulfill(json={"providers": ["github"]}, headers=CORS)
        assert req.method == "POST" and url.path in (REFRESH, EXCHANGE)
        return route.fulfill(status=401, json={}, headers=CORS)

    page.route("**/*", serve)
    page.context.add_cookies([{"name": "test", "value": "sentinel", "url": SITE}])
    status = page.locator(".dv-opening")
    retry = page.locator(".dv-retry")
    github = page.get_by_role("button", name="Continue with GitHub")

    replies.extend([502, 504, 0, 200])
    page.goto(SITE + "/login")
    for attempt, delay in enumerate([5000, 15000, 40000], 1):
        expect(status).to_contain_text(f"Retry {attempt} of 3")
        expect(page.locator('#dv-start a[href="/demo"]')).to_be_visible()
        assert calls == [HEALTH] * attempt
        page.clock.fast_forward(delay + 100)
    expect(github).to_be_visible()
    assert calls == [HEALTH] * 4 + [REFRESH, PROVIDERS], calls

    for failure in (429, "html", 403):
        calls.clear()
        replies.append(failure)
        page.reload()
        expect(retry).to_be_visible()
        page.clock.fast_forward(91000)
        assert calls == [HEALTH]
    replies.append(200)
    retry.click()
    expect(github).to_be_visible()
    assert calls == [HEALTH, HEALTH, REFRESH, PROVIDERS]

    calls.clear()
    page.goto(SITE + "/auth/callback?code=mock")
    expect(github).to_be_visible()
    assert calls == [EXCHANGE, PROVIDERS], calls

    calls.clear()
    replies.append(503)
    page.goto(SITE + "/login")
    expect(status).to_contain_text("Retry 1 of 3")
    page.locator('#dv-start a[href="/demo"]').click()
    expect(page.locator(".demo-info")).to_be_visible()
    assert calls == [HEALTH] and not errors and not replies, (calls, errors, replies)
    page.close()
    print(width, "proxied startup, recovery, callback and demo passed")


with sync_playwright() as pw:
    rules = [line.split() for line in (ROOT / "_redirects").read_text().splitlines() if line.strip()]
    assert rules[0] == [HEALTH, API + HEALTH, "200"]
    assert rules[-1] == ["/*", "/index.html", "200"]
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    for size in (1366, 390):
        exercise(browser, size)
    browser.close()
