"""Browser fixtures and the recorder that feeds the HTML report.

For every scenario the recorder writes results/scenarios/<id>.json with each step's
status, timing and screenshot, plus a video of the whole scenario.
Settings (environment variables):
  E2E_BASE_URL     site under test (default: the live GitHub Pages site)
  E2E_RESULTS      where results go (default: e2e/results)
  E2E_BROWSER      chromium (default) | firefox | webkit
  E2E_CHANNEL      e.g. msedge or chrome to use an installed browser
  E2E_HEADED=1     show the browser
  E2E_VIDEO=0      skip video recording
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import time
import traceback
from pathlib import Path

import pytest
from playwright.sync_api import sync_playwright

from support.app import App

ROOT = Path(__file__).parent
pytest_plugins = sorted(f"steps.{p.stem}" for p in (ROOT / "steps").glob("*_steps.py"))

BASE_URL = os.environ.get("E2E_BASE_URL", "https://sanketc001.github.io/showishere").rstrip("/")
RESULTS = Path(os.environ.get("E2E_RESULTS", ROOT / "results")).resolve()
VIDEO = os.environ.get("E2E_VIDEO", "1") != "0"
DESKTOP = {"width": 1366, "height": 800}
PHONE = {"width": 390, "height": 844}

REC = pytest.StashKey[dict]()


def pytest_configure(config):
    worker = os.environ.get("PYTEST_XDIST_WORKER")
    if worker is None and not hasattr(config, "workerinput"):
        # Controller (or a plain run): start from a clean results folder.
        shutil.rmtree(RESULTS, ignore_errors=True)
    (RESULTS / "scenarios").mkdir(parents=True, exist_ok=True)
    (RESULTS / "artifacts").mkdir(parents=True, exist_ok=True)


def pytest_sessionstart(session):
    """Two step files defining the same step text would silently override each other."""
    import sys
    seen: dict[str, str] = {}
    dupes = []
    for name, mod in sorted(sys.modules.items()):
        if not name.startswith("steps.") or mod is None:
            continue
        for attr in vars(mod):
            if not attr.startswith("pytestbdd_stepdef_"):
                continue
            key = re.sub(r"_\d+$", "", attr)
            if key in seen and seen[key] != name:
                dupes.append(f"{key[len('pytestbdd_stepdef_'):]!r} in {seen[key]} and {name}")
            seen.setdefault(key, name)
    if dupes:
        raise pytest.UsageError("Step text defined in more than one step file:\n  " + "\n  ".join(dupes))


def pytest_collection_modifyitems(items):
    for item in items:
        if item.get_closest_marker("known_bug"):
            item.add_marker(pytest.mark.xfail(reason="known bug (tagged @known_bug)", strict=False))


# ---- browser ---------------------------------------------------------------------------
@pytest.fixture(scope="session")
def browser():
    with sync_playwright() as pw:
        kind = getattr(pw, os.environ.get("E2E_BROWSER", "chromium"))
        opts = {"headless": os.environ.get("E2E_HEADED") != "1"}
        if os.environ.get("E2E_CHANNEL"):
            opts["channel"] = os.environ["E2E_CHANNEL"]
        b = kind.launch(**opts)
        yield b
        b.close()


def _slug(item) -> str:
    name = re.sub(r"[^a-z0-9]+", "-", item.name.lower().removeprefix("test_")).strip("-")[:60]
    return f"{name}-{hashlib.sha1(item.nodeid.encode()).hexdigest()[:8]}"


def _record(item) -> dict:
    if REC not in item.stash:
        slug = _slug(item)
        item.stash[REC] = {
            "id": slug, "nodeid": item.nodeid, "feature": "", "feature_file": "", "scenario": item.name,
            "tags": sorted(m.name for m in item.iter_markers() if m.name not in ("usefixtures", "parametrize", "xfail")),
            "steps": [], "console_errors": [], "page_errors": [], "video": None, "outcome": "unknown",
            "error": None, "duration": 0.0, "started": time.time(), "url": None, "viewport": None,
            "worker": os.environ.get("PYTEST_XDIST_WORKER", "main"),
        }
        (RESULTS / "artifacts" / slug).mkdir(parents=True, exist_ok=True)
    return item.stash[REC]


@pytest.fixture
def context(request, browser):
    rec = _record(request.node)
    mobile = request.node.get_closest_marker("mobile") is not None
    viewport = PHONE if mobile else DESKTOP
    rec["viewport"] = "mobile" if mobile else "desktop"
    video_dir = RESULTS / "artifacts" / rec["id"] / "_video"
    opts = dict(viewport=viewport, locale="en-IN", timezone_id="Asia/Kolkata", accept_downloads=True)
    if mobile:
        opts.update(is_mobile=True, has_touch=True, device_scale_factor=2)
    if VIDEO:
        # Smaller video frames keep the published report light; screenshots stay full size.
        size = viewport if mobile else {"width": 960, "height": 562}
        opts.update(record_video_dir=str(video_dir), record_video_size=size)
    ctx = browser.new_context(**opts)
    ctx.set_default_timeout(20_000)
    ctx.set_default_navigation_timeout(120_000)
    yield ctx
    page_video = ctx.pages[0].video if (VIDEO and ctx.pages) else None
    try:
        if ctx.pages:
            rec["url"] = ctx.pages[0].url
    except Exception:
        pass
    ctx.close()
    if page_video:
        try:
            src = Path(page_video.path())
            dst = RESULTS / "artifacts" / rec["id"] / "video.webm"
            shutil.move(str(src), dst)
            rec["video"] = f"artifacts/{rec['id']}/video.webm"
        except Exception:
            pass
    shutil.rmtree(video_dir, ignore_errors=True)


@pytest.fixture
def page(request, context):
    rec = _record(request.node)
    pg = context.new_page()
    pg.on("console", lambda m: m.type == "error" and rec["console_errors"].append(m.text[:500]))
    pg.on("pageerror", lambda e: rec["page_errors"].append(str(e)[:500]))
    return pg


@pytest.fixture
def app(page) -> App:
    return App(page, BASE_URL)


# ---- step recording (pytest-bdd hooks) -------------------------------------------------
def _shot(request, rec, name: str):
    try:
        pg = request.getfixturevalue("page")
        path = RESULTS / "artifacts" / rec["id"] / f"{name}.jpg"
        pg.screenshot(path=str(path), type="jpeg", quality=60, timeout=10_000)
        return f"artifacts/{rec['id']}/{name}.jpg"
    except Exception:
        return None


def pytest_bdd_before_scenario(request, feature, scenario):
    rec = _record(request.node)
    rec["feature"] = feature.name
    rec["feature_file"] = feature.rel_filename.replace("\\", "/")
    rec["feature_description"] = (feature.description or "").strip()
    rec["scenario"] = scenario.name
    rec["steps"] = [
        {"keyword": s.keyword.strip(), "text": s.name, "status": "skipped", "duration": 0, "screenshot": None,
         "background": s.background is not None}
        for s in scenario.steps
    ]
    rec["_i"] = 0


def _current(rec, step):
    i = rec.get("_i", 0)
    while i < len(rec["steps"]) and rec["steps"][i]["text"] != step.name:
        i += 1
    return min(i, len(rec["steps"]) - 1) if rec["steps"] else None


def pytest_bdd_before_step(request, feature, scenario, step, step_func):
    rec = _record(request.node)
    i = _current(rec, step)
    if i is not None:
        rec["_i"] = i
        rec["steps"][i]["_t"] = time.time()


def pytest_bdd_after_step(request, feature, scenario, step, step_func, step_func_args):
    rec = _record(request.node)
    i = rec.get("_i")
    if i is None or not rec["steps"]:
        return
    s = rec["steps"][i]
    s["duration"] = round(time.time() - s.pop("_t", time.time()), 2)
    s["status"] = "passed"
    s["screenshot"] = _shot(request, rec, f"{i + 1:02d}")
    rec["_i"] = i + 1


def pytest_bdd_step_error(request, feature, scenario, step, step_func, step_func_args, exception):
    rec = _record(request.node)
    i = rec.get("_i")
    if i is None or not rec["steps"]:
        return
    s = rec["steps"][i]
    s["duration"] = round(time.time() - s.pop("_t", time.time()), 2)
    s["status"] = "failed"
    s["error"] = "".join(traceback.format_exception_only(type(exception), exception)).strip()[:3000]
    s["screenshot"] = _shot(request, rec, f"{i + 1:02d}-failed")


def pytest_bdd_step_func_lookup_error(request, feature, scenario, step, exception):
    rec = _record(request.node)
    i = _current(rec, step)
    if i is not None:
        rec["steps"][i]["status"] = "undefined"
        rec["steps"][i]["error"] = f"No step definition matches: {step.keyword} {step.name}"


@pytest.hookimpl(hookwrapper=True)
def pytest_runtest_makereport(item, call):
    outcome = yield
    report = outcome.get_result()
    rec = _record(item)
    if report.when == "setup" and report.failed:
        rec["outcome"] = "error"
        rec["error"] = str(report.longrepr)[-4000:]
    elif report.when == "setup" and report.skipped:
        rec["outcome"] = "skipped"
    elif report.when == "call":
        if hasattr(report, "wasxfail"):
            rec["outcome"] = "xfailed" if report.skipped else "xpassed"
            rec["xfail_reason"] = report.wasxfail
        else:
            rec["outcome"] = report.outcome
        if report.failed or hasattr(report, "wasxfail"):
            rec["error"] = str(report.longrepr)[-4000:] if report.longrepr else rec["error"]
        rec["duration"] = round(report.duration, 2)
    elif report.when == "teardown":
        rec.pop("_i", None)
        for s in rec["steps"]:
            s.pop("_t", None)
        rec["finished"] = time.time()
        (RESULTS / "scenarios" / f"{rec['id']}.json").write_text(json.dumps(rec, indent=1), encoding="utf-8")


def pytest_sessionfinish(session, exitstatus):
    if os.environ.get("PYTEST_XDIST_WORKER"):
        return
    meta = {"base_url": BASE_URL, "finished": time.time(), "exitstatus": int(exitstatus)}
    (RESULTS / "run.json").write_text(json.dumps(meta), encoding="utf-8")
