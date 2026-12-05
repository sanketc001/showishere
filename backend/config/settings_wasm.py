"""Settings used when the API runs inside the browser (Pyodide / WebAssembly)."""
import os

os.environ.setdefault("DEBUG", "False")

from .settings import *  # noqa: E402,F401,F403

DEBUG = False
ALLOWED_HOSTS = ["*"]
SECRET_KEY = os.environ.get("SECRET_KEY", "showishere-browser-runtime-signing-key-2026")

INSTALLED_APPS = [a for a in INSTALLED_APPS if a not in ("corsheaders", "whitenoise.runserver_nostatic")]  # noqa: F405
MIDDLEWARE = [m for m in MIDDLEWARE if "whitenoise" not in m and "corsheaders" not in m]  # noqa: F405

DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": os.environ.get("SIH_DB", "/data/db.sqlite3")}}

STATIC_URL = os.environ.get("SIH_STATIC_URL", "/django-static/")
STATIC_ROOT = os.environ.get("SIH_STATIC_ROOT") or None
STORAGES = {
    "default": {"BACKEND": "config.wasm_storage.InlineMediaStorage"},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}
MEDIA_ROOT = os.environ.get("SIH_MEDIA", "/data/media")

SECURE_PROXY_SSL_HEADER = None
SESSION_COOKIE_SECURE = False
CSRF_COOKIE_SECURE = False
PASSWORD_HASHERS = [
    "config.hashers.BrowserPBKDF2PasswordHasher",
    "django.contrib.auth.hashers.PBKDF2PasswordHasher",
]
EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
OTP_DEMO_MODE = True
LOGGING = {"version": 1, "disable_existing_loggers": True, "handlers": {}, "root": {"level": "ERROR"}}

BROWSER_RUNTIME = True
DEBUG_PROPAGATE_EXCEPTIONS = os.environ.get("SIH_PROPAGATE") == "1"
