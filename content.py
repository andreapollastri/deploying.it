"""Editorial content for the four tools and related deployment guides."""

GUIDES = [
    dict(
        slug="nodejs-dockerfile",
        title="How to Dockerize a Node.js App with npm",
        description="Build a Node.js image with a lockfile, run it as a non-root user and test the container locally. Diagnose port errors and missing build dependencies.",
        intro="Start with a Node.js service that runs with npm start. The goal is to serve it on localhost port 8080 while it listens on port 3000 inside the container.",
        content="""<h2>Check the application contract</h2>
<p>Run <code>npm ci</code> in a clean checkout. It needs a committed package-lock.json that agrees with package.json. If the command fails on your laptop, fix the lockfile before debugging Docker. Confirm the start script launches a long-running process.</p>
<p>The server must listen on the container interface. For an Express app with an existing <code>app</code> instance, use:</p>
<pre><code>const port = Number(process.env.PORT || 3000);
app.listen(port, '0.0.0.0');</code></pre>
<h2>Choose the right install step</h2>
<p>In the <a href="/dockerfile-generator/">Dockerfile generator</a>, choose Node.js and match your project's Node version. For plain JavaScript, the default installs production dependencies only. For TypeScript, enable the build option so the compiler is available during <code>npm run build</code>. Set the start script to run the compiled entry point.</p>
<p>Keep the generated .dockerignore beside the Dockerfile. It excludes local dependencies and common credential files. Add project-specific secret paths before you build. Docker can reuse the dependency layer when only application files change because it copies the manifests first.</p>
<h2>Build and test on the loopback interface</h2>
<pre><code>docker build -t my-api:local .
docker run --rm --name my-api -p 127.0.0.1:8080:3000 my-api:local</code></pre>
<p>In a second terminal, request a route that your app serves. If it has a health endpoint, try:</p>
<pre><code>curl -i http://127.0.0.1:8080/health
docker exec my-api id -u</code></pre>
<p>Expect the application’s normal response and a nonzero user ID. A 404 means an HTTP server answered, so check the path. A refused connection calls for checking <code>docker logs my-api</code>, the port mapping and the bind address. Stop the test with <code>docker stop my-api</code>.</p>
<h2>Connect a reverse proxy</h2>
<p>If Nginx runs on that same host, use 8080 as its upstream port. The internal port 3000 is only reachable through the mapping in this example. Follow the <a href="/guides/nginx-reverse-proxy/">Nginx reverse proxy guide</a> to test routing.</p>""",
        faq=[
            ("Does EXPOSE publish a Docker port?", "EXPOSE documents the container port. Use docker run -p to publish it. For a host-only test, bind the published port to 127.0.0.1."),
            ("What goes into the ZIP?", "The archive includes Dockerfile, .dockerignore and setup notes. For static HTML, put the built site under public/ and map container port 8080. Python expects app.py and requirements.txt. Go expects a main package at the module root."),
        ]),
    dict(
        slug="nginx-reverse-proxy",
        title="How to Set Up an Nginx Reverse Proxy",
        description="Route a domain to a local app with Nginx. Test the upstream, validate the server block, add HTTPS and distinguish a 502 response from a routing error.",
        intro="Assume Nginx runs on the host and the app listens at 127.0.0.1:8080. Verify each hop separately so that a DNS problem never sends you debugging application code.",
        content="""<h2>Test the upstream before editing Nginx</h2>
<pre><code>curl -i http://127.0.0.1:8080/health</code></pre>
<p>Use a real route for your service. Record the expected status and body. If the connection fails, check the process and port first. For a container, verify the host port with <code>docker ps</code>. If Nginx itself runs in a separate container, loopback points back to Nginx. Use the app's service name and internal port on a shared network instead.</p>
<h2>Install one server block</h2>
<p>Choose Reverse proxy in the <a href="/nginx-config-generator/">Nginx config generator</a>. Enter your domain and 8080, then save site.conf in a directory included inside the http block. On many systems that is /etc/nginx/conf.d/. Check the existing configuration for another server block with the same name.</p>
<pre><code>sudo nginx -t &amp;&amp; sudo systemctl reload nginx</code></pre>
<p>This command assumes a systemd service named nginx. Reload only after validation succeeds. Before changing DNS, send a request from the host with the intended name:</p>
<pre><code>curl -i --resolve app.example.com:80:127.0.0.1 http://app.example.com/health</code></pre>
<h2>Interpret the result</h2>
<p>A default welcome page usually means the request matched another server block. For a 502, inspect the Nginx error log and compare the upstream address with the direct request. A 404 with the same body as the upstream generally points to the app route. The generated proxy_pass has no URI suffix, so the path is preserved.</p>
<h2>Enable HTTPS after certificate issuance</h2>
<p>Point DNS to the server and obtain a certificate for the exact hostname. Enable HTTPS in the generator and verify both certificate paths before running the syntax check again. Confirm HTTP redirects to the HTTPS URL and repeat the health request over TLS without disabling certificate validation.</p>""",
        faq=[
            ("Can Nginx serve a single-page application?", "Choose Static site, enter the directory containing index.html and enable the SPA fallback. Test a deep link directly. Keep API routes separate so an API error cannot return the HTML shell."),
            ("Does this issue a TLS certificate?", "No. The HTTPS option references an existing Let’s Encrypt certificate and key. Check both file paths and renewal settings on your server."),
        ]),
    dict(
        slug="github-actions-docker-ghcr",
        title="Publish Docker Images to GHCR with GitHub Actions",
        description="Build Docker images on pull requests and publish commit-tagged images to GitHub Container Registry on push. Check token permissions and verify the image.",
        intro="A pull request should prove that the image builds. Publishing belongs in a separate job that runs after a successful check on a trusted branch.",
        content="""<h2>Choose a trusted branch</h2>
<p>In the <a href="/github-actions-generator/">GitHub Actions generator</a>, select Docker, enter your release branch, and enable pull requests and GHCR publishing. Put ci.yml in <code>.github/workflows/</code> and keep the Dockerfile in the repository root. Protect the release branch with reviews and required checks.</p>
<h2>Read the permission boundary</h2>
<p>The check job only needs read access to repository contents. The publish job depends on that check and receives package write permission. Its relevant fields look like this:</p>
<pre><code>publish:
  if: github.event_name == 'push'
  needs: check
  permissions:
    contents: read
    packages: write</code></pre>
<p>This excerpt belongs under jobs in the complete workflow. The push branch filter is in the event definition. Keep both controls. Never run untrusted pull request code with a publishing token.</p>
<h2>Verify the package</h2>
<p>Open a pull request first. Check that the build succeeds and the publish job is skipped. After merging, inspect the push run. The generator lowercases the repository name and uses the full commit SHA as the image tag. From an up-to-date checkout of that exact commit, replace the example repository below:</p>
<pre><code>image="ghcr.io/owner/repository:$(git rev-parse HEAD)"
docker pull "$image"
docker image inspect "$image" --format '{{index .RepoDigests 0}}'</code></pre>
<p>For private packages, authenticate with a credential allowed to read that package. Record the returned digest in the release log. Tags can move, so a digest identifies the exact image for a <a href="/guides/deployment-rollback-plan/">rollback plan</a>.</p>
<h2>Diagnose a denied push</h2>
<p>Check organization policy, the effective job permissions and the package’s Actions access settings. An existing package may be attached to a different repository. Grant only the intended repository access before retrying.</p>""",
        faq=[
            ("Which branch does the pull request filter match?", "The selected branch is the target of the pull request. A feature branch targeting main matches a main filter. A push to that feature branch alone does not."),
            ("Does the Docker workflow deploy to a server?", "It builds an image and can publish it to GitHub Container Registry. Updating a running service is a separate step. Node.js, Python and Go presets run project checks without publishing images."),
        ]),
    dict(
        slug="deployment-rollback-plan",
        title="A Deployment Rollback Plan with a Release Template",
        description="Write a rollback plan with an owner, measurable triggers, database compatibility checks and a recovery test. Copy a release template for your next deploy.",
        intro="A useful rollback plan tells the person on call when to stop a rollout, which artifact to restore and how to prove the service recovered.",
        content="""<h2>Record the last known good release</h2>
<p>Before changing production, record the running image digest or artifact checksum, the matching configuration revision and the database schema version. Verify the artifact can still be fetched. A branch name alone cannot identify the exact build.</p>
<h2>Copy this release template</h2>
<pre><code>Service and environment:
Release owner and backup:
Candidate artifact:
Previous artifact and config revision:
Database compatibility:
Dashboard and baseline:
Stop condition and observation window:
Rollback procedure and estimated duration:
Verification request and expected result:
Incident channel:</code></pre>
<p>Store this record with the release. Link to the runbook that contains the tested command for your platform. Never paste passwords or access tokens into the record.</p>
<h2>Agree on a stop condition</h2>
<p>For example, a checkout service might pause a rollout if payment failures exceed 2% for five minutes with at least 100 attempts. That is an illustration. Choose thresholds from your normal traffic and error budget. On a low-volume service, add a synthetic transaction so a lack of traffic cannot look like success.</p>
<h2>Check whether the old binary can still run</h2>
<p>Rehearse the downgrade against a staging copy of the migrated schema. If a column was removed, the previous version might fail immediately. Prefer adding the replacement column first, migrating data and retiring the old column in a later release. If compatibility is lost, prepare a forward fix and involve the database owner before changing data.</p>
<h2>Verify recovery</h2>
<p>Run the same read and write checks you captured before release. Compare errors, latency and queue depth with the baseline. Record the restored version and recovery time, then update the <a href="/production-checklist/">production checklist</a> for the next release.</p>""",
        faq=[
            ("How do I share a completed checklist?", "Download the Markdown file and attach it to the release issue or pull request. It records checked and unchecked items. Export before resetting the list or clearing site data."),
            ("When should I run the checks?", "Review configuration, credentials, backups and migrations in staging. Confirm the rollback target before the rollout. After deployment, run a smoke test against the live service and watch alerts."),
        ]),
]

GUIDES.append(dict(
    slug="docker-compose-database",
    title="Connect a Docker Compose App to a Database",
    description="Connect an app to MySQL, MariaDB or PostgreSQL over the Compose network. Check database readiness, persistent volumes and local Nginx routing.",
    intro="A web request enters through the published Nginx port. The app talks to a database over the private Compose network. Only the first connection needs a host port.",
    content="""<h2>Choose a database and prepare secrets</h2>
<p>Choose a profile in the <a href="/docker-compose-generator/">Compose generator</a> and unpack the ZIP in a clean project directory. Merge existing files carefully. Copy .env.example to .env and create a different secret for each blank field. Use random hexadecimal passwords so the same values also work in connection URLs. Keep .env out of Git.</p>
<pre><code>openssl rand -hex 32
docker compose config --quiet
docker compose up --build -d
docker compose ps</code></pre>
<h2>Use the service name</h2>
<p>Inside the app container, the host is <code>db</code>. MySQL and MariaDB listen on 3306 and PostgreSQL on 5432. The address 127.0.0.1 inside the app points back to the app itself. The web service is bound to the host loopback address so you can test it locally.</p>
<h2>Wait for readiness</h2>
<p>Check <code>docker compose logs db</code> if the health check fails. A healthy database can accept connections, but your schema may still be empty. Run the migrations for your project before testing any route that reads data.</p>
<h2>Keep data through rebuilds</h2>
<p>The named db_data volume outlives a container. Changing an initialization password in .env will not rotate an existing database password. Rotate it inside the database and then update the app settings. Avoid the volume removal flag when stopping a stack with data you need.</p>
<h2>Serve a separate frontend</h2>
<p>For a Go, Rust, Python or Node.js backend, enable the frontend option and put the built site in frontend/dist. Nginx falls back to index.html for client routes and forwards /api/ to the backend without stripping the prefix. Test a deep link and an API request separately.</p>""",
    faq=[
        ("Is this ready for a public server?", "The generated stack binds HTTP to loopback for local testing. Before public use, configure TLS, backups, access controls, release migrations and monitoring."),
        ("Which databases can I use?", "WordPress and LEMP support MySQL and MariaDB here. The other presets also offer PostgreSQL. Use a matching driver in your application and configure Redis separately if you enable it."),
    ]))

STACKS = [
('Laravel', 'Laravel Deployment with PHP-FPM, Nginx and Docker',
 'Build a Laravel container, route requests through public/index.php and test with SQLite in GitHub Actions. Connect MySQL or PostgreSQL using Compose.',
 'Build frontend assets before creating the PHP image. Commit composer.lock and keep runtime secrets outside the build context. The image installs production dependencies without scripts, so run package discovery during release if your packages require it.',
 'Point Nginx at public/, never the project root. Supply a stable APP_KEY for the environment. Generate a key only for a new installation. Replacing it can make previously encrypted values unreadable.',
 'docker compose exec app php artisan migrate:status',
 'Check the migration table before applying changes. A permissions error often means that storage or bootstrap/cache is not writable by the PHP worker. The CI preset uses in-memory SQLite, so also test engine-specific SQL against your actual database.',
 'https://laravel.com/docs/deployment'),
('WordPress','WordPress with Nginx, PHP-FPM and MySQL',
 'Set up WordPress on Docker Compose with persistent files, MySQL or MariaDB, Nginx permalink routing and PHP syntax checks for themes and plugins.',
 'For a fresh site, start with the Compose ZIP. It uses the official WordPress PHP-FPM image and a shared volume for core files, themes and uploads. The standalone Dockerfile is a separate option for projects that bundle their own wp-content directory.',
 'The Nginx server needs the same file paths as PHP-FPM. The WordPress preset forwards permalinks to index.php and blocks PHP execution in uploads. Verify that media files load and a post opens by its permalink.',
 'docker compose exec app php -l /var/www/html/wp-config.php',
 'Run the check after WordPress has initialized. Back up the WordPress volume and database together. The Actions preset checks PHP syntax in tracked files. Use a staging installation to test plugin activation and updates.',
 'https://developer.wordpress.org/advanced-administration/server/web-server/nginx/'),
('Symfony','Deploy Symfony with Docker, Nginx and PHP-FPM',
 'Configure a Symfony production container and public directory, prepare the cache and validate the service container in GitHub Actions.',
 'Install dependencies from composer.lock and build web assets before creating the image. Commit the files generated by Symfony Flex. The Docker preset disables Composer plugins and scripts, so plan cache warmup and any project-specific release steps.',
 'Set APP_SECRET and confirm the Doctrine driver matches DATABASE_URL. Nginx sends the front controller to PHP-FPM and rejects other PHP paths. Keep var/ writable by the worker.',
 'docker compose exec --user www-data app php bin/console cache:warmup --env=prod',
 'If warmup fails, check required environment variables and service wiring. The workflow expects bin/phpunit and runs lint:container in the test environment. Provide any services needed by your test suite.',
 'https://symfony.com/doc/current/deployment.html'),
('PHP','PHP Deployment with Docker and FastCGI',
 'Serve a PHP site from public/ using PHP-FPM, configure Nginx FastCGI routing and lint tracked PHP files in GitHub Actions.',
 'Put the entry script in public/index.php. The plain PHP image includes PDO drivers for MySQL and PostgreSQL. If your application needs Composer, add its install step or use the Laravel or Symfony preset.',
 'PHP-FPM speaks FastCGI. Keep port 9000 on the private network. The standalone Nginx file uses a host socket while Compose connects to app:9000. Make sure both services see the same absolute script path.',
 'docker compose exec app php -m',
 'Look for pdo_mysql or pdo_pgsql. If Nginx reports a missing primary script, compare the document root with the app file path. Do not mix writable uploads and executable PHP scripts.',
 'https://www.php.net/manual/en/install.fpm.php'),
('Rust','Deploy a Rust Web Service with Docker and Nginx',
 'Compile a locked Cargo binary in a multi-stage build, set up a private reverse proxy and run Rust tests on GitHub Actions.',
 'Set the binary field to the exact Cargo target. Commit Cargo.lock. The first stage compiles a release build, and the final Debian image runs the binary without the compiler. Check any additional native library dependencies.',
 'Bind to 0.0.0.0 inside the container and read PORT. The standalone proxy assumes a service on host port 8080. The Compose proxy reaches app:8080 through the internal network.',
 'cargo test --locked\ncargo build --locked --release',
 'A lockfile error means your dependencies and committed lockfile disagree. Review updates before committing them. If startup fails only in the final image, check dynamic library and CA certificate requirements.',
 'https://doc.rust-lang.org/cargo/commands/cargo-build.html'),
('Go','Deploy a Go API with Docker, Nginx and CI',
 'Build a Go service with CGO disabled, run it as a non-root user and route requests through Nginx. Test and build the module with GitHub Actions.',
 'The Docker preset builds the main package at the module root. If your entry point is in cmd/api, change the build target from . to ./cmd/api. Use dependencies that work without cgo or choose an appropriate runtime with the native libraries.',
 'Listen on all container interfaces and read PORT. With a separate web frontend, register routes under /api/ because Nginx forwards the full path. The default distroless runtime does not include a shell.',
 'CGO_ENABLED=0 go test ./...\nCGO_ENABLED=0 go build -o server .',
 'Match your go.mod version with the builder. Check logs and request a known route from outside the container. A missing shell is expected and does not indicate an unhealthy Go process.',
 'https://docs.docker.com/guides/golang/'),
('LEMP','LEMP Stack with Docker Compose and PHP-FPM',
 'Run Linux containers with Nginx, MySQL and PHP-FPM. Check private FastCGI routing, database readiness and the generated Compose file before launch.',
 'Start with public/index.php in the project root. The Compose ZIP builds separate app and web targets from one Dockerfile. Both contain the same public files. MySQL stores its data in a named volume.',
 'Give the application user and database administrator different passwords. Only Nginx publishes a port on the host. Connect to db:3306 from PHP. Never publish port 9000 to expose the site.',
 'docker compose config --quiet\ndocker compose exec web nginx -t\ndocker compose exec app php -v',
 'Run the last two commands after the stack starts. The LEMP workflow checks Compose interpolation with disposable placeholders and lints PHP. For release testing, add a database-backed request to your staging smoke tests.',
 'https://docs.docker.com/compose/')]

STACKS += [
("Laravel Go","Laravel Go CI and Blue/Green Deployment",
"Test a Laravel Go app with Go modules, build its server binary and release with Cipi’s beta Go profile.",
"Commit go.mod and go.sum. Build the binary from the application root. Register the database driver in the app before testing, so the build that CI checks matches the server.",
"Provide APP_KEY, DATABASE_URL and APP_URL. The container binds SERVER_HOST to all interfaces. Cipi assigns each release its own loopback port and checks /up before switching.",
"go mod verify\ngo test ./...\ngo build -o bin/app .",
"Use --go for the beta Laravel Go profile. Check queue processing and scheduler ownership after a switch. PHP Artisan commands and Checkpoint do not run on the Go binary.",
"https://cipi.sh/docs/laravel-go"),
("Laravel Rust","Laravel Rust CI and Blue/Green Deployment",
"Build a locked Cargo project, test Laravel Rust and deploy its binary with Cipi’s beta Rust app type.",
"Commit Cargo.lock. Enable the database feature you need. Match the Cargo target name in the Docker generator and build any Inertia assets before packaging the runtime.",
"Keep public files and resources next to the executable. Supply SERVER_HOST, SERVER_PORT, APP_URL, APP_KEY and DATABASE_URL at runtime. Start with PostgreSQL if the skeleton only includes its driver.",
"cargo test --locked\ncargo build --locked --release --bins",
"Use --rust and check /up on the candidate. Confirm the new process sees shared storage. If you have long-running workers, let old jobs finish before retiring them.",
"https://cipi.sh/docs/laravel-rust")]
for name,output,mode,tip in [
    ('Next.js','.next/BUILD_ID','--node=ssr --framework=next','Use next start for the default server build. A standalone output needs its own entry point. Check image optimization and a server-rendered page.'),
    ('Nuxt','.output/server/index.mjs','--node=ssr --framework=nuxt','Use the Nitro Node preset. Keep server secrets out of public runtime configuration and request a server route as well as a page.'),
    ('React','dist/index.html','--node=spa --framework=vite','Configure the Vite base path for the public URL. Reload a nested route and check that missing API paths are not returned as index.html.'),
    ('Vue','dist/index.html','--node=spa --framework=vite','Use history fallback for Vue Router. Check lazy imports in a tab left open across releases and retain the assets it references.'),
    ('Astro','dist/index.html','--node=static --output=dist','Generate static pages. Check an interior page directly and ensure a missing path receives a 404. SSR requires the Node adapter and a different start command.'),
    ('SvelteKit','build/index.js','--node=ssr --framework=sveltekit','Use adapter-node and set the trusted origin. Test form actions and server loads through the reverse proxy.')]:
    STACKS.append((name,name+' CI and Deployment with Cipi',
      f'Build {name} with npm, verify {output} and deploy the tested frontend through Cipi.',
      f'Commit package-lock.json and use the same Node major in development, Actions and Cipi. {tip}',
      f'Choose {mode} on the server. In GitHub, set the target branch and a health URL that returns 200. Cipi builds from Git, so provide build settings there too.',
      f'npm ci\nnpm run build\ntest -s {output}',
      'Open the browser on a fresh page and an existing session. Monitor HTTP errors and check that assets load from the new build. Only public values belong in client bundles.',
      'https://cipi.sh/docs/node-apps'))
STACKS.append(('Static HTML','Deploy a Static HTML Site with GitHub Actions',
 'Validate a static site, save its files as a GitHub Actions artifact and deploy from Git with Cipi.',
 'Put index.html at the root for the CI preset. Keep credentials and internal files outside the public directory. The Docker preset expects public/, so copy only the published files there for the image build.',
 'Use a Git-backed custom app for a site without a build command. Set the document root to the published files. With Nginx choose Static site and configure the directory on the host.',
 'test -s index.html\npython3 -m http.server 8080',
 'Check the title, canonical URL, internal links and missing pages. Custom apps can update in place. If atomic switching is required, use a release-based static build.',
 'https://cipi.sh/guides/custom-apps-php-static-cms'))
