"""Thin helper around a Playwright page that knows how the ShowIsHere site behaves.

The GitHub Pages build runs Django inside the browser (Pyodide). A full page load boots
that runtime again, so after the first `open()` prefer `go()`, which changes the route
client-side the way a click on a link would.
"""
from __future__ import annotations

import re
from urllib.parse import urlparse

from playwright.sync_api import Locator, Page, expect

BOOT_TIMEOUT = 240_000
OTP_RE = re.compile(r"Demo (?:OTP|code): (\d{6})")


class App:
    def __init__(self, page: Page, base_url: str):
        self.page = page
        self.base = base_url.rstrip("/")
        self.base_path = urlparse(self.base).path.rstrip("/")
        self.booted = False
        self.seen_otps: set[str] = set()
        self.vars: dict = {}  # scratch space for steps of one scenario

    # ---- navigation ------------------------------------------------------------------
    def url(self, path: str) -> str:
        return self.base + (path if path.startswith("/") else "/" + path)

    def open(self, path: str = "/") -> None:
        """Full page load, then wait for the backend to be ready."""
        self.page.goto(self.url(path), wait_until="domcontentloaded")
        self.wait_ready()
        self.booted = True

    def go(self, path: str) -> None:
        """Client-side route change (no reload). Falls back to open() before the first load."""
        if not self.booted:
            return self.open(path)
        self.page.evaluate(
            "p => { history.pushState({}, '', p); dispatchEvent(new PopStateEvent('popstate')) }",
            self.base_path + (path if path.startswith("/") else "/" + path),
        )
        self.settle()

    def reload(self) -> None:
        self.page.reload(wait_until="domcontentloaded")
        self.wait_ready()

    def wait_ready(self) -> None:
        self.page.wait_for_function(
            "() => ['ready', 'remote', 'error'].includes(document.documentElement.dataset.backend)",
            timeout=BOOT_TIMEOUT,
        )
        state = self.page.evaluate("document.documentElement.dataset.backend")
        assert state != "error", "The in-browser backend failed to start: " + self.page.inner_text("body")[:500]
        self.settle()

    def settle(self, ms: int = 400) -> None:
        """Let React render and pending requests finish."""
        try:
            # Short cap: toasts (e.g. the demo OTP) disappear after ~3.5 s.
            self.page.wait_for_load_state("networkidle", timeout=1_500)
        except Exception:
            pass
        self.page.wait_for_timeout(ms)

    @property
    def path(self) -> str:
        p = urlparse(self.page.url).path
        return p[len(self.base_path):] if p.startswith(self.base_path) else p

    # ---- finding things ---------------------------------------------------------------
    def clickable(self, text: str) -> Locator:
        """A visible button, link, tab or menu item with this name; falls back to exact text."""
        p = self.page
        loc = (
            p.get_by_role("button", name=text, exact=True)
            .or_(p.get_by_role("link", name=text, exact=True))
            .or_(p.get_by_role("tab", name=text, exact=True))
            .or_(p.get_by_role("menuitem", name=text, exact=True))
        ).filter(visible=True)
        if loc.count() == 0:
            loc = (p.get_by_role("button", name=text).or_(p.get_by_role("link", name=text))).filter(visible=True)
        if loc.count() == 0:
            loc = p.get_by_text(text, exact=True).filter(visible=True)
        return loc.first

    def click(self, text: str) -> None:
        self.clickable(text).click()
        self.settle()

    def field(self, label: str) -> Locator:
        """Input/select/textarea by its label text, placeholder or aria-label."""
        p = self.page
        loc = p.get_by_label(label, exact=False).filter(visible=True)
        if loc.count() == 0:
            loc = p.get_by_placeholder(label, exact=False).filter(visible=True)
        if loc.count() == 0:
            # Labels in this app are often <label><span>Text</span><input/></label> or a sibling span.
            loc = p.locator(
                f"label:has(span:text-is('{label}')) :is(input,select,textarea), "
                f"label:has-text('{label}') :is(input,select,textarea), "
                f"div:has(> span:has-text('{label}')) > :is(input,select,textarea)"
            ).filter(visible=True)
        return loc.first

    def fill(self, label: str, value: str) -> None:
        f = self.field(label)
        tag = f.evaluate("e => e.tagName")
        if tag == "SELECT":
            f.select_option(label=value) if f.locator(f"option:text-is('{value}')").count() else f.select_option(value)
        else:
            f.fill(value)
        self.page.wait_for_timeout(150)

    def text(self) -> str:
        return self.page.inner_text("body")

    def expect_text(self, text: str, timeout: int = 15_000) -> None:
        expect(self.page.get_by_text(text, exact=False).filter(visible=True).first).to_be_visible(timeout=timeout)

    def expect_no_text(self, text: str, timeout: int = 5_000) -> None:
        expect(self.page.get_by_text(text, exact=False).filter(visible=True)).to_have_count(0, timeout=timeout)

    # ---- toasts and OTP --------------------------------------------------------------
    def toasts(self) -> list[str]:
        return [t.strip() for t in self.page.locator("[role=status]").all_inner_texts()]

    def expect_toast(self, text: str, timeout: int = 15_000) -> None:
        expect(self.page.locator("[role=status]", has_text=text).first).to_be_visible(timeout=timeout)

    def next_otp(self, timeout: int = 60_000) -> str:
        """Wait for a demo OTP toast that has not been used yet and return its code."""
        seen = list(self.seen_otps)
        self.page.wait_for_function(
            """seen => [...document.querySelectorAll('[role=status]')]
                 .some(t => { const m = t.innerText.match(/Demo (?:OTP|code): (\\d{6})/); return m && !seen.includes(m[1]) })""",
            arg=seen,
            timeout=timeout,
        )
        for t in self.toasts():
            m = OTP_RE.search(t)
            if m and m.group(1) not in self.seen_otps:
                self.seen_otps.add(m.group(1))
                self.vars["last_otp"] = m.group(1)  # toasts fade, so later steps read it from here
                return m.group(1)
        raise AssertionError("OTP toast disappeared before it could be read")

    def type_otp(self, code: str) -> None:
        """OTP boxes take keyboard input once the first box has focus."""
        boxes = self.page.locator("input[aria-label='Digit 1']").filter(visible=True)
        if boxes.count():
            boxes.first.click()
        self.page.keyboard.type(code, delay=40)
        self.settle(800)

    # ---- logins ----------------------------------------------------------------------
    def organizer_login(self, phone: str) -> None:
        self.go("/organizer/login")
        self.page.get_by_placeholder("Enter your mobile no").fill(phone)
        self.clickable("Send OTP").click()  # no settle: the OTP toast is short-lived
        code = self.next_otp()
        self.type_otp(code)
        self.page.wait_for_url(re.compile(r".*/organizer(?!/login).*"), timeout=60_000)
        self.settle(1000)

    def logout_everything(self) -> None:
        self.page.evaluate("() => { localStorage.clear(); sessionStorage.clear() }")
        self.page.context.clear_cookies()
        self.reload()
