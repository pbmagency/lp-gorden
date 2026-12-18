"""Package the C5 Scalev export as an editable WordPress page plugin."""

import hashlib
import html
import json
import os
from pathlib import Path
import re
import subprocess
from html.parser import HTMLParser
from tempfile import TemporaryDirectory
from urllib.parse import parse_qs, urlsplit
from zipfile import ZIP_DEFLATED, ZipFile


FOLDER = Path(__file__).resolve().parent
REPO = FOLDER.parents[1]
SCALEV = REPO / "scalev/c5-lp"
GROUPS = {
    "umum": "Umum, SEO dan WhatsApp",
    "hero": "Hero",
    "katalog": "Katalog",
    "manfaat": "Manfaat",
    "portofolio": "Portofolio dan ulasan",
    "proses": "Proses",
    "faq": "FAQ",
    "footer": "Footer dan elemen lainnya",
    "images": "Gambar dan ikon",
}


class ContentFields(HTMLParser):
    """Replace text nodes while preserving the original layout and markup."""

    voids = set("area base br col embed hr img input link meta param source track wbr".split())

    def __init__(self, markup, fields):
        super().__init__(convert_charrefs=False)
        self.markup = markup
        self.fields = fields
        self.line_starts = [0] + [match.end() for match in re.finditer("\n", markup)]
        self.stack = []
        self.spans = []
        self.text_start = None
        self.feed(markup)
        self.flush_text(len(markup))

    def position(self):
        line, column = self.getpos()
        return self.line_starts[line - 1] + column

    def handle_data(self, data):
        if self.text_start is None:
            self.text_start = self.position()

    handle_entityref = handle_data
    handle_charref = handle_data

    def handle_starttag(self, tag, attrs):
        self.flush_text(self.position())
        if tag not in self.voids:
            self.stack.append((tag, dict(attrs)))

    def handle_startendtag(self, tag, attrs):
        self.flush_text(self.position())

    def handle_endtag(self, tag):
        self.flush_text(self.position())
        for index in range(len(self.stack) - 1, -1, -1):
            if self.stack[index][0] == tag:
                del self.stack[index:]
                break

    def handle_comment(self, data):
        self.flush_text(self.position())

    def flush_text(self, end):
        if self.text_start is None:
            return
        start, self.text_start = self.text_start, None
        if any(tag in {"svg", "script", "style"} for tag, _ in self.stack):
            return
        raw = self.markup[start:end]
        text = html.unescape(raw.strip())
        if not any(c.isalpha() or c.isnumeric() for c in text):
            return
        group = next((attrs.get("id") for tag, attrs in reversed(self.stack)
                      if tag in {"section", "footer"}), "footer")
        group = group if group in GROUPS else "footer"
        leading = len(raw) - len(raw.lstrip())
        trailing = len(raw.rstrip())
        token = add_field(self.fields, group, "text", text, text)
        self.spans.append((start + leading, start + trailing, token))

    def render(self):
        result = self.markup
        for start, end, token in reversed(self.spans):
            result = result[:start] + token + result[end:]
        return result


def add_field(fields, group, kind, label, default, key=None):
    if key is None:
        digest = hashlib.sha256(f"{group}:{kind}:{default}".encode()).hexdigest()[:16]
        key = f"{group}_{digest}"
    fields[key] = {"group": group, "type": kind, "label": label, "default": default}
    return f"__C5_FIELD_{key}__"


def package(export_dir):
    document = (export_dir / "c5-lp-preview.html").read_text(encoding="utf-8")
    html_head, body = document.split("<div id=\"c5-landing\">", 1)
    body, scripts = body.rsplit("</div>\n<script>", 1)
    analytics, marketing = scripts.split("</script>\n", 1)
    marketing, tail = marketing.rsplit("</body>", 1)
    head, tail_start = html_head.split("</head>", 1)
    gtm = re.search(r"<script>[\s\S]+?</script>", head).group()
    noscript = re.search(r"<noscript>[\s\S]+?</noscript>", tail_start).group()
    head = head.replace(gtm, "__C5_GTM__").replace('lang="id"', 'lang="__C5_LANG__"')
    fields = {}
    add_field(fields, "umum", "phone", "Nomor WhatsApp utama (format 628…)", "6285860525758", "phone")
    add_field(fields, "umum", "toggle", "Aktifkan tracking publik C5", "1", "tracking")
    for pattern, key, label in (
        (r"(<title>)([^<]+)(</title>)", "seo_title", "Judul SEO"),
        (r'(<meta name="description" content=")([^"]+)(")', "seo_description", "Deskripsi SEO"),
    ):
        head = re.sub(pattern, lambda m: m[1] + add_field(
            fields, "umum", "text", label, html.unescape(m[2]), key) + m[3], head, count=1)

    body = ContentFields(body, fields).render()

    def link(match):
        url = html.unescape(match[1])
        parts = urlsplit(url)
        message = parse_qs(parts.query).get("text", [""])[0]
        label = f"WhatsApp — {message or 'tanpa pesan bawaan'}" if parts.hostname == "wa.me" else url
        token = add_field(fields, "umum", "link", label, url)
        return f'href="{token}"'

    body = re.sub(r'href="(https?://[^"]+)"', link, body)
    page = (head + "</head>\n<body>\n__C5_NOSCRIPT__\n"
            '<div id="c5-landing"__C5_PREVIEW__>' + body
            + '\n</div>\n<script src="__C5_JS__" defer></script>\n__C5_MARKETING__\n</body>' + tail)

    map_file = REPO / os.getenv("C5_IMAGE_MAP", str(SCALEV / "scalev-images.json"))
    mapping = json.loads(map_file.read_text(encoding="utf-8"))
    image_files = []
    for src in sorted((export_dir / "images").iterdir()):
        variants = {f"images/{src.name}", mapping.get(src.name, "")} - {""}
        if not any(url in page for url in variants):
            continue
        token = add_field(fields, "images", "image", src.name, src.name)
        for url in variants:
            page = page.replace(url, token)
        image_files.append(src)
    if "cdn.scalev.com" in page or re.search(r'["\'(]images/', page):
        raise RuntimeError("Some C5 images were not packaged.")

    output = FOLDER / "output"
    output.mkdir(exist_ok=True)
    filename = output / "c5-gorden-wordpress.zip"
    with ZipFile(filename, "w", ZIP_DEFLATED) as plugin:
        for file in sorted((FOLDER / "plugin").glob("*")):
            plugin.write(file, f"c5-gorden/{file.name}")
        for file in image_files:
            plugin.write(file, f"c5-gorden/assets/images/{file.name}")
        for name, value in {
            "page.html": page,
            "page.js": analytics + "\n",
            "gtm.html": gtm,
            "noscript.html": noscript,
            "marketing.html": marketing,
            "fields.json": json.dumps({"groups": GROUPS, "fields": fields}, ensure_ascii=False),
        }.items():
            plugin.writestr(f"c5-gorden/assets/{name}", value)
    print(f"{filename} ({len(fields)} fields, {len(image_files)} images)")


if __name__ == "__main__":
    with TemporaryDirectory(prefix="c5-wordpress-") as temp:
        subprocess.run(
            ["node", str(SCALEV / "build.mjs"), "--preview"],
            cwd=REPO,
            env={**os.environ, "C5_OUTPUT_DIR": temp},
            check=True,
        )
        package(Path(temp))
