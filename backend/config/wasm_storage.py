"""Media storage for the in-browser runtime.

Uploaded files live in the browser's IndexedDB-backed filesystem, which an
<img> tag cannot reach, so URLs are returned as data: URIs. Images are
downscaled on save to keep payloads small.
"""
import base64
import io
import mimetypes

from django.core.files.base import ContentFile
from django.core.files.storage import FileSystemStorage

MAX_SIDE = 1280


class InlineMediaStorage(FileSystemStorage):
    def _save(self, name, content):
        ctype = mimetypes.guess_type(name)[0] or ""
        if ctype.startswith("image/") and not ctype.endswith("svg+xml"):
            try:
                from PIL import Image

                content.seek(0)
                img = Image.open(content)
                img.thumbnail((MAX_SIDE, MAX_SIDE))
                buf = io.BytesIO()
                if img.mode in ("RGBA", "P", "LA"):
                    img.save(buf, format="PNG", optimize=True)
                    name = name.rsplit(".", 1)[0] + ".png"
                else:
                    img.convert("RGB").save(buf, format="JPEG", quality=82)
                    name = name.rsplit(".", 1)[0] + ".jpg"
                content = ContentFile(buf.getvalue())
            except Exception:
                content.seek(0)
        return super()._save(name, content)

    def url(self, name):
        if not name:
            return ""
        try:
            with self.open(name, "rb") as f:
                data = f.read()
        except OSError:
            return ""
        ctype = mimetypes.guess_type(name)[0] or "application/octet-stream"
        return f"data:{ctype};base64,{base64.b64encode(data).decode()}"
