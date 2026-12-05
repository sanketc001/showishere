"""Build the in-browser backend bundle for static hosting.

Produces, inside the target directory:
  py/backend.zip   application source
  py/db.sqlite3    migrated + seeded database
  py/wheels/*.whl  pure-Python dependencies
  py/manifest.json version info read by the web worker
  django-static/   collected static files (admin assets, seed images)

Usage: python build_browser_bundle.py ../frontend/public
"""
import hashlib
import json
import os
import shutil
import subprocess
import sys
import zipfile
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SKIP_DIRS = {".venv", "__pycache__", "media", "staticfiles", "static", "node_modules"}
WHEELS = [
    "Django", "djangorestframework", "djangorestframework_simplejwt", "PyJWT", "asgiref", "sqlparse",
    "django-filter", "dj-database-url", "qrcode", "reportlab", "openpyxl", "et_xmlfile", "tzdata",
    "charset-normalizer",
]


def pinned():
    pins = {}
    for line in (ROOT / "requirements.txt").read_text().splitlines():
        if "==" in line:
            name, ver = line.strip().split("==")
            pins[name.lower().replace("_", "-")] = ver
    return pins


def main(target):
    target = Path(target).resolve()
    py = target / "py"
    static = target / "django-static"
    for d in (py, static):
        shutil.rmtree(d, ignore_errors=True)
    (py / "wheels").mkdir(parents=True)

    env = dict(os.environ, DJANGO_SETTINGS_MODULE="config.settings_wasm", SIH_DB=str(py / "db.sqlite3"),
               SIH_STATIC_ROOT=str(static), SIH_MEDIA=str(py / "_media"))
    run = lambda *a: subprocess.run([sys.executable, "manage.py", *a], cwd=ROOT, env=env, check=True)
    run("migrate", "--no-input", "-v", "0")
    run("seed")
    run("collectstatic", "--no-input", "-v", "0")
    shutil.rmtree(py / "_media", ignore_errors=True)

    with zipfile.ZipFile(py / "backend.zip", "w", zipfile.ZIP_DEFLATED) as zf:
        for path in ROOT.rglob("*"):
            rel = path.relative_to(ROOT)
            if any(part in SKIP_DIRS for part in rel.parts) or path.is_dir():
                continue
            if path.suffix in (".py", ".html", ".txt") and rel.name not in ("build_browser_bundle.py",):
                zf.write(path, rel.as_posix())

    pins = pinned()
    specs = [f"{w}=={pins[w.lower().replace('_', '-')]}" if w.lower().replace("_", "-") in pins else w for w in WHEELS]
    subprocess.run([
        sys.executable, "-m", "pip", "download", "--no-deps", "--only-binary=:all:", "--python-version", "3.12",
        "--platform", "any", "--implementation", "py", "-q", "-d", str(py / "wheels"), *specs,
    ], check=True)

    h = hashlib.sha1()
    for f in sorted(py.rglob("*")):
        if f.is_file():
            h.update(f.read_bytes())
    dh = hashlib.sha1()
    for f in sorted(list(ROOT.glob("*/migrations/*.py")) + list(ROOT.glob("catalog/management/commands/seed*.py"))):
        dh.update(f.read_bytes())
    manifest = {
        "version": h.hexdigest()[:12],
        "data_version": dh.hexdigest()[:12],
        "seed_date": date.today().isoformat(),
        "wheels": sorted(p.name for p in (py / "wheels").glob("*.whl")),
    }
    (py / "manifest.json").write_text(json.dumps(manifest, indent=2))
    print("bundle", manifest["version"], len(manifest["wheels"]), "wheels")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "../frontend/public")
