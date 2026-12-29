# Deploying.it

Static deployment tools for developers. No server-side code, accounts, API keys or build step required.

- Dockerfiles for PHP, Laravel, Symfony, WordPress, LEMP, Rust, Go, Node.js, Python and static sites
- Nginx server blocks for PHP-FPM, reverse proxies and static sites
- GitHub Actions CI for PHP stacks, Rust, Go, Node.js, Python and Docker with optional GHCR publishing
- Docker Compose bundles with Nginx, MySQL, MariaDB or PostgreSQL, optional Redis and a separate frontend for HTTP services
- Production checklist with local progress and Markdown export

Serve this directory at the origin root with directory indexes enabled. For local development run `python3 -m http.server 8080` and visit http://localhost:8080/. Use HTTPS for clipboard access when hosting.

Edit shared page content in `build.py` and run `python3 build.py` to refresh the committed HTML and sitemap. Runtime logic lives in `tools.js`. The projects of the carousel above the footer are in `family.json`, their logos in `family/`. ZIP creation uses vendored JSZip 3.10.1. Fonts and images are local. Only checklist progress persists in local storage.

Generated files are starting points. Check project requirements, test the output in staging and review permissions before deployment. No workflow runs just by using this website.

MIT license. See inter-license.txt and jszip-license.md for third-party licenses.

## Pages and discovery

The repository includes five tools, twenty-seven guides, sixteen stack pages and a CI/CD library. Stack links use URL fragments to preselect a profile, so the canonical tool URL stays the same. Each public page has a dedicated PNG preview. Host the site at https://deploying.it/ with static directory indexes and a real 404 response for missing URLs.

Edit guides in `content.py`, `cipi_guide.html.in` and `zero.html.in`. Named presets live in `pipelines.py`. The initial code samples in `examples.json` mirror the default output of `tools.js`. After changing generator defaults, refresh those samples. Run `python3 build.py` and `python3 check_seo.py` before committing. These scripts require only the Python standard library.

## CI/CD library

Open /pipelines/ to select one of 63 editable GitHub Actions examples. PHP defaults to 8.6. Choose 8.4, 8.5 or the full compatibility matrix as needed. Laravel PHP profiles expect andreapollastri/checkpoint in require-dev. Laravel Go and Laravel Rust are beta profiles. The local integration stack uses Adobe S3Mock and an isolated Elasticsearch service. Keep test services and credentials out of production.

For API deployments, read /guides/cipi-deployment/ first. Configure CIPI_API_URL and CIPI_API_TOKEN as protected environment secrets and CIPI_APP and HEALTH_URL as environment variables. Cipi fetches the latest commit of the configured branch. Only enable one deploy trigger per app. The ten availability examples in /guides/zero-downtime/ assume a release-based Cipi app and an existing working HTTPS URL. HTTP samples do not guarantee uninterrupted service.

## Deployment handbook

The library at /guides/ combines the original seven guides with twenty task-specific articles. Add articles in handbook.txt using the existing block format. The header defines the slug, topic and two cover lines. The final line accepts an internal URL or a named workflow from pipelines.py. Product names in square brackets use the official URLs in handbook.py. Keep credentials and live customer data out of examples.

Add a unique 1200 × 630 PNG named after each slug under share/. Rebuild the static pages with python3 build.py and run python3 check_seo.py. Search and topic filters are an enhancement to the static list. The articles remain reachable with JavaScript disabled.
