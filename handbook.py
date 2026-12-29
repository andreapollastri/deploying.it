"""Generate the deployment library from the curated handbook and existing articles."""
from html import escape
from pathlib import Path
import re

PROJECTS = {
    "Cipi": "https://cipi.sh/",
    "Cipi Desktop": "https://desktop.cipi.sh/",
    "Checkpoint": "https://checkpoint.web.ap.it/",
    "Larapilot": "https://larapilot.web.ap.it/",
    "Partitura": "https://partitura.web.ap.it/",
    "Hub": "https://hub.web.ap.it/",
    "Johnny": "https://johnny.web.ap.it/",
    "Mario": "https://mario.web.ap.it/",
    "conn": "https://conn.web.ap.it/",
    "Boogle": "https://boogle.web.ap.it/",
    "Checkin": "https://checkin.web.ap.it/",
    "IndieStats": "https://indiestats.web.ap.it/",
    "Newsletter": "https://newsletter.web.ap.it/",
}

TOPICS = dict(Prepare="Planning & CI", Release="Deployments", Data="Data & storage",
              Operations="Monitoring & access", Delivery="Frameworks & email")


def read_articles():
    articles = []
    for block in Path("handbook.txt").read_text().strip().split("\n\n"):
        header, title, description, *lines, action = block.splitlines()
        slug, topic, top, bottom = header.removeprefix("@ ").split(" | ")
        target, label = action.removeprefix("! ").split(" | ")
        if not target.startswith("/"):
            target = "/github-actions-generator/#"+target
        products = [name for name in PROJECTS if f"[{name}]" in block]
        assert products and topic in TOPICS, slug
        articles.append(dict(slug=slug, title=title, description=description,
                             topic=topic, products=products, lines=lines,
                             target=target, label=label, cover=(top,bottom)))
    return articles


def inline(line):
    def link(m):
        label, url = m.groups()
        return f'<a href="{url or PROJECTS[label]}">{label}</a>'
    return re.sub(r'\[([^\]]+)\](?:\((https://[^)]+)\))?', link, escape(line))


def article_html(article, entries):
    output = []
    sections = []
    code = []
    for line in article["lines"] + [""]:
        if line.startswith("> "):
            code.append(escape(line[2:]))
            continue
        if code:
            output.append('<pre tabindex="0"><code>' + '\n'.join(code) + '</code></pre>')
            code = []
        if line.startswith("## "):
            title = escape(line[3:])
            anchor = re.sub('[^a-z0-9]+','-',line[3:].lower()).strip('-')
            sections.append(f'<a href="#{anchor}">{title}</a>')
            output.append(f'<h2 id="{anchor}">{title}</h2>')
        elif line:
            output.append(f'<p>{inline(line)}</p>')
    intro = output.pop(0)
    topic = article["topic"]
    related = [a for a in entries if a["slug"] != article["slug"]]
    related.sort(key=lambda a: (a["topic"] != topic, -len(set(a["products"]) & set(article["products"]))))
    links = ''.join(f'<a href="/guides/{a["slug"]}/">{escape(a["title"])}</a>' for a in related[:3])
    return f'''<article class="wrap reading">
<div class="crumb"><a href="/">Home</a> / <a href="/guides/">Guides</a> / {escape(TOPICS[topic])}</div>
<h1>{escape(article['title'])}</h1>
<p class="byline">By <a href="https://web.ap.it">Andrea Pollastri</a></p>
{intro}<div class="contents"><strong>On this page</strong>{''.join(sections)}</div>
{''.join(output)}
<a class="primary" href="{article['target']}">{escape(article['label'])}</a>
<aside><h2>Related guides</h2>{links}<a href="/guides/">All deployment guides</a></aside></article>'''


def library_html(entries):
    filters = ''.join(f'<button type="button" data-topic="{k}" aria-pressed="false">{escape(v)}</button>' for k,v in TOPICS.items())
    cards = []
    for a in entries:
        topic = a["topic"]
        tags = ' · '.join(a["products"])
        cards.append(f'''<a href="/guides/{a['slug']}/" class="lesson" data-group="{topic}">
<small>{escape(TOPICS[topic])}</small><h2>{escape(a['title'])}</h2>
<p>{escape(a['description'])}</p><span>{escape(tags)}</span></a>''')
    return f'''<div class="wrap workspace handbook"><div class="tag"><i></i>Developer handbook</div>
<h1>Deployment guides<span class="lime">.</span></h1>
<p>From the first local build to a production rollback. Find a task, a framework or a tool.</p>
<div id="find-guides" hidden><input type="search" id="guide-query" aria-label="Search guides" placeholder="Search guides, e.g. Cipi, Laravel, backups…">
<div class="stacks"><button type="button" data-topic="all" aria-pressed="true">All guides</button>{filters}</div>
<p role="status" id="matches"></p></div>
<div class="lessons">{''.join(cards)}</div>
<script defer src="/guides/filter.js"></script></div>'''
