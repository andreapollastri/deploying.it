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
function configure() {
  if (tool === 0) {
    select("stack", "Runtime", runtimes);
    select("node", "Node.js version", ["24", "22"]);
    select("python", "Python version", ["3.13", "3.12"]);
    port("Container port", 3000);
    check("build", "Run npm run build");
  } else if (tool === 1) {
    select("mode", "Server type", ["Reverse proxy", "Static site"]);
    field("host", "Domain", "text", "example.com");
    port("Local upstream port", 3000);
    field("root", "Document root", "text", "/var/www/html");
    check("ws", "Enable WebSockets");
    check("spa", "Single-page app fallback");
    check("tls", "HTTPS with Let’s Encrypt certificates");
  } else if (tool === 2) {
    select("stack", "Workflow", ["Node.js", "Python", "Go", "Docker"]);
    field("branch", "Target branch", "text", "main");
    select("node", "Node.js version", ["24", "22"]);
    select("python", "Python version", ["3.13", "3.12"]);
    check("pr", "Run on pull requests", true);
    check("build", "Run npm run build", true);
    check("publish", "Publish to GHCR on push");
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
}
const f = (name) => form.elements.namedItem(name);
function visibility() {
  const stack = f("stack")?.value;
  const proxy = f("mode")?.value === "Reverse proxy";
  const visible = {
    node: stack === "Node.js",
    build: stack === "Node.js",
    python: stack === "Python",
    publish: stack === "Docker",
    port: tool === 0 ? stack !== "Static HTML" : proxy,
    root: !proxy,
    ws: proxy,
    spa: !proxy,
  };
  for (const [name, on] of Object.entries(visible)) {
    const el = f(name);
    if (!el) continue;
    el.disabled = !on;
    el.parentElement.style.display = on ? "" : "none";
  }
}
function docker(v) {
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
  const route =
    v.mode === "Reverse proxy"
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
    v.tls
      ? "Install certificates at the displayed paths before enabling this configuration."
      : "HTTP only. Configure TLS here or terminate it at your load balancer.",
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
  const [steps, note] = commands[v.stack];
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
let files;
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
    const [code, note] = [docker, nginx, workflow, checklist][tool](v);
    const name = [
      "Dockerfile",
      "site.conf",
      ".github/workflows/ci.yml",
      "checklist.md",
    ][tool];
    files = { [name]: code + "\n" };
    if (tool === 0)
      files[".dockerignore"] =
        ".git\n.github\n.env\n.env.*\n*.pem\n*.key\n.npmrc\nnode_modules\n.venv\n__pycache__\ncoverage\n";
    files["README.txt"] = q(".guide p").textContent + "\n\n" + note + "\n";
    q("#filename").textContent = name.split("/").pop();
    q("code").textContent = code;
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
    new Blob([Object.values(files)[0]], { type: "text/plain" }),
  );
q("#zip").onclick = async () => {
  try {
    const zip = new JSZip();
    for (const [name, value] of Object.entries(files)) zip.file(name, value);
    save(
      "deploying-" + q("#filename").textContent + ".zip",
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
