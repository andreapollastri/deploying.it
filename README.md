# Deploying.it

Static deployment tools for developers. No server-side code, accounts, API keys or build step required.

- Dockerfile generator for Node.js, Python, Go and static sites
- Nginx server blocks for reverse proxies and static sites
- GitHub Actions CI for Node.js, Python, Go and Docker with optional GHCR publishing
- Production checklist with local progress and Markdown export

Serve this directory at the origin root with directory indexes enabled. For local development run `python3 -m http.server 8080` and visit http://localhost:8080/. Use HTTPS for clipboard access when hosting.

Edit shared page content in `build.py` and run `python3 build.py` to refresh the committed HTML and sitemap. Runtime logic lives in `tools.js`. ZIP creation uses vendored JSZip 3.10.1. Fonts and images are local. Only checklist progress persists in local storage.

Generated files are starting points. Check project requirements, test the output in staging and review permissions before deployment. No workflow runs just by using this website.

MIT license. See inter-license.txt and jszip-license.md for third-party licenses.
