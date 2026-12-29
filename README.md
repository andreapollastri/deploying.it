# Deploying.it

Static deployment tools for developers. No server-side code, accounts, API keys or build step required.

- Dockerfiles for PHP, Laravel, Symfony, WordPress, LEMP, Rust, Go, Node.js, Python and static sites
- Nginx server blocks for PHP-FPM, reverse proxies and static sites
- GitHub Actions CI for PHP stacks, Rust, Go, Node.js, Python and Docker with optional GHCR publishing
- Docker Compose bundles with Nginx, MySQL, MariaDB or PostgreSQL, optional Redis and a separate frontend for HTTP services
- Production checklist with local progress and Markdown export

Serve this directory at the origin root with directory indexes enabled. For local development run `python3 -m http.server 8080` and visit http://localhost:8080/. Use HTTPS for clipboard access when hosting.

Edit shared page content in `build.py` and run `python3 build.py` to refresh the committed HTML and sitemap. Runtime logic lives in `tools.js`. ZIP creation uses vendored JSZip 3.10.1. Fonts and images are local. Only checklist progress persists in local storage.

Generated files are starting points. Check project requirements, test the output in staging and review permissions before deployment. No workflow runs just by using this website.

MIT license. See inter-license.txt and jszip-license.md for third-party licenses.

## Pages and discovery

The repository includes five tools, five practical guides and seven stack pages. Stack links use URL fragments to preselect a profile, so the canonical tool URL stays the same. Each public page has a dedicated PNG preview. Host the site at https://deploying.it/ with static directory indexes and a real 404 response for missing URLs.

Edit guide copy in `content.py`. The initial code samples in `examples.json` mirror the default output of `tools.js`. After changing generator defaults, refresh those samples. Run `python3 build.py` and `python3 check_seo.py` before committing. These scripts require only the Python standard library.
