"""Exercise the built production UI with Chromium cookie controls and synthetic responses."""
import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1] / "dist/DevVaultUI/browser"
SITE = "https://thedevvault.netlify.app"
API = "https://devvault-api-i9p3.onrender.com"
AUTH = "/api/auth/"
COOKIE = "devvault_refresh"
OPTIONS = "; Path=/api/auth; Secure; HttpOnly; SameSite=None"
SESSION = {"user": {"id": "u", "username": "developer"}, "accessToken": "mock"}
RULES = [line.split() for line in (ROOT / "_redirects").read_text().splitlines() if line.strip()]


def exercise(browser, action):
    page = browser.new_page()
    page.clock.install()
    cdp = page.context.new_cdp_session(page)
    cdp.send("Network.enable")
    cdp.send("Network.setCookieControls", dict(enableThirdPartyCookieRestriction=True,
             disableThirdPartyCookieMetadata=True, disableThirdPartyCookieHeuristics=True))
    calls = []
    revoked = False
    current = None

    def serve(route):
        nonlocal current
        req = route.request
        path = urlsplit(req.url).path
        headers = req.all_headers()
        if req.url.startswith(API + "/"):
            assert not path.startswith(AUTH) and COOKIE not in headers.get("cookie", "")
            assert headers.get("authorization") == "Bearer mock"
            return route.fulfill(json=[], headers={"Access-Control-Allow-Origin": SITE,
                                                   "Access-Control-Allow-Credentials": "true"})
        assert req.url.startswith(SITE + "/")
        if not path.startswith("/api/"):
            asset = (ROOT / path.lstrip("/")).resolve()
            assert asset.is_relative_to(ROOT)
            return route.fulfill(path=asset if asset.is_file() else ROOT / "index.html",
                                 headers={"Referrer-Policy": "no-referrer"})
        if path == "/api/health":
            return route.fulfill(content_type="text/plain", body="Healthy")
        assert [path, API + path, "200"] in RULES[:-1]
        key = path.removeprefix(AUTH)
        calls.append(key)
        if req.method == "POST":
            assert headers.get("origin") == SITE
        if key in ("sessions", "logout-all"):
            assert headers.get("authorization") == "Bearer mock"
        else:
            assert "authorization" not in headers
        if key == "providers":
            return route.fulfill(json={"providers": ["github", "google"]})
        if key != "exchange":
            assert current and headers.get("cookie") == COOKIE + "=" + current
        if key in ("exchange", "refresh"):
            current = "issued" if key == "exchange" else "rotated"
            return route.fulfill(json=SESSION, headers={"Set-Cookie": COOKIE + "=" + current + OPTIONS})
        if key == "session-status":
            return route.fulfill(status=401 if revoked else 204)
        if key == "sessions":
            return route.fulfill(json=[dict(id="a", provider="github", isCurrent=True,
                createdAt="2026-12-20T16:28:23Z", expiresAt="2027-01-03T16:28:23Z",
                userAgent="Chrome/159.0")])
        assert key in ("logout", "logout-all")
        return route.fulfill(status=204, headers={"Set-Cookie": COOKIE + "=; Max-Age=0" + OPTIONS})

    page.route("**/*", serve)
    page.goto(SITE + "/auth/callback?code=mock")
    page.wait_for_url(SITE + "/workspace")
    expect(page.locator("app-navbar")).to_be_visible()
    for _ in range(2):
        with page.expect_response(SITE + AUTH + "session-status") as result:
            page.clock.fast_forward(30100)
        assert result.value.status == 204
    assert calls.count("exchange") == 1 and "refresh" not in calls
    page.goto(SITE + "/sessions")
    expect(page.locator(".local")).to_be_visible()
    assert current == "rotated"
    if action == "revoke":
        revoked = True
        page.clock.fast_forward(30100)
    elif action == "logout":
        page.locator(".local").click()
    else:
        page.locator("section .danger").click()
        page.locator("dialog .danger").click()
    page.wait_for_url(SITE + "/login")
    expect(page.get_by_role("button", name="Continue with GitHub")).to_be_visible()
    assert calls.count("refresh") == 1
    if action != "revoke":
        assert calls.count(action) == 1
        assert not any(c["name"] == COOKIE for c in page.context.cookies())
    page.close()
    print(action, "passed", flush=True)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    for action in ("revoke", "logout", "logout-all"):
        exercise(browser, action)
    browser.close()
