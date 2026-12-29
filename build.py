"""Regenerate the static pages after editing shared content."""
from pathlib import Path
import json
tools=[
('dockerfile-generator','Dockerfile Generator','Build a Dockerfile for Node.js, Python, Go or a static site.','Dockerfile','Choose a runtime, set your port and download a Dockerfile with a matching .dockerignore.','Place both files in the project root. Build with docker build -t my-app . and map the container port when you run it.','https://docs.docker.com/reference/dockerfile/'),
('nginx-config-generator','Nginx Config Generator','Configure a reverse proxy or serve static files with Nginx.','site.conf','Generate an Nginx server block with optional HTTPS, WebSockets and single-page app routing.','Install this server block inside the http context, usually in /etc/nginx/conf.d/. Check the paths and run nginx -t before reloading.','https://nginx.org/en/docs/'),
('github-actions-generator','GitHub Actions Generator','Create a CI workflow to test your app or build a Docker image.','ci.yml','Generate a GitHub Actions workflow for Node.js, Python, Go or Docker with optional publishing to GHCR.','Add the workflow to .github/workflows/ci.yml. Review its permissions and try a pull request before merging.','https://docs.github.com/actions'),
('production-checklist','Production Checklist','Track security, backups and monitoring before you go live.','checklist.md','Review your release step by step and export a Markdown record of your progress.','Review these checks with your team for each release. Adapt the exported list to your infrastructure and risk profile.','https://sre.google/sre-book/reliable-product-launches/')]
icons=['<path d="M2 12h16q2 0 3-2c-1-2-1-3 0-5q3 2 3 4h3q-1 4-5 4-3 8-11 8-8 0-9-9M4 8h3v3H4zm4 0h3v3H8zm4 0h3v3h-3zm4 0h3v3h-3zM8 4h3v3H8zm4 0h3v3h-3zm0-4h3v3h-3z"/>','<path d="M14 0 25 6v12l-11 6-11-6V6Z"/><path d="M9 17V7l10 10V7" stroke="#101716" stroke-width="2.6" fill="none" stroke-linejoin="round" stroke-linecap="round"/>','<g stroke="currentColor" stroke-width="2" fill="none"><circle cx="7" cy="6" r="4"/><circle cx="21" cy="6" r="4"/><circle cx="21" cy="19" r="4"/><path d="M11 6h6M7 10v5q0 4 4 4h6"/></g><path d="M6 4v4l3-2Z"/>','<path d="M4 4h5v2H5v15h15V6h-3V4h6v19H3V4zm6-3h6v5h-6Z"/><path d="m8 13 3 3 6-6" fill="none" stroke="currentColor" stroke-width="2.5"/>']
def icon(i):return f'<svg class="symbol c{i}" viewBox="0 0 28 24" fill="currentColor" aria-hidden="true">{icons[i]}</svg>'
repo='https://github.com/andreapollastri/deploying.it'
github=f'<a class="git" href="{repo}"><img width="19" height="19" src="/github.svg" alt="">GitHub</a>'
brand='<a class="brand" href="/"><img src="/rocket.svg" alt="" width="34" height="34"><span>deploying<span class="lime">.it</span></span></a>'
nav=f'<header><nav class="wrap">{brand}<div class="links" id="links"><a href="/#tools">Tools</a><a href="/#how">How it works</a><a href="/#faq">FAQ</a></div>{github}<button id="menu" aria-label="Toggle navigation" aria-controls="links" aria-expanded="false">☰</button></nav></header>'
footer=f'<footer><div class="wrap">{brand}<span>Made by <a href="https://web.ap.it">Andrea Pollastri</a></span><a href="https://github.com/andreapollastri"><img src="/github.svg" width="17" alt=""> Github</a></div></footer>'
links=''.join(f'<a href="/{t[0]}/">{icon(i)}{t[1]}</a>' for i,t in enumerate(tools))
def page(slug,title,desc,body):
 path=Path(slug)
 path.mkdir(exist_ok=True)
 url='https://deploying.it/'+(slug+'/' if slug else '')
 data={'@context':'https://schema.org','@type':'WebApplication' if slug else 'WebSite','url':url,'name':title,'description':desc,'inLanguage':'en'}
 if slug:data.update(applicationCategory='DeveloperApplication',operatingSystem='Any',offers={'@type':'Offer','price':'0','priceCurrency':'USD'})
 (path/'index.html').write_text(f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} | Deploying.it</title><meta name="description" content="{desc}"><link rel="canonical" href="{url}">
<meta property="og:url" content="{url}"><meta property="og:type" content="website"><meta property="og:site_name" content="Deploying.it"><meta property="og:title" content="{title}"><meta property="og:description" content="{desc}"><meta property="og:image" content="https://deploying.it/social.png"><meta property="og:image:alt" content="Deploying.it — Free deployment tools for developers"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">{json.dumps(data)}</script>
<link rel="icon" href="/rocket.svg"><link rel="preload" as="font" href="/inter.woff2" crossorigin><link rel="stylesheet" href="/style.css">
{('<script defer src="/jszip.min.js"></script><script defer src="/tools.js"></script>' if slug else '<link rel="preload" href="/launch.png" as="image">')}
<script defer src="/nav.js"></script></head><body>{nav}<main>{body}</main>{footer}</body></html>''')
cards=''.join(f'<a class="card" href="/{t[0]}/">{icon(i)}<h3>{t[1]}</h3><p>{t[2]}</p></a>' for i,t in enumerate(tools))
page('','Free Deployment Tools for Developers','Generate Dockerfiles, Nginx configs and GitHub Actions workflows. Track your production checklist. Free tools that run entirely in your browser.',f'''
<section class="hero"><div class="wrap">
<div class="tag"><i></i>Free &amp; open source</div>
<h1>From code to<br><span class="lime">production.</span></h1>
<p>Generate Dockerfiles, Nginx configs and GitHub Actions workflows. Check your setup before you ship.</p>
<div class="actions"><a class="primary" href="#tools"><svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor"><path d="M1 1h7v7H1zm9 0h7v7h-7zM1 10h7v7H1zm9 0h7v7h-7z"/></svg>Explore tools</a><a class="secondary" href="#how">How it works</a></div></div></section>
<div class="wrap">
<section id="tools"><h2>Deployment tools<span class="lime">.</span></h2><div class="cards">{cards}</div></section>
<section class="info" id="how"><h2>How it works<span class="lime">.</span></h2><div><h3>Choose a tool</h3><p>Start with your app container, web server or CI workflow. Each generator works independently.</p><h3>Preview every change</h3><p>Choose your settings and read the generated file alongside them. Check the project requirements under the form.</p><h3>Download and test</h3><p>Copy the result or download a ZIP. Test in staging, then work through the <a href="/production-checklist/">production checklist</a>.</p></div></section>
<section class="info" id="faq"><h2>FAQ<span class="lime">.</span></h2><div>
<details><summary>Where does my data go?</summary><p>Configuration values stay in the current page. Checklist progress is saved in this browser when local storage is available. You never need to paste credentials.</p></details>
<details><summary>Does this deploy my application?</summary><p>You get configuration files to review and run in your own environment. The site has no access to your servers or repositories.</p></details>
<details><summary>Can I use the files commercially?</summary><p>Yes. The project is MIT licensed. You can adapt the generated files for personal or commercial projects.</p></details>
<details><summary>How can I suggest another stack?</summary><p>Open an <a href="{repo}/issues">issue on GitHub</a> with your runtime, package manager and build steps.</p></details></div></section></div>''')
for i,(slug,name,short,file,desc,help,docs) in enumerate(tools):
 page(slug,name,desc,f'''<div class="wrap workspace" data-tool="{i}"><a href="/#tools" class="back">All tools</a><h1>{icon(i)}{name}</h1><p>{desc}</p>
<div class="editor"><section class="settings"><h2>{'Release checks' if i==3 else 'Configuration'}</h2><form></form><p id="note"></p></section>
<section class="preview"><div class="bar"><span id="filename">{file}</span><button id="copy">Copy</button></div><pre tabindex="0"><code></code></pre>
<div class="downloads"><button id="download" class="primary">Download file</button><button id="zip" class="secondary">Download ZIP</button></div><small id="status" role="status"></small></section></div>
<noscript>Enable JavaScript to use this tool.</noscript>
<section class="guide"><h2>Using your {file}</h2><p>{help}</p><a href="{docs}">Read the documentation</a></section>
<div class="others">{links.replace(f'<a href="/{slug}/">{icon(i)}{name}</a>','')}</div></div>''')
Path('404.html').write_text('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Not found | Deploying.it</title><link rel="stylesheet" href="/style.css"><main class="wrap workspace"><h1>Page not found.</h1><a class="primary" href="/">Explore tools</a></main></html>')
Path('sitemap.xml').write_text('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+''.join('<url><loc>https://deploying.it/'+s+'</loc></url>\n' for s in ['']+[t[0]+'/' for t in tools])+'</urlset>')
