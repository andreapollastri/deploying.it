"""Offline checks for generated pages, discovery and sharing metadata."""
import json
import struct
from html.parser import HTMLParser
from pathlib import Path
from pipelines import CI, COMPOSE
from handbook import PROJECTS, read_articles
from urllib.parse import urljoin
from xml.etree import ElementTree

BASE = "https://deploying.it/"


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.meta = {}
        self.links = []
        self.ids = set()
        self.headings = 0
        self.title = self.schema = self.current = ""
        self.feed(path.read_text())
        self.close()

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if "id" in values:
            assert values["id"] not in self.ids, values["id"]
            self.ids.add(values["id"])
        if tag == "meta" and "content" in values:
            self.meta[values.get("property", values.get("name"))] = values["content"]
        if tag == "link" and values.get("rel") == "canonical":
            assert "canonical" not in self.meta
            self.meta["canonical"] = values["href"]
        if tag == "h1":
            self.headings += 1
        if tag == "title":
            self.current = "title"
        if tag == "script" and values.get("type") == "application/ld+json":
            self.current = "schema"
        if tag == "a":
            self.links.append(values["href"])
        if tag in ("script", "link", "img"):
            asset = values.get("src", values.get("href", ""))
            if asset.startswith("/"):
                assert Path(asset.lstrip("/")).is_file(), asset

    def handle_data(self, text):
        if self.current:
            setattr(self, self.current, getattr(self, self.current) + text)

    def handle_endtag(self, tag):
        if tag in ("title", "script"):
            self.current = ""


urls = [e.text for e in ElementTree.parse("sitemap.xml").findall(".//{*}loc")]
pages = {BASE + ("" if p.parent == Path(".") else p.parent.as_posix() + "/"): Page(p)
         for p in Path(".").rglob("index.html") if "node_modules" not in p.parts}
assert sorted(pages) == sorted(urls)
assert "Sitemap: " + BASE + "sitemap.xml" in Path("robots.txt").read_text()
assert "noindex" in Page(Path("404.html")).meta["robots"]
assert len({p.title for p in pages.values()}) == len(urls)
for field in ("description", "og:image"):
    assert len({p.meta[field] for p in pages.values()}) == len(urls)
edges = {}
for url, page in pages.items():
    meta = page.meta
    assert page.headings == 1 and page.title and meta["description"], url
    assert "noindex" not in meta["robots"]
    assert meta["canonical"] == url == meta["og:url"]
    assert meta["twitter:card"] == "summary_large_image"
    for field in ("image", "image:alt", "title", "description"):
        assert meta["og:" + field] == meta["twitter:" + field]
    assert meta["og:image"].startswith(BASE)
    image = Path(meta["og:image"][len(BASE):]).read_bytes()
    assert image[:4] == b"\x89PNG" and struct.unpack(">II", image[16:24]) == (1200, 630)
    graph = json.loads(page.schema)["@graph"]
    assert any(node["@type"] == "WebPage" and node["url"] == url for node in graph)
    if url != BASE:
        trail = next(node for node in graph if node["@type"] == "BreadcrumbList")
        assert trail["itemListElement"][-1]["item"] == url
    edges[url] = set()
    for href in page.links:
        target = urljoin(url, href)
        if not target.startswith(BASE):
            continue
        path, _, fragment = target.partition("#")
        assert path in pages, (url, href)
        if fragment and fragment not in pages[path].ids:
            profiles = CI if path.endswith("/github-actions-generator/") else COMPOSE if path.endswith("/docker-compose-generator/") else {}
            stack = "static-html" if fragment == "static-site" else fragment
            assert fragment in profiles or (BASE + "stacks/" + stack + "/" in pages and "generator/" in path), href
        edges[url].add(path)
seen = {BASE}
for _ in range(3):
    seen |= set().union(*(edges[url] for url in seen))
assert seen == set(pages), set(pages) - seen
print(f"{len(pages)} pages reachable from home. Metadata, links, sitemap and PNG checks passed.")

directory = pages[BASE + "guides/"]
listed = {link for link in directory.links if link.startswith("/guides/")}
expected = {url[len(BASE)-1:] for url in pages if "/guides/" in url}
assert expected == listed, expected ^ listed
for entry in read_articles():
    article = pages[BASE + "guides/" + entry["slug"] + "/"]
    assert entry["target"] in article.links
    body = (Path("guides") / entry["slug"] / "index.html").read_text().split("<article", 1)[1].split("</article>", 1)[0]
    assert all(f'href="{PROJECTS[product]}"' in body for product in entry["products"])
print(f"{len(expected)-1} guides in the directory. All mapped project links present.")
