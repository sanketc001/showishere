"""Turns e2e results into static HTML pages.

  python report/build_report.py run   --results results --out site/reports/runs/<id> [--sha ... --message ... --run-url ... --site-url ...]
  python report/build_report.py index --reports site/reports [--keep 20] [--keep-media 3] [--repo-url ...]

`run` writes one deployment's report (index.html + summary.json + screenshots/videos).
`index` lists every run kept under <reports>/runs, newest first, deletes runs beyond --keep,
removes screenshots/videos of runs older than --keep-media, and writes <reports>/latest/index.html that forwards to the newest run.
"""
from __future__ import annotations

import argparse
import datetime as dt
import html
import json
import shutil
from collections import OrderedDict
from pathlib import Path

STATUS = {
    "passed": ("Passed", "#15803d", "#dcfce7"),
    "failed": ("Failed", "#b91c1c", "#fee2e2"),
    "error": ("Error", "#b91c1c", "#fee2e2"),
    "xfailed": ("Known bug", "#92400e", "#fef3c7"),
    "xpassed": ("Bug fixed?", "#1d4ed8", "#dbeafe"),
    "skipped": ("Skipped", "#475569", "#f1f5f9"),
    "undefined": ("Undefined", "#7c3aed", "#ede9fe"),
    "unknown": ("Unknown", "#475569", "#f1f5f9"),
}
ICON = {"passed": "&#10003;", "failed": "&#10007;", "skipped": "&ndash;", "undefined": "?"}
e = html.escape

CSS = """
*{box-sizing:border-box}body{margin:0;font:14px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a;background:#f6f8fc}
a{color:#1d4ed8}header{background:#0b2a6b;color:#fff;padding:20px 28px}header h1{margin:0;font-size:20px}header p{margin:4px 0 0;opacity:.85;font-size:13px}
header a{color:#bfdbfe}.wrap{max-width:1200px;margin:0 auto;padding:20px}
.cards{display:flex;flex-wrap:wrap;gap:12px;margin-bottom:18px}.card{background:#fff;border-radius:10px;padding:12px 18px;min-width:120px;box-shadow:0 1px 2px #0001}
.card b{display:block;font-size:22px}.card span{font-size:12px;color:#64748b;text-transform:uppercase;letter-spacing:.04em}
.bar{display:flex;height:10px;border-radius:5px;overflow:hidden;background:#e2e8f0;margin-bottom:18px}
.toolbar{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;align-items:center}.toolbar button{border:1px solid #cbd5e1;background:#fff;border-radius:999px;padding:4px 12px;cursor:pointer;font-size:13px}
.toolbar button.on{background:#0b2a6b;color:#fff;border-color:#0b2a6b}.toolbar input{flex:1;min-width:200px;border:1px solid #cbd5e1;border-radius:8px;padding:6px 10px}
.feature{background:#fff;border-radius:12px;margin-bottom:14px;box-shadow:0 1px 2px #0001;overflow:hidden}
.feature>summary{padding:12px 16px;cursor:pointer;font-weight:600;display:flex;gap:10px;align-items:center}.feature>summary small{font-weight:400;color:#64748b}
.fdesc{padding:0 16px 8px;color:#475569;font-size:13px;white-space:pre-line}
.sc{border-top:1px solid #eef2f7}.sc>summary{padding:10px 16px 10px 28px;cursor:pointer;display:flex;gap:10px;align-items:center}
.sc>summary .name{flex:1}.dur{color:#64748b;font-size:12px}.tag{font-size:11px;background:#eef2ff;color:#3730a3;border-radius:4px;padding:1px 6px;margin-left:4px}
.badge{font-size:11px;font-weight:600;border-radius:999px;padding:2px 10px;white-space:nowrap}
.body{padding:6px 28px 18px}.steps{list-style:none;margin:0;padding:0}
.step{display:grid;grid-template-columns:22px 1fr auto;gap:8px;padding:6px 0;border-bottom:1px dashed #e2e8f0;align-items:start}
.step .ic{font-weight:700;text-align:center}.step .kw{font-weight:600;color:#0b2a6b}.step.bg{opacity:.75}
.step img{width:220px;border-radius:6px;border:1px solid #e2e8f0;cursor:zoom-in;display:block}.step .err,.errbox{grid-column:2/4;background:#fef2f2;color:#991b1b;border-radius:6px;padding:8px;white-space:pre-wrap;font:12px/1.4 ui-monospace,Consolas,monospace;overflow:auto;max-height:300px}
.media{display:flex;gap:16px;flex-wrap:wrap;margin-top:12px}.media video{max-width:560px;width:100%;border-radius:8px;background:#000}
.note{font-size:12px;color:#64748b}.warn{background:#fffbeb;color:#92400e;border-radius:6px;padding:8px;font-size:12px;margin-top:8px}
#lb{position:fixed;inset:0;background:#000c;display:none;align-items:center;justify-content:center;z-index:9;cursor:zoom-out}#lb img{max-width:95vw;max-height:95vh}
table{width:100%;border-collapse:collapse;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 1px 2px #0001}
th,td{padding:10px 12px;text-align:left;border-bottom:1px solid #eef2f7;font-size:13px}th{background:#f1f5f9;font-size:12px;text-transform:uppercase;color:#475569}
.mini{display:inline-flex;height:8px;width:140px;border-radius:4px;overflow:hidden;background:#e2e8f0;vertical-align:middle}
"""

JS = """
const lb=document.getElementById('lb');document.addEventListener('click',ev=>{const t=ev.target;
if(t.matches('.step img')){lb.querySelector('img').src=t.src;lb.style.display='flex'}else if(t.closest('#lb')){lb.style.display='none'}});
let filt='all';const q=document.getElementById('q');
function apply(){const s=(q.value||'').toLowerCase();document.querySelectorAll('.sc').forEach(sc=>{
const okS=filt==='all'||sc.dataset.status===filt||(filt==='failed'&&sc.dataset.status==='error');
const okQ=!s||sc.dataset.search.includes(s);sc.style.display=okS&&okQ?'':'none'});
document.querySelectorAll('.feature').forEach(f=>{f.style.display=[...f.querySelectorAll('.sc')].some(x=>x.style.display!=='none')?'':'none'})}
document.querySelectorAll('.toolbar button').forEach(b=>b.onclick=()=>{document.querySelectorAll('.toolbar button').forEach(x=>x.classList.remove('on'));b.classList.add('on');filt=b.dataset.f;
if(filt==='failed')document.querySelectorAll('.feature,.sc').forEach(d=>{if(d.querySelector('[data-status=failed],[data-status=error]')||d.dataset.status==='failed'||d.dataset.status==='error')d.open=true});apply()});
q.oninput=apply;
document.querySelectorAll('video').forEach(v=>v.closest('details').addEventListener('toggle',()=>{}));
"""


def badge(status: str) -> str:
    label, fg, bg = STATUS.get(status, STATUS["unknown"])
    return f'<span class="badge" style="color:{fg};background:{bg}">{label}</span>'


def fmt_dur(sec: float) -> str:
    sec = float(sec or 0)
    return f"{int(sec // 60)}m {int(sec % 60)}s" if sec >= 60 else f"{sec:.1f}s"


def counts(recs) -> dict:
    c = {k: 0 for k in STATUS}
    for r in recs:
        c[r["outcome"] if r["outcome"] in c else "unknown"] += 1
    c["total"] = len(recs)
    c["failed_all"] = c["failed"] + c["error"]
    return c


def bar(c: dict, cls="bar") -> str:
    tot = max(c["total"], 1)
    parts = [("passed", "#22c55e"), ("xfailed", "#f59e0b"), ("xpassed", "#3b82f6"), ("failed", "#ef4444"), ("error", "#b91c1c"), ("skipped", "#94a3b8")]
    return f'<div class="{cls}">' + "".join(
        f'<div style="width:{c[k] / tot * 100:.2f}%;background:{col}" title="{STATUS[k][0]}: {c[k]}"></div>' for k, col in parts if c[k]
    ) + "</div>"


def page(title: str, head: str, body: str, js: str = "") -> str:
    return (
        f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        f"<title>{e(title)}</title><style>{CSS}</style></head><body>{head}<div class=\"wrap\">{body}</div>"
        f'<div id="lb"><img alt=""></div><script>{js}</script></body></html>'
    )


# ---- one run ---------------------------------------------------------------------------
def build_run(a) -> None:
    results, out = Path(a.results), Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    recs = [json.loads(p.read_text(encoding="utf-8")) for p in sorted((results / "scenarios").glob("*.json"))]
    meta = json.loads((results / "run.json").read_text()) if (results / "run.json").exists() else {}
    if (results / "artifacts").exists():
        shutil.copytree(results / "artifacts", out / "artifacts", dirs_exist_ok=True)

    order = {"failed": 0, "error": 0, "xpassed": 1, "xfailed": 2, "skipped": 3, "passed": 4}
    features: "OrderedDict[str, list]" = OrderedDict()
    for r in sorted(recs, key=lambda r: (r["feature_file"], r.get("started", 0))):
        features.setdefault(r["feature_file"] or r["nodeid"], []).append(r)
    c = counts(recs)
    started = min((r.get("started", 0) for r in recs), default=0)
    finished = max((r.get("finished", 0) for r in recs), default=0)
    when = dt.datetime.fromtimestamp(started or dt.datetime.now().timestamp(), dt.timezone.utc)

    summary = {
        "id": out.name, "sha": a.sha, "message": a.message, "run_url": a.run_url, "site_url": a.site_url or meta.get("base_url"),
        "started": started, "duration": round(finished - started, 1) if started else 0, "counts": c,
    }
    (out / "summary.json").write_text(json.dumps(summary, indent=1), encoding="utf-8")

    sha = (a.sha or "")[:7]
    head = (
        f"<header><h1>E2E report &middot; {e(a.title or 'ShowIsHere')}</h1><p>"
        f"{when:%d %b %Y %H:%M} UTC &middot; commit <code>{e(sha)}</code> {e(a.message or '')}"
        + (f' &middot; <a href="{e(a.run_url)}">CI run</a>' if a.run_url else "")
        + (f' &middot; site tested: <a href="{e(summary["site_url"])}">{e(summary["site_url"])}</a>' if summary["site_url"] else "")
        + ' &middot; <a href="../../">all runs</a></p></header>'
    )
    cards = "".join(
        f'<div class="card"><b style="color:{col}">{c[k]}</b><span>{lbl}</span></div>'
        for k, lbl, col in [("total", "Scenarios", "#0f172a"), ("passed", "Passed", "#15803d"), ("failed_all", "Failed", "#b91c1c"),
                            ("xfailed", "Known bugs", "#92400e"), ("skipped", "Skipped", "#475569")]
    ) + f'<div class="card"><b>{fmt_dur(summary["duration"])}</b><span>Wall time</span></div>'
    toolbar = (
        '<div class="toolbar">'
        + "".join(f'<button data-f="{f}" class="{"on" if f == "all" else ""}">{lbl}</button>'
                  for f, lbl in [("all", "All"), ("failed", "Failed"), ("xfailed", "Known bugs"), ("passed", "Passed")])
        + '<input id="q" placeholder="Search scenarios, steps, tags…"></div>'
    )

    parts = []
    for ffile, rs in features.items():
        fc = counts(rs)
        bad = fc["failed_all"] > 0
        fname = rs[0]["feature"] or ffile
        scen = []
        for r in sorted(rs, key=lambda r: order.get(r["outcome"], 5)):
            steps_html = []
            for i, s in enumerate(r["steps"]):
                st = s["status"]
                col = STATUS.get(st, STATUS["unknown"])[1]
                img = f'<img loading="lazy" src="{e(s["screenshot"])}" alt="Screenshot after step {i + 1}">' if s.get("screenshot") else ""
                err = f'<div class="err">{e(s["error"])}</div>' if s.get("error") else ""
                steps_html.append(
                    f'<li class="step{" bg" if s.get("background") else ""}"><span class="ic" style="color:{col}">{ICON.get(st, "?")}</span>'
                    f'<div><span class="kw">{e(s["keyword"])}</span> {e(s["text"])} <span class="dur">{fmt_dur(s.get("duration", 0))}</span>'
                    f'{" <span class=note>(background)</span>" if s.get("background") else ""}</div>{img}{err}</li>'
                )
            extra = ""
            if r.get("error") and r["outcome"] in ("failed", "error", "xfailed") and not any(s.get("error") for s in r["steps"]):
                extra += f'<div class="errbox">{e(r["error"])}</div>'
            if r.get("xfail_reason"):
                extra += f'<div class="warn">{e(r["xfail_reason"])}</div>'
            if r.get("page_errors"):
                extra += '<div class="warn"><b>JavaScript errors on the page:</b><br>' + "<br>".join(e(x) for x in r["page_errors"][:10]) + "</div>"
            if r.get("console_errors"):
                extra += '<div class="warn"><b>Console errors:</b><br>' + "<br>".join(e(x) for x in r["console_errors"][:10]) + "</div>"
            video = f'<video controls preload="none" src="{e(r["video"])}"></video>' if r.get("video") else '<span class="note">No video</span>'
            tags = "".join(f'<span class="tag">@{e(t)}</span>' for t in r.get("tags", []))
            search = " ".join([r["scenario"], fname, " ".join(r.get("tags", []))] + [s["text"] for s in r["steps"]]).lower()
            scen.append(
                f'<details class="sc" data-status="{r["outcome"]}" data-search="{e(search)}"{" open" if r["outcome"] in ("failed", "error") else ""}>'
                f'<summary>{badge(r["outcome"])}<span class="name">{e(r["scenario"])}{tags}</span>'
                f'<span class="dur">{r.get("viewport") or ""} &middot; {fmt_dur(r.get("duration", 0))}</span></summary>'
                f'<div class="body"><ol class="steps">{"".join(steps_html)}</ol>{extra}'
                f'<div class="media">{video}<div class="note">Last page: {e(r.get("url") or "-")}<br>Test id: <code>{e(r["nodeid"])}</code></div></div></div></details>'
            )
        desc = f'<div class="fdesc">{e(rs[0].get("feature_description", ""))}</div>' if rs[0].get("feature_description") else ""
        parts.append(
            f'<details class="feature"{" open" if bad else ""}><summary>{badge("failed" if bad else "passed")} {e(fname)} '
            f'<small>{e(ffile)} &middot; {fc["passed"]}/{fc["total"]} passed</small></summary>{desc}{"".join(scen)}</details>'
        )
    body = f'<div class="cards">{cards}</div>{bar(c)}{toolbar}' + "".join(parts) + (
        "" if recs else "<p>No scenarios ran. Check the CI log.</p>"
    )
    (out / "index.html").write_text(page(f"E2E {sha} - ShowIsHere", head, body, JS), encoding="utf-8")
    print(f"report: {out / 'index.html'}  ({c['passed']}/{c['total']} passed)")


# ---- index of runs -----------------------------------------------------------------------
def build_index(a) -> None:
    root = Path(a.reports)
    runs_dir = root / "runs"
    runs_dir.mkdir(parents=True, exist_ok=True)
    runs = []
    for d in runs_dir.iterdir():
        f = d / "summary.json"
        if d.is_dir() and f.exists():
            runs.append(json.loads(f.read_text(encoding="utf-8")))
    runs.sort(key=lambda r: r.get("started", 0), reverse=True)
    for old in runs[a.keep:]:
        shutil.rmtree(runs_dir / old["id"], ignore_errors=True)
    runs = runs[: a.keep]
    # Screenshots and videos are large: keep them only for the newest runs.
    for r in runs[a.keep_media:]:
        if r.get("media_pruned"):
            continue
        d = runs_dir / r["id"]
        shutil.rmtree(d / "artifacts", ignore_errors=True)
        r["media_pruned"] = True
        (d / "summary.json").write_text(json.dumps(r, indent=1), encoding="utf-8")
        idx = d / "index.html"
        if idx.exists():
            note = ('<div class="warn" style="margin-bottom:14px">Screenshots and videos of this older run were removed to save space'
                    + (f'; the CI run keeps them as a downloadable artifact for 14 days: <a href="{e(r["run_url"])}">CI run</a>' if r.get("run_url") else "")
                    + ".</div>")
            idx.write_text(idx.read_text(encoding="utf-8").replace('<div class="wrap">', '<div class="wrap">' + note, 1), encoding="utf-8")

    rows = []
    for r in runs:
        c = r["counts"]
        when = dt.datetime.fromtimestamp(r.get("started") or 0, dt.timezone.utc)
        sha = (r.get("sha") or "")[:7]
        commit = f'<a href="{e(a.repo_url)}/commit/{e(r["sha"])}"><code>{e(sha)}</code></a>' if a.repo_url and r.get("sha") else f"<code>{e(sha)}</code>"
        status = "failed" if c.get("failed_all") else "passed"
        rows.append(
            f'<tr><td>{badge(status)}</td><td><a href="runs/{e(r["id"])}/">{when:%d %b %Y %H:%M}</a></td><td>{commit} {e((r.get("message") or "")[:90])}</td>'
            f'<td>{bar(c, "mini")} {c.get("passed", 0)}/{c.get("total", 0)}</td><td>{c.get("failed_all", 0)}</td><td>{c.get("xfailed", 0)}</td>'
            f'<td>{fmt_dur(r.get("duration", 0))}</td><td>{f"<a href={chr(34)}{e(r["run_url"])}{chr(34)}>log</a>" if r.get("run_url") else ""}</td></tr>'
        )
    head = '<header><h1>ShowIsHere &middot; end-to-end test reports</h1><p>Every deployment of the site runs the BDD scenarios in <code>e2e/features</code> against the live page. Open a run to see each step with its screenshot and a video of every scenario.</p></header>'
    body = (
        "<table><tr><th>Result</th><th>Run (UTC)</th><th>Commit</th><th>Passed</th><th>Failed</th><th>Known bugs</th><th>Time</th><th>CI</th></tr>"
        + "".join(rows) + "</table>" if rows else "<p>No runs yet.</p>"
    )
    (root / "index.html").write_text(page("E2E reports - ShowIsHere", head, body), encoding="utf-8")
    latest = root / "latest"
    latest.mkdir(exist_ok=True)
    target = f"../runs/{runs[0]['id']}/" if runs else "../"
    (latest / "index.html").write_text(
        f'<!doctype html><meta http-equiv="refresh" content="0;url={target}"><a href="{target}">Latest report</a>', encoding="utf-8"
    )
    print(f"index: {root / 'index.html'} ({len(runs)} runs)")


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run")
    r.add_argument("--results", required=True)
    r.add_argument("--out", required=True)
    r.add_argument("--title", default="ShowIsHere")
    r.add_argument("--sha", default="")
    r.add_argument("--message", default="")
    r.add_argument("--run-url", default="")
    r.add_argument("--site-url", default="")
    i = sub.add_parser("index")
    i.add_argument("--reports", required=True)
    i.add_argument("--keep", type=int, default=20)
    i.add_argument("--keep-media", type=int, default=3)
    i.add_argument("--repo-url", default="")
    a = ap.parse_args()
    build_run(a) if a.cmd == "run" else build_index(a)


if __name__ == "__main__":
    main()
