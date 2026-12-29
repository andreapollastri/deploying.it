"""Named, shareable configurations for the workflow and Compose generators."""
MATRIX = "8.4 + 8.5 + 8.6"
STAGING = "Cipi staging"
PROD = "Cipi production"
CI = {}
COMPOSE = {}
GROUPS = {}

def add(group, key, label, stack, **options):
    assert key not in CI
    CI[key] = dict(stack=stack, **options)
    GROUPS.setdefault(group, []).append((key, label))

def laravel(key, label, **options):
    add("Laravel PHP", key, label, "Laravel", **options)

laravel("laravel-ci","PHP 8.6 + Checkpoint")
laravel("php-matrix","PHP 8.4–8.6 matrix",php=MATRIX)
laravel("laravel-pint","Pint + PHPStan",pint=True,analysis=True)
laravel("laravel-parallel","Parallel SQLite tests",parallel=True)
laravel("laravel-strict","Strict Checkpoint",strict=True)
laravel("laravel-vite","Vite + Pint",assets=True,pint=True)
laravel("laravel-mysql","MySQL + Redis",database="MySQL",cache=True)
laravel("laravel-postgres","PostgreSQL + Redis",database="PostgreSQL",cache=True)
laravel("laravel-full","MySQL + S3 + Elasticsearch + Redis",database="MySQL",cache=True,integrations=True)
laravel("laravel-search","PostgreSQL + S3 + search",database="PostgreSQL",integrations=True)
laravel("laravel-stage","Develop → Cipi staging",branch="develop",delivery=STAGING,database="MySQL")
laravel("laravel-release","Matrix → Cipi production",php=MATRIX,delivery=PROD,assets=True)
laravel("laravel-shop","Full stack → Cipi production",database="MySQL",cache=True,integrations=True,assets=True,delivery=PROD)
for key,label,stack,opts in [
 ("library","Composer library matrix","PHP",dict(composer=True,phpunit=True,php=MATRIX)),
 ("stan","PHPStan + PHPUnit","PHP",dict(composer=True,phpunit=True,analysis=True)),
 ("php-site","PHP → Cipi","PHP",dict(delivery=PROD)),
 ("wp-plugin","WordPress plugin matrix","WordPress",dict(php=MATRIX)),
 ("wp-quality","WordPress coding standards","WordPress",dict(composer=True,wpstandards=True)),
 ("wp-release","WordPress from Git → Cipi","WordPress",dict(delivery=PROD)),
 ("symfony-matrix","Symfony container + PHPUnit","Symfony",dict(php=MATRIX)),
 ("symfony-stage","Symfony + assets → staging","Symfony",dict(assets=True,delivery=STAGING)),
 ("symfony-prod","Symfony → Cipi","Symfony",dict(delivery=PROD)),
 ("lemp-check","LEMP Compose validation","LEMP",dict(php=MATRIX)),
 ("lemp-prod","LEMP PHP app → Cipi","LEMP",dict(delivery=PROD))]:
    add("PHP, WordPress & Symfony",key,label,stack,**opts)
for stack in ["Go","Rust","Laravel Go","Laravel Rust"]:
    key=stack.lower().replace(" ","-")
    add("Go & Rust",key+"-ci",stack+" build + tests",stack)
    if stack.startswith("Laravel"):
        add("Go & Rust",key+"-stage",stack+" → staging",stack,delivery=STAGING)
        add("Go & Rust",key+"-release",stack+" + assets → Cipi",stack,delivery=PROD,assets=True)
    else:
        add("Go & Rust",key+"-strict",stack+(" vet + race" if stack=="Go" else " fmt + Clippy"),stack,quality=True)
for stack in ["Next.js","Nuxt","React","Vue","Astro","SvelteKit","Node.js","Static HTML"]:
    key=stack.lower().replace(".","").replace(" ","-")
    add("Frontend & static",key+"-check",stack+" CI",stack)
    add("Frontend & static",key+"-prod",stack+" → Cipi",stack,delivery=PROD)
add("Containers & Python","image-build","Docker build","Docker")
add("Containers & Python","image-push","Publish to GHCR","Docker",publish=True)
add("Containers & Python","python-ci","Python 3.13 + pytest","Python")
COMPOSE={
 "laravel-full":dict(stack="Laravel",db="MySQL",s3=True,redis=True,search=True),
 "laravel-pg":dict(stack="Laravel",db="PostgreSQL",redis=True),
 "symfony-search":dict(stack="Symfony",db="PostgreSQL",redis=True,search=True),
 "wp-maria":dict(stack="WordPress",db="MariaDB",redis=True),
 "lemp-redis":dict(stack="LEMP",db="MySQL",redis=True),
 "go-spa":dict(stack="Go",db="PostgreSQL",frontend=True),
 "rust-spa":dict(stack="Rust",db="PostgreSQL",frontend=True,redis=True),
}

for stack in ['Laravel','Symfony','WordPress','Laravel Go','Laravel Rust','Next.js','Nuxt','React','Vue','Astro']:
    key=stack.lower().replace(" ","-").replace(".","")
    kind='blue/green' if stack in ['Laravel Go','Laravel Rust','Next.js','Nuxt'] else 'atomic release'
    add("Zero-downtime deploys","zero-"+key,("Laravel PHP" if stack=='Laravel' else stack)+" · "+kind,stack,delivery=PROD,monitor=True)
