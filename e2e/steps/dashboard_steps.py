"""Steps for the organizer dashboard's active-events slider and the dashboard / report charts."""
from __future__ import annotations

from playwright.sync_api import Locator, expect
from pytest_bdd import parsers, then, when


def slider(app) -> Locator:
    return app.page.get_by_test_id("active-events")


@then(parsers.parse('the active events slider should list "{title}"'))
def ds_lists(app, title):
    expect(slider(app).locator(f"a[data-event='{title}']")).to_have_count(1, timeout=30_000)


@then(parsers.parse('the active events slider should not list "{title}"'))
def ds_not_lists(app, title):
    expect(slider(app).locator("a").first).to_be_visible(timeout=30_000)
    expect(slider(app).locator(f"a[data-event='{title}']")).to_have_count(0)


@then(parsers.parse("the active events slider should have more than {n:d} cards"))
def ds_more_than(app, n):
    count = slider(app).locator("a").count()
    assert count > n, f"only {count} cards"


@when("I move the active events slider to the next page")
def ds_next(app):
    app.vars["slider_x"] = slider(app).evaluate("el => el.scrollLeft")
    app.page.get_by_role("button", name="Next events").click()
    app.page.wait_for_timeout(900)


@then("the active events slider should have scrolled")
def ds_scrolled(app):
    x = slider(app).evaluate("el => el.scrollLeft")
    assert x > app.vars["slider_x"], f"scrollLeft {x} did not move from {app.vars['slider_x']}"


@when("I open the first card of the active events slider")
def ds_open_first(app):
    app.page.get_by_role("button", name="Previous events").click()
    app.page.wait_for_timeout(700)
    slider(app).locator("a").first.click()
    app.settle(1000)


def panel(app, title: str) -> Locator:
    return app.page.locator("div").filter(has_text=title).filter(has=app.page.locator(".recharts-pie")).last


@when(parsers.parse('I point at the "{title}" donut'))
def ds_point_donut(app, title):
    sector = panel(app, title).locator(".recharts-pie-sector path, path.recharts-sector").first
    expect(sector).to_be_visible(timeout=30_000)
    sector.hover(force=True)
    app.page.wait_for_timeout(500)


def tooltip(app) -> Locator:
    return app.page.locator(".recharts-tooltip-wrapper").filter(visible=True).first


@then("the chart tooltip should be shown with a white background")
def ds_tooltip_bg(app):
    content = tooltip(app).locator(".recharts-default-tooltip")
    expect(content).to_be_visible(timeout=5_000)
    bg = content.evaluate("el => getComputedStyle(el).backgroundColor")
    assert bg in ("rgb(255, 255, 255)", "rgba(255, 255, 255, 1)"), bg


@then("the chart tooltip should be on top of the donut's centre text")
def ds_tooltip_on_top(app):
    box = tooltip(app).locator(".recharts-default-tooltip").bounding_box()
    assert box
    # The tooltip ignores the mouse (pointer-events: none), which hit-testing skips; switch that
    # off for the check so elementFromPoint tells whether anything is painted above it.
    on_top = app.page.evaluate(
        """([x, y]) => {
            const w = [...document.querySelectorAll('.recharts-tooltip-wrapper')].find(e => e.offsetParent && getComputedStyle(e).visibility !== 'hidden');
            const all = [w, ...w.querySelectorAll('*')];
            const old = all.map(e => e.style.pointerEvents);
            all.forEach(e => { e.style.pointerEvents = 'auto' });
            const hit = document.elementFromPoint(x, y);
            all.forEach((e, i) => { e.style.pointerEvents = old[i] });
            return !!hit && w.contains(hit);
        }""",
        [box["x"] + box["width"] / 2, box["y"] + box["height"] / 2],
    )
    assert on_top, "something covers the tooltip"


@then("every donut label on the report should be inside its card")
def ds_labels_inside(app):
    donuts = app.page.get_by_test_id("donut")
    expect(donuts.first).to_be_visible(timeout=30_000)
    app.page.wait_for_timeout(800)
    for i in range(donuts.count()):
        d = donuts.nth(i)
        b = d.bounding_box()
        texts = d.locator("svg text")
        for j in range(texts.count()):
            t = texts.nth(j).bounding_box()
            if not t:
                continue
            assert t["x"] >= b["x"] - 1 and t["y"] >= b["y"] - 1 and t["x"] + t["width"] <= b["x"] + b["width"] + 1 \
                and t["y"] + t["height"] <= b["y"] + b["height"] + 1, f"label {texts.nth(j).inner_text()!r} of donut {i + 1} is cut off"
