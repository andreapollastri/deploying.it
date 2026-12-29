const q = (s) => document.querySelector(s);
const form = q("form"),
  tool = Number(q(".workspace").dataset.tool);
const checks = [
  "Run automated tests against the release commit",
  "Confirm staging matches production settings",
  "Remove debug endpoints and development credentials",
  "Store secrets outside source control and image layers",
  "Review service accounts and file permissions",
  "Verify TLS certificates and HTTPS redirects",
  "Check firewall rules and exposed ports",
  "Restore a recent backup in a test environment",
  "Test database migrations and rollback steps",
  "Record the previous release and rollback command",
  "Enable health checks, alerts and log rotation",
  "Run a smoke test after deployment",
];
const key = "deploying.it:release:v1";
let saved = [],
  persist = true;
try {
  const data = JSON.parse(localStorage.getItem(key));
  if (Array.isArray(data)) saved = data;
} catch {
  persist = false;
}
function field(name, title, type, value, options) {
  const label = document.createElement("label");
  const el = document.createElement(options ? "select" : "input");
  el.name = name;
  if (options) for (const item of options) el.add(new Option(item, item));
  else el.type = type;
  if (type === "checkbox") {
    label.className = "check";
    el.checked = value;
    label.append(el, title);
  } else {
    label.append(title, el);
    el.value = value;
    el.required = true;
    if (type === "number") {
      el.min = 1;
      el.max = 65535;
    }
  }
  form.append(label);
  return el;
}
const select = (name, title, options) =>
  field(name, title, "", options[0], options);
const check = (name, title, value = false) =>
  field(name, title, "checkbox", value);
const port = (title, n) => field("port", title, "number", n);

const phpStacks = ["PHP", "Laravel", "Symfony", "WordPress", "LEMP"];

const isPHP = (stack) => phpStacks.includes(stack);
const isFramework = (stack) => ["Laravel", "Symfony"].includes(stack);
const ignore =
  ".git\n.github\n.env\n.env.*\n*.pem\n*.key\n.npmrc\nnode_modules\n.venv\n__pycache__\ncoverage\nvendor\ntarget\nauth.json\n";
function phpImage(v) {
  if (v.stack === "WordPress")
    return [
      `FROM wordpress:php${v.php}-fpm
COPY --chown=www-data:www-data wp-content/ /usr/src/wordpress/wp-content/
EXPOSE 9000`,
      "Place your themes and plugins under wp-content/. Supply WORDPRESS_DB_* at runtime. Use PHP-FPM with a web server sharing /var/www/html.",
    ];
  const framework = isFramework(v.stack);
  const laravel = v.stack === "Laravel";
  const writable = laravel ? "storage bootstrap/cache" : "var";
  const setup = framework
    ? `COPY --from=composer:2 /usr/bin/composer /usr/local/bin/composer
ENV APP_ENV=${laravel ? "production" : "prod"} APP_DEBUG=0
RUN composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader --no-scripts --no-plugins \\
    && mkdir -p ${writable} && chown -R www-data:www-data ${writable}
`
    : "";
  return [
    `FROM php:${v.php}-fpm-bookworm AS backend
RUN apt-get update && apt-get install -y --no-install-recommends libpq-dev libzip-dev libicu-dev unzip \\
    && docker-php-ext-install pdo_mysql pdo_pgsql intl zip bcmath \\
    && rm -rf /var/lib/apt/lists/*
${v.redis ? "RUN pecl install redis && docker-php-ext-enable redis\n" : ""}WORKDIR /var/www/html
COPY . .
${setup}EXPOSE 9000
CMD ["php-fpm"]`,
    "Use public/index.php and a web server with the same public path. Keep FastCGI port 9000 private. " +
      (framework
        ? "Commit composer.lock, build assets first and run required Composer scripts at release time."
        : "This preset expects plain PHP without Composer dependencies."),
  ];
}
function rustImage(v) {
  if (!/^[A-Za-z0-9_][A-Za-z0-9_-]{0,80}$/.test(v.binary))
    throw Error(
      "Use a Cargo binary name with letters, digits, underscores or hyphens.",
    );
  return [
    `FROM rust:bookworm AS build
WORKDIR /src
COPY . .
RUN cargo build --locked --release --bin ${v.binary}

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates libssl3 && rm -rf /var/lib/apt/lists/*
COPY --from=build /src/target/release/${v.binary} /usr/local/bin/server
ENV PORT=${v.port}
EXPOSE ${v.port}
USER 10001:10001
CMD ["/usr/local/bin/server"]`,
    "Requires Cargo.lock and a matching binary target. Bind to 0.0.0.0 using PORT. Add runtime libraries for any extra native dependencies.",
  ];
}
function fpmRoute(stack, root, upstream) {
  const wp = stack === "WordPress";
  const framework = isFramework(stack);
  return `    root ${root};
    index index.php index.html;
    location ~ /\\. { deny all; }
${wp ? "    location ~* ^/wp-content/uploads/.*\\.php { deny all; }\n" : ""}    location / {
        try_files $uri $uri/ /index.php?$query_string;
    }

    location ${framework ? "= /index.php" : "~ \\.php$"} {
        try_files $uri =404;
        include fastcgi_params;
        fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;
        fastcgi_pass ${upstream};
    }
    location ~* \\.php { return 404; }`;
}
const frontends = ["Next.js", "Nuxt", "React", "Vue", "Astro", "SvelteKit"];
const native = ["Laravel Go", "Laravel Rust"];
const stacks = [
  "Laravel",
  "PHP",
  "Symfony",
  "WordPress",
  "LEMP",
  "Laravel Go",
  "Go",
  "Laravel Rust",
  "Rust",
  ...frontends,
  "Node.js",
  "Python",
];
const versions = ["8.6", "8.5", "8.4"];
const phpMatrix = "8.4 + 8.5 + 8.6";
const slugify = (value) =>
  value.toLowerCase().replaceAll(" ", "-").replaceAll(".", "");
const cipiSupported = (s) =>
  isPHP(s) ||
  native.includes(s) ||
  frontends.includes(s) ||
  ["Static HTML", "Node.js"].includes(s);
const rollingStacks = [
  "Laravel",
  "Symfony",
  "WordPress",
  "Laravel Go",
  "Laravel Rust",
  "Next.js",
  "Nuxt",
  "React",
  "Vue",
  "Astro",
  "SvelteKit",
];
function cipiJob(v) {
  const monitor = v.monitor && rollingStacks.includes(v.stack);
  const probe = `          check_http() {
            local code
            code=$(curl -sS -o /dev/null --max-time 5 --proto '=https' -w '%{http_code}' "$HEALTH_URL") || return 1
            [[ "$code" == 200 ]]
          }
          check_http || { echo "Baseline unhealthy. No deploy requested."; exit 1; }
          misses=$(mktemp)
          (
            while true; do
              if ! check_http; then date -u >> "$misses"; fi
              sleep 2
            done
          ) &
          probe=$!
          trap 'kill "$probe" 2>/dev/null || true' EXIT
`;
  const success = `            if [[ "$status" == 200 ]]; then
              for n in {1..5}; do
                sleep 2
                check_http || date -u >> "$misses"
              done
              kill "$probe" 2>/dev/null || true
              wait "$probe" || true
              trap - EXIT
              if [[ -s "$misses" ]]; then
                echo "Availability check failed at these UTC times:"
                cat "$misses"
                exit 1
              fi
              echo "All sampled requests returned HTTP 200."
              exit 0
            fi`;

  const env = v.delivery === "Cipi staging" ? "staging" : "production";
  return `
  deploy:
    name: Deploy to Cipi (${env})
    needs: check
    if: github.event_name == 'push' && github.ref == 'refs/heads/${v.branch}'
    runs-on: ubuntu-latest
    environment: ${env}
    timeout-minutes: 25
    concurrency:
      group: cipi-${env}-\${{ github.repository }}
      cancel-in-progress: false
    permissions:
      contents: read
    steps:
      - name: Confirm the tested branch tip
        env:
          GH_TOKEN: \${{ github.token }}
        run: |
          set -euo pipefail
          latest=$(gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/$GITHUB_REF_NAME" --jq .object.sha)
          test "$latest" = "$GITHUB_SHA" || { echo "Newer commit found. Skipping stale release."; exit 1; }
      - name: Deploy and wait for Cipi
        shell: bash
        env:
          CIPI_API_URL: \${{ secrets.CIPI_API_URL }}
          CIPI_API_TOKEN: \${{ secrets.CIPI_API_TOKEN }}
          CIPI_APP: \${{ vars.CIPI_APP }}
          HEALTH_URL: \${{ vars.HEALTH_URL }}
        run: |
          set -euo pipefail
          [[ "$CIPI_APP" =~ ^[a-zA-Z0-9_-]+$ && -n "$CIPI_API_TOKEN" ]]
          [[ "$CIPI_API_URL" == https://* && "$HEALTH_URL" == https://* ]]
          api() {
            curl --fail --silent --show-error --max-time 25 --proto '=https' \\
              -H "Authorization: Bearer $CIPI_API_TOKEN" -H "Accept: application/json" \\
              -X "$1" "\${CIPI_API_URL%/}/api/$2"
          }
${monitor ? probe : ""}          job=$(api POST "apps/$CIPI_APP/deploy" | jq -er '.job_id')
          [[ "$job" =~ ^[A-Za-z0-9_-]+$ ]]
          for i in {1..180}; do
            state=$(api GET "jobs/$job" | jq -er '.data.status')
            case "$state" in
              completed) break ;;
              failed|cancelled|canceled) echo "Cipi job $state"; exit 1 ;;
            esac
            sleep 5
          done
          [[ "$state" == completed ]] || { echo "Check Cipi job status before retrying."; exit 1; }
          for i in {1..6}; do
            status=$(curl -sS --max-time 10 --proto '=https' -o /dev/null -w '%{http_code}' "$HEALTH_URL" || true)
${monitor ? success : '            if [[ "$status" == 200 ]]; then echo "Healthy"; exit 0; fi'}
${monitor ? '            date -u >> "$misses"\n' : ""}            sleep 5
          done
          echo "Deploy completed but health check failed. Review rollback in Cipi."
          exit 1`;
}
function phpSteps(v) {
  const laravel = v.stack === "Laravel",
    symfony = v.stack === "Symfony";
  const composer = laravel || symfony || v.composer;
  const db = v.database || "SQLite",
    pg = db === "PostgreSQL";
  const database =
    db === "SQLite"
      ? `          DB_CONNECTION: sqlite
          DB_DATABASE: ':memory:'`
      : `          DB_CONNECTION: ${pg ? "pgsql" : "mysql"}
          DB_HOST: 127.0.0.1
          DB_PORT: '${pg ? 5432 : 3306}'
          DB_DATABASE: testing
          DB_USERNAME: runner
          DB_PASSWORD: ci_only`;
  let steps = `      - uses: shivammathur/setup-php@v2
        with:
          php-version: '${v.php === phpMatrix ? "\${{ matrix.php }}" : v.php}'
          extensions: mbstring, intl, bcmath, pdo_sqlite, pdo_mysql, pdo_pgsql, zip, redis
          coverage: none
          tools: composer:v2
      - name: Check tracked PHP files
        run: git ls-files -z '*.php' | xargs -0 -r -n1 php -l`;
  if (composer)
    steps += `
      - run: composer validate --no-check-publish
      - run: composer install --no-interaction --prefer-dist --no-progress
      - run: composer audit --locked`;
  if (v.assets)
    steps += `
      - uses: actions/setup-node@v4
        with:
          node-version: '24'
      - run: npm ci
      - run: npm run build`;
  if (laravel) {
    steps += `
      - name: Prepare disposable Laravel environment
        run: |
          cp .env.example .env
          chmod 600 .env
          php artisan key:generate
      - name: Run Laravel tests
        env:
          APP_ENV: testing
${database}${v.cache ? "\n          REDIS_HOST: 127.0.0.1\n          CACHE_STORE: redis" : ""}${v.integrations ? '\n          FILESYSTEM_DISK: s3\n          AWS_ENDPOINT: http://127.0.0.1:9000\n          AWS_ACCESS_KEY_ID: localci\n          AWS_SECRET_ACCESS_KEY: local_ci_only\n          AWS_BUCKET: testing\n          AWS_DEFAULT_REGION: us-east-1\n          AWS_USE_PATH_STYLE_ENDPOINT: "true"\n          ELASTICSEARCH_HOST: http://127.0.0.1:9200' : ""}
        run: php artisan test${v.parallel ? " --parallel" : ""}`;
    if (v.checkpoint)
      steps += `
      # Install once locally with composer require --dev andreapollastri/checkpoint
      - name: Checkpoint Laravel security review
        run: php artisan checkpoint:scan${v.strict ? " --fail-on-warn" : ""}`;
  } else if (symfony)
    steps += `
      - run: php bin/console lint:container --env=test
      - run: php bin/phpunit`;
  else if (v.stack === "LEMP")
    steps += `
      - name: Validate Compose services
        env:
          DB_PASSWORD: ci_placeholder
          DB_ROOT_PASSWORD: ci_root_placeholder
        run: docker compose config --quiet`;
  if (v.phpunit) steps += "\n      - run: vendor/bin/phpunit";
  if (v.analysis)
    steps += "\n      - run: vendor/bin/phpstan analyse --no-progress";
  if (v.pint) steps += "\n      - run: vendor/bin/pint --test";
  if (v.wpstandards)
    steps +=
      "\n      - run: vendor/bin/phpcs --standard=WordPress --extensions=php --ignore=vendor/*,node_modules/* .";
  const note = [
    laravel
      ? "Requires .env.example and tests configured for " +
        db +
        ". Verify phpunit.xml does not force another database."
      : symfony
        ? "Requires Symfony Console and bin/phpunit."
        : "Checks syntax in tracked PHP files.",
    composer ? "Commit composer.lock." : "",
    v.checkpoint
      ? "Install andreapollastri/checkpoint as a dev dependency and commit the lockfile."
      : "",
    v.parallel
      ? "Install brianium/paratest and allow test database creation."
      : "",
    v.analysis ? "Install PHPStan with a project config." : "",
    v.wpstandards
      ? "Install PHP_CodeSniffer and WordPress Coding Standards via Composer."
      : "",
    v.phpunit ? "Install PHPUnit with a test suite." : "",
    v.pint ? "Install laravel/pint." : "",
    v.integrations
      ? "Install the Flysystem S3 adapter and configure your Elasticsearch client to read ELASTICSEARCH_HOST. Local test services only."
      : "",
  ]
    .filter(Boolean)
    .join(" ");
  return [steps, note];
}
function ciServices(v) {
  let entries = "";
  if (v.database === "MySQL")
    entries += `
      mysql:
        image: mysql:8.4
        env:
          MYSQL_ROOT_PASSWORD: ci_root_only
          MYSQL_DATABASE: testing
          MYSQL_USER: runner
          MYSQL_PASSWORD: ci_only
        ports: ['3306:3306']
        options: --health-cmd="mysqladmin ping -h 127.0.0.1" --health-interval=5s --health-timeout=5s --health-retries=24`;
  if (v.database === "PostgreSQL")
    entries += `
      postgres:
        image: postgres:17-alpine
        env:
          POSTGRES_DB: testing
          POSTGRES_USER: runner
          POSTGRES_PASSWORD: ci_only
        ports: ['5432:5432']
        options: --health-cmd="pg_isready -U runner -d testing" --health-interval=5s --health-timeout=5s --health-retries=24`;
  if (v.cache)
    entries += `
      redis:
        image: redis:7-alpine
        ports: ['6379:6379']
        options: --health-cmd="redis-cli ping" --health-interval=5s --health-timeout=3s --health-retries=12`;
  return entries ? "\n    services:" + entries : "";
}
const integrationSteps = `
      - name: Start isolated S3 and search fixtures
        run: |
          set -euo pipefail
          docker run -d --name search -p 127.0.0.1:9200:9200 \\
            -e discovery.type=single-node -e xpack.security.enabled=false \\
            -e "ES_JAVA_OPTS=-Xms512m -Xmx512m" docker.elastic.co/elasticsearch/elasticsearch:8.17.3
          docker run -d --name storage -p 127.0.0.1:9000:9090 \\
            -e COM_ADOBE_TESTING_S3MOCK_STORE_INITIAL_BUCKETS=testing adobe/s3mock:5.2.3
          curl -fsS --retry 30 --retry-delay 2 --retry-all-errors http://127.0.0.1:9000/testing
          curl -fsS --retry 40 --retry-delay 3 --retry-all-errors http://127.0.0.1:9200/`;
function extraServices(v) {
  let env = "",
    services = "",
    volumes = "",
    sample = "",
    depends = "";
  if (v.s3) {
    env += `
      FILESYSTEM_DISK: s3
      AWS_ENDPOINT: http://storage:9090
      AWS_ACCESS_KEY_ID: localstorage
      AWS_SECRET_ACCESS_KEY: dummy_local_only
      AWS_BUCKET: uploads
      AWS_USE_PATH_STYLE_ENDPOINT: "true"
      AWS_DEFAULT_REGION: us-east-1`;
    services += `
  storage:
    image: adobe/s3mock:5.2.3
    environment:
      COM_ADOBE_TESTING_S3MOCK_STORE_INITIAL_BUCKETS: uploads
      COM_ADOBE_TESTING_S3MOCK_STORE_ROOT: /s3mockroot
      COM_ADOBE_TESTING_S3MOCK_STORE_RETAIN_FILES_ON_EXIT: "true"
    volumes:
      - objects:/s3mockroot`;
    volumes += "\n  objects:";
  }
  if (v.search) {
    env += "\n      ELASTICSEARCH_HOST: http://search:9200";
    services += `
  search:
    image: docker.elastic.co/elasticsearch/elasticsearch:8.17.3
    environment:
      discovery.type: single-node
      xpack.security.enabled: "false"
      ES_JAVA_OPTS: "-Xms512m -Xmx512m"
    healthcheck:
      test: ["CMD-SHELL", "curl -fsS http://localhost:9200/ >/dev/null"]
      interval: 5s
      timeout: 4s
      retries: 36
    volumes:
      - search_data:/usr/share/elasticsearch/data`;
    volumes += "\n  search_data:";
    depends += "\n      search:\n        condition: service_healthy";
  }
  return { env, services, volumes, sample, depends };
}

function webImage(v) {
  const build = `FROM node:${v.node}-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build`;
  const dist = ["React", "Vue", "Astro"].includes(v.stack);
  if (dist)
    return [
      build +
        `

FROM nginxinc/nginx-unprivileged:stable-alpine
COPY --from=build /app/dist/ /usr/share/nginx/html/
${v.stack !== "Astro" ? `RUN echo 'server { listen 8080; root /usr/share/nginx/html; location / { try_files $uri $uri/ /index.html; } }' > /etc/nginx/conf.d/default.conf\n` : ""}EXPOSE 8080`,
      "Requires package-lock.json and npm run build producing dist/. Serve on port 8080.",
    ];
  const entry = {
    "Next.js": '["npm","run","start"]',
    Nuxt: '["node",".output/server/index.mjs"]',
    SvelteKit: '["node","build"]',
  };
  return [
    build +
      `
ENV NODE_ENV=production HOST=0.0.0.0 HOSTNAME=0.0.0.0 PORT=${v.port}
RUN chown -R node:node /app
USER node
EXPOSE ${v.port}
CMD ${entry[v.stack]}`,
    "Requires package-lock.json, a server build and " +
      {
        "Next.js": "a next start script.",
        Nuxt: "the Node Nitro preset.",
        SvelteKit: "adapter-node.",
      }[v.stack],
  ];
}
function nativeImage(v) {
  const go = v.stack === "Laravel Go";
  if (!go && !/^[A-Za-z0-9_][A-Za-z0-9_-]{0,80}$/.test(v.binary))
    throw Error("Choose a valid Cargo binary name.");
  return [
    `FROM ${go ? "golang:1.26" : "rust"}-bookworm AS build
WORKDIR /src
COPY . .
RUN mkdir -p bin public resources storage && ${go ? "go build -o bin/app ." : "cargo build --locked --release --bin " + v.binary + " && cp target/release/" + v.binary + " bin/app"}

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates libssl3 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /src/bin/app bin/app
COPY --from=build /src/public public
COPY --from=build /src/resources resources
RUN mkdir -p storage && chown -R 10001:10001 storage
ENV SERVER_HOST=0.0.0.0 SERVER_PORT=${v.port} APP_ENV=production
USER 10001:10001
EXPOSE ${v.port}
ENTRYPOINT ["./bin/app"]`,
    "Beta skeleton. Prebuild frontend assets. Compile the selected database driver and set APP_KEY, DATABASE_URL and APP_URL. Verify the binary name and /up endpoint.",
  ];
}
function webSteps(v) {
  const output = {
    "Next.js": ".next/BUILD_ID",
    Nuxt: ".output/server/index.mjs",
    React: "dist/index.html",
    Vue: "dist/index.html",
    SvelteKit: "build/index.js",
    Astro: "dist/index.html",
  }[v.stack];
  return [
    `      - uses: actions/setup-node@v4
        with:
          node-version: '${v.node}'
      - run: npm ci
      - run: npm run lint --if-present
      - run: npm run typecheck --if-present
      - run: npm test --if-present
      - run: npm run build
      - run: test -s ${output}`,
    "Use npm with package-lock.json. Expected build output: " + output + ".",
  ];
}
function extraWorkflows(v, commands) {
  if (frontends.includes(v.stack)) commands[v.stack] = webSteps(v);
  commands["Static HTML"] = [
    `      - name: Validate the static entry point
        run: |
          test -s index.html
          grep -iq '<title' index.html
      - name: Check HTML
        run: npx --yes html-validate@9 '**/*.html'
      - uses: actions/upload-artifact@v4
        with:
          name: static-site
          path: |
            **/*.html
            **/*.css
            **/*.js
            **/*.svg
            **/*.png
            **/*.woff2`,
    "Expects index.html in the repository root. Review the artifact file list before use. Cipi pulls from Git.",
  ];
  const assets = v.assets
    ? `      - uses: actions/setup-node@v4
        with:
          node-version: '24'
      - run: npm ci
      - run: npm run build
`
    : "";
  commands["Laravel Go"] = [
    assets +
      `      - uses: actions/setup-go@v5
        with:
          go-version-file: go.mod
      - run: go mod verify
      - run: go vet ./...
      - run: go test ./...
      - run: go build -o bin/app .
      - run: test -x bin/app`,
    "Laravel Go beta. Commit go.sum, register the database driver and use Cipi --go.",
  ];
  commands["Laravel Rust"] = [
    assets +
      `      - run: cargo fmt --all -- --check
      - run: cargo test --locked
      - run: cargo build --locked --release --bins`,
    "Laravel Rust beta. Commit Cargo.lock, enable the database feature and use Cipi --rust.",
  ];
  if (v.stack === "Go" && v.quality)
    commands.Go[0] +=
      "\n      - run: go vet ./...\n      - run: go test -race ./...";
  if (v.stack === "Rust" && v.quality)
    commands.Rust[0] +=
      "\n      - run: cargo fmt --all -- --check\n      - run: cargo clippy --locked --all-targets -- -D warnings";
}
function configureWorkflow() {
  select("stack", "Workflow", [...stacks, "Static HTML", "Docker"]);
  select("php", "PHP version", [...versions, phpMatrix]);
  select("delivery", "After checks", [
    "CI only",
    "Cipi staging",
    "Cipi production",
  ]);
  check("monitor", "Zero-downtime HTTP checks");
  field("branch", "Target branch", "text", "main");
  select("database", "Laravel test database", [
    "SQLite",
    "MySQL",
    "PostgreSQL",
  ]);
  check("checkpoint", "Run Checkpoint", true);
  check("strict", "Fail on Checkpoint warnings");
  check("cache", "Redis cache");
  check("integrations", "Local S3 + Elasticsearch");
  check("parallel", "Parallel tests (SQLite)");
  check("pint", "Laravel Pint");
  check("composer", "Install and audit Composer dependencies");
  check("phpunit", "Run PHPUnit");
  check("analysis", "Run PHPStan");
  check("wpstandards", "WordPress Coding Standards");
  check("assets", "Build frontend assets with npm");
  check("quality", "Extra compiler and quality checks");
  select("node", "Node.js version", ["24", "22"]);
  select("python", "Python version", ["3.13", "3.12"]);
  check("pr", "Run on pull requests", true);
  check("build", "Run npm run build", true);
  check("publish", "Publish to GHCR on push");
}
function recipe() {
  const link = location.hash.slice(1);
  const items = JSON.parse(q("#recipes")?.textContent || "{}");
  const entry = Object.hasOwn(items, link) ? items[link] : null;
  if (!entry) return;
  for (const [key, value] of Object.entries(entry)) {
    const el = f(key);
    if (el) el[el.type === "checkbox" ? "checked" : "value"] = value;
  }
}

function compose(v) {
  const addon = extraServices(v);
  if (v.stack === "Static HTML" || frontends.includes(v.stack)) {
    const [image, help] = docker({ ...v, port: 8080 });
    return [
      `services:
  web:
    build: .
    ports:
      - "127.0.0.1:${v.port}:8080"`,
      help + " Download the ZIP and run docker compose up --build.",
      { Dockerfile: image + "\n", ".dockerignore": ignore },
    ];
  }
  const wp = v.stack === "WordPress",
    php = isPHP(v.stack);
  const pg = v.db === "PostgreSQL",
    maria = v.db === "MariaDB";
  const scheme = pg ? "postgresql" : "mysql",
    dbPort = pg ? 5432 : 3306;
  const password = "${DB_PASSWORD:?Set DB_PASSWORD in .env}";
  const rootPassword = "${DB_ROOT_PASSWORD:?Set DB_ROOT_PASSWORD in .env}";
  const db = pg ? "postgres:17-alpine" : maria ? "mariadb:11.4" : "mysql:8.4";
  const env = pg
    ? `POSTGRES_DB: app
      POSTGRES_USER: app
      POSTGRES_PASSWORD: "${password}"`
    : `MYSQL_DATABASE: app
      MYSQL_USER: app
      MYSQL_PASSWORD: "${password}"
      MYSQL_ROOT_PASSWORD: "${rootPassword}"`;
  const test = pg
    ? "pg_isready -U app -d app"
    : maria
      ? "healthcheck.sh --connect --innodb_initialized"
      : "mysqladmin ping -h 127.0.0.1 --silent";
  let appEnv = wp
    ? `WORDPRESS_DB_HOST: db
      WORDPRESS_DB_NAME: app
      WORDPRESS_DB_USER: app
      WORDPRESS_DB_PASSWORD: "${password}"`
    : `DB_HOST: db
      DB_PORT: "${dbPort}"
      DB_DATABASE: app
      DB_USERNAME: app
      DB_PASSWORD: "${password}"
      DB_CONNECTION: ${pg ? "pgsql" : "mysql"}
      DATABASE_URL: "${scheme}://app:${password}@db:${dbPort}/app"`;
  if (v.stack === "Laravel" || native.includes(v.stack))
    appEnv += '\n      APP_KEY: "${APP_KEY:?Set APP_KEY}"';
  if (v.stack === "Symfony")
    appEnv += '\n      APP_SECRET: "${APP_SECRET:?Set APP_SECRET}"';
  if (v.redis)
    appEnv += "\n      REDIS_HOST: redis\n      REDIS_URL: redis://redis:6379";
  if (native.includes(v.stack))
    appEnv += "\n      APP_URL: http://127.0.0.1:" + v.port;
  const route = php
    ? fpmRoute(
        v.stack,
        wp ? "/var/www/html" : "/var/www/html/public",
        "app:9000",
      )
    : `${v.frontend ? "    root /usr/share/nginx/html;\n    location / { try_files $uri /index.html; }\n" : ""}    location ${v.frontend ? "/api/" : "/"} {
        proxy_pass http://app:8080;
        proxy_set_header Host $http_host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Real-IP $remote_addr;
    }`;
  const site = `server {
    listen 80;
    server_name _;
${route}
}
`;
  const [dockerfile, requirements] = docker({ ...v, port: 8080 });
  const webBuild = php && !wp;
  const app = wp
    ? `image: wordpress:php${v.php}-fpm
    volumes:
      - wordpress:/var/www/html`
    : webBuild
      ? "build:\n      context: .\n      target: backend"
      : "build: .";
  const web = webBuild
    ? "build:\n      context: .\n      target: web"
    : "image: nginx:stable-alpine";
  const code = `services:
  web:
    ${web}
    ports:
      - "127.0.0.1:${v.port}:80"
    volumes:
      - ./site.conf:/etc/nginx/conf.d/default.conf:ro${wp ? "\n      - wordpress:/var/www/html:ro" : v.frontend ? "\n      - ./frontend/dist:/usr/share/nginx/html:ro" : ""}
    depends_on:
      - app
  app:
    ${app}
    environment:
      ${appEnv}${addon.env}
    depends_on:
      db:
        condition: service_healthy${addon.depends}
  db:
    image: ${db}
    environment:
      ${env}
    volumes:
      - db_data:${pg ? "/var/lib/postgresql/data" : "/var/lib/mysql"}
    healthcheck:
      test: ["CMD-SHELL", "${test}"]
      interval: 5s
      timeout: 5s
      retries: 20${v.redis ? "\n  redis:\n    image: redis:7-alpine" : ""}${addon.services}

volumes:
  db_data:${addon.volumes}${wp ? "\n  wordpress:" : ""}`;
  const extra = {
    "site.conf": site,
    ".env.example":
      "DB_PASSWORD=\n" +
      (pg ? "" : "DB_ROOT_PASSWORD=\n") +
      (v.stack === "Laravel" || native.includes(v.stack)
        ? "APP_KEY=\n"
        : v.stack === "Symfony"
          ? "APP_SECRET=\n"
          : ""),
  };
  if (!wp) {
    extra.Dockerfile =
      dockerfile +
      (webBuild
        ? "\n\nFROM nginx:stable-alpine AS web\nCOPY --from=backend /var/www/html/public/ /var/www/html/public/\n"
        : "\n");
    extra[".dockerignore"] = ignore + "frontend/\n";
  }
  const note = `Download the ZIP for all files. Copy .env.example to .env and set independent random hex secrets. ${v.stack === "Laravel" ? "Use php artisan key:generate --show for APP_KEY. " : ""}${wp ? "WordPress initializes a persistent volume on first run." : requirements} ${v.frontend ? "Build the frontend into frontend/dist. The backend receives /api/ paths unchanged. " : ""}Run docker compose up --build and visit http://127.0.0.1:${v.port}.${v.redis ? " Configure a Redis client in your application." : ""}`;
  return [
    code,
    note +
      (v.s3
        ? " Local S3Mock only. Install league/flysystem-aws-s3-v3 for Laravel. Wait for the uploads bucket before testing."
        : "") +
      (v.search
        ? " Local Elasticsearch runs without authentication on the Compose network. Map ELASTICSEARCH_HOST in your client."
        : "") +
      (native.includes(v.stack)
        ? " Set APP_KEY in the format expected by the native framework."
        : ""),
    extra,
  ];
}

function configure() {
  if (tool === 0) {
    select("stack", "Runtime", [...stacks, "Static HTML"]);
    select("node", "Node.js version", ["24", "22"]);
    select("python", "Python version", ["3.13", "3.12"]);
    port("Container port", 3000);
    check("build", "Run npm run build");
  } else if (tool === 1) {
    select("mode", "Server type", [...stacks, "Reverse proxy", "Static site"]);
    field("host", "Domain", "text", "example.com");
    port("Local upstream port", 3000);
    field("root", "Document root", "text", "/var/www/html");
    check("ws", "Enable WebSockets");
    check("spa", "Single-page app fallback");
    check("tls", "HTTPS with Let’s Encrypt certificates");
  } else if (tool === 2) {
    configureWorkflow();
  } else if (tool === 4) {
    select("stack", "Application", [...stacks, "Static HTML"]);
    select("db", "Database", ["MySQL", "MariaDB", "PostgreSQL"]);
    port("Local HTTP port", 8080);
    select("node", "Node.js version", ["24", "22"]);
    select("python", "Python version", ["3.13", "3.12"]);
    check("build", "Run npm run build");
    check("frontend", "Serve React or Vue from frontend/dist");
    check("redis", "Add Redis");
    check("s3", "Local S3 storage (S3Mock)");
    check("search", "Elasticsearch");
  } else {
    form.innerHTML = '<output></output><progress max="12"></progress>';
    checks.forEach((text, i) => check("task" + i, text, saved.includes(i)));
    const reset = document.createElement("button");
    reset.type = "button";
    reset.textContent = "Reset checklist";
    reset.className = "secondary";
    reset.onclick = () => {
      if (confirm("Clear your checklist progress?")) {
        form.querySelectorAll("input").forEach((el) => (el.checked = false));
        render();
      }
    };
    form.append(reset);
  }
  if (tool !== 3 && tool !== 2) select("php", "PHP version", versions);
  if (tool !== 3) {
    const picker = f("stack") || f("mode");
    picker.options[0].text = "Laravel (PHP)";
    if (tool !== 2 && isPHP(picker.value))
      picker.parentElement.after(f("php").parentElement);
  }
  if (tool === 0 || tool === 4)
    field("binary", "Cargo binary name", "text", "server");
  if (tool !== 3) {
    const picker = f("stack") || f("mode");
    const preset = [...picker.options].find(
      (o) => slugify(o.value) === location.hash.slice(1),
    );
    if (preset) picker.value = preset.value;

    if (tool === 2 || tool === 4) {
      const choice = q("#template");
      if (choice) {
        choice.onchange = () => {
          history.replaceState(
            null,
            "",
            location.pathname + (choice.value ? "#" + choice.value : ""),
          );
          activeFile = null;
          form.replaceChildren();
          configure();
          render();
          q("pre").scrollTop = 0;
        };
        if ([...choice.options].some((o) => o.value === location.hash.slice(1)))
          choice.value = location.hash.slice(1);
        picker.addEventListener("input", () => {
          choice.value = "";
          history.replaceState(null, "", location.pathname);
        });
      }
    }
    recipe();
    function defaults() {
      if ((tool === 4 || tool === 0) && picker.value === "Laravel Rust")
        f("binary").value = "app";
      if (tool === 4 && native.includes(picker.value))
        f("db").value = "PostgreSQL";
      const val = picker.value;
      if (tool === 1) {
        f("root").value =
          val === "WordPress" || val === "Static site"
            ? "/var/www/html"
            : "/var/www/html/public";
        f("port").value =
          val === "Go" || val === "Rust" || native.includes(val)
            ? 8080
            : val === "Python"
              ? 8000
              : 3000;
      }
      if (tool === 0)
        f("port").value =
          val === "Go" || val === "Rust" || native.includes(val)
            ? 8080
            : val === "Python"
              ? 8000
              : 3000;
    }
    picker.addEventListener("input", defaults);
    defaults();
  }
}
const f = (name) => form.elements.namedItem(name);
function visibility() {
  const stack = f("stack")?.value || f("mode")?.value;
  const proxy = tool === 1 && !isPHP(stack) && stack !== "Static site";
  if (tool === 4) {
    const limited = stack === "LEMP" || stack === "WordPress";
    f("db").options[2].disabled = limited;
    if (limited && f("db").value === "PostgreSQL") f("db").value = "MySQL";
  }
  const laravel = stack === "Laravel";
  const site = frontends.includes(stack) || stack === "Static HTML";
  const regularPHP = ["PHP", "LEMP", "WordPress"].includes(stack);
  const withComposer =
    isFramework(stack) || (regularPHP && f("composer")?.checked);
  const visible = {
    monitor:
      rollingStacks.includes(stack) && f("delivery")?.value !== "CI only",
    database: laravel,
    cache: laravel,
    integrations: laravel,
    parallel: laravel && f("database")?.value === "SQLite",
    pint: laravel,
    checkpoint: laravel,
    strict: laravel && f("checkpoint")?.checked,
    phpunit: regularPHP && withComposer,
    composer: regularPHP,
    wpstandards: stack === "WordPress" && withComposer,
    assets: isPHP(stack) || native.includes(stack),
    analysis: withComposer,
    delivery: cipiSupported(stack),
    quality: stack === "Go" || stack === "Rust",
    redis: !site,
    s3: !site,
    search: !site,
    db: !site,
    node: stack === "Node.js" || frontends.includes(stack),
    build: stack === "Node.js",
    python: stack === "Python",
    publish: stack === "Docker",
    port:
      tool === 4 ||
      (tool === 0
        ? !["Static HTML", "React", "Vue", "Astro"].includes(stack) &&
          !isPHP(stack)
        : proxy),
    php: isPHP(stack),
    binary: stack === "Rust" || stack === "Laravel Rust",
    frontend: !isPHP(stack) && !site,
    root: !proxy,
    ws: proxy,
    spa: stack === "Static site",
  };
  for (const [name, on] of Object.entries(visible)) {
    const el = f(name);
    if (!el) continue;
    el.disabled = !on;
    el.parentElement.style.display = on ? "" : "none";
  }
}
function docker(v) {
  if (native.includes(v.stack)) return nativeImage(v);
  if (frontends.includes(v.stack)) return webImage(v);
  if (isPHP(v.stack)) return phpImage(v);
  if (v.stack === "Rust") return rustImage(v);
  const common = `WORKDIR /app\n`;
  const expose = `ENV PORT=${v.port}\nEXPOSE ${v.port}\n`;
  if (v.stack === "Node.js")
    return [
      `FROM node:${v.node}-bookworm-slim
${common}COPY package*.json ./
RUN npm ci${v.build ? "" : " --omit=dev"}
COPY . .
${v.build ? "RUN npm run build && npm prune --omit=dev\n" : ""}ENV NODE_ENV=production
${expose}USER node
CMD ["npm", "start"]`,
      "Requires package-lock.json and an npm start script. Listen on 0.0.0.0 using the PORT environment variable.",
    ];
  if (v.stack === "Python")
    return [
      `FROM python:${v.python}-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
${common}COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
${expose}USER 10001:10001
CMD ["python", "app.py"]`,
      "Requires requirements.txt and app.py. Bind to 0.0.0.0 and read the port from PORT.",
    ];
  if (v.stack === "Go")
    return [
      `FROM golang:1.26-bookworm AS build
${common}COPY . .
RUN CGO_ENABLED=0 go build -o /server .

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /server /server
${expose}ENTRYPOINT ["/server"]`,
      "Requires a Go module with a main package at the root and no cgo dependencies. Read PORT in your application.",
    ];
  return [
    "FROM nginxinc/nginx-unprivileged:stable-alpine\nCOPY public/ /usr/share/nginx/html/\nEXPOSE 8080",
    "Place your built site in public/ with an index.html. The server listens on port 8080.",
  ];
}
function nginx(v) {
  if (
    !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(
      v.host,
    )
  )
    throw Error(
      "Use a domain such as app.example.com without a protocol or path.",
    );
  const host = v.host.toLowerCase();
  if (v.root && !/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\/?$/.test(v.root))
    throw Error("Enter an absolute directory such as /var/www/html.");
  const ssl = v.tls
    ? `server {
    listen 80;
    server_name ${host};
    return 301 https://${host}$request_uri;
}

`
    : "";
  const listen = v.tls
    ? `443 ssl;
    ssl_certificate /etc/letsencrypt/live/${host}/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/${host}/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3`
    : "80";
  const route = isPHP(v.mode)
    ? fpmRoute(v.mode, v.root, "unix:/run/php/php" + v.php + "-fpm.sock")
    : v.mode !== "Static site"
      ? `    location / {
        proxy_pass http://127.0.0.1:${v.port};
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;${v.ws ? '\n        proxy_set_header Upgrade $http_upgrade;\n        proxy_set_header Connection "upgrade";' : ""}
    }`
      : `    root ${v.root};
    index index.html;

    location / {
        try_files $uri $uri/ ${v.spa ? "/index.html" : "=404"};
    }`;
  return [
    `${ssl}server {
    listen ${listen};
    server_name ${host};
    server_tokens off;

${route}
}`,
    (isPHP(v.mode)
      ? "Check the PHP-FPM socket path and document root. "
      : v.mode !== "Static site"
        ? "Confirm the " +
          v.mode +
          " upstream listens on 127.0.0.1:" +
          v.port +
          ". "
        : "") +
      (v.tls
        ? "Install certificates at the displayed paths before enabling this configuration."
        : "HTTP only. Configure TLS here or terminate it at your load balancer."),
  ];
}
function workflow(v) {
  if (
    !/^[a-zA-Z0-9_][a-zA-Z0-9_.\/-]{0,99}$/.test(v.branch) ||
    /(\.\.|\/\.|\/\/|\.lock(?:\/|$)|[./]$)/.test(v.branch) ||
    v.branch === "HEAD"
  )
    throw Error("Use a valid branch such as main or release/v2.");
  const publish = v.stack === "Docker" && v.publish;
  const commands = {
    "Node.js": [
      `      - uses: actions/setup-node@v4
        with:
          node-version: '${v.node}'
      - run: npm ci
      - run: npm test${v.build ? "\n      - run: npm run build" : ""}`,
      "Requires package-lock.json and matching npm scripts.",
    ],
    Python: [
      `      - uses: actions/setup-python@v5
        with:
          python-version: '${v.python}'
      - run: python -m pip install -r requirements.txt pytest
      - run: python -m pytest`,
      "Requires requirements.txt and a pytest test suite.",
    ],
    Go: [
      `      - uses: actions/setup-go@v5
        with:
          go-version-file: go.mod
      - run: go test ./...
      - run: go build ./...`,
      "Requires go.mod at the repository root.",
    ],
    Docker: [
      "      - run: docker build -t local-build .",
      "Requires a Dockerfile at the repository root.",
    ],
  };
  commands.Rust = [
    `      - run: rustup default stable
      - run: cargo test --locked
      - run: cargo build --release --locked`,
    "Commit Cargo.lock alongside Cargo.toml.",
  ];
  extraWorkflows(v, commands);
  const deploy = v.delivery?.startsWith("Cipi");
  const matrix = v.php === phpMatrix;
  const [steps, note] = isPHP(v.stack) ? phpSteps(v) : commands[v.stack];
  const push = `
  publish:
    if: github.event_name == 'push'
    needs: check
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write
    steps:
      - uses: actions/checkout@v4
        with:
          persist-credentials: false
      - name: Build and publish
        env:
          GH_TOKEN: \${{ secrets.GITHUB_TOKEN }}
        run: |
          image="ghcr.io/\${GITHUB_REPOSITORY,,}:$GITHUB_SHA"
          docker build -t "$image" .
          echo "$GH_TOKEN" | docker login ghcr.io -u "$GITHUB_ACTOR" --password-stdin
          docker push "$image"`;
  return [
    `name: ${deploy ? "CI and Cipi deploy" : "CI"} · ${v.stack}
on:
  push:
    branches: ['${v.branch}']${
      v.pr
        ? `
  pull_request:
    branches: ['${v.branch}']`
        : ""
    }

permissions:
  contents: read

jobs:
  check:
    runs-on: ubuntu-latest${
      matrix
        ? `
    strategy:
      fail-fast: false
      matrix:
        php: ['8.4', '8.5', '8.6']`
        : ""
    }${ciServices(v)}
    steps:
      - uses: actions/checkout@v4
        with:
          persist-credentials: false
${v.integrations ? integrationSteps + "\n" : ""}${steps}${publish ? push : ""}${deploy ? cipiJob(v) : ""}`,
    note +
      (deploy
        ? " Configure the GitHub environment with CIPI_API_URL and CIPI_API_TOKEN secrets plus CIPI_APP and HEALTH_URL variables. Cipi deploys the current branch tip. Disable duplicate webhooks."
        : "") +
      (publish
        ? " A push to the selected branch publishes a commit-tagged image using the repository token."
        : ""),
  ];
}
function checklist() {
  const ids = checks.map((_, i) => i).filter((i) => f("task" + i).checked);
  q("output").textContent = ids.length + " of " + checks.length + " complete";
  q("progress").value = ids.length;
  if (persist)
    try {
      localStorage.setItem(key, JSON.stringify(ids));
    } catch {
      persist = false;
    }
  return [
    "# Production checklist\n\n" +
      checks
        .map((t, i) => "- [" + (ids.includes(i) ? "x" : " ") + "] " + t)
        .join("\n"),
    persist
      ? "Progress is saved in this browser."
      : "Storage unavailable. Download your progress before leaving.",
  ];
}
let files, activeFile;
function displayFile(name) {
  activeFile = name;
  q("#filename").textContent = name.split("/").pop();
  q(".preview code").textContent = files[name].trimEnd();
  q("#status").textContent = "";
  q("#filelist").replaceChildren();
  if (tool !== 4) return;
  for (const path of Object.keys(files)) {
    const tab = document.createElement("button");
    tab.textContent = path;
    tab.setAttribute("aria-pressed", path === name);
    tab.onclick = () => {
      displayFile(path);
      q("#filelist [aria-pressed=true]").focus();
      q("pre").scrollTop = 0;
    };
    q("#filelist").append(tab);
  }
}
function render() {
  visibility();
  q("#status").textContent = "";
  const v = Object.fromEntries(new FormData(form));
  try {
    if (!form.checkValidity())
      throw Error(
        "Complete all fields. Ports must be integers from 1 to 65535.",
      );
    if (v.port) v.port = String(Number(v.port));
    const [code, note, extra] = [docker, nginx, workflow, checklist, compose][
      tool
    ](v);
    const name = [
      "Dockerfile",
      "site.conf",
      ".github/workflows/ci.yml",
      "checklist.md",
      "compose.yaml",
    ][tool];
    files = { [name]: code + "\n", ...extra };
    if (tool === 0) files[".dockerignore"] = ignore;
    files["README.txt"] = q(".guide p").textContent + "\n\n" + note + "\n";
    displayFile(Object.hasOwn(files, activeFile) ? activeFile : name);
    q("#note").textContent = note;
    if (q("#monitor-link")) q("#monitor-link").hidden = !v.monitor;
    if (q("#checkpoint-info")) q("#checkpoint-info").hidden = !isPHP(v.stack);
    if (q("#cipi-link")) q("#cipi-link").hidden = !cipiSupported(v.stack);
  } catch (error) {
    files = null;
    q(".preview code").textContent = "Waiting for valid settings…";
    q("#note").textContent = error.message;
  }
  document
    .querySelectorAll(".preview button")
    .forEach((btn) => (btn.disabled = !files));
}
function save(name, blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
q("#copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(q(".preview code").textContent);
    q("#status").textContent = "Copied to clipboard.";
  } catch {
    window.getSelection().selectAllChildren(q(".preview code"));
    q("#status").textContent = "Press Ctrl+C or ⌘C to copy the selection.";
  }
};
q("#download").onclick = () =>
  save(
    q("#filename").textContent,
    new Blob([files[activeFile]], { type: "text/plain" }),
  );
q("#zip").onclick = async () => {
  try {
    const zip = new JSZip();
    for (const [name, value] of Object.entries(files)) zip.file(name, value);
    save(
      "deploying-" + Object.keys(files)[0].split("/").pop() + ".zip",
      await zip.generateAsync({ type: "blob" }),
    );
  } catch {
    q("#status").textContent =
      "Could not create ZIP. Use Download file instead.";
  }
};
configure();
form.onsubmit = (e) => e.preventDefault();
form.oninput = render;
render();
