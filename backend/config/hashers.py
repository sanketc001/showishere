from django.contrib.auth.hashers import PBKDF2PasswordHasher


class BrowserPBKDF2PasswordHasher(PBKDF2PasswordHasher):
    """PBKDF2 with a lower work factor, used by the in-browser runtime where
    hashing runs single-threaded in WebAssembly."""

    algorithm = "pbkdf2_sha256_b"
    iterations = 60_000
