"""Regenerate the static pages after editing shared content."""
from pathlib import Path
import json
from pipelines import CI, COMPOSE, GROUPS

def stack_key(name):
    return name.lower().replace(" ","-").replace(".","")

def chooser(index):
    if index not in (2,4):return ""
    items=CI if index==2 else COMPOSE
    if index==2:
        groups=GROUPS
    else:
        groups={'Local stacks':list(zip(COMPOSE,[
            'Laravel + MySQL + S3 + Elasticsearch + Redis','Laravel + PostgreSQL + Redis','Symfony + PostgreSQL + search',
            'WordPress + MariaDB + Redis','LEMP + Redis','Go + SPA + PostgreSQL','Rust + SPA + Redis']))}
    opts=''
    for group,recipes in groups.items():
        opts+=f'<optgroup label="{escape(group)}">'
        opts+=''.join(f'<option value="{k}">{escape(label)}</option>' for k,label in recipes)
        opts+='</optgroup>'
    return f'<label class="picker">Quick start<select id="template"><option value="">Custom settings</option>{opts}</select></label><script id="recipes" type="application/json">{json.dumps(items)}</script>'

def pipeline_links(group):
    return ''.join(f'<a href="/github-actions-generator/#{key}">{escape(label)}</a>' for key,label in GROUPS[group])

tools=[
('dockerfile-generator','Dockerfile Generator','Build images for PHP, Node.js, Python, Go, Rust and more.','Dockerfile','Choose a runtime, set your port and download a Dockerfile with a matching .dockerignore.','Place both files in the project root. Build with docker build -t my-app . and map the container port when you run it.','https://docs.docker.com/reference/dockerfile/'),
('nginx-config-generator','Nginx Config Generator','Configure PHP-FPM, reverse proxies and static sites.','site.conf','Generate an Nginx server block with optional HTTPS, WebSockets and single-page app routing.','Install this server block inside the http context, usually in /etc/nginx/conf.d/. Check the paths and run nginx -t before reloading.','https://nginx.org/en/docs/'),
('github-actions-generator','GitHub Actions Generator','Test Laravel with Checkpoint and deploy to Cipi after CI passes.','ci.yml','Generate a GitHub Actions workflow for Node.js, Python, Go or Docker with optional publishing to GHCR.','Save one workflow as .github/workflows/ci.yml. Review its permissions and try a pull request before merging. For Cipi, create a protected deployment environment first.','https://docs.github.com/actions'),
('production-checklist','Production Checklist','Track security, backups and monitoring before you go live.','checklist.md','Review your release step by step and export a Markdown record of your progress.','Review these checks with your team for each release. Adapt the exported list to your infrastructure and risk profile.','https://sre.google/sre-book/reliable-product-launches/')]
tools.append(('docker-compose-generator','Docker Compose Generator','Run Laravel with MySQL, Redis, local S3 and Elasticsearch.','compose.yaml','','Extract the complete ZIP alongside your app. Keep .env local and add it to .gitignore. Check docker compose config --quiet before starting.','https://docs.docker.com/compose/'))
icons=['<path d="M2 12h16q2 0 3-2c-1-2-1-3 0-5q3 2 3 4h3q-1 4-5 4-3 8-11 8-8 0-9-9M4 8h3v3H4zm4 0h3v3H8zm4 0h3v3h-3zm4 0h3v3h-3zM8 4h3v3H8zm4 0h3v3h-3zm0-4h3v3h-3z"/>','<path d="M14 0 25 6v12l-11 6-11-6V6Z"/><path d="M9 17V7l10 10V7" stroke="#101716" stroke-width="2.6" fill="none" stroke-linejoin="round" stroke-linecap="round"/>','<g stroke="currentColor" stroke-width="2" fill="none"><circle cx="7" cy="6" r="4"/><circle cx="21" cy="6" r="4"/><circle cx="21" cy="19" r="4"/><path d="M11 6h6M7 10v5q0 4 4 4h6"/></g><path d="M6 4v4l3-2Z"/>','<path d="M4 4h5v2H5v15h15V6h-3V4h6v19H3V4zm6-3h6v5h-6Z"/><path d="m8 13 3 3 6-6" fill="none" stroke="currentColor" stroke-width="2.5"/>']
icons.append('<path d="M14 1 1 7l13 6 13-6ZM1 12l13 6 13-6M1 17l13 6 13-6" stroke="currentColor" stroke-width="2" fill="none"/>')
def icon(i):return f'<svg class="symbol c{i}" viewBox="0 0 28 24" fill="currentColor" aria-hidden="true">{icons[i]}</svg>'
repo='https://github.com/andreapollastri/deploying.it'
github=f'<a class="git" href="{repo}"><img width="19" height="19" src="/github.svg" alt="">GitHub</a>'
brand='<a class="brand" href="/"><img src="/rocket.svg" alt="" width="34" height="34"><span>deploying<span class="lime">.it</span></span></a>'
nav=f'<header><nav class="wrap">{brand}<div class="links" id="links"><a href="/#tools">Tools</a><a href="/pipelines/">Pipelines</a><a href="/guides/cipi-deployment/">Cipi</a><a href="/guides/">Guides</a><a href="/#faq">FAQ</a></div>{github}<button id="menu" aria-label="Toggle navigation" aria-controls="links" aria-expanded="false">☰</button></nav></header>'
footer=f'<footer><div class="wrap">{brand}<span>Made by <a href="https://web.ap.it">Andrea Pollastri</a></span><a href="https://github.com/andreapollastri"><img src="/github.svg" width="17" alt=""> Github</a></div></footer>'
links=''.join(f'<a href="/{t[0]}/">{icon(i)}{t[1]}</a>' for i,t in enumerate(tools))
from html import escape
# The projects of the family, above the footer: family.js turns the list into a carousel.
family=json.loads(Path('family.json').read_text())
family_items=''.join(f"""<li><a href="{p['url']}" data-id="{p['id']}"{' aria-current="page"' if p['id']=='deploying' else ''} style="--fam:{p['color']};--tile:{p['tile']}"><img src="/family/{p['id']}.svg" alt="" width="30" height="30" loading="lazy"><span>{escape(p['name'])}</span> <small>{escape(p['tagline'])}</small></a></li>
""" for p in family)
family_band=f"""<section class="family" data-family aria-labelledby="family-title"><div class="wrap">
<div class="family-head"><div><div class="tag">The family · {len(family)} projects</div><h2 id="family-title">Tools for Laravel and PHP teams, made to work together<span class="lime">.</span></h2></div></div>
<ul class="family-list">
{family_items}</ul></div></section>"""
from content import GUIDES, STACKS
from handbook import read_articles, article_html, library_html, inline

new_articles = read_articles()
bridges = [
    ('Prepare', 'Docker', 'For a server build on [Cipi], compare its Node major and start command with the image. Use the same health path for both environments.'),
    ('Release', 'Nginx', 'When [Cipi] manages your virtual host, review the existing proxy settings before adding another server block for the same hostname.'),
    ('Prepare', 'GitHub Actions', 'Publishing an image to a registry and deploying a Git-backed app on [Cipi] are separate release paths. Choose which artifact is authoritative before automating promotion.'),
    ('Operations', 'Recovery', 'Use [Boogle] to compare issue groups with the release timestamp. Record the observed failure and the first healthy request after recovery.'),
    ('Data', 'Docker Compose', 'Before moving a MariaDB workload to [Mario], test an export and restore with the same character set, collation and SQL mode.'),
]
catalog = [
    dict(slug='cipi-deployment',title='Deploy to Cipi with GitHub Actions',topic='Release',products=['Cipi','Checkpoint'],description='Set up a protected release job, connect the Cipi API and verify the live app.'),
    dict(slug='zero-downtime',title='Zero-Downtime Deployment Examples with Cipi',topic='Release',products=['Cipi','Blue/green'],description='Keep the old release available while you test the new one. Compare atomic and blue/green rollouts.'),
    *new_articles,
    *[dict(**g,topic=topic,products=[tag,product]) for g,(topic,tag,_),product in zip(GUIDES,bridges,['Cipi','Cipi','Cipi','Boogle','Mario'])]
]


base = 'https://deploying.it/'
urls = []
examples = json.loads(Path('examples.json').read_text())
author = {'@type':'Person','name':'Andrea Pollastri','url':'https://web.ap.it/', 'sameAs':'https://github.com/andreapollastri'}
site = {'@type':'WebSite','@id':base+'#website','url':base,'name':'Deploying.it','inLanguage':'en','author':author}
titles = [
    'Free Dockerfile Generator for PHP, Node.js, Go & Rust',
    'Nginx Config Generator for Reverse Proxy & HTTPS',
    'GitHub Actions CI/CD Generator for PHP & Cipi',
    'Production Deployment Checklist – 12 Release Checks',
    'Docker Compose Generator for Full-Stack Apps'
]
descriptions = [
    'Generate Dockerfiles for PHP, Laravel, WordPress, Symfony, Rust, Go, Node.js, Python or static HTML. Preview and download a ZIP with .dockerignore.',
    'Generate an Nginx server block for PHP-FPM, a reverse proxy or a static site. Configure HTTPS, WebSockets and SPA routing, then download site.conf.',
    'Build GitHub Actions for PHP 8.4–8.6, Laravel, Go, Rust, Next.js and Nuxt. Add Checkpoint to Laravel PHP and deploy to Cipi after tests pass.',
    'Check 12 production deployment tasks covering secrets, TLS, backups, rollback and monitoring. Save progress locally and export a Markdown checklist.',
    'Build local Laravel and PHP stacks with MySQL, Redis, S3Mock and Elasticsearch. Generate Compose files for Go, Rust, frontend and static apps.'
]

def page(slug,title,desc,body,kind='home',index=None):
    path=Path(slug)
    path.mkdir(parents=True,exist_ok=True)
    url=base+(slug+'/' if slug else '')
    urls.append(url)
    is_tool=kind=='tool'
    is_guide=kind=='guide'
    headline=title
    name=tools[index][1] if is_tool else title
    if is_tool:
        title=titles[index]
        desc=descriptions[index]
    image=base+('share/'+path.name+'.png' if slug else 'social.png')
    image_alt='Deploying.it — '+name+'. A pixel art rocket against a starry sky.'
    webpage={'@type':'WebPage','@id':url+'#page','url':url,'name':title,'description':desc,
             'isPartOf':{'@id':site['@id']},'inLanguage':'en','image':image}
    graph=[site,webpage]
    if slug:
        trail=[('Home',base)]
        if is_guide and index is None:
            trail.append(('Guides',base+'guides/'))
        elif is_guide:
            trail.append((tools[index][1],base+tools[index][0]+'/'))
        trail.append((name,url))
        crumbs={'@type':'BreadcrumbList','@id':url+'#breadcrumbs','itemListElement':[
            {'@type':'ListItem','position':pos,'name':label,'item':href}
            for pos,(label,href) in enumerate(trail,1)]}
        graph.append(crumbs)
        webpage['breadcrumb']={'@id':crumbs['@id']}
        entity={'@id':url+'#main','url':url,'name':name,'description':desc,'inLanguage':'en',
                'author':author,'image':image,'mainEntityOfPage':{'@id':webpage['@id']}}
        if is_tool:
            entity.update({'@type':'WebApplication','applicationCategory':'DeveloperApplication',
                'operatingSystem':'Any','browserRequirements':'JavaScript enabled',
                'isAccessibleForFree':True,'offers':{'@type':'Offer','price':'0','priceCurrency':'USD'}})
        else:
            entity.update({'@type':'TechArticle' if is_guide else 'CollectionPage','headline':headline,'isAccessibleForFree':True})
        if slug=='guides':
            entity['mainEntity']={'@type':'ItemList','numberOfItems':len(catalog),'itemListElement':[
                {'@type':'ListItem','position':pos,'name':entry['title'],'url':base+'guides/'+entry['slug']+'/'}
                for pos,entry in enumerate(catalog,1)]}
        graph.append(entity)
        webpage['mainEntity']={'@id':entity['@id']}
    else:
        graph.append({'@type':'ItemList','@id':url+'#tools','name':'Deployment tools','itemListElement':[
            {'@type':'ListItem','position':pos,'name':tool[1],'url':base+tool[0]+'/'} for pos,tool in enumerate(tools,1)]})
        webpage['mainEntity']={'@id':url+'#tools'}
    data={'@context':'https://schema.org','@graph':graph}
    title,desc=escape(title),escape(desc)
    label=escape(image_alt)
    scripts='<script defer src="/jszip.min.js"></script><script defer src="/tools.js"></script>' if is_tool else ''
    preload='<link rel="preload" href="/launch.png" as="image" fetchpriority="high">' if not slug else ''
    (path/'index.html').write_text(f'''<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} | Deploying.it</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{url}">
<meta name="robots" content="max-image-preview:large">
<meta name="author" content="Andrea Pollastri">
<link rel="icon" href="/rocket.svg" type="image/svg+xml">
<link rel="preload" as="font" type="font/woff2" href="/inter.woff2" crossorigin>
{preload}
<link rel="stylesheet" href="/style.css">
<meta property="og:url" content="{url}">
<meta property="og:type" content="{'article' if is_guide else 'website'}">
<meta property="og:site_name" content="Deploying.it">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:image" content="{image}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:alt" content="{label}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{title}">
<meta name="twitter:description" content="{desc}">
<meta name="twitter:image" content="{image}">
<meta name="twitter:image:alt" content="{label}">
<script type="application/ld+json">{json.dumps(data,indent=2)}</script>
{scripts}
<script defer src="/nav.js"></script>
<script defer src="/family.js"></script>
</head><body>{nav}<main>{body}</main>{family_band}{footer}</body></html>''')

def guide_link(g):
    return f'<a href="/guides/{g["slug"]}/">{escape(g["title"])}</a>'

stack_links=''.join(f'<a href="/stacks/{stack_key(t[0])}/">{t[0]}</a>' for t in STACKS)
guide_list=''.join(guide_link(g) for g in catalog[:2]+[new_articles[i] for i in [1,8,12]])+f'<a class="browse" href="/guides/">Browse all {len(catalog)} guides</a>'
cards=''.join(f'<a class="card" href="/{t[0]}/">{icon(i)}<h3>{t[1]}</h3><p>{t[2]}</p></a>' for i,t in enumerate(tools))
page('','PHP Deployment Tools & CI/CD Pipelines','Build PHP 8.6 deployment pipelines for Laravel, Symfony and WordPress. Generate Dockerfiles, Compose stacks and GitHub Actions for Cipi, Go, Rust and frontend apps.',f'''
<section class="hero"><div class="wrap">
<div class="tag"><i></i>PHP 8.6 · Free deployment tools</div>
<h1>From code to<br><span class="lime">production.</span></h1>
<p>Ship Laravel, WordPress and Symfony with PHP 8.6. Generate Docker configs and CI/CD pipelines for PHP, Go, Rust and frontend apps.</p>
<div class="actions"><a class="primary" href="#tools"><svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor"><path d="M1 1h7v7H1zm9 0h7v7h-7zM1 10h7v7H1zm9 0h7v7h-7z"/></svg>Explore tools</a><a class="secondary" href="/pipelines/">Browse pipelines</a></div></div></section>
<div class="wrap">
<section id="tools"><h2>Deployment tools<span class="lime">.</span></h2><div class="cards">{cards}</div><div class="stacks"><strong>Deploy by stack</strong>{stack_links}</div></section>
<section class="info" id="how"><h2>How it works<span class="lime">.</span></h2><div><h3>Choose a tool</h3><p>Start with the <a href="/pipelines/">pipeline library</a>, your app container or your web server. Each generator works independently.</p><h3>Preview every change</h3><p>Choose your settings and read the generated file alongside them. Check the project requirements under the form.</p><h3>Download and test</h3><p>Copy the result or download a ZIP. Test in staging, then work through the <a href="/production-checklist/">production checklist</a>.</p></div></section>
<section class="info" id="guides"><h2>Deployment guides<span class="lime">.</span></h2><div class="guidelist">{guide_list}</div></section>
<section class="info" id="faq"><h2>FAQ<span class="lime">.</span></h2><div>
<details><summary>Where does my data go?</summary><p>Configuration values stay in the current page. Checklist progress is saved in this browser when local storage is available. You never need to paste credentials.</p></details>
<details><summary>Does this deploy my application?</summary><p>You get configuration files to review and run in your own environment. The site has no access to your servers or repositories.</p></details>
<details><summary>Can I use the files commercially?</summary><p>Yes. The project is MIT licensed. You can adapt the generated files for personal or commercial projects.</p></details>
<details><summary>How can I suggest another stack?</summary><p>Open an <a href="{repo}/issues">issue on GitHub</a> with your runtime, package manager and build steps.</p></details></div></section></div>''')
ci_note="""<p id="checkpoint-info"><a href="https://checkpoint.web.ap.it/">Checkpoint</a> reviews Laravel PHP dependencies, configuration and source before release. Install it with <kbd>composer require --dev andreapollastri/checkpoint</kbd>. Other PHP stacks use their own checks. <a href="/guides/cipi-deployment/#checkpoint">Setup and exit codes</a></p><p id="cipi-link"><a href="/guides/cipi-deployment/">Set up Cipi deployment</a></p><p id="monitor-link" hidden><a href="/guides/zero-downtime/">Zero-downtime requirements</a></p>"""
for i,(slug,name,short,file,desc,help,docs) in enumerate(tools):
    g=GUIDES[i]
    faq=''.join(f'<details><summary>{escape(question)}</summary><p>{escape(answer)}</p></details>' for question,answer in g['faq'])
    stack_nav=f'<div class="stacks"><strong>Stack guides</strong>{stack_links}</div>' if i!=3 else ''
    page(slug,name,desc,f'''<div class="wrap workspace" data-tool="{i}">
<div class="crumb"><a href="/#tools" class="back">All tools</a> / {name}</div>
<h1>{icon(i)}{'Production Deployment Checklist' if i==3 else name}</h1><p>{descriptions[i]}</p>
<div class="editor"><section class="settings">{chooser(i)}<h2>{'Release checks' if i==3 else 'Configuration'}</h2><form></form><p id="note"></p>{ci_note if i==2 else ''}
<noscript>Enable JavaScript to customize and download this example. You can also copy the text directly.</noscript></section>
<section class="preview"><div class="bar"><span id="filename">{file}</span><button id="copy">Copy</button></div><div id="filelist"></div><pre tabindex="0"><code>{escape(examples[slug])}</code></pre>
<div class="downloads"><button id="download" class="primary">Download file</button><button id="zip" class="secondary">Download ZIP</button></div><small id="status" role="status"></small></section></div>
{stack_nav}<section class="guide"><h2>Using your {file}</h2><p>{help}</p><a href="{docs}">{['Dockerfile reference','Nginx documentation','GitHub Actions documentation','Google SRE launch guide','Docker Compose reference'][i]}</a>
<h2>Practical guide</h2>{guide_link(g)}<p>{g['intro']}</p>
<h2>Common questions</h2>{faq}</section>
<div class="others">{links.replace(f'<a href="/{slug}/">{icon(i)}{name}</a>','')}</div></div>''',kind='tool',index=i)
    page('guides/'+g['slug'],g['title'],g['description'],f'''<article class="wrap reading">
<div class="crumb"><a href="/">Home</a> / <a href="/{slug}/">{name}</a> / Guide</div>
<h1>{escape(g['title'])}</h1>
<p class="byline">By <a href="https://web.ap.it">Andrea Pollastri</a></p>
<p>{g['intro']}</p>{g['content']}<p>{inline(bridges[i][2])}</p>
<a class="primary" href="/{slug}/">Open {name}</a>
<aside><h2>Related deployment guides</h2><a href="/guides/">All deployment guides</a>{''.join(guide_link(other) for other in GUIDES if other!=g)}</aside>
</article>''',kind='guide',index=i)
for stack,title,desc,start,routing,command,verify,ref in STACKS:
    key=stack_key(stack)
    shortcuts=''.join(f'<a href="/{tools[i][0]}/#{"static-site" if key=="static-html" and i==1 else key}">{tools[i][1]}</a>' for i in [0,1,2,4])
    page('stacks/'+key,title,desc,f"""<article class="wrap reading">
<div class="crumb"><a href="/">Home</a> / <a href="/docker-compose-generator/">Docker Compose Generator</a> / {stack}</div>
<h1>{title}</h1><p class="byline">By <a href="https://web.ap.it">Andrea Pollastri</a></p><p>{desc}</p>
<h2>Generate files for {stack}</h2><div class="stacks">{shortcuts}</div>
<h2>Prepare the application</h2><p>{start}</p>
<h2>Connect the services</h2><p>{routing}</p>
<h2>Verify the setup</h2><pre><code>{escape(command)}</code></pre><p>{verify}</p>
<p><a href="{ref}">Read the official documentation</a></p>
<aside><h2>Before you ship</h2><a href="/pipelines/">GitHub Actions pipeline library</a><a href="/guides/cipi-deployment/">Deploy to Cipi</a><a href="/guides/docker-compose-database/">Connect your app to a database</a><a href="/production-checklist/">Review the production checklist</a></aside></article>""",kind='guide',index=4)
library=''.join(f'<section><h2>{escape(group)}</h2><div class="guidelist">{pipeline_links(group)}</div></section>' for group in ['Laravel PHP','PHP, WordPress & Symfony','Zero-downtime deploys','Go & Rust','Frontend & static','Containers & Python'])
page('pipelines','GitHub Actions Pipeline Library','Browse PHP 8.6, Laravel, WordPress, Symfony, Go, Rust and frontend CI/CD examples. Open editable YAML with test matrices and Cipi deploys.',f"""
<div class="wrap workspace"><a class="back" href="/github-actions-generator/">GitHub Actions Generator</a>
<h1>CI/CD pipelines</h1><p>{len(CI)} ready-to-edit workflows. Choose an example to open its settings, review the YAML and download the file.</p>
<div class="stacks"><a href="/guides/cipi-deployment/">Cipi setup guide</a><a href="/guides/zero-downtime/">Zero-downtime examples</a><a href="/docker-compose-generator/#laravel-full">Laravel full stack</a></div>
<div class="library">{library}</div></div>""",kind='library')
for slug,title,desc,source in [
    ('cipi-deployment','Deploy to Cipi with GitHub Actions','Set up Cipi CI/CD for Laravel PHP, WordPress, Symfony, Next.js, Nuxt, Laravel Go and Rust. Configure Checkpoint, API access, health checks and recovery.','cipi_guide.html.in'),
    ('zero-downtime','Zero-Downtime Deployment Examples with Cipi','Use atomic releases and blue/green deployments for PHP, Go, Rust and frontend apps. Monitor HTTP availability in GitHub Actions and plan safe recovery.','zero.html.in')]:
    page('guides/'+slug,title,desc,f"""<article class="wrap reading"><div class="crumb"><a href="/">Home</a> / <a href="/github-actions-generator/">GitHub Actions Generator</a> / Guide</div><h1>{title}</h1>
    <p class="byline">By <a href="https://web.ap.it">Andrea Pollastri</a></p>{Path(source).read_text()}
    <a class="primary" href="/pipelines/">Explore all pipelines</a></article>""",kind='guide',index=2)
page('guides','Deployment Guides for PHP, Laravel & DevOps',
    'Search practical deployment guides on PHP, Cipi, Laravel, CI/CD, storage, backups, monitoring and incident recovery. Find commands and editable workflows.',
    library_html(catalog),kind='library')
for entry in new_articles:
    page('guides/'+entry['slug'],entry['title'],entry['description'],article_html(entry,catalog),kind='guide')
Path('404.html').write_text('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Not found | Deploying.it</title><link rel="stylesheet" href="/style.css"><main class="wrap workspace"><h1>Page not found.</h1><a class="primary" href="/">Explore tools</a></main></html>')
Path('sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+''.join('  <url><loc>'+url+'</loc></url>\n' for url in urls)+'</urlset>\n')
