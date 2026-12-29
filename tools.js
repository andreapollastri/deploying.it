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
const runtimes = ["Node.js", "Python", "Go", "Static HTML"];
const phpStacks = ["PHP", "Laravel", "Symfony", "WordPress", "LEMP"];
const additional = [...phpStacks, "Rust"];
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
    && docker-php-ext-install pdo_mysql pdo_pgsql intl zip opcache bcmath \\
    && rm -rf /var/lib/apt/lists/*
WORKDIR /var/www/html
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
function phpSteps(v) {
  const framework = isFramework(v.stack);
  let steps = `      - uses: shivammathur/setup-php@v2
        with:
          php-version: '${v.php}'
          extensions: mbstring, intl, bcmath, pdo_sqlite, pdo_mysql, pdo_pgsql, zip
          coverage: none
          tools: composer:v2
      - name: Check PHP syntax
        run: git ls-files -z '*.php' | xargs -0 -r -n1 php -l`;
  if (framework)
    steps +=
      "\n      - run: composer install --no-interaction --prefer-dist --no-progress";
  if (v.stack === "Laravel")
    steps += `
      - name: Run Laravel tests
        env:
          APP_ENV: testing
          DB_CONNECTION: sqlite
          DB_DATABASE: ':memory:'
        run: |
          cp .env.example .env
          php artisan key:generate
          php artisan test`;
  if (v.stack === "Symfony")
    steps += `
      - run: php bin/console lint:container --env=test
      - run: php bin/phpunit`;
  if (v.stack === "LEMP")
    steps += `
      - name: Validate Compose services
        env:
          DB_PASSWORD: ci_placeholder
          DB_ROOT_PASSWORD: ci_root_placeholder
        run: docker compose config --quiet`;
  return [
    steps,
    {
      Laravel:
        "Requires .env.example, Composer dependencies and a test suite compatible with SQLite.",
      Symfony:
        "Requires composer.lock, Symfony Console and bin/phpunit with test environment settings.",
      LEMP: "Checks PHP syntax and the generated LEMP compose.yaml. It does not start the database.",
      WordPress:
        "Checks PHP syntax in tracked plugin and theme files. Add WordPress integration tests for your project.",
    }[v.stack] || "Checks tracked PHP files with the PHP syntax linter.",
  ];
}
function compose(v) {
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
  if (v.stack === "Laravel")
    appEnv += '\n      APP_KEY: "${APP_KEY:?Set APP_KEY}"';
  if (v.stack === "Symfony")
    appEnv += '\n      APP_SECRET: "${APP_SECRET:?Set APP_SECRET}"';
  if (v.redis)
    appEnv += "\n      REDIS_HOST: redis\n      REDIS_URL: redis://redis:6379";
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
      ${appEnv}
    depends_on:
      db:
        condition: service_healthy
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
      retries: 20${v.redis ? "\n  redis:\n    image: redis:7-alpine" : ""}

volumes:
  db_data:${wp ? "\n  wordpress:" : ""}`;
  const extra = {
    "site.conf": site,
    ".env.example":
      "DB_PASSWORD=\n" +
      (pg ? "" : "DB_ROOT_PASSWORD=\n") +
      (v.stack === "Laravel"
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
  return [code, note, extra];
}

function configure() {
  if (tool === 0) {
    select("stack", "Runtime", [...runtimes, ...additional]);
    select("node", "Node.js version", ["24", "22"]);
    select("python", "Python version", ["3.13", "3.12"]);
    port("Container port", 3000);
    check("build", "Run npm run build");
  } else if (tool === 1) {
    select("mode", "Server type", [
      "Reverse proxy",
      "Static site",
      ...phpStacks,
      "Rust",
      "Go",
      "Node.js",
      "Python",
    ]);
    field("host", "Domain", "text", "example.com");
    port("Local upstream port", 3000);
    field("root", "Document root", "text", "/var/www/html");
    check("ws", "Enable WebSockets");
    check("spa", "Single-page app fallback");
    check("tls", "HTTPS with Let’s Encrypt certificates");
  } else if (tool === 2) {
    select("stack", "Workflow", [
      "Node.js",
      "Python",
      "Go",
      "Docker",
      ...additional,
    ]);
    field("branch", "Target branch", "text", "main");
    select("node", "Node.js version", ["24", "22"]);
    select("python", "Python version", ["3.13", "3.12"]);
    check("pr", "Run on pull requests", true);
    check("build", "Run npm run build", true);
    check("publish", "Publish to GHCR on push");
  } else if (tool === 4) {
    select("stack", "Application", [
      "LEMP",
      "Laravel",
      "Symfony",
      "WordPress",
      "PHP",
      "Rust",
      "Go",
      "Node.js",
      "Python",
    ]);
    select("db", "Database", ["MySQL", "MariaDB", "PostgreSQL"]);
    port("Local HTTP port", 8080);
    select("node", "Node.js version", ["24", "22"]);
    select("python", "Python version", ["3.13", "3.12"]);
    check("build", "Run npm run build");
    check("frontend", "Serve React or Vue from frontend/dist");
    check("redis", "Add Redis");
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
  if (tool !== 3) select("php", "PHP version", ["8.3", "8.4", "8.2"]);
  if (tool === 0 || tool === 4)
    field("binary", "Cargo binary name", "text", "server");
  if (tool !== 3) {
    const picker = f("stack") || f("mode");
    const preset = [...picker.options].find(
      (o) =>
        o.value.toLowerCase().replaceAll(" ", "-") === location.hash.slice(1),
    );
    if (preset) picker.value = preset.value;
    function defaults() {
      const val = picker.value;
      if (tool === 1) {
        f("root").value =
          val === "WordPress" || val === "Static site"
            ? "/var/www/html"
            : "/var/www/html/public";
        f("port").value =
          val === "Go" || val === "Rust"
            ? 8080
            : val === "Python"
              ? 8000
              : 3000;
      }
      if (tool === 0)
        f("port").value =
          val === "Go" || val === "Rust"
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
  const visible = {
    node: stack === "Node.js",
    build: stack === "Node.js",
    python: stack === "Python",
    publish: stack === "Docker",
    port:
      tool === 4 ||
      (tool === 0 ? stack !== "Static HTML" && !isPHP(stack) : proxy),
    php: isPHP(stack),
    binary: stack === "Rust",
    frontend: !isPHP(stack),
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
    `name: CI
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
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          persist-credentials: false
${steps}${publish ? push : ""}`,
    note +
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
  q("code").textContent = files[name].trimEnd();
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
  } catch (error) {
    files = null;
    q("code").textContent = "Waiting for valid settings…";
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
    await navigator.clipboard.writeText(q("code").textContent);
    q("#status").textContent = "Copied to clipboard.";
  } catch {
    window.getSelection().selectAllChildren(q("code"));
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
