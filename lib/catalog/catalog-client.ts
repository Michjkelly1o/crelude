// AUTO-GENERATED FROM lib/catalog/data.ts — DO NOT EDIT BY HAND.
//
// Regenerate with: npm run sync:catalog-client
// (runs automatically before `npm run dev` and `npm run build`).
//
// This file is the CLIENT-SAFE mirror of the catalog. The full data
// (purpose, bestFor, tags, ruleProfiles, tier, tierBadge,
// documentation, estimatedCost) lives in `lib/catalog/data.ts`
// which is `import 'server-only'` and rejects client imports.

import type { CatalogTool } from './types';

export const ALL_CATALOG_TOOLS_CLIENT: CatalogTool[] = [
  {
    "id": "alpine-js",
    "displayName": "Alpine.js",
    "category": "frontend_and_hosting",
    "website": "https://alpinejs.dev",
    "pricing": "Free (open-source)",
    "pricingUrl": "https://alpinejs.dev",
    "capabilities": [
      "frontend-framework",
      "spa-framework"
    ],
    "aliases": [
      "alpine",
      "alpinejs",
      "alpine.js",
      "alpine js",
      "alpine-js",
      "alpine framework",
      "alpinejs framework",
      "alpine.js framework",
      "alpine dev",
      "alpinejs dev",
      "alpine library",
      "alpinejs library",
      "alpinejs.dev",
      "alpine-js-cdn",
      "alpine cdn"
    ]
  },
  {
    "id": "dynamodb",
    "displayName": "Amazon DynamoDB",
    "category": "database_and_backend",
    "website": "https://aws.amazon.com/dynamodb",
    "pricing": "Free tier (25GB) | Pay-as-you-go",
    "pricingUrl": "https://aws.amazon.com/dynamodb/pricing/",
    "capabilities": [
      "nosql-db",
      "schema-nosql"
    ],
    "aliases": [
      "dynamodb",
      "dynamo",
      "dynamo db",
      "amazon dynamodb",
      "aws dynamodb",
      "aws dynamo",
      "ddb",
      "amazon ddb",
      "aws ddb",
      "dynamodb nosql",
      "amazon dynamo db",
      "aws dynamo db",
      "dynamodb cloud",
      "ddb aws",
      "dynamodb serverless"
    ]
  },
  {
    "id": "amazon-ses",
    "displayName": "Amazon SES",
    "category": "email_and_messaging",
    "website": "https://aws.amazon.com/ses",
    "pricing": "Pay-as-you-go ($0.10 per 1000 emails)",
    "pricingUrl": "https://aws.amazon.com/ses/pricing/",
    "capabilities": [
      "transactional-email"
    ],
    "aliases": [
      "aws ses",
      "ses",
      "amazon ses",
      "amazon simple email service",
      "aws simple email service",
      "aws email",
      "amazon email service",
      "simple email service",
      "ses api",
      "ses smtp",
      "amazon-ses",
      "ses email",
      "ses aws",
      "ses amazon"
    ]
  },
  {
    "id": "angular",
    "displayName": "Angular",
    "category": "frontend_and_hosting",
    "website": "https://angular.io",
    "pricing": "Free (open-source)",
    "pricingUrl": "https://angular.io",
    "capabilities": [
      "frontend-framework",
      "spa-framework"
    ],
    "aliases": [
      "angular",
      "angular.io",
      "angularjs",
      "ng",
      "angular framework",
      "angular cli",
      "angular 2",
      "google angular",
      "angular typescript",
      "angular ts",
      "angular web",
      "angular dev",
      "ng-cli",
      "@angular"
    ]
  },
  {
    "id": "anthropic-claude-api",
    "displayName": "Anthropic Claude API",
    "category": "ai_and_llms",
    "website": "https://anthropic.com",
    "pricing": "Pay-as-you-go",
    "pricingUrl": "https://claude.com/pricing#api",
    "capabilities": [
      "text-generation",
      "multimodal-inference"
    ],
    "aliases": [
      "claude",
      "anthropic",
      "claude api",
      "anthropic api",
      "anthropic claude",
      "claude 3",
      "claude 3.5",
      "claude 4",
      "claude opus",
      "claude sonnet",
      "claude haiku",
      "claude ai",
      "anthropic ai",
      "claude llm",
      "claude sdk"
    ]
  },
  {
    "id": "apidog",
    "displayName": "Apidog",
    "category": "core_dev_tools",
    "website": "https://apidog.com",
    "pricing": "Free $0/mo | Basic $12/mo | Professional $24/mo | Enterprise",
    "pricingUrl": "https://apidog.com/pricing/",
    "capabilities": [
      "api-framework",
      "workflow-builder",
      "ui-components"
    ],
    "aliases": [
      "api-dog",
      "apidog-client",
      "postman-alternative-apidog",
      "api-workspace",
      "api-design-tool",
      "api-debugging-tool",
      "apidog-app"
    ]
  },
  {
    "id": "apify",
    "displayName": "Apify",
    "category": "data_and_scraping",
    "website": "https://apify.com",
    "pricing": "Free $0/mo | Starter $29/mo | Scale $199/mo",
    "pricingUrl": "https://apify.com/pricing",
    "capabilities": [
      "web-scraping",
      "headless-browser"
    ],
    "aliases": [
      "apify",
      "apify.com",
      "apify sdk",
      "apify api",
      "apify cli",
      "apify scraper",
      "apify crawler",
      "apify actors",
      "crawlee",
      "apify platform",
      "apify automation",
      "apify web scraping",
      "apify cloud",
      "apify tool",
      "apify serverless"
    ]
  },
  {
    "id": "appdynamics",
    "displayName": "AppDynamics",
    "category": "analytics_and_monitoring",
    "website": "https://appdynamics.com",
    "pricing": "Infrastructure Monitoring $6/vCPU/mo | Premium Edition $33/vCPU/mo | Enterprise Edition $50/vCPU/mo",
    "pricingUrl": "https://www.splunk.com/en_us/products/pricing/observability.html#appdynamics",
    "capabilities": [
      "workflow-builder",
      "api-framework"
    ],
    "aliases": [
      "appdynamics",
      "appd",
      "splunk appdynamics",
      "app dynamics",
      "appd saas",
      "appd controller",
      "appd agent",
      "appd apm",
      "appd monitoring",
      "appd analytics",
      "appd splunk",
      "cisco appdynamics",
      "appd dashboard"
    ]
  },
  {
    "id": "appwrite",
    "displayName": "Appwrite",
    "category": "database_and_backend",
    "website": "https://appwrite.io",
    "pricing": "Free $0/mo | Pro from $25/mo",
    "pricingUrl": "https://appwrite.io/pricing",
    "capabilities": [
      "baas",
      "sql-db",
      "auth-managed",
      "object-storage",
      "schema-nosql"
    ],
    "aliases": [
      "appwrite",
      "appwrite.io",
      "app write",
      "appwrite baas",
      "appwrite backend",
      "appwrite db",
      "appwrite database",
      "appwrite cloud",
      "appwrite open source",
      "appwrite self hosted",
      "firebase alternative",
      "open source firebase",
      "self hosted firebase"
    ]
  },
  {
    "id": "arangodb",
    "displayName": "ArangoDB",
    "category": "database_and_backend",
    "website": "https://arangodb.com",
    "pricing": "Community Edition $0/mo | Managed Cloud starts at $0.20/hr | Enterprise Custom",
    "pricingUrl": "https://arango.ai/pricing/",
    "capabilities": [
      "nosql-db",
      "sql-db",
      "api-framework",
      "vector-db",
      "schema-custom"
    ],
    "aliases": [
      "arangodb",
      "arango",
      "arango db",
      "arangodb.com",
      "arango cloud",
      "arango oasis",
      "aql",
      "arango graph",
      "arango search",
      "foxx",
      "arangodb oasis",
      "arangosh",
      "multi-model database",
      "graph database"
    ]
  },
  {
    "id": "ariakit",
    "displayName": "Ariakit",
    "category": "ui_dev_tools",
    "website": "https://ariakit.org",
    "pricing": "Free and Open Source $0/mo",
    "pricingUrl": "https://ariakit.org",
    "capabilities": [
      "ui-components",
      "frontend-framework"
    ],
    "aliases": [
      "ariakit",
      "aria-kit",
      "reakit",
      "reakit-v2",
      "ariakit-react",
      "ariakit-ui",
      "ariakit-lib",
      "aria-kit-react",
      "ariakit-components",
      "aria-kit-components",
      "ariakit-toolkit",
      "react-ariakit",
      "ariakit-headless",
      "ariakit-web",
      "aria-kit-library"
    ]
  },
  {
    "id": "ark-ui",
    "displayName": "Ark UI",
    "category": "ui_dev_tools",
    "website": "https://ark-ui.com",
    "pricing": "Free and Open Source $0/mo | Ark Plus Personal $199 | Ark Plus Team $599",
    "pricingUrl": "https://ark-ui.com/plus",
    "capabilities": [
      "ui-components",
      "frontend-framework"
    ],
    "aliases": [
      "arkui",
      "ark-ui",
      "chakra-ark",
      "zag-ark",
      "ark-component-library",
      "ark-components",
      "ark-headless",
      "ark-ui-react",
      "ark-ui-vue",
      "ark-ui-solid",
      "ark-ui-lib",
      "ark-ui-components",
      "ark-headless-ui",
      "arkui-framework",
      "ark-plus"
    ]
  },
  {
    "id": "astro",
    "displayName": "Astro",
    "category": "frontend_and_hosting",
    "website": "https://astro.build",
    "pricing": "Free (open-source)",
    "pricingUrl": "https://astro.build",
    "capabilities": [
      "frontend-framework",
      "ssg-framework"
    ],
    "aliases": [
      "astro",
      "astro.build",
      "astro build",
      "astro framework",
      "astro js",
      "astrojs",
      "astro static site generator",
      "astro ssg",
      "astro web framework",
      "astro frontend",
      "astro islands"
    ]
  },
  {
    "id": "auth-js",
    "displayName": "Auth.js",
    "category": "authentication",
    "website": "https://authjs.dev",
    "pricing": "Free (open-source, self-hosted)",
    "pricingUrl": "https://authjs.dev",
    "capabilities": [
      "auth-self-hosted"
    ],
    "aliases": [
      "authjs",
      "auth.js",
      "next-auth",
      "nextauth",
      "nextauthjs",
      "nextauth.js",
      "auth js",
      "auth-js",
      "next auth",
      "react auth",
      "js auth",
      "authjs dev",
      "auth library",
      "self hosted auth"
    ]
  },
  {
    "id": "axiom",
    "displayName": "Axiom",
    "category": "workflow_automation",
    "website": "https://axiom.co/",
    "pricing": "Personal $0/mo | Cloud $25/mo + Pay-as-you-go (~$0.12/GB ingest)",
    "pricingUrl": "https://axiom.co/pricing",
    "capabilities": [
      "serverless-compute",
      "workflow-builder"
    ],
    "aliases": [
      "axiom",
      "axiom.co",
      "axiom observability",
      "axiom logs",
      "axiom logging",
      "axiom analytics",
      "axiom ai",
      "axiom eventdb",
      "axiom cloud",
      "axiom-co",
      "axiom processing language",
      "apl",
      "axiom ingest",
      "axiom query"
    ]
  },
  {
    "id": "betterstack",
    "displayName": "BetterStack",
    "category": "database_and_backend",
    "website": "https://betterstack.com/",
    "pricing": "Free $0/mo | Starts at $29/mo | Telemetry Nano bundle $38/mo |  Custom Enterprise",
    "pricingUrl": "https://betterstack.com/pricing",
    "capabilities": [
      "serverless-compute",
      "workflow-builder"
    ],
    "aliases": [
      "better stack",
      "betterstack",
      "better uptime",
      "betteruptime",
      "better logs",
      "betterlogs",
      "logtail",
      "better monitoring",
      "better observability",
      "better stack monitoring",
      "better stack logs",
      "better stack uptime",
      "better stack tracing",
      "better stack apm",
      "better stack incident"
    ]
  },
  {
    "id": "braintree",
    "displayName": "Braintree",
    "category": "payments",
    "website": "https://braintreepayments.com",
    "pricing": "Pay-as-you-go (2.89% + $0.29 per transaction)",
    "pricingUrl": "https://www.braintreepayments.com/pricing",
    "capabilities": [
      "payment-gateway",
      "subscription-billing",
      "api-framework",
      "ui-components"
    ],
    "aliases": [
      "braintree",
      "braintree payments",
      "paypal braintree",
      "braintree sdk",
      "braintree api",
      "braintree gateway",
      "braintree direct",
      "braintree pay",
      "braintree dev",
      "braintreepayments",
      "braintree js",
      "braintree graphql",
      "braintree e-commerce",
      "braintree payment gateway"
    ]
  },
  {
    "id": "braintrust",
    "displayName": "Braintrust",
    "category": "ai_and_llms",
    "website": "https://braintrustdata.com",
    "pricing": "Free $0/mo | Pro $249/mo | Enterprise Custom",
    "pricingUrl": "https://www.braintrustdata.com/pricing",
    "capabilities": [
      "text-generation",
      "workflow-builder",
      "api-framework"
    ],
    "aliases": [
      "braintrust",
      "braintrustdata",
      "braintrust ai",
      "braintrust llm",
      "braintrust observability",
      "braintrust evals",
      "braintrust data",
      "braintrust tracing",
      "braintrust platform",
      "braintrust-ai",
      "braintrust-data",
      "bt ai",
      "bt-st"
    ]
  },
  {
    "id": "browserbase",
    "displayName": "Browserbase",
    "category": "data_and_scraping",
    "website": "https://www.browserbase.com",
    "pricing": "Free $0/mo | Developer $20/mo | Startup $99/mo | Scale Custom",
    "pricingUrl": "https://www.browserbase.com/pricing",
    "capabilities": [
      "serverless-compute",
      "media-processing"
    ],
    "aliases": [
      "browser base",
      "browserbase api",
      "browser-base",
      "bb-infra",
      "headless-bb",
      "bb-browser",
      "browserbase-cloud",
      "bb-automation",
      "bb-scraper",
      "bb-agent-browser",
      "bb-runtime",
      "bb-headless"
    ]
  },
  {
    "id": "bubble",
    "displayName": "Bubble",
    "category": "ui_dev_tools",
    "website": "https://bubble.io",
    "pricing": "Free $0/mo | Starter $69/mo | Growth $249/mo",
    "pricingUrl": "https://bubble.io/pricing",
    "capabilities": [
      "full-stack-no-code"
    ],
    "aliases": [
      "bubble",
      "bubble.io",
      "bubble io",
      "bubble no-code",
      "bubble nocode",
      "bubble app builder",
      "bubble builder",
      "bubble visual programming",
      "bubble saas",
      "bubble platform",
      "bubble fullstack",
      "bubble dev",
      "bubble web app",
      "bubble framework",
      "bubble editor"
    ]
  },
  {
    "id": "builder-io",
    "displayName": "Builder.io",
    "category": "cms_and_content",
    "website": "https://builder.io",
    "pricing": "Free $0/mo | Pro $30/mo | Team $50/mo",
    "pricingUrl": "https://www.builder.io/pricing",
    "capabilities": [
      "visual-cms",
      "headless-cms"
    ],
    "aliases": [
      "builder",
      "builderio",
      "builder.io",
      "builder-io",
      "builder cms",
      "visual cms",
      "headless cms",
      "react cms",
      "nextjs cms",
      "drag and drop cms",
      "visual headless cms",
      "builder.io sdk",
      "builder.io react",
      "builder.io nextjs"
    ]
  },
  {
    "id": "casdoor",
    "displayName": "Casdoor",
    "category": "authentication",
    "website": "https://casdoor.org",
    "pricing": "Self-hosted $0/mo | Basic $10.01/mo | Premium $20.02/mo | Enterprise $30.03/mo",
    "pricingUrl": "https://casdoor.ai/docs/pricing/overview/",
    "capabilities": [
      "auth-managed",
      "auth-self-hosted",
      "api-framework",
      "ui-components"
    ],
    "aliases": [
      "casdoor",
      "casdoor.org",
      "casdoor.ai",
      "casdoor auth",
      "casdoor iam",
      "casdoor sso",
      "casdoor sdk",
      "casdoor login",
      "casdoor identity",
      "casdoor authentication",
      "casdoor oauth",
      "casdoor oidc",
      "casdoor saml",
      "casdoor cas"
    ]
  },
  {
    "id": "cerbos",
    "displayName": "Cerbos",
    "category": "authentication",
    "website": "https://cerbos.dev",
    "pricing": "Open Source $0/mo | Hub Development From $25/mo | Hub Production From $933/mo | Enterprise Custom",
    "pricingUrl": "https://cerbos.dev/pricing",
    "capabilities": [
      "auth-managed",
      "auth-self-hosted"
    ],
    "aliases": [
      "cerbos-hub",
      "cerbos-authz",
      "cerbos-pdp",
      "cerbos-policy",
      "cerbos-oss",
      "cerbos-api",
      "cerbos-service",
      "cerbos-engine",
      "cerbos-iam",
      "cerbos-security",
      "cerbos-pdp-engine"
    ]
  },
  {
    "id": "chakra-ui-pro",
    "displayName": "Chakra UI Pro",
    "category": "frontend_and_hosting",
    "website": "https://pro.chakra-ui.com/",
    "pricing": "Free $0/mo | Pro $10/mo | Enterprise B2B $100/mo",
    "pricingUrl": "https://pro.chakra-ui.com/pricing",
    "capabilities": [
      "ui-components"
    ],
    "aliases": [
      "chakra ui pro",
      "chakrapro",
      "chakra pro",
      "chakra ui",
      "chakra-ui",
      "chakra react",
      "chakra ui react",
      "chakra components",
      "chakra ui templates",
      "chakra pro react",
      "chakra ui pro components",
      "chakra design system",
      "chakra ui kits"
    ]
  },
  {
    "id": "checkly",
    "displayName": "Checkly",
    "category": "workflow_automation",
    "website": "https://www.checklyhq.com/",
    "pricing": "Hobby $0/mo | Starter $24/mo | Team $64/mo | Enterprise Custom",
    "pricingUrl": "https://www.checklyhq.com/pricing/",
    "capabilities": [
      "workflow-builder",
      "api-framework"
    ],
    "aliases": [
      "checkly",
      "checklyhq",
      "checkly.com",
      "checkly api",
      "checkly cli",
      "checkly monitoring",
      "checkly synthetic",
      "checkly playwright",
      "checkly uptime",
      "checkly mac",
      "monitoring as code",
      "synthetic monitoring",
      "api monitoring",
      "e2e monitoring"
    ]
  },
  {
    "id": "chroma",
    "displayName": "Chroma",
    "category": "database_and_backend",
    "website": "https://trychroma.com",
    "pricing": "Free (Self-Hosted) | Team $250/mo",
    "pricingUrl": "https://trychroma.com/pricing",
    "capabilities": [
      "vector-db"
    ],
    "aliases": [
      "chroma",
      "chromadb",
      "chroma db",
      "trychroma",
      "trychroma.com",
      "chroma vector store",
      "chroma vector db",
      "chroma embedding",
      "chroma ai",
      "chroma open source",
      "chroma database",
      "chroma local",
      "vector db",
      "embedding db"
    ]
  },
  {
    "id": "cleaver",
    "displayName": "Cleaver",
    "category": "frontend_and_hosting",
    "website": "https://cleavr.io",
    "pricing": "Lite $5.5/mo | Pro $15/mo | Business $30/mo",
    "pricingUrl": "https://cleavr.io/pricing",
    "capabilities": [
      "static-hosting",
      "sql-db",
      "cache-db"
    ],
    "aliases": [
      "cleaver",
      "cleavr",
      "cleavr.io",
      "cleaver cloud",
      "cleaver hosting",
      "cleaver deploy",
      "cleaver app",
      "cleaver server",
      "cleaver paas",
      "cleavr cloud",
      "cleavr app",
      "cleavr server",
      "cleavr vps",
      "cleavr devops"
    ]
  },
  {
    "id": "clerk",
    "displayName": "Clerk",
    "category": "authentication",
    "website": "https://clerk.com",
    "pricing": "Hobby $0/mo | Pro $25/mo | Business $300/mo",
    "pricingUrl": "https://clerk.com/pricing",
    "capabilities": [
      "auth-managed",
      "ui-components",
      "b2b-auth"
    ],
    "aliases": [
      "clerk",
      "clerk.com",
      "clerk auth",
      "clerk authentication",
      "clerk dev",
      "clerk nextjs",
      "clerk react",
      "clerk sdk",
      "clerk ui",
      "clerk b2b",
      "clerk user management"
    ]
  },
  {
    "id": "clickhouse",
    "displayName": "ClickHouse",
    "category": "database_and_backend",
    "website": "https://clickhouse.com/",
    "pricing": "Self-hosted $0/mo | Basic starts at $66/mo | Scale starts at $499/mo | Enterprise starts at $2,669/mo",
    "pricingUrl": "https://clickhouse.com/pricing",
    "capabilities": [
      "sql-db",
      "nosql-db",
      "schema-sql"
    ],
    "aliases": [
      "clickhouse",
      "clickhouse db",
      "click house",
      "chdb",
      "ch db",
      "clickhouse.com",
      "clickhouse warehouse",
      "clickhouse olap",
      "clickhouse sql",
      "clickhouse cloud",
      "clickhouse database",
      "clickhouse-client",
      "clickhouse-server",
      "ch-client",
      "ch-server"
    ]
  },
  {
    "id": "cloudflare-pages",
    "displayName": "Cloudflare Pages",
    "category": "frontend_and_hosting",
    "website": "https://pages.cloudflare.com",
    "pricing": "Free $0/mo | Pro $25/mo | Business $250/mo",
    "pricingUrl": "https://www.cloudflare.com/pricing/",
    "capabilities": [
      "static-hosting",
      "serverless-hosting",
      "edge-hosting"
    ],
    "aliases": [
      "cloudflare pages",
      "cf pages",
      "pages.dev",
      "cloudflare-pages",
      "cf-pages",
      "cloudflare static hosting",
      "cf hosting",
      "cloudflare jamstack",
      "cloudflare edge pages",
      "pages deployment",
      "cloudflare web hosting",
      "cf web",
      "cloudflare ssg"
    ]
  },
  {
    "id": "cloudflare-r2",
    "displayName": "Cloudflare R2",
    "category": "database_and_backend",
    "website": "https://cloudflare.com/developer-platform/r2",
    "pricing": "Free 10GB/mo | $0.015/GB/mo",
    "pricingUrl": "https://www.cloudflare.com/developer-platform/products/r2/",
    "capabilities": [
      "object-storage"
    ],
    "aliases": [
      "cloudflare r2",
      "r2",
      "r2 storage",
      "cloudflare s3",
      "cf r2",
      "cloudflare object storage",
      "r2 buckets",
      "r2 cloudflare",
      "cloudflare storage",
      "r2 s3",
      "cloudflare r2 storage",
      "cf storage"
    ]
  },
  {
    "id": "cloudflare-stream",
    "displayName": "Cloudflare Stream",
    "category": "database_and_backend",
    "website": "https://cloudflare.com/products/cloudflare-stream",
    "pricing": "Starter starts at $5/mo | Creator starts at $50/mo",
    "pricingUrl": "https://www.cloudflare.com/developer-platform/products/cloudflare-stream/",
    "capabilities": [
      "video-hosting",
      "media-processing"
    ],
    "aliases": [
      "cloudflare stream",
      "cf stream",
      "cf-stream",
      "cloudflare video",
      "cf video",
      "cloudflare streaming",
      "cf streaming",
      "cloudflare live",
      "cf live",
      "cloudflare vod",
      "cf vod",
      "cloudflare video api",
      "cf video api",
      "stream cloudflare"
    ]
  },
  {
    "id": "cloudflare-workers",
    "displayName": "Cloudflare Workers",
    "category": "database_and_backend",
    "website": "https://workers.cloudflare.com",
    "pricing": "Free $0/mo | Paid starts at $5/mo",
    "pricingUrl": "https://workers.cloudflare.com/",
    "capabilities": [
      "serverless-compute"
    ],
    "aliases": [
      "cloudflare workers",
      "cf workers",
      "cfw",
      "workers.dev",
      "cloudflare serverless",
      "cloudflare edge functions",
      "edge functions",
      "cf edge functions",
      "cloudflare edge",
      "cf edge",
      "cloudflare compute",
      "cf functions",
      "workers",
      "cloudflare worker",
      "cf worker"
    ]
  },
  {
    "id": "cloudinary",
    "displayName": "Cloudinary",
    "category": "database_and_backend",
    "website": "https://cloudinary.com",
    "pricing": "Free $0/mo | Plus $99/mo | Advanced $249/mo",
    "pricingUrl": "https://cloudinary.com/pricing",
    "capabilities": [
      "object-storage",
      "media-processing"
    ],
    "aliases": [
      "cloudinary",
      "cloudinary.com",
      "cloudinary api",
      "cloudinary image",
      "cloudinary video",
      "cloudinary cdn",
      "cloudinary sdk",
      "cloudinary media",
      "cloudinary dam",
      "cloudinary programmable media",
      "cloudinary storage",
      "cloudinary hosting",
      "cloudinary transform",
      "cloudinary optimization",
      "cloudinary developer"
    ]
  },
  {
    "id": "cockroachdb",
    "displayName": "CockroachDB",
    "category": "database_and_backend",
    "website": "https://cockroachlabs.com",
    "pricing": "Basic $0/mo | Standard starts at $0.18/hr | Advanced starts at $0.59/hr",
    "pricingUrl": "https://www.cockroachlabs.com/pricing/",
    "capabilities": [
      "sql-db",
      "nosql-db",
      "vector-db",
      "schema-sql"
    ],
    "aliases": [
      "cockroachdb",
      "cockroach db",
      "cockroach",
      "crdb",
      "cockroach labs",
      "cockroachdb cloud",
      "cockroachdb serverless",
      "cockroachdb dedicated",
      "distributed sql",
      "postgres alternative",
      "distributed postgres",
      "cloud native sql",
      "cockroach-db",
      "cockroach sql"
    ]
  },
  {
    "id": "cohere-api",
    "displayName": "Cohere API",
    "category": "ai_and_llms",
    "website": "https://cohere.com",
    "pricing": "Pay-as-you-go",
    "pricingUrl": "https://cohere.com/pricing",
    "capabilities": [
      "text-generation",
      "rag-specialized"
    ],
    "aliases": [
      "cohere",
      "cohere ai",
      "cohere api",
      "cohere command",
      "command r",
      "command r plus",
      "command a",
      "cohere embeddings",
      "cohere rag",
      "cohere rerank",
      "cohere llm",
      "cohere-ai",
      "cohereai",
      "cohere cloud"
    ]
  },
  {
    "id": "contentful",
    "displayName": "Contentful",
    "category": "cms_and_content",
    "website": "https://contentful.com",
    "pricing": "Free $0/mo | Lite $300/mo",
    "pricingUrl": "https://www.contentful.com/pricing/",
    "capabilities": [
      "headless-cms",
      "structured-content"
    ],
    "aliases": [
      "contentful",
      "contentful.com",
      "contentful cms",
      "contentful api",
      "contentful headless",
      "contentful headless cms",
      "contentful sdk",
      "contentful graphql",
      "contentful cda",
      "contentful cma",
      "contentful delivery api",
      "contentful management api",
      "contentful js",
      "contentful react",
      "contentful nextjs"
    ]
  },
  {
    "id": "coolify",
    "displayName": "Coolify",
    "category": "devops_and_infrastructure",
    "website": "https://coolify.io",
    "pricing": "Self-hosted $0/mo | Cloud starts at $5/mo (up to 2 servers) + $3/mo for additional server",
    "pricingUrl": "https://coolify.io/pricing",
    "capabilities": [
      "static-hosting",
      "container-hosting",
      "sql-db",
      "nosql-db"
    ],
    "aliases": [
      "coolify",
      "coolify.io",
      "coolify paas",
      "coolify hosting",
      "coolify deploy",
      "coolify devops",
      "coolify docker",
      "heroku alternative",
      "self-hosted heroku",
      "netlify alternative"
    ]
  },
  {
    "id": "cosmic-js",
    "displayName": "Cosmic",
    "category": "cms_and_content",
    "website": "https://www.cosmicjs.com",
    "pricing": "Free $0 | Builder $49/mo | Team $299/mo | Business $499/mo | Enterprise Custom",
    "pricingUrl": "https://www.cosmicjs.com/pricing",
    "capabilities": [
      "api-framework",
      "media-processing",
      "text-generation",
      "workflow-builder"
    ],
    "aliases": [
      "cosmicjs",
      "cosmic-js",
      "cosmicjs-api",
      "cosmic-headless",
      "cosmic-ai",
      "cosmic-buckets",
      "cosmic-cloud",
      "cosmic-api",
      "cosmic",
      "cosmic-cms"
    ]
  },
  {
    "id": "courier",
    "displayName": "Courier",
    "category": "email_and_messaging",
    "website": "https://courier.com",
    "pricing": "Developer $0/mo 10k messages included for free | Business $0.005/mo | Enterprise custom",
    "pricingUrl": "https://www.courier.com/pricing/",
    "capabilities": [
      "transactional-email",
      "sms-messaging"
    ],
    "aliases": [
      "courier",
      "courier.com",
      "trycourier",
      "courier api",
      "courier sdk",
      "courier app",
      "courier notifications",
      "courier messaging",
      "courier notification",
      "courier dev",
      "courier platform",
      "courier inbox",
      "courier push",
      "courier email",
      "trycourier.com"
    ]
  },
  {
    "id": "crawlee",
    "displayName": "Crawlee",
    "category": "data_and_scraping",
    "website": "https://crawlee.dev",
    "pricing": "Free and Open Source $0/mo",
    "pricingUrl": "https://crawlee.dev",
    "capabilities": [
      "workflow-builder",
      "api-framework"
    ],
    "aliases": [
      "crawlee",
      "crawlee.dev",
      "crawlee-js",
      "crawlee-python",
      "crawlee framework",
      "apify crawlee",
      "crawlee scraping",
      "crawlee crawler",
      "crawlee automation",
      "crawlee sdk",
      "crawlee nodejs",
      "crawlee library",
      "crawlee ts",
      "crawlee playwright",
      "crawlee puppeteer"
    ]
  },
  {
    "id": "dagster",
    "displayName": "Dagster",
    "category": "workflow_automation",
    "website": "https://dagster.io",
    "pricing": "Open Source $0/mo | Solo $10/mo + $0.040/credit | Starter $100/mo + $0.035/credit | Pro Contact Sales",
    "pricingUrl": "https://dagster.io/pricing",
    "capabilities": [
      "workflow-builder",
      "serverless-compute"
    ],
    "aliases": [
      "dagster",
      "dagster.io",
      "dagster io",
      "dagster orchestration",
      "dagster pipeline",
      "dagster data",
      "dagster python",
      "dagster framework",
      "dagster workflow",
      "dagster tool",
      "dagster ui",
      "dagster cloud",
      "dagster dev",
      "dagster engine",
      "dagster scheduler"
    ]
  },
  {
    "id": "daisyui",
    "displayName": "DaisyUI",
    "category": "frontend_and_hosting",
    "website": "https://daisyui.com",
    "pricing": "Free (open-source)",
    "pricingUrl": "https://daisyui.com",
    "capabilities": [
      "ui-components",
      "css-framework"
    ],
    "aliases": [
      "daisyui",
      "daisy ui",
      "daisy-ui",
      "daisyui tailwind",
      "tailwind daisyui",
      "daisyui components",
      "daisyui library",
      "daisyui css",
      "daisyui plugin",
      "daisyui svelte",
      "daisyui react",
      "daisyui npm",
      "daisyui tailwind css"
    ]
  },
  {
    "id": "datadog",
    "displayName": "Datadog",
    "category": "analytics_and_monitoring",
    "website": "https://datadoghq.com",
    "pricing": "Free $0/mo | Pro $15/host/mo | Enterprise $23/host/mo",
    "pricingUrl": "https://www.datadoghq.com/pricing",
    "capabilities": [
      "infrastructure-monitoring",
      "apm-observability",
      "error-tracking"
    ],
    "aliases": [
      "datadog",
      "dd",
      "datadoghq",
      "datadog monitoring",
      "datadog logs",
      "datadog apm",
      "datadog cloud",
      "datadog agent",
      "datadog observability",
      "datadoghq.com",
      "ddog",
      "datadog metrics"
    ]
  },
  {
    "id": "datocms",
    "displayName": "DatoCMS",
    "category": "cms_and_content",
    "website": "https://www.datocms.com",
    "pricing": "Community $0 | Professional €199/mo | Enterprise Custom",
    "pricingUrl": "https://www.datocms.com/pricing",
    "capabilities": [
      "api-framework",
      "media-processing",
      "video-hosting"
    ],
    "aliases": [
      "datocms-api",
      "dato-graphql",
      "dato-content",
      "dato-cdn",
      "dato-assets",
      "dato-headless-cms",
      "datocms-inc",
      "dato-headless",
      "dato",
      "dato-cms"
    ]
  },
  {
    "id": "deepinfra",
    "displayName": "DeepInfra",
    "category": "ai_and_llms",
    "website": "https://deepinfra.com",
    "pricing": "Pay-as-you-go $0/mo | Llama 3.1 70B ~$0.40/1M tokens | Dedicated GPU Clusters Custom",
    "pricingUrl": "https://deepinfra.com/pricing",
    "capabilities": [
      "text-generation",
      "multimodal-inference",
      "model-hosting",
      "image-generation",
      "audio-generation"
    ],
    "aliases": [
      "deepinfra-ai",
      "deep-infra",
      "deepinfra-llm",
      "deepinfra-inference",
      "deepinfra-api",
      "deep-inference",
      "deepinfra-models",
      "di-inference",
      "deepinfra-hosting",
      "deepinfra-serverless",
      "deepinfra-genai"
    ]
  },
  {
    "id": "deepseek-api",
    "displayName": "DeepSeek API",
    "category": "ai_and_llms",
    "website": "https://deepseek.com",
    "pricing": "Pay-as-you-go",
    "pricingUrl": "https://www.deepseek.com/pricing",
    "capabilities": [
      "text-generation"
    ],
    "aliases": [
      "deepseek",
      "deepseek ai",
      "deepseek r1",
      "deepseek v4",
      "deepseek v3",
      "deepseek chat",
      "deepseek reasoner",
      "deepseek coder",
      "deepseek flash",
      "deepseek pro",
      "deepseek llm",
      "ds api",
      "deepseek.com",
      "deepseek api",
      "deepseek platform"
    ]
  },
  {
    "id": "deno-deploy",
    "displayName": "Deno Deploy",
    "category": "frontend_and_hosting",
    "website": "https://deno.com/deploy",
    "pricing": "Free $0/mo | Pro $20/mo | Builder $200/mo",
    "pricingUrl": "https://deno.com/deploy/pricing",
    "capabilities": [
      "edge-hosting",
      "serverless-hosting"
    ],
    "aliases": [
      "deno deploy",
      "denodeploy",
      "deno.com deploy",
      "deno edge",
      "deno hosting",
      "deno serverless",
      "deno cloud",
      "deno platform",
      "deno functions",
      "deno edge functions",
      "deno deployment",
      "deno js deploy",
      "deno ts deploy"
    ]
  },
  {
    "id": "descope",
    "displayName": "Descope",
    "category": "authentication",
    "website": "https://descope.com",
    "pricing": "Free $0/mo | Pro starts at $249/mo | Growth starts at $799/mo | Enterprise Custom | Hello World Startup Plan available free for one year",
    "pricingUrl": "https://www.descope.com/pricing",
    "capabilities": [
      "auth-managed",
      "workflow-builder",
      "ui-components"
    ],
    "aliases": [
      "descope",
      "descope.com",
      "descope auth",
      "descope ciam",
      "descope identity",
      "descope login",
      "descope sso",
      "descope mfa",
      "descope flows",
      "descope sdk",
      "descope api",
      "descope platform",
      "auth0 alternative",
      "clerk alternative"
    ]
  },
  {
    "id": "dokku",
    "displayName": "Dokku",
    "category": "devops_and_infrastructure",
    "website": "https://dokku.com/",
    "pricing": "Open Source $0/mo | Pro Early Bird $849 (Lifetime License)",
    "pricingUrl": "https://pro.dokku.com/",
    "capabilities": [
      "container-hosting",
      "sql-db",
      "nosql-db",
      "cache-db"
    ],
    "aliases": [
      "dokku",
      "dokku paas",
      "dokku deploy",
      "dokku docker",
      "dokku heroku",
      "dokku host",
      "dokku server",
      "dokku cli",
      "dokku devops",
      "dokku bash"
    ]
  },
  {
    "id": "dragonfly",
    "displayName": "Dragonfly",
    "category": "database_and_backend",
    "website": "https://dragonflydb.io",
    "pricing": "Dragonfly Community Free | Dragonfly Cloud - Business Pay As You Go | Dragonfly Cloud - Enterprise Pay As You Go",
    "pricingUrl": "https://www.dragonflydb.io/pricing",
    "capabilities": [
      "nosql-db",
      "vector-db",
      "cache-db"
    ],
    "aliases": [
      "dragonfly",
      "dragonflydb",
      "dragonfly db",
      "dragonflydb.io",
      "dragonfly cloud",
      "dragonfly search",
      "dragonfly database",
      "dragonfly datastore",
      "redis alternative",
      "memcached alternative",
      "upstash alternative",
      "valkey alternative",
      "elasticache alternative",
      "dragonfly redis"
    ]
  },
  {
    "id": "dub",
    "displayName": "Dub",
    "category": "analytics_and_monitoring",
    "website": "https://dub.co/",
    "pricing": "Free $0/mo | Pro $25/mo | Business $75/mo | Advanced $250/mo | Enterprise Custom",
    "pricingUrl": "https://dub.co/pricing",
    "capabilities": [
      "api-framework",
      "workflow-builder"
    ],
    "aliases": [
      "dub.co",
      "dub links",
      "dub api",
      "dub partners",
      "dub analytics",
      "link shortener",
      "url shortener",
      "bitly alternative",
      "rebrandly alternative",
      "short links",
      "branded links",
      "link tracking",
      "affiliate platform",
      "referral platform",
      "partner management"
    ]
  },
  {
    "id": "duckdb",
    "displayName": "DuckDB",
    "category": "database_and_backend",
    "website": "https://duckdb.org/",
    "pricing": "Free and Open Source $0/mo",
    "pricingUrl": "https://duckdb.org/",
    "capabilities": [
      "sql-db",
      "schema-sql"
    ],
    "aliases": [
      "duckdb",
      "duck db",
      "duck-db",
      "duckdb sql",
      "duckdb python",
      "duckdb cli",
      "duckdb wasm",
      "duckdb olap",
      "embedded sql",
      "in-process database",
      "analytical database",
      "duckdb database",
      "motherduck",
      "duckdb-wasm",
      "duckdb-python"
    ]
  },
  {
    "id": "elevenlabs-api",
    "displayName": "ElevenLabs API",
    "category": "ai_and_llms",
    "website": "https://elevenlabs.io",
    "pricing": "Pay-as-you-go",
    "pricingUrl": "https://elevenlabs.io/pricing/api",
    "capabilities": [
      "audio-generation"
    ],
    "aliases": [
      "elevenlabs",
      "11labs",
      "eleven labs",
      "11 labs",
      "elevenlabs ai",
      "elevenlabs tts",
      "11labs tts",
      "elevenlabs voice",
      "elevenlabs api",
      "eleven labs api",
      "elevenlabs.io",
      "11labs.io",
      "elevenlabs speech",
      "elevenlabs voice cloning",
      "elevenlabs text to speech"
    ]
  },
  {
    "id": "env0",
    "displayName": "env0",
    "category": "devops_and_infrastructure",
    "website": "https://env0.com",
    "pricing": "Cloud Compass $1,500/mo | Cloud Navigator Contact Sales | Cloud Pilot Contact Sales",
    "pricingUrl": "https://www.env0.com/pricing",
    "capabilities": [
      "workflow-builder",
      "serverless-compute"
    ],
    "aliases": [
      "env0",
      "env0.com",
      "env zero",
      "env-zero",
      "env0 iac",
      "env0 terraform",
      "env0 automation",
      "env0 platform",
      "env0 cloud",
      "env0 devops",
      "iac governance",
      "terraform automation",
      "env0 dashboard",
      "env0 api"
    ]
  },
  {
    "id": "express-js",
    "displayName": "Express.js",
    "category": "database_and_backend",
    "website": "https://expressjs.com",
    "pricing": "Free (open-source)",
    "pricingUrl": "https://expressjs.com",
    "capabilities": [
      "backend-framework",
      "api-framework"
    ],
    "aliases": [
      "express",
      "express.js",
      "expressjs",
      "express js",
      "node express",
      "nodejs express",
      "node.js express",
      "express framework",
      "express server",
      "express backend",
      "express api",
      "express node",
      "express web framework",
      "express npm",
      "express-js"
    ]
  },
  {
    "id": "fastapi",
    "displayName": "FastAPI",
    "category": "database_and_backend",
    "website": "https://fastapi.tiangolo.com",
    "pricing": "Free (open-source)",
    "pricingUrl": "https://fastapi.tiangolo.com",
    "capabilities": [
      "backend-framework",
      "api-framework"
    ],
    "aliases": [
      "fastapi",
      "fast api",
      "fast-api",
      "python fastapi",
      "fastapi python",
      "tiangolo",
      "tiangolo fastapi",
      "fastapi framework",
      "fastapi rest",
      "fastapi backend",
      "fastapi api",
      "fastapi.tiangolo.com",
      "fastapi docs",
      "fastapi web",
      "fastapi dev"
    ]
  },
  {
    "id": "fathom",
    "displayName": "Fathom Analytics",
    "category": "analytics_and_monitoring",
    "website": "https://usefathom.com",
    "pricing": "Starts at $15/mo",
    "pricingUrl": "https://usefathom.com/pricing",
    "capabilities": [
      "web-analytics"
    ],
    "aliases": [
      "fathom",
      "fathom analytics",
      "usefathom",
      "usefathom.com",
      "fathom.com",
      "fathom stats",
      "fathom web analytics",
      "fathom ga alternative",
      "google analytics alternative",
      "fathom privacy",
      "fathom dashboard",
      "fathom tracking",
      "fathom metrics",
      "fathom script",
      "fathom api"
    ]
  },
  {
    "id": "figma",
    "displayName": "Figma",
    "category": "ui_dev_tools",
    "website": "https://figma.com",
    "pricing": "Free $0/mo | Professional $20/mo | Organization $55/mo",
    "pricingUrl": "https://www.figma.com/pricing/",
    "capabilities": [
      "vector-design",
      "ui-components"
    ],
    "aliases": [
      "figma",
      "figma.com",
      "figma app",
      "figma design",
      "figma ui",
      "figma ux",
      "figma prototyping",
      "figma tool",
      "figma editor",
      "figma software",
      "figma online",
      "figma dev",
      "figma wireframe",
      "figma mockup",
      "figma collaborative"
    ]
  },
  {
    "id": "firebase",
    "displayName": "Firebase",
    "category": "database_and_backend",
    "website": "https://firebase.google.com",
    "pricing": "Free $0/mo | Pay-as-you-go",
    "pricingUrl": "https://firebase.google.com/pricing",
    "capabilities": [
      "nosql-db",
      "auth-managed",
      "object-storage",
      "baas",
      "schema-nosql"
    ],
    "aliases": [
      "firebase",
      "google firebase",
      "firebase baas",
      "firebase db",
      "firebase database",
      "firestore",
      "firebase auth",
      "firebase functions",
      "firebase hosting",
      "fcm",
      "firebase real-time database",
      "firebase sdk",
      "fire base",
      "firebase.google.com",
      "gcp firebase"
    ]
  },
  {
    "id": "firecrawl",
    "displayName": "Firecrawl",
    "category": "data_and_scraping",
    "website": "https://firecrawl.dev",
    "pricing": "Free $0/mo | Hobby $19/mo | Standard $99/mo",
    "pricingUrl": "https://www.firecrawl.dev/pricing",
    "capabilities": [
      "web-scraping",
      "ai-data-extraction"
    ],
    "aliases": [
      "firecrawl",
      "firecrawl.dev",
      "firecrawl ai",
      "fire crawl",
      "firecrawl api",
      "firecrawl scraper",
      "firecrawl crawler",
      "firecrawl llm",
      "firecrawl scraping",
      "firecrawl markdown",
      "firecrawl dev",
      "firecrawl tool",
      "firecrawl web",
      "firecrawl ingest",
      "firecrawl automation"
    ]
  },
  {
    "id": "fireworks_ai",
    "displayName": "Fireworks AI",
    "category": "ai_and_llms",
    "website": "https://fireworks.ai",
    "pricing": "Serverless starts at $0.10/1M tokens | On-Demand starts at $7.00/hr",
    "pricingUrl": "https://fireworks.ai/pricing",
    "capabilities": [
      "text-generation",
      "multimodal-inference",
      "model-hosting",
      "image-generation",
      "audio-generation",
      "api-framework",
      "serverless-compute"
    ],
    "aliases": [
      "fireworks",
      "fireworks ai",
      "fireworks.ai",
      "fireworks-ai",
      "fireworks ai llm",
      "fireworks api",
      "fireworks inference",
      "fireworks ai models",
      "fireworks serverless",
      "fireworks on-demand",
      "fireworks lora",
      "fireworks fine-tuning",
      "firepass",
      "firectl",
      "fw-ai"
    ]
  },
  {
    "id": "flightcontrol",
    "displayName": "Flightcontrol",
    "category": "frontend_and_hosting",
    "website": "https://www.flightcontrol.dev/",
    "pricing": "Free $0/mo | Starter $97/mo | Business $397/mo",
    "pricingUrl": "https://www.flightcontrol.dev/pricing",
    "capabilities": [
      "serverless-hosting",
      "container-hosting",
      "sql-db"
    ],
    "aliases": [
      "flightcontrol",
      "flightcontrol.dev",
      "flight control",
      "flightcontrol aws",
      "flightcontrol paas",
      "flightcontrol deploy",
      "flightcontrol cloud",
      "flightcontrol serverless",
      "flightcontrol ecs",
      "flightcontrol fargate"
    ]
  },
  {
    "id": "fly-io",
    "displayName": "Fly.io",
    "category": "frontend_and_hosting",
    "website": "https://fly.io",
    "pricing": "Pay-as-you-go",
    "pricingUrl": "https://fly.io/pricing",
    "capabilities": [
      "container-hosting",
      "edge-hosting",
      "paas"
    ],
    "aliases": [
      "fly.io",
      "fly io",
      "flyio",
      "fly.io hosting",
      "fly.io deploy",
      "fly.io cloud",
      "fly.io serverless",
      "fly.io docker",
      "fly.io database",
      "fly.io edge",
      "fly.io paas",
      "fly.io platform",
      "fly.io app",
      "fly.io cli"
    ]
  },
  {
    "id": "framer",
    "displayName": "Framer",
    "category": "ui_dev_tools",
    "website": "https://framer.com",
    "pricing": "Free $0/mo | Basic $15/mo | Pro $45/mo",
    "pricingUrl": "https://www.framer.com/pricing/",
    "capabilities": [
      "visual-site-builder",
      "cms"
    ],
    "aliases": [
      "framer",
      "framer.com",
      "framer ai",
      "framer web",
      "framer builder",
      "framer cms",
      "framer app",
      "framer design",
      "framer site",
      "framer no code",
      "framer interactive",
      "framer prototyping",
      "framer react",
      "framer motion"
    ]
  },
  {
    "id": "frontegg",
    "displayName": "Frontegg",
    "category": "authentication",
    "website": "https://frontegg.com",
    "pricing": "Pay-as-you-go",
    "pricingUrl": "https://frontegg.com/pricing",
    "capabilities": [
      "auth-managed",
      "ui-components",
      "api-framework",
      "subscription-billing"
    ],
    "aliases": [
      "frontegg",
      "frontegg.com",
      "frontegg auth",
      "frontegg ciam",
      "frontegg identity",
      "frontegg login",
      "frontegg sso",
      "frontegg sdk",
      "frontegg api",
      "frontegg authentication",
      "frontegg user management",
      "frontegg-auth",
      "frontegg-ciam",
      "frontegg-identity"
    ]
  },
  {
    "id": "gel",
    "displayName": "Gel",
    "category": "database_and_backend",
    "website": "https://www.geldata.com/",
    "pricing": "Free $0/mo | Pro starts at $19.50/mo | Enterprise Custom",
    "pricingUrl": "https://www.geldata.com/pricing",
    "capabilities": [
      "sql-db",
      "api-framework",
      "schema-custom"
    ],
    "aliases": [
      "gel",
      "geldata",
      "gel database",
      "gel db",
      "gel postgres",
      "edgedb",
      "edge db",
      "edgeql",
      "edge ql",
      "gel graph",
      "gel relational",
      "gel graph-relational",
      "gel edgeql",
      "geldata.com",
      "gel orm"
    ]
  },
  {
    "id": "ghost",
    "displayName": "Ghost",
    "category": "cms_and_content",
    "website": "https://ghost.org",
    "pricing": "Free (open-source) | Starter $15/mo | Publisher $29/mo",
    "pricingUrl": "https://ghost.org/pricing/",
    "capabilities": [
      "publishing-platform",
      "newsletter-management"
    ],
    "aliases": [
      "ghost",
      "ghost.org",
      "ghost cms",
      "ghost blog",
      "ghost publishing",
      "ghost newsletter",
      "ghost memberships",
      "ghost open source",
      "self-hosted ghost",
      "ghost self hosted",
      "ghost hosting",
      "ghost.io",
      "ghost platform",
      "ghost blogging",
      "ghost newsletter platform"
    ]
  },
  {
    "id": "github-actions",
    "displayName": "GitHub Actions",
    "category": "workflow_automation",
    "website": "https://github.com/features/actions",
    "pricing": "Free $0/mo | Pay-as-you-go",
    "pricingUrl": "https://docs.github.com/en/billing/concepts/product-billing/github-actions#per-minute-rates",
    "capabilities": [
      "ci-cd-pipeline",
      "background-jobs"
    ],
    "aliases": [
      "github actions",
      "gha",
      "gh actions",
      "github ci",
      "github cd",
      "github cicd",
      "github workflows",
      "github-actions",
      "gh-actions",
      "actions",
      "github automation",
      "github runners",
      "gh runners",
      "gh ci",
      "gh cd"
    ]
  },
  {
    "id": "github-pages",
    "displayName": "GitHub Pages",
    "category": "frontend_and_hosting",
    "website": "https://pages.github.com",
    "pricing": "Free (included with GitHub)",
    "pricingUrl": "https://github.com/pricing",
    "capabilities": [
      "static-hosting"
    ],
    "aliases": [
      "github pages",
      "gh pages",
      "gh-pages",
      "github-pages",
      "ghpages",
      "github static hosting",
      "github hosting",
      "github site",
      "github.io",
      "github io",
      "pages.github.com",
      "gh hosting",
      "github web hosting",
      "github pages hosting",
      "github deploy"
    ]
  },
  {
    "id": "google-gemini-api",
    "displayName": "Google Gemini API",
    "category": "ai_and_llms",
    "website": "https://deepmind.google/technologies/gemini",
    "pricing": "Free | Pay-as-you-go",
    "pricingUrl": "https://ai.google.dev/pricing",
    "capabilities": [
      "text-generation",
      "multimodal-inference"
    ],
    "aliases": [
      "gemini",
      "google gemini",
      "gemini api",
      "google ai api",
      "gemini llm",
      "google llm",
      "google genai",
      "google generative ai",
      "gemini pro",
      "gemini flash",
      "gemini ultra",
      "gemini 1.5",
      "google deepmind gemini",
      "gemini sdk"
    ]
  },
  {
    "id": "grafbase",
    "displayName": "Grafbase",
    "category": "database_and_backend",
    "website": "https://grafbase.com/",
    "pricing": "Open Source $0/mo | Enterprise Custom",
    "pricingUrl": "https://grafbase.com/pricing",
    "capabilities": [
      "api-framework",
      "serverless-compute"
    ],
    "aliases": [
      "grafbase",
      "grafbase.com",
      "grafbase graphql",
      "grafbase api",
      "grafbase edge",
      "grafbase backend",
      "grafbase federation",
      "grafbase gateway",
      "grafbase cloud",
      "grafbase serverless",
      "graphbase",
      "graf base",
      "graphql gateway",
      "edge graphql",
      "serverless graphql"
    ]
  },
  {
    "id": "groq-api",
    "displayName": "Groq API",
    "category": "ai_and_llms",
    "website": "https://groq.com",
    "pricing": "Pay-as-you-go",
    "pricingUrl": "https://groq.com/pricing/",
    "capabilities": [
      "text-generation",
      "multimodal-inference"
    ],
    "aliases": [
      "groq",
      "groq.com",
      "groq ai",
      "groq api",
      "groq lpu",
      "groq inference",
      "groq llm",
      "groq cloud",
      "groq sdk",
      "groq fast",
      "groq speed",
      "groq-api",
      "groq-ai",
      "groq chat",
      "groq hardware"
    ]
  },
  {
    "id": "hanko",
    "displayName": "Hanko",
    "category": "authentication",
    "website": "https://hanko.io",
    "pricing": "Free $0/mo (10k MAUs) | Pro $29/mo | Enterprise Custom",
    "pricingUrl": "https://www.hanko.io/pricing",
    "capabilities": [
      "api-framework",
      "auth-managed",
      "auth-self-hosted",
      "ui-components"
    ],
    "aliases": [
      "hanko",
      "hanko.io",
      "hanko auth",
      "hanko authentication",
      "hanko cloud",
      "hanko passkeys",
      "hanko passkey api",
      "hanko elements",
      "hanko sdk",
      "hanko open source",
      "hanko 2fa",
      "hanko sso",
      "hanko user management",
      "hanko login"
    ]
  },
  {
    "id": "harperdb",
    "displayName": "HarperDB",
    "category": "database_and_backend",
    "website": "https://harperdb.io",
    "pricing": "Start Free (Open-source) $0/mo | Pro starts at $250/block/mo | Enterprise Custom",
    "pricingUrl": "https://www.harper.fast/pricing",
    "capabilities": [
      "sql-db",
      "nosql-db",
      "vector-db",
      "cache-db",
      "api-framework",
      "serverless-compute",
      "object-storage",
      "schema-sql"
    ],
    "aliases": [
      "harperdb",
      "harper",
      "harper db",
      "harper.io",
      "harperdb.io",
      "hdb",
      "harper sql",
      "harper nosql",
      "harper api",
      "harper cli",
      "harper cloud",
      "harper studio",
      "harper backend"
    ]
  },
  {
    "id": "hasura",
    "displayName": "Hasura",
    "category": "database_and_backend",
    "website": "https://hasura.io",
    "pricing": "Free | pay-as-you-go",
    "pricingUrl": "https://hasura.io/pricing/",
    "capabilities": [
      "api-framework",
      "schema-sql"
    ],
    "aliases": [
      "hasura",
      "hasura.io",
      "hasura graphql",
      "hasura api",
      "hasura postgres",
      "hasura engine",
      "hasura cloud",
      "hasura graphql engine",
      "hasura real-time",
      "hasura database",
      "hasura backend",
      "hasura serverless",
      "hasura docker",
      "graphql engine",
      "hasura graphql api"
    ]
  },
  {
    "id": "headless-ui",
    "displayName": "Headless UI",
    "category": "frontend_and_hosting",
    "website": "https://headlessui.com",
    "pricing": "Free (open-source)",
    "pricingUrl": "https://headlessui.com",
    "capabilities": [
      "headless-ui",
      "ui-components"
    ],
    "aliases": [
      "headless ui",
      "headlessui",
      "headless-ui",
      "headlessui react",
      "headlessui vue",
      "headless react",
      "headless vue",
      "tailwind headless",
      "headless components",
      "headless ui components",
      "headlessui.com",
      "headless ui tailwind",
      "unstyled ui",
      "accessible components"
    ]
  },
  {
    "id": "helicone",
    "displayName": "Helicone",
    "category": "ai_and_llms",
    "website": "https://www.helicone.ai/",
    "pricing": "Hobby $0/mo | Pro $79/mo | Team $799/mo",
    "pricingUrl": "https://www.helicone.ai/pricing",
    "capabilities": [
      "text-generation",
      "api-framework"
    ],
    "aliases": [
      "helicone",
      "helicone.ai",
      "helicone ai",
      "helicone proxy",
      "helicone gateway",
      "helicone observability",
      "helicone analytics",
      "helicone llm",
      "helicone logging",
      "helicone tracking",
      "helicone ai gateway",
      "helicone-ai",
      "hconeai",
      "hconeai.com"
    ]
  },
  {
    "id": "highlight.io",
    "displayName": "Highlight io",
    "category": "ui_dev_tools",
    "website": "https://highlight.io/",
    "pricing": "Free $0/mo | Pay-as-you-go starts at $50/mo | Business starts at $800/mo | Enterprise Custom | Self-hosted $0/mo",
    "pricingUrl": "https://highlight.io/pricing",
    "capabilities": [
      "workflow-builder",
      "ui-components"
    ],
    "aliases": [
      "highlight",
      "highlight.io",
      "highlight io",
      "highlight observability",
      "highlight monitoring",
      "highlight session replay",
      "highlight logs",
      "highlight errors",
      "highlight traces",
      "highlight-run",
      "highlight.run",
      "highlight-io",
      "highlight app",
      "highlight sdk",
      "highlight search"
    ]
  },
  {
    "id": "honeycomb",
    "displayName": "Honeycomb",
    "category": "workflow_automation",
    "website": "https://www.honeycomb.io/",
    "pricing": "Free $0/mo | Pro starts at $130/mo | Enterprise Custom",
    "pricingUrl": "https://www.honeycomb.io/pricing",
    "capabilities": [
      "workflow-builder",
      "serverless-compute"
    ],
    "aliases": [
      "honeycomb",
      "honeycomb.io",
      "honeycomb observability",
      "honeycomb io",
      "honeycomb tool",
      "honeycomb monitoring",
      "honeycomb traces",
      "honeycomb metrics",
      "honeycomb logs",
      "honeycomb o11y",
      "honeycomb platform",
      "honeycomb api",
      "honeycomb sdk",
      "honeycomb dev",
      "honeycomb cloud"
    ]
  },
  {
    "id": "hono",
    "displayName": "Hono",
    "category": "database_and_backend",
    "website": "https://hono.dev",
    "pricing": "Free (open-source)",
    "pricingUrl": "https://hono.dev",
    "capabilities": [
      "backend-framework",
      "api-framework"
    ],
    "aliases": [
      "hono",
      "hono.dev",
      "honojs",
      "hono js",
      "hono framework",
      "hono api",
      "hono edge",
      "hono typescript",
      "hono ts",
      "hono serverless",
      "hono cloudflare",
      "hono vercel",
      "hono bun",
      "hono node",
      "hono web framework"
    ]
  },
  {
    "id": "hoppscotch",
    "displayName": "Hoppscotch",
    "category": "core_dev_tools",
    "website": "https://hoppscotch.com/",
    "pricing": "Free $0/mo | Pro $6/user/mo | Enterprise $19/user/mo",
    "pricingUrl": "https://hoppscotch.com/pricing",
    "capabilities": [
      "api-framework"
    ],
    "aliases": [
      "hoppscotch",
      "hoppscotch.io",
      "hoppscotch api",
      "hoppscotch tool",
      "hoppscotch open source",
      "hoppscotch dev",
      "hoppscotch app",
      "hoppscotch self-hosted",
      "hoppscotch graphql",
      "hoppscotch rest",
      "hoppscotch testing",
      "hoppscotch postman alternative",
      "hoppscotch client",
      "hoppscotch dashboard",
      "hopp-cli"
    ]
  },
  {
    "id": "hugging-face",
    "displayName": "Hugging Face",
    "category": "ai_and_llms",
    "website": "https://huggingface.co",
    "pricing": "Free | Pro $9/mo | Team $20/mo",
    "pricingUrl": "https://huggingface.co/pricing",
    "capabilities": [
      "model-hosting"
    ],
    "aliases": [
      "huggingface",
      "hugging face",
      "hf",
      "huggingface.co",
      "hf models",
      "hf datasets",
      "hf hub",
      "huggingface hub",
      "hugging face ai",
      "huggingface api",
      "hf transformers",
      "hf inference",
      "hugging face ml",
      "huggingface transformer"
    ]
  },
  {
    "id": "hygraph",
    "displayName": "Hygraph",
    "category": "cms_and_content",
    "website": "https://hygraph.com",
    "pricing": "Hobby $0/mo | Growth $199/mo | Enterprise Custom",
    "pricingUrl": "https://hygraph.com/pricing",
    "capabilities": [
      "api-framework",
      "workflow-builder",
      "text-generation",
      "media-processing"
    ],
    "aliases": [
      "hygraph",
      "hygraph cms",
      "hygraph graphql",
      "graphcms",
      "graph cms",
      "hygraph api",
      "hygraph headless cms",
      "hygraph content",
      "hygraph cloud",
      "hygraph platform",
      "hygraph federation",
      "hygraph database",
      "hygraph sdk",
      "hygraph headless",
      "graphcms replacement"
    ]
  },
  {
    "id": "imagekit",
    "displayName": "ImageKit",
    "category": "database_and_backend",
    "website": "https://imagekit.io",
    "pricing": "Free $0/mo | Lite $9/mo | Pro $89/mo",
    "pricingUrl": "https://imagekit.io/plans",
    "capabilities": [
      "object-storage",
      "media-processing"
    ],
    "aliases": [
      "imagekit",
      "imagekit.io",
      "image kit",
      "imagekit api",
      "imagekit cdn",
      "imagekit storage",
      "imagekit optimization",
      "imagekit media",
      "imagekit assets",
      "imagekit transformation",
      "imagekit video",
      "imagekit dam",
      "imagekit cloud"
    ]
  },
  {
    "id": "inngest",
    "displayName": "Inngest",
    "category": "workflow_automation",
    "website": "https://inngest.com",
    "pricing": "Hobby $0/mo | Pro $75/mo",
    "pricingUrl": "https://www.inngest.com/pricing",
    "capabilities": [
      "code-first-automation",
      "background-jobs"
    ],
    "aliases": [
      "inngest",
      "inngest.com",
      "inngest sdk",
      "inngest ai",
      "inngest workflow",
      "inngest serverless",
      "inngest queues",
      "inngest events",
      "inngest background jobs",
      "inngest automation",
      "inngest cron",
      "inngest retry",
      "inngest dev",
      "inngest cloud"
    ]
  },
  {
    "id": "insomnia",
    "displayName": "Insomnia",
    "category": "core_dev_tools",
    "website": "https://insomnia.rest/",
    "pricing": "Free $0/mo | Pro $12/user/mo | Enterprise $45/user/mo | Self-hosted $0/mo",
    "pricingUrl": "https://insomnia.rest/pricing",
    "capabilities": [
      "api-framework",
      "workflow-builder"
    ],
    "aliases": [
      "insomnia-rest",
      "insomnia-api",
      "insomnia-client",
      "kong-insomnia",
      "insomnia-core",
      "inso",
      "inso-cli",
      "insomnia-designer",
      "insomnia-app",
      "api-client",
      "rest-client",
      "graphql-client",
      "grpc-client",
      "insomnia-desktop"
    ]
  },
  {
    "id": "jina-reader-api",
    "displayName": "Jina Reader API",
    "category": "data_and_scraping",
    "website": "https://jina.ai/reader",
    "pricing": "Free 10 Mil tokens | Development 1 Bil tokens $50",
    "pricingUrl": "https://jina.ai/pricing",
    "capabilities": [
      "web-scraping",
      "ai-data-extraction"
    ],
    "aliases": [
      "jina reader",
      "jina reader api",
      "jina.ai reader",
      "jina ai reader",
      "r.jina.ai",
      "jina markdown",
      "jina url to markdown",
      "jina web reader",
      "jina scraper",
      "jina crawler",
      "jina llm reader",
      "jina content extraction",
      "jina text extraction",
      "jina markdown api"
    ]
  },
  {
    "id": "kestra",
    "displayName": "Kestra",
    "category": "workflow_automation",
    "website": "https://kestra.io",
    "pricing": "Free (open-source)",
    "pricingUrl": "https://kestra.io/pricing",
    "capabilities": [
      "workflow-builder",
      "serverless-compute",
      "api-framework"
    ],
    "aliases": [
      "kestra",
      "kestra.io",
      "kestra io",
      "kestra workflow",
      "kestra orchestration",
      "kestra-io",
      "kestra-cli",
      "kestractl",
      "kestra-server",
      "kestra-platform",
      "kestra-devops",
      "kestra-automation"
    ]
  },
  {
    "id": "keystonejs",
    "displayName": "KeystoneJS",
    "category": "cms_and_content",
    "website": "https://keystonejs.com",
    "pricing": "Free (open-source)",
    "pricingUrl": "https://keystonejs.com",
    "capabilities": [
      "sql-db",
      "nosql-db",
      "api-framework",
      "backend-framework",
      "auth-self-hosted"
    ],
    "aliases": [
      "keystonejs",
      "keystone.js",
      "keystone js",
      "keystone",
      "keystone cms",
      "keystone framework",
      "keystonejs cms",
      "keystone 6",
      "keystonejs 6",
      "node cms",
      "graphql cms",
      "headless cms node",
      "keystone engine",
      "keystone library",
      "keystone-js"
    ]
  },
  {
    "id": "kinde",
    "displayName": "Kinde",
    "category": "authentication",
    "website": "https://kinde.com",
    "pricing": "Free $0/mo | Pro $25/mo | Plus $75/mo",
    "pricingUrl": "https://kinde.com/pricing/",
    "capabilities": [
      "auth-managed",
      "ui-components",
      "b2b-auth"
    ],
    "aliases": [
      "kinde",
      "kinde.com",
      "kinde auth",
      "kinde authentication",
      "kinde saas",
      "kinde b2b",
      "kinde sso",
      "kinde login",
      "kinde dev",
      "kinde sdk",
      "kinde api",
      "kinde user management",
      "kinde feature flags",
      "kinde identity"
    ]
  },
  {
    "id": "knock",
    "displayName": "Knock",
    "category": "email_and_messaging",
    "website": "https://knock.app",
    "pricing": "Developer $0/mo | Starter $250/mo | Enterprise Custom",
    "pricingUrl": "https://knock.app/pricing",
    "capabilities": [
      "workflow-builder",
      "api-framework",
      "transactional-email",
      "sms-messaging",
      "ui-components",
      "text-generation"
    ],
    "aliases": [
      "knock",
      "knock.app",
      "knock app",
      "knock notification",
      "knock api",
      "knock messaging",
      "knock workflows",
      "knock in-app",
      "knock sdk",
      "knock dev",
      "knock push",
      "knock notifications",
      "knock software"
    ]
  },
  {
    "id": "langchain",
    "displayName": "LangChain",
    "category": "ai_and_llms",
    "website": "https://langchain.com",
    "pricing": "Developer $0/mo | Plus $39/mo",
    "pricingUrl": "https://www.langchain.com/pricing",
    "capabilities": [
      "llm-observability"
    ],
    "aliases": [
      "langchain",
      "lang chain",
      "lang-chain",
      "langsmith",
      "langchain ai",
      "langchain.com",
      "langchain framework",
      "langchain js",
      "langchain python",
      "langchain library",
      "langchain sdk",
      "langchain agents",
      "lang chain ai",
      "llm framework",
      "langchain-ai"
    ]
  },
  {
    "id": "lemon-squeezy",
    "displayName": "Lemon Squeezy",
    "category": "payments",
    "website": "https://lemonsqueezy.com",
    "pricing": "5% + 50¢ per transaction",
    "pricingUrl": "https://www.lemonsqueezy.com/pricing",
    "capabilities": [
      "payment-gateway",
      "subscription-billing",
      "merchant-of-record"
    ],
    "aliases": [
      "lemon squeezy",
      "lemonsqueezy",
      "lemonsqueezy.com",
      "lemon squeezy payments",
      "lemon squeezy api",
      "lemon squeezy checkout",
      "lemon squeezy subscription",
      "lemon squeezy billing",
      "lemon squeezy mor",
      "lemon squeezy merchant of record",
      "lemon squeezy tax",
      "lemon squeezy vat",
      "lemon squeezy storefront",
      "ls payments",
      "lemon squeezy sdk"
    ]
  },
  {
    "id": "Liveblocks",
    "displayName": "Liveblocks",
    "category": "frontend_and_hosting",
    "website": "https://liveblocks.io/",
    "pricing": "Free $0/mo | Pro $30/mo | Enterprise $600/mo",
    "pricingUrl": "https://liveblocks.io/pricing",
    "capabilities": [
      "serverless-hosting",
      "frontend-framework"
    ],
    "aliases": [
      "liveblocks.io",
      "liveblocks sdk",
      "liveblocks api",
      "liveblocks react",
      "liveblocks yjs",
      "liveblocks storage",
      "liveblocks presence",
      "liveblocks broadcast",
      "liveblocks threads",
      "liveblocks comments",
      "liveblocks multiplayer",
      "liveblocks collaboration",
      "liveblocks websocket",
      "liveblocks crdt",
      "liveblocks rooms"
    ]
  },
  {
    "id": "logrocket",
    "displayName": "LogRocket",
    "category": "analytics_and_monitoring",
    "website": "https://logrocket.com",
    "pricing": "Free $0/mo | Team starts at $69/mo (Website) $139 (Mobile) | Professional starts at $295/mo (Website) $350 (Mobile) | Enterprise Custom",
    "pricingUrl": "https://logrocket.com/pricing",
    "capabilities": [
      "workflow-builder",
      "ui-components",
      "text-generation"
    ],
    "aliases": [
      "logrocket",
      "log rocket",
      "logrocket.com",
      "logrocket sdk",
      "logrocket api",
      "logrocket analytics",
      "logrocket monitoring",
      "logrocket session replay",
      "logrocket app",
      "logrocket dashboard",
      "logrocket mobile",
      "logrocket logging",
      "logrocket user identification",
      "logrocket error tracking"
    ]
  },
  {
    "id": "logsnag",
    "displayName": "LogSnag",
    "category": "workflow_automation",
    "website": "https://logsnag.com/",
    "pricing": "Free $0/mo | Sprout $16/mo | Seedling $33/mo | Timber $66/mo",
    "pricingUrl": "https://logsnag.com/pricing",
    "capabilities": [
      "workflow-builder",
      "api-framework"
    ],
    "aliases": [
      "logsnag",
      "logsnag.com",
      "log snag",
      "logsnag api",
      "logsnag sdk",
      "logsnag tracking",
      "logsnag events",
      "logsnag monitoring",
      "logsnag notifications",
      "logsnag dashboard",
      "logsnag saas",
      "logsnag analytics",
      "logsnag python",
      "logsnag js",
      "logsnag feedback"
    ]
  },
  {
    "id": "lovable",
    "displayName": "Lovable",
    "category": "ui_dev_tools",
    "website": "https://lovable.dev",
    "pricing": "Free $0/mo | Pro $25/mo | Business $50/mo",
    "pricingUrl": "https://lovable.dev/pricing",
    "capabilities": [
      "ai-ui-generation",
      "visual-site-builder"
    ],
    "aliases": [
      "lovable",
      "lovable.dev",
      "lovable ai",
      "lovable app builder",
      "lovable builder",
      "lovable ui",
      "lovable dev",
      "lovable no-code",
      "lovable react",
      "lovable vibe coding",
      "lovable app",
      "lovable tool",
      "lovable coding",
      "lovable platform",
      "lovable website builder"
    ]
  },
  {
    "id": "mailgun",
    "displayName": "Mailgun",
    "category": "email_and_messaging",
    "website": "https://mailgun.com",
    "pricing": "Free (100 emails/day) | Basic $15/mo | Foundation $35/mo",
    "pricingUrl": "https://www.mailgun.com/pricing/",
    "capabilities": [
      "transactional-email",
      "inbound-email-parsing"
    ],
    "aliases": [
      "mailgun",
      "mailgun.com",
      "mailgun api",
      "mailgun smtp",
      "mail gun",
      "mailgun email",
      "mailgun delivery",
      "mailgun developer",
      "mailgun transactional",
      "mailgun parsing",
      "mailgun routing",
      "mailgun analytics",
      "sinch mailgun"
    ]
  },
  {
    "id": "mailpace",
    "displayName": "MailPace",
    "category": "email_and_messaging",
    "website": "https://mailpace.com/",
    "pricing": "Pay-as-you-go (~$10 per 10,000 emails)",
    "pricingUrl": "https://mailpace.com/pricing",
    "capabilities": [
      "transactional-email"
    ],
    "aliases": [
      "mailpace api",
      "mailpace smtp",
      "ohmysmtp",
      "transactional email api",
      "smtp service",
      "email delivery api",
      "mailpace.com",
      "mailpace rails",
      "mailpace webhook",
      "mailpace inbound",
      "eu email service",
      "privacy email api",
      "gdpr email",
      "transactional smtp",
      "email sender api"
    ]
  },
  {
    "id": "make-com",
    "displayName": "Make.com",
    "category": "workflow_automation",
    "website": "https://make.com",
    "pricing": "Free $0/mo | Core $10.59/mo | Pro $18.82/mo",
    "pricingUrl": "https://www.make.com/en/pricing",
    "capabilities": [
      "workflow-builder"
    ],
    "aliases": [
      "make",
      "make.com",
      "integromat",
      "make automation",
      "make workflow",
      "make nocode",
      "make app",
      "make integrations",
      "make.com pricing",
      "make.com login",
      "make.com api",
      "make connect",
      "make visual builder",
      "make tool"
    ]
  },
  {
    "id": "mantine",
    "displayName": "Mantine",
    "category": "frontend_and_hosting",
    "website": "https://mantine.dev",
    "pricing": "Free (open-source)",
    "pricingUrl": "https://mantine.dev",
    "capabilities": [
      "ui-components"
    ],
    "aliases": [
      "mantine",
      "mantine.dev",
      "mantine dev",
      "mantine ui",
      "mantine react",
      "mantine components",
      "mantine library",
      "mantine hooks",
      "mantine frontend",
      "mantine framework",
      "mantine js",
      "mantine ts",
      "mantinedev",
      "mantine-ui",
      "mantine-react"
    ]
  },
  {
    "id": "material-ui",
    "displayName": "Material-UI",
    "category": "frontend_and_hosting",
    "website": "https://mui.com",
    "pricing": "Community $0/mo | Pro $25/user/mo | Premium $50/user/mo",
    "pricingUrl": "https://mui.com/pricing/",
    "capabilities": [
      "ui-components"
    ],
    "aliases": [
      "mui",
      "material ui",
      "material-ui",
      "mui react",
      "material design",
      "material design components",
      "mui components",
      "react material ui",
      "mui v5",
      "mui library",
      "material ui library",
      "material components for react",
      "mui.com",
      "google material design react"
    ]
  },
  {
    "id": "materialize",
    "displayName": "Materialize",
    "category": "database_and_backend",
    "website": "https://materialize.com",
    "pricing": "Free for self-managed (up to 24GB memory) | Cloud starts at $1.50 per compute credit | Custom enterprise plans available",
    "pricingUrl": "https://materialize.com/pricing",
    "capabilities": [
      "sql-db",
      "api-framework",
      "schema-sql"
    ],
    "aliases": [
      "materialize",
      "materialize.com",
      "materialize db",
      "materialize database",
      "materialize sql",
      "materialize streaming",
      "materialize real-time",
      "materialize cloud",
      "mz sql",
      "materialized db",
      "materialize-db",
      "materialize-sql",
      "streaming database",
      "real-time sql"
    ]
  },
  {
    "id": "melt-ui",
    "displayName": "Melt UI",
    "category": "ui_dev_tools",
    "website": "https://melt-ui.com",
    "pricing": "Free and Open Source $0/mo",
    "pricingUrl": "https://melt-ui.com",
    "capabilities": [
      "ui-components",
      "frontend-framework"
    ],
    "aliases": [
      "meltui",
      "melt-ui",
      "melt-svelte",
      "svelte-melt",
      "melt-ui-svelte",
      "melt-components",
      "melt-builders",
      "melt-headless",
      "melt-ui-lib",
      "melt-ui-components",
      "svelte-melt-ui",
      "melt-ui-headless",
      "svelte-melt-library",
      "melt-logic",
      "melt-ui-framework"
    ]
  },
  {
    "id": "midjourney",
    "displayName": "Midjourney",
    "category": "ai_and_llms",
    "website": "https://midjourney.com",
    "pricing": "Basic $10/mo | Standard $30/mo | Pro $60/mo",
    "pricingUrl": "https://docs.midjourney.com/hc/en-us/articles/27870484040333-Comparing-Midjourney-Plans",
    "capabilities": [
      "image-generation"
    ],
    "aliases": [
      "midjourney",
      "midjourney ai",
      "midjourney.com",
      "mj ai",
      "mj",
      "midjourney bot",
      "mid journey",
      "midjourney v6",
      "midjourney image generator",
      "midjourney discord",
      "midjourney api",
      "midjourney art",
      "midjourney generative ai",
      "midjourney model",
      "mj bot"
    ]
  },
  {
    "id": "mistral-ai-api",
    "displayName": "Mistral AI API",
    "category": "ai_and_llms",
    "website": "https://mistral.ai",
    "pricing": "Pay-as-you-go",
    "pricingUrl": "https://mistral.ai/pricing/",
    "capabilities": [
      "text-generation"
    ],
    "aliases": [
      "mistral",
      "mistral ai",
      "mistral.ai",
      "mistral-ai",
      "mistral api",
      "mixtral",
      "mistral llm",
      "mistral large",
      "mistral medium",
      "mistral small",
      "codestral",
      "la plateforme",
      "mistral sdk",
      "ministral",
      "mistralai"
    ]
  },
  {
    "id": "mixpanel",
    "displayName": "Mixpanel",
    "category": "analytics_and_monitoring",
    "website": "https://mixpanel.com",
    "pricing": "Free $0/mo | Growth $20/mo",
    "pricingUrl": "https://mixpanel.com/pricing/",
    "capabilities": [
      "product-analytics"
    ],
    "aliases": [
      "mixpanel",
      "mix panel",
      "mixpanel.com",
      "mixpanel analytics",
      "mixpanel js",
      "mixpanel sdk",
      "mixpanel api",
      "mixpanel tracking",
      "mixpanel app",
      "mixpanel events",
      "mixpanel dashboards",
      "mp analytics",
      "mixpanel platform",
      "mixpanel dev"
    ]
  },
  {
    "id": "mockoon",
    "displayName": "Mockoon",
    "category": "core_dev_tools",
    "website": "https://mockoon.com",
    "pricing": "Open Source $0/mo | Solo $15/mo | Team $145/mo | Enterprise Custom",
    "pricingUrl": "https://mockoon.com/pricing/",
    "capabilities": [
      "api-framework",
      "serverless-compute",
      "ui-components"
    ],
    "aliases": [
      "mock-oon",
      "mockoon-cli",
      "mockoon-cloud",
      "mockoon-desktop",
      "api-simulator",
      "http-mock-server",
      "local-api-mock",
      "json-server-alternative",
      "prism-alternative"
    ]
  },
  {
    "id": "mollie",
    "displayName": "Mollie",
    "category": "payments",
    "website": "https://mollie.com",
    "pricing": "Pay-as-you-go (~1.80% + €0.25 per transaction)",
    "pricingUrl": "https://www.mollie.com/pricing",
    "capabilities": [
      "payment-gateway",
      "subscription-billing",
      "api-framework"
    ],
    "aliases": [
      "mollie",
      "mollie.com",
      "mollie payments",
      "mollie api",
      "mollie payment gateway",
      "mollie checkout",
      "mollie sdk",
      "mollie dev",
      "mollie pay",
      "mollie dashboard",
      "mollie plugin",
      "mollie psp"
    ]
  },
  {
    "id": "mongodb-atlas",
    "displayName": "MongoDB Atlas",
    "category": "database_and_backend",
    "website": "https://mongodb.com",
    "pricing": "Free $0/mo | Flex up to $30/mo | Dedicated starts at $57/mo",
    "pricingUrl": "https://www.mongodb.com/pricing",
    "capabilities": [
      "nosql-db",
      "schema-nosql"
    ],
    "aliases": [
      "mongodb",
      "mongo",
      "mongo atlas",
      "atlas",
      "mongodb cloud",
      "mongo cloud",
      "atlas db",
      "atlas mongodb",
      "mdb",
      "mdb atlas",
      "mongodb.com",
      "mongo-atlas",
      "atlas database",
      "nosql mongodb"
    ]
  },
  {
    "id": "moonshot-kimi-api",
    "displayName": "Moonshot Kimi API",
    "category": "ai_and_llms",
    "website": "https://platform.moonshot.cn/",
    "pricing": "Pay-as-you-go",
    "pricingUrl": "https://platform.moonshot.cn/pricing",
    "capabilities": [
      "text-generation"
    ],
    "aliases": [
      "moonshot",
      "kimi",
      "moonshot kimi",
      "kimi api",
      "moonshot api",
      "moonshot ai",
      "kimi ai",
      "kimi llm",
      "kimi chat",
      "moonshot.cn",
      "moonshot platform",
      "moonshot-kimi",
      "moonshot-api",
      "kimi-api",
      "kimi model"
    ]
  },
  {
    "id": "motherduck",
    "displayName": "MotherDuck",
    "category": "database_and_backend",
    "website": "https://motherduck.com",
    "pricing": "Lite $0/mo | Business $250/mo + usage | Enterprise Custom",
    "pricingUrl": "https://motherduck.com/pricing",
    "capabilities": [
      "sql-db",
      "serverless-compute",
      "object-storage",
      "schema-sql"
    ],
    "aliases": [
      "motherduck",
      "mother duck",
      "motherduck.com",
      "motherduck db",
      "motherduck database",
      "motherduck sql",
      "motherduck cloud",
      "md",
      "md duckdb",
      "duckdb cloud",
      "cloud duckdb",
      "serverless duckdb",
      "duckdb serverless",
      "motherduck analytics"
    ]
  },
  {
    "id": "motion",
    "displayName": "Motion",
    "category": "ui_dev_tools",
    "website": "https://motion.dev/",
    "pricing": "Free and Open Source $0/mo | Motion+ AI Kit $99 | Motion+ $399",
    "pricingUrl": "https://motion.dev/plus",
    "capabilities": [
      "frontend-framework",
      "ui-components"
    ],
    "aliases": [
      "framer-motion",
      "framer motion",
      "motion.dev",
      "motionjs",
      "motion-react",
      "motion-vue",
      "motion library",
      "motion animation",
      "motion-one",
      "motion for react",
      "motion for vue",
      "web animations",
      "react animation library",
      "vue animation library",
      "motion npm"
    ]
  },
  {
    "id": "mux",
    "displayName": "Mux",
    "category": "database_and_backend",
    "website": "https://mux.com",
    "pricing": "Pay-as-you-go",
    "pricingUrl": "https://mux.com/pricing",
    "capabilities": [
      "video-hosting",
      "media-processing"
    ],
    "aliases": [
      "mux",
      "mux.com",
      "mux video",
      "mux api",
      "mux streaming",
      "mux live",
      "mux player",
      "mux data",
      "mux sdk",
      "mux dev",
      "mux cloud",
      "mux video api",
      "mux stream",
      "mux hosting",
      "mux.com api"
    ]
  },
  {
    "id": "n8n",
    "displayName": "n8n",
    "category": "workflow_automation",
    "website": "https://n8n.io",
    "pricing": "Free (Self-hosted) | Cloud Starter $24/mo | Cloud Pro $60/mo",
    "pricingUrl": "https://n8n.io/pricing/",
    "capabilities": [
      "workflow-builder",
      "background-jobs",
      "export-n8n-json"
    ],
    "aliases": [
      "n8n",
      "n8n.io",
      "n8n io",
      "n8n automation",
      "n8n workflow",
      "n8n self hosted",
      "n8n cloud",
      "n8n ai",
      "n8n tool",
      "n8n logic",
      "n8n node",
      "n8n integrations",
      "n8n open source",
      "n8n low code",
      "n8n devops"
    ]
  },
  {
    "id": "neon",
    "displayName": "Neon",
    "category": "database_and_backend",
    "website": "https://neon.tech",
    "pricing": "Free $0/mo | Launch - usage-based ~$15/mo | Scale - usage-based ~$44/mo",
    "pricingUrl": "https://neon.tech/pricing",
    "capabilities": [
      "sql-db",
      "schema-sql"
    ],
    "aliases": [
      "neon",
      "neon.tech",
      "neon database",
      "neon db",
      "neon postgres",
      "neon postgresql",
      "neon serverless",
      "neon cloud",
      "neon sql",
      "neon tech",
      "neon branching",
      "serverless postgres",
      "serverless postgresql",
      "neon console",
      "neon backend"
    ]
  },
  {
    "id": "netlify",
    "displayName": "Netlify",
    "category": "frontend_and_hosting",
    "website": "https://netlify.com",
    "pricing": "Free $0/mo | Personal $9/mo | Pro $20/mo",
    "pricingUrl": "https://www.netlify.com/pricing/",
    "capabilities": [
      "static-hosting",
      "serverless-hosting",
      "edge-hosting",
      "ci-cd"
    ],
    "aliases": [
      "netlify",
      "netlify.com",
      "netlify hosting",
      "netlify app",
      "netlify deploy",
      "netlify dev",
      "netlify cloud",
      "netlify jamstack",
      "netlify edge",
      "netlify functions",
      "netlify serverless",
      "netlify static",
      "netlify platform",
      "netlify site",
      "netlify cdn"
    ]
  },
  {
    "id": "next-js",
    "displayName": "Next.js",
    "category": "frontend_and_hosting",
    "website": "https://nextjs.org",
    "pricing": "Free (open-source)",
    "pricingUrl": "https://nextjs.org",
    "capabilities": [
      "frontend-framework",
      "ssr-framework",
      "ssg-framework",
      "api-routes"
    ],
    "aliases": [
      "nextjs",
      "next.js",
      "next js",
      "next-js",
      "nextjs.org",
      "next framework",
      "next react",
      "vercel next",
      "next ssr",
      "next ssg",
      "next app router",
      "next pages router",
      "nextjs dev",
      "next js framework",
      "njs"
    ]
  },
  {
    "id": "nhost",
    "displayName": "Nhost",
    "category": "database_and_backend",
    "website": "https://nhost.io/",
    "pricing": "Starter $0/mo | Pro $25/mo | Team $599/mo | Enterprise Custom",
    "pricingUrl": "https://nhost.io/pricing",
    "capabilities": [
      "sql-db",
      "object-storage",
      "serverless-compute",
      "container-hosting",
      "auth-managed",
      "vector-db",
      "schema-sql"
    ],
    "aliases": [
      "nhost backend",
      "nhost baas",
      "nhost platform",
      "nhost graphql",
      "nhost postgres",
      "nhost auth",
      "nhost storage",
      "nhost functions",
      "nhost hasura",
      "firebase alternative",
      "supabase alternative",
      "postgres backend",
      "graphql backend",
      "hasura cloud",
      "managed hasura"
    ]
  },
  {
    "id": "nile_database",
    "displayName": "Nile Database",
    "category": "database_and_backend",
    "website": "https://thenile.dev",
    "pricing": "Free $0/mo | Pro $15/mo | Scale $350/mo | Enterprise Custom",
    "pricingUrl": "https://thenile.dev/pricing",
    "capabilities": [
      "sql-db",
      "vector-db",
      "serverless-compute",
      "auth-managed",
      "auth-self-hosted",
      "ui-components",
      "schema-sql"
    ],
    "aliases": [
      "nile",
      "nile database",
      "nile db",
      "nile postgres",
      "nile platform",
      "thenile.dev",
      "nile saas",
      "multi-tenant postgres",
      "nile b2b",
      "nile serverless",
      "nile auth",
      "nile multi-tenancy",
      "nile cloud",
      "nile local"
    ]
  },
  {
    "id": "ninjapear",
    "displayName": "NinjaPear",
    "category": "data_and_scraping",
    "website": "https://nubela.co/proxycurl",
    "pricing": "Pay-as-you-go | Starter $49/mo | Growth $299/mo | Pro $899/mo | Ultra $1,899/mo",
    "pricingUrl": "https://nubela.co/pricing",
    "capabilities": [
      "serverless-compute",
      "text-generation"
    ],
    "aliases": [
      "ninja pear",
      "ninjapear ai",
      "nubela ninjapear",
      "ninja-pear",
      "ninjapear data",
      "ninjapear api",
      "b2b data ninja",
      "company enrichment ninja",
      "professional profile api",
      "customer discovery api",
      "proxycurl sibling"
    ]
  },
  {
    "id": "nomad",
    "displayName": "Nomad",
    "category": "devops_and_infrastructure",
    "website": "https://nomadproject.io",
    "pricing": "Free (open-source)",
    "pricingUrl": "https://www.hashicorp.com/products/nomad/pricing",
    "capabilities": [
      "container-hosting",
      "serverless-compute"
    ],
    "aliases": [
      "nomad",
      "nomadproject",
      "nomadproject.io",
      "hashicorp nomad",
      "nomad scheduler",
      "nomad orchestrator",
      "nomad devops",
      "nomad cluster",
      "nomad hc",
      "nomad infrastructure",
      "nomad deployment",
      "nomad hcl",
      "nomad server",
      "nomad cli",
      "nomad containers"
    ]
  },
  {
    "id": "novu",
    "displayName": "Novu",
    "category": "email_and_messaging",
    "website": "https://novu.co",
    "pricing": "Self-hosted $0/mo | Cloud Free $0/mo | Pro starts at $30/mo | Team starts at $250/mo | Enterprise Custom",
    "pricingUrl": "https://novu.co/pricing",
    "capabilities": [
      "api-framework",
      "workflow-builder",
      "transactional-email",
      "sms-messaging",
      "ui-components"
    ],
    "aliases": [
      "novu",
      "novu.co",
      "novu notification",
      "novu open source",
      "novu api",
      "novu sdk",
      "novu engine",
      "novu cloud",
      "novu self-hosted",
      "novu workflow",
      "novu notifications",
      "notification platform",
      "multi-channel notification",
      "novu integration"
    ]
  },
  {
    "id": "openai-api",
    "displayName": "OpenAI API",
    "category": "ai_and_llms",
    "website": "https://openai.com",
    "pricing": "Pay-as-you-go",
    "pricingUrl": "https://openai.com/api/pricing/",
    "capabilities": [
      "text-generation",
      "multimodal-inference"
    ],
    "aliases": [
      "openai",
      "openai api",
      "gpt",
      "gpt-4",
      "gpt-4o",
      "gpt4",
      "chatgpt api",
      "gpt api",
      "openai llm",
      "openai sdk",
      "gpt-3.5",
      "gpt3",
      "openai chat",
      "openai vision",
      "openai models"
    ]
  },
  {
    "id": "openrouter",
    "displayName": "OpenRouter",
    "category": "ai_and_llms",
    "website": "https://openrouter.ai",
    "pricing": "Pay-as-you-go",
    "pricingUrl": "https://openrouter.ai/pricing",
    "capabilities": [
      "llm-routing",
      "text-generation",
      "model-hosting"
    ],
    "aliases": [
      "openrouter",
      "openrouter.ai",
      "open router",
      "open-router",
      "openrouter api",
      "openrouter llm",
      "open router ai",
      "openrouter ai",
      "llm router",
      "openrouter gateway",
      "openrouter proxy",
      "or ai",
      "openrouter sdk",
      "openrouter model",
      "openrouter aggregator"
    ]
  },
  {
    "id": "orkes",
    "displayName": "Orkes",
    "category": "workflow_automation",
    "website": "https://orkes.io/",
    "pricing": "Developer Edition $0/mo | Enterprise (Custom cluster-based pricing)",
    "pricingUrl": "https://orkes.io/pricing/",
    "capabilities": [
      "workflow-builder",
      "serverless-compute"
    ],
    "aliases": [
      "orkes",
      "orkes.io",
      "orkes cloud",
      "orkes conductor",
      "orkes ai",
      "orkes workflow",
      "orkes orchestration",
      "orkes platform",
      "managed conductor",
      "conductor orchestration"
    ]
  },
  {
    "id": "outstatic",
    "displayName": "Outstatic",
    "category": "cms_and_content",
    "website": "https://outstatic.com",
    "pricing": "Free and Open Source $0/mo | Outstatic PRO $9.99/user/mo",
    "pricingUrl": "https://outstatic.com/pricing",
    "capabilities": [
      "static-hosting"
    ],
    "aliases": [
      "outstatic-cms",
      "nextjs-cms",
      "git-based-cms",
      "markdown-cms",
      "vercel-cms",
      "github-cms",
      "static-cms",
      "mdx-cms",
      "dashboard-cms",
      "git-content"
    ]
  },
  {
    "id": "paddle",
    "displayName": "Paddle",
    "category": "payments",
    "website": "https://paddle.com",
    "pricing": "5% + 50¢ per transaction",
    "pricingUrl": "https://paddle.com/pricing",
    "capabilities": [
      "payment-gateway",
      "subscription-billing",
      "merchant-of-record"
    ],
    "aliases": [
      "paddle",
      "paddle.com",
      "paddle payments",
      "paddle billing",
      "paddle mor",
      "paddle merchant of record",
      "paddle checkout",
      "paddle subscription",
      "paddle saas",
      "paddle payment gateway",
      "paddle api",
      "paddle checkout api",
      "stripe alternative",
      "lemon squeezy alternative",
      "fastspring alternative"
    ]
  },
  {
    "id": "payload-cms",
    "displayName": "Payload CMS",
    "category": "cms_and_content",
    "website": "https://payloadcms.com",
    "pricing": "Free (open-source)",
    "pricingUrl": "https://payloadcms.com/get-started",
    "capabilities": [
      "headless-cms",
      "code-first-cms"
    ],
    "aliases": [
      "payload",
      "payload cms",
      "payloadcms",
      "payload.io",
      "payload-cms",
      "payload framework",
      "nextjs cms",
      "next.js cms",
      "typescript cms",
      "headless cms payload",
      "payload headless",
      "payload-cms nextjs",
      "open source cms",
      "code-first cms",
      "payload admin"
    ]
  },
  {
    "id": "pencil",
    "displayName": "Pencil",
    "category": "ui_dev_tools",
    "website": "https://pencil.dev",
    "pricing": "Free for now",
    "pricingUrl": "https://www.pencil.dev/pricing",
    "capabilities": [
      "ai-ui-generation",
      "marketing-assets"
    ],
    "aliases": [
      "pencil",
      "pencil.dev",
      "pencil ai",
      "pencil design",
      "pencil app",
      "pencil ad creator",
      "pencil marketing",
      "pencil creative ai",
      "trypencil",
      "pencil ui",
      "pencil ads",
      "pencil graphics"
    ]
  },
  {
    "id": "perplexity-api",
    "displayName": "Perplexity API",
    "category": "ai_and_llms",
    "website": "https://perplexity.ai",
    "pricing": "Pay-as-you-go",
    "pricingUrl": "https://docs.perplexity.ai/guides/pricing",
    "capabilities": [
      "text-generation",
      "web-search-integration"
    ],
    "aliases": [
      "perplexity",
      "perplexity.ai",
      "perplexity ai",
      "perplexity api",
      "pplx",
      "pplx-api",
      "pplx api",
      "sonar api",
      "perplexity sonar",
      "perplexity search api",
      "perplexity llm",
      "perplexity agent api"
    ]
  },
  {
    "id": "pinecone",
    "displayName": "Pinecone",
    "category": "database_and_backend",
    "website": "https://pinecone.io",
    "pricing": "Starter $0/mo | Standard $50/mo min.usage | Enterprise $500/mo min.usage",
    "pricingUrl": "https://www.pinecone.io/pricing/",
    "capabilities": [
      "vector-db"
    ],
    "aliases": [
      "pinecone",
      "pinecone.io",
      "pinecone db",
      "pinecone database",
      "pinecone vdb",
      "pinecone vector",
      "pinecone search",
      "pinecone ai",
      "pine cone",
      "pine-cone",
      "pinecone-client",
      "pc db",
      "pineconedb"
    ]
  },
  {
    "id": "pipedream",
    "displayName": "Pipedream",
    "category": "workflow_automation",
    "website": "https://pipedream.com",
    "pricing": "Free $0/mo | Basic $45/mo | Advanced $74/mo",
    "pricingUrl": "https://pipedream.com/pricing",
    "capabilities": [
      "workflow-builder",
      "code-first-automation"
    ],
    "aliases": [
      "pipedream",
      "pipedream.com",
      "pipedream automation",
      "pipedream workflow",
      "pipedream workflows",
      "pipedream api",
      "pipedream nodejs",
      "pipedream python",
      "pipedream serverless",
      "pipedream dev",
      "zapier alternative",
      "make alternative",
      "n8n alternative",
      "pipedream sdk",
      "pipedream cli"
    ]
  },
  {
    "id": "plausible",
    "displayName": "Plausible",
    "category": "analytics_and_monitoring",
    "website": "https://plausible.io",
    "pricing": "Starter $9/mo | Growth $14/mo | Business $19/mo",
    "pricingUrl": "https://plausible.io/#pricing",
    "capabilities": [
      "web-analytics"
    ],
    "aliases": [
      "plausible",
      "plausible.io",
      "plausible analytics",
      "plausible io",
      "plausible stats",
      "plausible web analytics",
      "plausible app",
      "google analytics alternative",
      "ga alternative",
      "privacy-first analytics",
      "cookieless analytics",
      "open source analytics",
      "privacy analytics",
      "self-hosted analytics"
    ]
  },
  {
    "id": "playwright",
    "displayName": "Playwright",
    "category": "core_dev_tools",
    "website": "https://playwright.dev",
    "pricing": "Free and Open Source $0/mo",
    "pricingUrl": "https://playwright.dev",
    "capabilities": [
      "api-framework",
      "workflow-builder"
    ],
    "aliases": [
      "playwright",
      "playwright.dev",
      "pw",
      "playwright test",
      "playwright automation",
      "playwright e2e",
      "playwright js",
      "playwright ts",
      "playwright python",
      "playwright framework",
      "playwright node",
      "microsoft playwright",
      "playwright-cli",
      "pw-test"
    ]
  },
  {
    "id": "plunk",
    "displayName": "Plunk",
    "category": "email_and_messaging",
    "website": "https://www.useplunk.com/",
    "pricing": "Free $0/mo | Pay-as-you-go ($0.001 per email)",
    "pricingUrl": "https://www.useplunk.com/pricing",
    "capabilities": [
      "transactional-email"
    ],
    "aliases": [
      "plunk",
      "useplunk",
      "plunk email",
      "plunk.com",
      "useplunk.com",
      "plunk ses",
      "plunk api",
      "plunking",
      "plunk-email",
      "plunk mail",
      "plunk sdk",
      "plunk node",
      "plunk self-hosted",
      "plunk open source"
    ]
  },
  {
    "id": "porter",
    "displayName": "Porter",
    "category": "frontend_and_hosting",
    "website": "https://www.porter.run/",
    "pricing": "Pay-as-you-go ($13/vCPU + $6/GB RAM) + underlying cloud costs",
    "pricingUrl": "https://www.porter.run/pricing",
    "capabilities": [
      "container-hosting",
      "serverless-compute"
    ],
    "aliases": [
      "porter",
      "porter.run",
      "porter paas",
      "porter cloud",
      "porter k8s",
      "porter kubernetes",
      "porter aws",
      "porter platform",
      "porter devops",
      "porter deploy"
    ]
  },
  {
    "id": "posthog",
    "displayName": "PostHog",
    "category": "analytics_and_monitoring",
    "website": "https://posthog.com",
    "pricing": "Free | Pay-as-you-go",
    "pricingUrl": "https://posthog.com/pricing",
    "capabilities": [
      "product-analytics",
      "session-replay",
      "feature-flags"
    ],
    "aliases": [
      "posthog",
      "posthog.com",
      "post hog",
      "post-hog",
      "ph",
      "posthog analytics",
      "posthog product analytics",
      "posthog session replay",
      "posthog feature flags",
      "posthog self-hosted",
      "posthog cloud",
      "posthog-js",
      "posthog python",
      "posthog api",
      "posthog open source"
    ]
  },
  {
    "id": "postmark",
    "displayName": "Postmark",
    "category": "email_and_messaging",
    "website": "https://postmarkapp.com",
    "pricing": "Free (100 emails/mo) | Basic $15/mo | Pro $16.5/mo",
    "pricingUrl": "https://postmarkapp.com/pricing",
    "capabilities": [
      "transactional-email"
    ],
    "aliases": [
      "postmark",
      "postmarkapp",
      "postmarkapp.com",
      "postmark email",
      "postmark api",
      "postmark transactional",
      "postmark smtp",
      "postmark delivery",
      "post mark",
      "postmark sdk",
      "postmark app",
      "postmark developer",
      "activecampaign postmark",
      "postmark activecampaign",
      "postmark mail"
    ]
  },
  {
    "id": "prefect",
    "displayName": "Prefect",
    "category": "workflow_automation",
    "website": "https://prefect.io",
    "pricing": "Self-hosted $0/mo | Hobby Free | Starter $100/mo | Team $100/user/mo | Pro & Enterprise Custom",
    "pricingUrl": "https://www.prefect.io/pricing",
    "capabilities": [
      "workflow-builder",
      "serverless-compute"
    ],
    "aliases": [
      "prefect",
      "prefect.io",
      "prefect cloud",
      "prefect orchestration",
      "prefect workflow",
      "prefect python",
      "prefect ai",
      "prefect automation",
      "prefect framework",
      "prefect engine",
      "prefect deploy",
      "prefect pipelines",
      "prefect core",
      "prefect oss"
    ]
  },
  {
    "id": "prismic",
    "displayName": "Prismic",
    "category": "cms_and_content",
    "website": "https://prismic.io",
    "pricing": "Free $0/mo | Starter $10/mo | Small $25/mo | Medium $150/mo | Platinum $675/mo | Enterprise Custom",
    "pricingUrl": "https://prismic.io/pricing",
    "capabilities": [
      "api-framework",
      "visual-site-builder",
      "ui-components",
      "text-generation"
    ],
    "aliases": [
      "prismic",
      "prismic.io",
      "prismic io",
      "prismic cms",
      "prismic headless cms",
      "prismic api",
      "slice machine",
      "prismic slice machine",
      "prismic sdk",
      "prismic-dom",
      "prismicio",
      "prismic react",
      "prismic nextjs",
      "prismic nuxt",
      "prismic content"
    ]
  },
  {
    "id": "propelauth",
    "displayName": "PropelAuth",
    "category": "authentication",
    "website": "https://propelauth.com",
    "pricing": "Free $0/mo | Growth $150/mo | Growth Plus $500/mo | Enterprise Custom options available",
    "pricingUrl": "https://www.propelauth.com/pricing",
    "capabilities": [
      "auth-managed",
      "ui-components",
      "transactional-email"
    ],
    "aliases": [
      "propelauth",
      "propel auth",
      "propelauth.com",
      "propel-auth",
      "propelauth api",
      "propelauth ciam",
      "propelauth b2b",
      "propelauth sdk",
      "propelauth dashboard",
      "propel auth login",
      "propelauth rbac",
      "propelauth sso",
      "propelauth saml",
      "propelauth components"
    ]
  },
  {
    "id": "pulumi",
    "displayName": "Pulumi",
    "category": "devops_and_infrastructure",
    "website": "https://www.pulumi.com/",
    "pricing": "Individual Free | Team $40/mo | Enterprise $400/mo | Business Critical Custom | Pulumi Deployments $0.01/min overage",
    "pricingUrl": "https://www.pulumi.com/pricing/",
    "capabilities": [
      "serverless-hosting",
      "container-hosting"
    ],
    "aliases": [
      "pulumi",
      "pulumi.com",
      "pulumi iac",
      "pulumi cloud",
      "pulumi cli",
      "pulumi platform",
      "pulumi devops",
      "pulumi infrastructure",
      "pulumi automation",
      "pulumi engine",
      "terraform alternative",
      "pulumi esc",
      "pulumi neo"
    ]
  },
  {
    "id": "puppeteer",
    "displayName": "Puppeteer",
    "category": "data_and_scraping",
    "website": "https://pptr.dev",
    "pricing": "Free (open-source)",
    "pricingUrl": "https://pptr.dev",
    "capabilities": [
      "web-scraping",
      "headless-browser"
    ],
    "aliases": [
      "puppeteer",
      "pptr",
      "pptr.dev",
      "puppeteer js",
      "puppeteer node",
      "puppeteer library",
      "headless chrome",
      "headless chromium",
      "puppeteer scraping",
      "puppeteer automation",
      "puppeteer testing",
      "puppeteer api",
      "puppeteer crawler",
      "google puppeteer"
    ]
  },
  {
    "id": "qdrant",
    "displayName": "Qdrant",
    "category": "database_and_backend",
    "website": "https://qdrant.tech",
    "pricing": "Free $0/mo | Pay-as-you-go",
    "pricingUrl": "https://qdrant.tech/pricing/",
    "capabilities": [
      "vector-db"
    ],
    "aliases": [
      "qdrant",
      "qdrant.tech",
      "qdrant database",
      "qdrant vector",
      "qdrant db",
      "qdrant engine",
      "quadrant",
      "quadrant db",
      "quadrant search",
      "qdrant vector db",
      "qdrant ai",
      "qdrant self-hosted",
      "qdrant cloud"
    ]
  },
  {
    "id": "questdb",
    "displayName": "QuestDB",
    "category": "database_and_backend",
    "website": "https://questdb.io",
    "pricing": "Open Source $0/mo | Enterprise and Cloud pricing available upon request",
    "pricingUrl": "https://questdb.io",
    "capabilities": [
      "sql-db",
      "nosql-db",
      "object-storage",
      "api-framework",
      "schema-sql"
    ],
    "aliases": [
      "questdb",
      "quest db",
      "quest-db",
      "questdb.io",
      "questdb sql",
      "questdb database",
      "questdb tsdb",
      "questdb time series",
      "questdb ingestion",
      "questdb enterprise",
      "questdb cloud",
      "questdb analytics",
      "questdb docker",
      "questdb open source"
    ]
  },
  {
    "id": "qwik",
    "displayName": "Qwik",
    "category": "frontend_and_hosting",
    "website": "https://qwik.dev",
    "pricing": "Free (open-source)",
    "pricingUrl": "https://qwik.dev",
    "capabilities": [
      "frontend-framework",
      "ssr-framework",
      "edge-framework"
    ],
    "aliases": [
      "qwik",
      "qwik.dev",
      "qwik framework",
      "qwik js",
      "qwikjs",
      "qwik city",
      "qwik dev",
      "qwik frontend",
      "qwik react",
      "qwik resumability",
      "qwik ssr",
      "qwik edge",
      "builder qwik",
      "qwik builder",
      "qwik library"
    ]
  },
  {
    "id": "radix-ui",
    "displayName": "Radix UI",
    "category": "frontend_and_hosting",
    "website": "https://radix-ui.com",
    "pricing": "Free (open-source)",
    "pricingUrl": "https://radix-ui.com",
    "capabilities": [
      "headless-ui",
      "ui-components"
    ],
    "aliases": [
      "radix",
      "radix ui",
      "radixui",
      "radix-ui",
      "radix primitives",
      "radix-ui primitives",
      "radix react",
      "radix-ui react",
      "radix components",
      "radix ui primitives",
      "radix headless",
      "radix headless ui",
      "radix design system",
      "radix library",
      "radix-ui.com"
    ]
  },
  {
    "id": "railway",
    "displayName": "Railway",
    "category": "frontend_and_hosting",
    "website": "https://railway.app",
    "pricing": "Free $0/mo | Hobby $5/mo | Pro $20/mo",
    "pricingUrl": "https://railway.com/pricing",
    "capabilities": [
      "paas",
      "container-hosting",
      "ci-cd"
    ],
    "aliases": [
      "railway",
      "railway.app",
      "railway app",
      "railway hosting",
      "railway paas",
      "railway deploy",
      "railway infrastructure",
      "heroku alternative",
      "render alternative",
      "fly.io alternative",
      "railway dev",
      "railway cloud"
    ]
  },
  {
    "id": "react-flow",
    "displayName": "React Flow",
    "category": "cms_and_content",
    "website": "https://reactflow.dev",
    "pricing": "Free (open-source) | Starter $169/mo | Pro $289/mo",
    "pricingUrl": "https://reactflow.dev/pro",
    "capabilities": [
      "diagram-builder",
      "ui-components"
    ],
    "aliases": [
      "react flow",
      "reactflow",
      "react-flow",
      "reactflow.dev",
      "react flow library",
      "react diagrams",
      "react node editor",
      "react graph library",
      "reactflow library",
      "react flow js",
      "xyflow",
      "react flow pro",
      "react interactive diagrams",
      "react visual workflow"
    ]
  },
  {
    "id": "remix",
    "displayName": "Remix",
    "category": "frontend_and_hosting",
    "website": "https://remix.run",
    "pricing": "Free (open-source)",
    "pricingUrl": "https://remix.run",
    "capabilities": [
      "frontend-framework",
      "ssr-framework"
    ],
    "aliases": [
      "remix",
      "remix.run",
      "remix js",
      "remixjs",
      "remix framework",
      "remix react",
      "remix run",
      "remix-run",
      "remix-js",
      "remix-react",
      "remix auth",
      "remix stacks",
      "remix vite"
    ]
  },
  {
    "id": "render",
    "displayName": "Render",
    "category": "frontend_and_hosting",
    "website": "https://render.com",
    "pricing": "Hobby $0/mo | Pro $25/mo | Scale $499/mo",
    "pricingUrl": "https://render.com/pricing",
    "capabilities": [
      "paas",
      "serverless-hosting",
      "container-hosting"
    ],
    "aliases": [
      "render",
      "render.com",
      "render cloud",
      "render hosting",
      "render paas",
      "render deploy",
      "render static",
      "render backend",
      "render docker",
      "heroku alternative",
      "render web services",
      "render app",
      "render platform",
      "render api"
    ]
  },
  {
    "id": "replicate",
    "displayName": "Replicate",
    "category": "ai_and_llms",
    "website": "https://replicate.com",
    "pricing": "Pay-as-you-go",
    "pricingUrl": "https://replicate.com/pricing",
    "capabilities": [
      "model-hosting",
      "image-generation",
      "video-generation",
      "text-generation"
    ],
    "aliases": [
      "replicate",
      "replicate.com",
      "replicate ai",
      "replicate api",
      "replicate ml",
      "replicate gpu",
      "replicate hosting",
      "replicate cloud",
      "replicate cog",
      "replicate serverless",
      "replicate model",
      "replicate deploy",
      "replicate.ai",
      "replicate machine learning",
      "replicate training"
    ]
  },
  {
    "id": "resend",
    "displayName": "Resend",
    "category": "email_and_messaging",
    "website": "https://resend.com",
    "pricing": "Free $0/mo | Pro $20/mo | Scale $90/mo",
    "pricingUrl": "https://resend.com/pricing",
    "capabilities": [
      "transactional-email",
      "email-templates"
    ],
    "aliases": [
      "resend",
      "resend.com",
      "resend email",
      "resend api",
      "resend mail",
      "resend-email",
      "resend-api",
      "react email",
      "transactional email",
      "email api",
      "developer email",
      "send email api",
      "deliverability api"
    ]
  },
  {
    "id": "retool",
    "displayName": "Retool",
    "category": "cms_and_content",
    "website": "https://retool.com",
    "pricing": "Free $0/mo | Team $12/mo/user | Business $65/mo/user",
    "pricingUrl": "https://retool.com/pricing",
    "capabilities": [
      "internal-tools-builder"
    ],
    "aliases": [
      "retool",
      "retool.com",
      "retool app",
      "retool dashboard",
      "retool internal tools",
      "retool ui",
      "retool low code",
      "internal tool builder",
      "admin panel builder",
      "dashboard builder",
      "retool builder",
      "retool saas",
      "retool software"
    ]
  },
  {
    "id": "revenuecat",
    "displayName": "RevenueCat",
    "category": "payments",
    "website": "https://revenuecat.com",
    "pricing": "Free | Pro 1% of MTR after $2.5k",
    "pricingUrl": "https://www.revenuecat.com/pricing/",
    "capabilities": [
      "in-app-purchases",
      "subscription-billing"
    ],
    "aliases": [
      "revenuecat",
      "revenuecat.com",
      "revenue cat",
      "rc",
      "revenuecat api",
      "revenuecat sdk",
      "revcat",
      "ios subscriptions",
      "android subscriptions",
      "in-app purchases",
      "iap",
      "mobile subscriptions",
      "subscription management"
    ]
  },
  {
    "id": "runway",
    "displayName": "Runway",
    "category": "ai_and_llms",
    "website": "https://runwayml.com",
    "pricing": "Free $0/mo | Standard $15/mo | Pro $35/mo",
    "pricingUrl": "https://runwayml.com/pricing",
    "capabilities": [
      "video-generation"
    ],
    "aliases": [
      "runway",
      "runwayml",
      "runway ml",
      "runwayml.com",
      "runway ai",
      "runway gen-2",
      "runway gen-3",
      "runway video",
      "ai video generator",
      "runway app",
      "runway research",
      "video ai",
      "gen2",
      "gen3"
    ]
  },
  {
    "id": "sanity",
    "displayName": "Sanity",
    "category": "cms_and_content",
    "website": "https://sanity.io",
    "pricing": "Free $0/mo | Growth $15/mo",
    "pricingUrl": "https://www.sanity.io/pricing",
    "capabilities": [
      "headless-cms",
      "structured-content"
    ],
    "aliases": [
      "sanity",
      "sanity.io",
      "sanity cms",
      "sanityio",
      "sanity io",
      "headless sanity",
      "sanity backend",
      "structured content",
      "sanity studio",
      "sanity content",
      "sanity api",
      "sanity-io",
      "sanity cloud"
    ]
  },
  {
    "id": "scalr",
    "displayName": "Scalr",
    "category": "devops_and_infrastructure",
    "website": "https://scalr.com",
    "pricing": "Free $0/mo (up to 50 runs/mo) | Paid starts at $0.99/run",
    "pricingUrl": "https://www.scalr.com/pricing",
    "capabilities": [
      "serverless-compute",
      "workflow-builder"
    ],
    "aliases": [
      "scalr",
      "scalr.com",
      "scalr terraform",
      "scalr iac",
      "terraform cloud alternative",
      "tf cloud alternative",
      "scalr cli",
      "scalr api",
      "scalr platform",
      "scalr devops",
      "scalr automation",
      "scalr provider",
      "scalr gitops",
      "scalr infrastructure"
    ]
  },
  {
    "id": "scrapingant",
    "displayName": "ScrapingAnt",
    "category": "data_and_scraping",
    "website": "https://scrapingant.com",
    "pricing": "Free $0/mo | Enthusiast $19/mo | Startup $49/mo | Business $249/mo | Business Pro $599/mo | Custom",
    "pricingUrl": "https://scrapingant.com/#pricing",
    "capabilities": [
      "serverless-compute",
      "media-processing"
    ],
    "aliases": [
      "scraping ant",
      "scraping-ant",
      "scrap-ant",
      "sa-api",
      "ant-scraper",
      "scrapingant-api",
      "scrapingant-io",
      "sa-scraping",
      "ant-scraping",
      "scraping-ant-cloud",
      "ant-api",
      "antscraper"
    ]
  },
  {
    "id": "scrapy",
    "displayName": "Scrapy",
    "category": "data_and_scraping",
    "website": "https://scrapy.org",
    "pricing": "Free (open-source)",
    "pricingUrl": "https://scrapy.org",
    "capabilities": [
      "web-scraping"
    ],
    "aliases": [
      "scrapy",
      "scrapy.org",
      "scrapy python",
      "python scrapy",
      "scrapy framework",
      "scrapy crawler",
      "scrapy scraper",
      "scrapy web scraping",
      "scrapy spider",
      "scrapy library",
      "scrapy tool",
      "scrapy sdk",
      "scrapy crawl",
      "scrapy dev"
    ]
  },
  {
    "id": "sendgrid",
    "displayName": "SendGrid",
    "category": "email_and_messaging",
    "website": "https://sendgrid.com",
    "pricing": "Free $0/mo | Essentials $19.95/mo | Pro $89.95/mo",
    "pricingUrl": "https://sendgrid.com/en-us/pricing",
    "capabilities": [
      "transactional-email",
      "marketing-email"
    ],
    "aliases": [
      "sendgrid",
      "send grid",
      "twilio sendgrid",
      "sendgrid api",
      "sendgrid email",
      "sendgrid smtp",
      "sendgrid mail",
      "sendgrid marketing",
      "sendgrid transactional",
      "sg",
      "sendgrid.com",
      "twilio email",
      "sendgrid sdk",
      "sendgrid cloud"
    ]
  },
  {
    "id": "sentry",
    "displayName": "Sentry",
    "category": "analytics_and_monitoring",
    "website": "https://sentry.io",
    "pricing": "Free $0/mo | Team $29/mo | Business $89/mo",
    "pricingUrl": "https://sentry.io/pricing/",
    "capabilities": [
      "error-tracking",
      "apm-observability"
    ],
    "aliases": [
      "sentry",
      "sentry.io",
      "sentry error tracking",
      "sentry monitoring",
      "sentry apm",
      "sentry logs",
      "sentry sdk",
      "sentry alerts",
      "sentry crash reporting",
      "sentry performance",
      "getsentry",
      "sentryio"
    ]
  },
  {
    "id": "shadcn-ui",
    "displayName": "shadcn/ui",
    "category": "ui_dev_tools",
    "website": "https://ui.shadcn.com",
    "pricing": "Free (open-source)",
    "pricingUrl": "https://ui.shadcn.com",
    "capabilities": [
      "ui-components",
      "css-framework"
    ],
    "aliases": [
      "shadcn",
      "shadcn ui",
      "shadcn/ui",
      "shadcn-ui",
      "ui.shadcn",
      "shad cn",
      "shadcn components",
      "shadcn-components",
      "shadcn tailwind",
      "shadcn react",
      "radix shadcn",
      "shadcn radix",
      "shadcn library",
      "shadcn design system",
      "shadcn nextjs"
    ]
  },
  {
    "id": "signoz",
    "displayName": "SigNoz",
    "category": "analytics_and_monitoring",
    "website": "https://signoz.io",
    "pricing": "Community Edition $0/mo | Teams starts at $49/mo | Enterprise starts at $4,000/mo",
    "pricingUrl": "https://signoz.io/pricing/",
    "capabilities": [
      "container-hosting",
      "api-framework",
      "workflow-builder"
    ],
    "aliases": [
      "signoz",
      "signoz.io",
      "signoz-io",
      "signoz apm",
      "signoz monitoring",
      "signoz logs",
      "signoz metrics",
      "signoz traces",
      "signoz observability",
      "signoz platform",
      "signoz open source",
      "signoz self-hosted",
      "datadog alternative",
      "new relic alternative"
    ]
  },
  {
    "id": "smartlook",
    "displayName": "Smartlook",
    "category": "analytics_and_monitoring",
    "website": "https://smartlook.com",
    "pricing": "Free $0/mo | Pro starts at $55/mo | Enterprise Custom",
    "pricingUrl": "https://www.smartlook.com/pricing/",
    "capabilities": [
      "workflow-builder",
      "api-framework"
    ],
    "aliases": [
      "smartlook",
      "smartlook.com",
      "smartlook analytics",
      "smartlook app",
      "smartlook sdk",
      "smartlook replay",
      "smartlook heatmap",
      "smartlook mobile",
      "smartlook session recording",
      "smartlook product analytics",
      "smartlook tool",
      "smartlook tracking",
      "smartlook dev"
    ]
  },
  {
    "id": "solidjs",
    "displayName": "SolidJS",
    "category": "frontend_and_hosting",
    "website": "https://solidjs.com",
    "pricing": "Free (open-source)",
    "pricingUrl": "https://solidjs.com",
    "capabilities": [
      "frontend-framework",
      "spa-framework"
    ],
    "aliases": [
      "solidjs",
      "solid.js",
      "solid js",
      "solidjs framework",
      "solidjs library",
      "solid framework",
      "solid ui",
      "solid-js",
      "solid reactive",
      "solid reactivity",
      "solid js library",
      "solid js framework",
      "solidjs ui",
      "solid web framework"
    ]
  },
  {
    "id": "spacelift",
    "displayName": "Spacelift",
    "category": "devops_and_infrastructure",
    "website": "https://spacelift.io",
    "pricing": "Free $0/mo | Cloud starts at $399/mo | Business & Enterprise Custom | Self-hosted for enterprise",
    "pricingUrl": "https://spacelift.io/pricing",
    "capabilities": [
      "workflow-builder",
      "serverless-hosting",
      "container-hosting"
    ],
    "aliases": [
      "spacelift",
      "spacelift.io",
      "spacelift ci",
      "spacelift cd",
      "spacelift tf",
      "spacelift terraform",
      "spacelift iac",
      "spacelift cloud",
      "spacelift platform",
      "spacectl",
      "spacelift cli",
      "spacelift opentofu",
      "spacelift pulumi"
    ]
  },
  {
    "id": "stability-ai",
    "displayName": "Stability AI",
    "category": "ai_and_llms",
    "website": "https://stability.ai",
    "pricing": "Free | API Pay-as-you-go",
    "pricingUrl": "https://platform.stability.ai/pricing",
    "capabilities": [
      "image-generation",
      "video-generation",
      "audio-generation"
    ],
    "aliases": [
      "stability ai",
      "stability.ai",
      "stability-ai",
      "stable diffusion",
      "stable-diffusion",
      "sdxl",
      "svd",
      "stable video diffusion",
      "stable audio",
      "stability api",
      "stability ai api",
      "dreamstudio",
      "stablity ai",
      "stabilityai"
    ]
  },
  {
    "id": "stoplight",
    "displayName": "Stoplight",
    "category": "core_dev_tools",
    "website": "https://stoplight.io",
    "pricing": "Free $0/mo | Basic $44/mo | Startup $113/mo | Pro Team $362/mo | Enterprise Custom",
    "pricingUrl": "https://stoplight.io/pricing",
    "capabilities": [
      "api-framework",
      "workflow-builder"
    ],
    "aliases": [
      "stoplight",
      "stoplight.io",
      "stoplight api",
      "stoplight studio",
      "stoplight elements",
      "stoplight platform",
      "api design tool",
      "openapi editor",
      "json schema editor",
      "api documentation tool",
      "stoplight-studio",
      "stoplight app",
      "stoplight dev",
      "stoplight-io"
    ]
  },
  {
    "id": "stormkit",
    "displayName": "Stormkit",
    "category": "frontend_and_hosting",
    "website": "https://stormkit.io",
    "pricing": "Self-hosted $0/mo | Cloud starts at $20/mo | Ultimate $100/mo",
    "pricingUrl": "https://www.stormkit.io/#pricing",
    "capabilities": [
      "static-hosting",
      "serverless-hosting",
      "container-hosting",
      "serverless-compute",
      "media-processing"
    ],
    "aliases": [
      "stormkit",
      "stormkit.io",
      "stormkit io",
      "stormkit hosting",
      "stormkit deploy",
      "stormkit cloud",
      "stormkit paas",
      "stormkit ci cd",
      "stormkit app",
      "stormkit-io",
      "vercel alternative",
      "netlify alternative",
      "self-hosted vercel",
      "self-hosted netlify"
    ]
  },
  {
    "id": "storybook",
    "displayName": "Storybook",
    "category": "ui_dev_tools",
    "website": "https://storybook.js.org",
    "pricing": "Free (open-source)",
    "pricingUrl": "https://storybook.js.org",
    "capabilities": [
      "component-testing",
      "ui-components",
      "documentation"
    ],
    "aliases": [
      "storybook",
      "storybook.js",
      "storybook js",
      "storybook react",
      "storybook ui",
      "sb",
      "sbjs",
      "storybook docs",
      "storybook testing",
      "storybook components",
      "ui workshop",
      "component library tool"
    ]
  },
  {
    "id": "strapi",
    "displayName": "Strapi",
    "category": "cms_and_content",
    "website": "https://strapi.io",
    "pricing": "Free (open-source) | Growth $45/mo",
    "pricingUrl": "https://strapi.io/pricing-cloud",
    "capabilities": [
      "headless-cms"
    ],
    "aliases": [
      "strapi",
      "strapi.io",
      "strapi cms",
      "strapi headless",
      "strapi api",
      "node cms",
      "nodejs cms",
      "strapi framework",
      "strapi self hosted",
      "strapi v4",
      "strapi v5",
      "strapi open source",
      "strapi js",
      "stapi",
      "strappi"
    ]
  },
  {
    "id": "stripe",
    "displayName": "Stripe",
    "category": "payments",
    "website": "https://stripe.com",
    "pricing": "2.9% + 30¢ per transaction",
    "pricingUrl": "https://stripe.com/pricing",
    "capabilities": [
      "payment-gateway",
      "subscription-billing"
    ],
    "aliases": [
      "stripe",
      "stripe.com",
      "stripe payments",
      "stripe api",
      "stripe billing",
      "stripe checkout",
      "stripe connect",
      "stripe terminal",
      "stripe subscription",
      "stripe gateway",
      "stripe payment gateway",
      "stripe dashboard"
    ]
  },
  {
    "id": "stylex",
    "displayName": "StyleX",
    "category": "ui_dev_tools",
    "website": "https://stylexjs.com",
    "pricing": "Free (open-source)",
    "pricingUrl": "https://stylexjs.com",
    "capabilities": [
      "frontend-framework",
      "ui-components"
    ],
    "aliases": [
      "stylex",
      "stylexjs",
      "stylex.js",
      "stylex css",
      "stylex meta",
      "stylex facebook",
      "@stylexjs/stylex",
      "stylex-js",
      "stylex css-in-js",
      "meta stylex",
      "facebook stylex",
      "stylex library",
      "stylex styling"
    ]
  },
  {
    "id": "stytch",
    "displayName": "Stytch",
    "category": "authentication",
    "website": "https://stytch.com",
    "pricing": "Free | Pay-as-you-go (Premium for B2B/SSO)",
    "pricingUrl": "https://stytch.com/pricing",
    "capabilities": [
      "auth-managed",
      "passwordless"
    ],
    "aliases": [
      "stytch",
      "stytch.com",
      "stytch auth",
      "stytch api",
      "stytch authentication",
      "stytch passwordless",
      "stytch login",
      "stytch sdk",
      "stytch b2b",
      "stytch magic links",
      "stytch biometrics",
      "stytch passkeys",
      "stytch fraud prevention"
    ]
  },
  {
    "id": "supabase",
    "displayName": "Supabase",
    "category": "database_and_backend",
    "website": "https://supabase.com",
    "pricing": "Free $0/mo | Pro $25/mo | Team $599/mo",
    "pricingUrl": "https://supabase.com/pricing",
    "capabilities": [
      "sql-db",
      "auth-managed",
      "object-storage",
      "baas",
      "schema-sql"
    ],
    "aliases": [
      "supabase",
      "supabase.com",
      "supabase io",
      "supabase db",
      "supabase postgres",
      "supabase baas",
      "supabase auth",
      "supabase storage",
      "supabase realtime",
      "supabase cloud",
      "supabase self hosted",
      "supabase open source",
      "supabase vs firebase",
      "firebase alternative",
      "open source firebase"
    ]
  },
  {
    "id": "supabase-auth",
    "displayName": "Supabase Auth",
    "category": "authentication",
    "website": "https://supabase.com",
    "pricing": "Included in Supabase subscription",
    "pricingUrl": "https://supabase.com/pricing",
    "capabilities": [
      "auth-managed",
      "baas"
    ],
    "aliases": [
      "supabase auth",
      "supabase authentication",
      "supabase login",
      "sb auth",
      "supabase oauth",
      "supabase users",
      "supabase identity",
      "supabase jwt",
      "gotrue",
      "supabase rls auth",
      "supabase auth api",
      "supabase social login"
    ]
  },
  {
    "id": "suprsend",
    "displayName": "SuprSend",
    "category": "email_and_messaging",
    "website": "https://suprsend.com",
    "pricing": "Free $0/mo | Essentials $110/mo | Business $275/mo | Enterprise Custom | Annual billing discounts available",
    "pricingUrl": "https://www.suprsend.com/pricing",
    "capabilities": [
      "api-framework",
      "workflow-builder",
      "transactional-email",
      "sms-messaging",
      "voice-calling",
      "ui-components"
    ],
    "aliases": [
      "suprsend",
      "suprsend.com",
      "supr send",
      "suprsend api",
      "suprsend sdk",
      "suprsend notifications",
      "suprsend cli",
      "suprsend mcp",
      "suprsend agent",
      "notification infrastructure",
      "notification api",
      "suprsend login",
      "suprsend documentation"
    ]
  },
  {
    "id": "surge",
    "displayName": "Surge",
    "category": "frontend_and_hosting",
    "website": "https://surge.sh",
    "pricing": "Free $0/mo | Pro $30/mo",
    "pricingUrl": "https://surge.sh/pricing",
    "capabilities": [
      "static-hosting",
      "serverless-hosting"
    ],
    "aliases": [
      "surge",
      "surge.sh",
      "surge cli",
      "surge sh",
      "surge hosting",
      "surge deploy",
      "surge static",
      "surge cloud",
      "surge publishing",
      "surge cdn",
      "static hosting",
      "cli deployment",
      "surge tool",
      "surge.sh hosting",
      "surge plus"
    ]
  },
  {
    "id": "surrealdb",
    "displayName": "SurrealDB",
    "category": "database_and_backend",
    "website": "https://surrealdb.com/",
    "pricing": "Free $0/mo | Start $0.021/hr | Dedicated Custom | Self-hosted $0/mo (BSL License)",
    "pricingUrl": "https://surrealdb.com/pricing",
    "capabilities": [
      "nosql-db",
      "sql-db",
      "api-framework",
      "schema-custom"
    ],
    "aliases": [
      "surrealdb",
      "surreal db",
      "surreal",
      "surrealql",
      "surreal-db",
      "surreal.db",
      "surrealdb cloud",
      "surreal cloud",
      "surrealist",
      "surreal database",
      "surreal api",
      "surreal rust",
      "surrealdb rust",
      "surreal backend",
      "sdb"
    ]
  },
  {
    "id": "svelte",
    "displayName": "Svelte",
    "category": "frontend_and_hosting",
    "website": "https://svelte.dev",
    "pricing": "Free (open-source)",
    "pricingUrl": "https://svelte.dev",
    "capabilities": [
      "frontend-framework",
      "compiler-framework",
      "spa-framework"
    ],
    "aliases": [
      "svelte",
      "sveltejs",
      "svelte.js",
      "svelte framework",
      "svelte compiler",
      "svelte dev",
      "sveltekit",
      "svelte kit",
      "svelte js",
      "svelte frontend",
      "svelte reactive",
      "svelte.dev",
      "svelte components",
      "svelte spa",
      "svelte app"
    ]
  },
  {
    "id": "tamagui",
    "displayName": "Tamagui",
    "category": "ui_dev_tools",
    "website": "https://tamagui.dev/",
    "pricing": "Free and Open Source $0/mo | Pro Licenses start at ~$199 (One-time) | Optional updates $100/yr",
    "pricingUrl": "https://tamagui.dev/takeout",
    "capabilities": [
      "ui-components",
      "frontend-framework"
    ],
    "aliases": [
      "tamagui-ui",
      "tamagui-core",
      "tamagui-static",
      "@tamagui/core",
      "@tamagui/static",
      "tamagui compiler",
      "react native web alternative",
      "cross platform ui",
      "universal react",
      "react native styling",
      "rn styling",
      "react styling library",
      "styled components alternative",
      "css in js react native",
      "universal components"
    ]
  },
  {
    "id": "tanstack-query",
    "displayName": "TanStack Query",
    "category": "ui_dev_tools",
    "website": "https://tanstack.com/",
    "pricing": "Free and Open Source $0/mo",
    "pricingUrl": "https://tanstack.com/",
    "capabilities": [
      "frontend-framework",
      "api-framework"
    ],
    "aliases": [
      "react-query",
      "react query",
      "tanstack query",
      "tanstack react query",
      "reactquery",
      "tanstack-query",
      "tanstackquery",
      "query-tanstack",
      "@tanstack/react-query",
      "react state management",
      "server state react",
      "data fetching react",
      "tanstack query hooks",
      "react-query-devtools"
    ]
  },
  {
    "id": "tembo",
    "displayName": "Tembo",
    "category": "database_and_backend",
    "website": "https://tembo.io",
    "pricing": "Free $0/mo | Pro $60/mo | Max $200/mo",
    "pricingUrl": "https://tembo.io/pricing",
    "capabilities": [
      "sql-db",
      "workflow-builder",
      "schema-sql"
    ],
    "aliases": [
      "tembo",
      "tembo.io",
      "tembo data",
      "tembo db",
      "tembo postgres",
      "tembo cloud",
      "tembo platform",
      "tembo database",
      "tembo managed postgres",
      "tembo stack",
      "tembo dev",
      "tembo app",
      "tembo instance"
    ]
  },
  {
    "id": "temporal",
    "displayName": "Temporal",
    "category": "database_and_backend",
    "website": "https://temporal.io/",
    "pricing": "Self-hosted $0/mo | Essentials starts at $100/mo | Business starts at $500/mo | Enterprise Custom",
    "pricingUrl": "https://temporal.io/pricing",
    "capabilities": [
      "workflow-builder",
      "serverless-compute"
    ],
    "aliases": [
      "temporal.io",
      "temporalio",
      "temporal workflow",
      "temporal cloud",
      "temporal sdk",
      "durable execution",
      "workflow engine",
      "temporal server",
      "temporal service",
      "cadence fork",
      "temporal orchestration",
      "temporal workflows",
      "temporal platform"
    ]
  },
  {
    "id": "terraform",
    "displayName": "Terraform",
    "category": "devops_and_infrastructure",
    "website": "https://www.hashicorp.com/en/products/terraform",
    "pricing": "Free $0 (up to 500 resources) | Essentials $0.10/resource/mo | Standard $0.47/resource/mo | Premium $0.99/resource/mo | Enterprise Custom",
    "pricingUrl": "https://www.hashicorp.com/products/terraform/pricing",
    "capabilities": [
      "serverless-hosting",
      "container-hosting"
    ],
    "aliases": [
      "terraform",
      "tf",
      "hcl",
      "hashicorp terraform",
      "terraform cli",
      "tfe",
      "hcp terraform",
      "terraform cloud",
      "tf plan",
      "tf apply",
      "tf init",
      "terraform iac",
      "hashicorp tf",
      "terraform-cli",
      "terrform"
    ]
  },
  {
    "id": "tinacms",
    "displayName": "TinaCMS",
    "category": "cms_and_content",
    "website": "https://tina.io",
    "pricing": "Free $0/mo | Self-hosted $0/mo | Team $29/mo | Team Plus $49/mo | Business $299/mo | Enterprise Custom",
    "pricingUrl": "https://tina.io/pricing",
    "capabilities": [
      "api-framework",
      "visual-site-builder",
      "workflow-builder",
      "ui-components"
    ],
    "aliases": [
      "tinacms",
      "tina.io",
      "tina cms",
      "tina cloud",
      "tinacms-cli",
      "tina headless cms",
      "tina git cms",
      "tina-cms",
      "tina cms git",
      "tina cloud cms",
      "tina editor",
      "tina dashboard"
    ]
  },
  {
    "id": "tinybird",
    "displayName": "Tinybird",
    "category": "database_and_backend",
    "website": "https://www.tinybird.co/",
    "pricing": "Free $0/mo | Developer starts at $25/mo | Enterprise Custom | Self-managed $0/mo",
    "pricingUrl": "https://www.tinybird.co/pricing",
    "capabilities": [
      "sql-db",
      "serverless-compute",
      "api-framework",
      "schema-sql"
    ],
    "aliases": [
      "tinybird",
      "tinybird.co",
      "tinybird cloud",
      "managed clickhouse",
      "clickhouse api",
      "clickhouse saas",
      "real-time api",
      "streaming analytics",
      "clickhouse platform",
      "tinybird cli",
      "tb cli",
      "tinybird sdk",
      "clickhouse managed",
      "analytics api",
      "event api"
    ]
  },
  {
    "id": "together-ai",
    "displayName": "Together AI",
    "category": "ai_and_llms",
    "website": "https://together.ai",
    "pricing": "Pay-as-you-go",
    "pricingUrl": "https://www.together.ai/pricing",
    "capabilities": [
      "model-hosting",
      "text-generation"
    ],
    "aliases": [
      "together ai",
      "together",
      "together.ai",
      "togetherai",
      "together ai api",
      "together inference",
      "together gpu",
      "together cloud",
      "together llm",
      "together fine-tuning",
      "together serverless",
      "together compute",
      "together endpoints"
    ]
  },
  {
    "id": "trigger-dev",
    "displayName": "Trigger.dev",
    "category": "workflow_automation",
    "website": "https://trigger.dev",
    "pricing": "Free $0/mo | Hobby $10/mo | Pro $50/mo",
    "pricingUrl": "https://trigger.dev/pricing",
    "capabilities": [
      "code-first-automation",
      "background-jobs"
    ],
    "aliases": [
      "trigger.dev",
      "trigger dev",
      "trigger-dev",
      "triggerdev",
      "trigger background jobs",
      "trigger jobs",
      "trigger typescript",
      "trigger.dev sdk",
      "trigger.dev automation",
      "trigger.dev cloud",
      "trigger.dev self hosted",
      "trigger.dev open source",
      "trigger-dev api",
      "trigger-dev workflows"
    ]
  },
  {
    "id": "trpc",
    "displayName": "tRPC",
    "category": "database_and_backend",
    "website": "https://trpc.io",
    "pricing": "Free (open-source)",
    "pricingUrl": "https://trpc.io",
    "capabilities": [
      "api-framework"
    ],
    "aliases": [
      "trpc",
      "trpc.io",
      "trpc api",
      "trpc framework",
      "typescript rpc",
      "ts rpc",
      "trpc backend",
      "trpc client",
      "trpc nextjs",
      "trpc react",
      "trpc typesafe",
      "trpc mono repo",
      "trpc rpc",
      "trpc developer experience"
    ]
  },
  {
    "id": "turborepo",
    "displayName": "TurboRepo",
    "category": "core_dev_tools",
    "website": "https://turbo.build",
    "pricing": "Free and Open Source $0/mo",
    "pricingUrl": "https://turbo.build",
    "capabilities": [
      "workflow-builder",
      "serverless-compute"
    ],
    "aliases": [
      "turborepo",
      "turbo",
      "turbo build",
      "turbo repo",
      "turborepo monorepo",
      "vercel turborepo",
      "turbo.build",
      "monorepo tool",
      "turbo cli",
      "turbo pipeline",
      "turbo cache",
      "build system",
      "javascript monorepo",
      "typescript monorepo"
    ]
  },
  {
    "id": "turso",
    "displayName": "Turso",
    "category": "database_and_backend",
    "website": "https://turso.tech",
    "pricing": "Free $0/mo | Developer $5/mo | Scaler $25/mo",
    "pricingUrl": "https://turso.tech/pricing",
    "capabilities": [
      "sql-db",
      "schema-sql"
    ],
    "aliases": [
      "turso",
      "turso.tech",
      "turso database",
      "turso sql",
      "turso sqlite",
      "libsql",
      "libsql database",
      "libsql client",
      "turso edge",
      "turso cloud",
      "turso db",
      "edge sqlite",
      "distributed sqlite",
      "serverless sqlite"
    ]
  },
  {
    "id": "twilio",
    "displayName": "Twilio",
    "category": "email_and_messaging",
    "website": "https://twilio.com",
    "pricing": "Pay-as-you-go",
    "pricingUrl": "https://www.twilio.com/en-us/pricing",
    "capabilities": [
      "sms-messaging",
      "voice-calling"
    ],
    "aliases": [
      "twilio",
      "twilio.com",
      "twilio api",
      "twilio sms",
      "twilio voice",
      "twilio whatsapp",
      "twilio messaging",
      "twilio sdk",
      "twilio cloud",
      "twilio dev",
      "twilio telephony",
      "sendgrid parent"
    ]
  },
  {
    "id": "umami",
    "displayName": "Umami",
    "category": "analytics_and_monitoring",
    "website": "https://umami.is",
    "pricing": "Self-hosted $0/mo | Cloud Pro $20/mo | Cloud Business $200/mo",
    "pricingUrl": "https://umami.is/pricing",
    "capabilities": [
      "web-analytics"
    ],
    "aliases": [
      "umami",
      "umami.is",
      "umami analytics",
      "umami web analytics",
      "umami stats",
      "umami open source",
      "google analytics alternative",
      "self-hosted analytics",
      "privacy analytics",
      "privacy-focused analytics",
      "gdpr analytics",
      "cookie-free analytics",
      "ga alternative",
      "open source analytics"
    ]
  },
  {
    "id": "uploadthing",
    "displayName": "Uploadthing",
    "category": "database_and_backend",
    "website": "https://uploadthing.com",
    "pricing": "2GB App $0/mo | 100 GB App $10/mo | Usage Based starts at $25/mo",
    "pricingUrl": "https://uploadthing.com/pricing",
    "capabilities": [
      "object-storage"
    ],
    "aliases": [
      "uploadthing",
      "uploadthing.com",
      "upload thing",
      "upload-thing",
      "uploadthing nextjs",
      "uploadthing react",
      "uploadthing api",
      "uploadthing sdk",
      "uploadthing storage",
      "uploadthing s3",
      "ut",
      "uploadthing dev",
      "uploadthing-nextjs",
      "uploadthing-react",
      "uploadthing file upload"
    ]
  },
  {
    "id": "upstash",
    "displayName": "Upstash",
    "category": "database_and_backend",
    "website": "https://upstash.com",
    "pricing": "Free $0/mo | Pay-as-you-go",
    "pricingUrl": "https://upstash.com/pricing/redis",
    "capabilities": [
      "cache-db"
    ],
    "aliases": [
      "upstash",
      "upstash.com",
      "upstash redis",
      "upstash kafka",
      "upstash qstash",
      "serverless redis",
      "serverless kafka",
      "edge redis",
      "upstash db",
      "up stash",
      "up-stash",
      "redis serverless",
      "upstash vector"
    ]
  },
  {
    "id": "upstash-qstash",
    "displayName": "Upstash - Qstash",
    "category": "workflow_automation",
    "website": "https://upstash.com/",
    "pricing": "Free $0/mo | Pay-as-you-go ($1 per 100K messages) | Fixed 1M $180/mo",
    "pricingUrl": "https://upstash.com/pricing/qstash",
    "capabilities": [
      "workflow-builder",
      "api-framework"
    ],
    "aliases": [
      "qstash",
      "upstash qstash",
      "upstash",
      "upstash messaging",
      "upstash cron",
      "qstash sdk",
      "qstash api",
      "upstash queue",
      "qstash serverless",
      "upstash scheduler",
      "qstash webhooks",
      "upstash-qstash",
      "qstash-server",
      "upstash tasks"
    ]
  },
  {
    "id": "upsun",
    "displayName": "Upsun",
    "category": "frontend_and_hosting",
    "website": "https://upsun.com/",
    "pricing": "Project fee $9/mo | User licenses $10/mo | Usage-based resources (CPU, RAM, Storage) | Starts at ~$35/mo minimum",
    "pricingUrl": "https://upsun.com/pricing/",
    "capabilities": [
      "container-hosting",
      "serverless-hosting",
      "sql-db",
      "nosql-db",
      "cache-db",
      "serverless-compute"
    ],
    "aliases": [
      "upsun",
      "upsun.com",
      "upsun paas",
      "upsun cloud",
      "upsun hosting",
      "upsun platform",
      "upsun deploy",
      "platform.sh upsun",
      "upsun cli",
      "upsun app",
      "upsun alternative",
      "upsun serverless",
      "upsun devops"
    ]
  },
  {
    "id": "v0",
    "displayName": "v0",
    "category": "ui_dev_tools",
    "website": "https://v0.dev",
    "pricing": "Free $0/mo | Team $30/mo | Business $100/mo",
    "pricingUrl": "https://v0.dev/pricing",
    "capabilities": [
      "ai-ui-generation",
      "ui-components",
      "visual-site-builder"
    ],
    "aliases": [
      "v0",
      "v0.dev",
      "v0 dev",
      "vercel v0",
      "v0 ai",
      "v0 vercel",
      "v0 component generator",
      "v0 react",
      "v0 tailwind",
      "v0 shadcn",
      "ai ui generator",
      "shadcn ai",
      "tailwind ai generator"
    ]
  },
  {
    "id": "vercel",
    "displayName": "Vercel",
    "category": "frontend_and_hosting",
    "website": "https://vercel.com",
    "pricing": "Hobby $0/mo | Pro $20/mo",
    "pricingUrl": "https://vercel.com/pricing",
    "capabilities": [
      "serverless-hosting",
      "static-hosting",
      "edge-hosting",
      "ci-cd"
    ],
    "aliases": [
      "vercel",
      "vercel.com",
      "zeit",
      "zeit.co",
      "vercel hosting",
      "vercel cloud",
      "vercel deploy",
      "vercel deployment",
      "vercel app",
      "vercel nextjs",
      "vercel serverless",
      "vercel edge",
      "vercel platform",
      "vercel cli",
      "nextjs hosting"
    ]
  },
  {
    "id": "vite",
    "displayName": "Vite",
    "category": "frontend_and_hosting",
    "website": "https://vitejs.dev",
    "pricing": "Free (open-source)",
    "pricingUrl": "https://vitejs.dev",
    "capabilities": [
      "build-tool",
      "dev-server"
    ],
    "aliases": [
      "vite",
      "vitejs",
      "vite.js",
      "vite js",
      "vite build",
      "vite dev server",
      "vite bundler",
      "vite frontend",
      "vite framework",
      "vite react",
      "vite vue",
      "vite tools"
    ]
  },
  {
    "id": "vitest",
    "displayName": "Vitest",
    "category": "core_dev_tools",
    "website": "https://vitest.dev",
    "pricing": "Free and Open Source $0/mo",
    "pricingUrl": "https://vitest.dev",
    "capabilities": [
      "api-framework",
      "workflow-builder"
    ],
    "aliases": [
      "vitest",
      "vitest.dev",
      "vite test",
      "vtest",
      "vi test",
      "vitest js",
      "vitest runner",
      "vite-native testing",
      "vitest testing framework",
      "jest alternative",
      "vitest cli",
      "vitest unit test",
      "vitest lib"
    ]
  },
  {
    "id": "vue",
    "displayName": "Vue",
    "category": "frontend_and_hosting",
    "website": "https://vuejs.org",
    "pricing": "Free (open-source)",
    "pricingUrl": "https://vuejs.org",
    "capabilities": [
      "frontend-framework",
      "spa-framework"
    ],
    "aliases": [
      "vue",
      "vuejs",
      "vue.js",
      "vue js",
      "vue-js",
      "vue framework",
      "vuejs framework",
      "vue.js framework",
      "vue 3",
      "vue 2",
      "vuejs 3",
      "vuejs 2",
      "vue cli",
      "vue-cli",
      "vue devtools"
    ]
  },
  {
    "id": "weaviate",
    "displayName": "Weaviate",
    "category": "database_and_backend",
    "website": "https://weaviate.io",
    "pricing": "Free Trial | Flex starts at $45/mo | Premium starts at $400/mo",
    "pricingUrl": "https://weaviate.io/pricing",
    "capabilities": [
      "vector-db"
    ],
    "aliases": [
      "weaviate",
      "weaviate.io",
      "weaviate db",
      "weaviate database",
      "weaviate cloud",
      "wcd",
      "we-vee-eight",
      "weaviate vector db",
      "weaviate io",
      "weaviate vector database",
      "weviate",
      "waviate",
      "weavaite",
      "weaviate-db",
      "weaviate ai"
    ]
  },
  {
    "id": "webflow",
    "displayName": "Webflow",
    "category": "ui_dev_tools",
    "website": "https://webflow.com",
    "pricing": "Starter $0/mo | Basic $18/mo | CMS $29/mo",
    "pricingUrl": "https://webflow.com/pricing",
    "capabilities": [
      "visual-site-builder",
      "cms"
    ],
    "aliases": [
      "webflow",
      "webflow.com",
      "web flow",
      "wf",
      "webflow cms",
      "webflow designer",
      "webflow builder",
      "webflow hosting",
      "webflow dev",
      "webflow editor",
      "wf cms",
      "wf designer",
      "webflow nocode",
      "webflow university",
      "webflow site builder"
    ]
  },
  {
    "id": "windmill",
    "displayName": "Windmill",
    "category": "workflow_automation",
    "website": "https://windmill.dev",
    "pricing": "Free (Self-hosted) | Cloud Team $10/mo",
    "pricingUrl": "https://windmill.dev/pricing",
    "capabilities": [
      "code-first-automation",
      "background-jobs"
    ],
    "aliases": [
      "windmill",
      "windmill.dev",
      "windmill dev",
      "windmill app",
      "windmill automation",
      "windmill workflow",
      "windmill scripts",
      "windmill ui",
      "windmill open source",
      "windmill self hosted",
      "windmill python",
      "windmill typescript",
      "windmill go",
      "windmill engine",
      "windmill-dev"
    ]
  },
  {
    "id": "wundergraph",
    "displayName": "WunderGraph",
    "category": "database_and_backend",
    "website": "https://wundergraph.com/",
    "pricing": "Open Source $0/mo | Launch $499/mo | Scale $3499/mo | Enterprise Custom",
    "pricingUrl": "https://wundergraph.com/pricing",
    "capabilities": [
      "api-framework",
      "backend-framework"
    ],
    "aliases": [
      "cosmo",
      "wundergraph cosmo",
      "cosmo router",
      "cosmo federation",
      "wg cosmo",
      "cosmo graphql",
      "cosmo gateway",
      "cosmo api gateway",
      "wundergraph federation",
      "cosmo platform",
      "cosmo studio",
      "wgc",
      "cosmo connect",
      "cosmo streams",
      "edfs"
    ]
  },
  {
    "id": "xata",
    "displayName": "Xata",
    "category": "database_and_backend",
    "website": "https://xata.io",
    "pricing": "Free $0/| Starter $0.012/hour + storage",
    "pricingUrl": "https://xata.io/pricing",
    "capabilities": [
      "sql-db",
      "schema-sql"
    ],
    "aliases": [
      "xata",
      "xata.io",
      "xata db",
      "xata database",
      "xata postgres",
      "xata serverless",
      "xata cloud",
      "xata-io",
      "xata search",
      "xata analytics",
      "xata api",
      "xata sdk",
      "xata dev",
      "xata platform"
    ]
  },
  {
    "id": "yaak",
    "displayName": "Yaak",
    "category": "core_dev_tools",
    "website": "https://yaak.app",
    "pricing": "Free for personal use $0/mo | Commercial Individual $79/yr | Commercial Business $149/yr",
    "pricingUrl": "https://yaak.app/pricing",
    "capabilities": [
      "api-framework",
      "ui-components"
    ],
    "aliases": [
      "yaak-app",
      "yaak-client",
      "yaak-api",
      "rest-client-yaak",
      "insomnia-alternative-yaak",
      "local-first-api-client",
      "tauri-api-client"
    ]
  },
  {
    "id": "zag-js",
    "displayName": "Zag.js",
    "category": "ui_dev_tools",
    "website": "https://zagjs.com",
    "pricing": "Free and Open Source $0/mo",
    "pricingUrl": "https://zagjs.com",
    "capabilities": [
      "ui-components",
      "api-framework"
    ],
    "aliases": [
      "zag",
      "zagjs",
      "zag-js",
      "zag-logic",
      "zag-state-machines",
      "zag-ui",
      "zag-components",
      "zagjs-lib",
      "zag-framework-agnostic",
      "zag-headless",
      "zag-js-ui",
      "zag-js-logic",
      "zag-js-patterns",
      "zag-patterns",
      "zag-machine"
    ]
  },
  {
    "id": "zapier",
    "displayName": "Zapier",
    "category": "workflow_automation",
    "website": "https://zapier.com",
    "pricing": "Free $0/mo | Professional $29.99/mo | Team $103.50/mo",
    "pricingUrl": "https://zapier.com/pricing",
    "capabilities": [
      "workflow-builder"
    ],
    "aliases": [
      "zapier",
      "zapier.com",
      "zapier app",
      "zapier automation",
      "zapier workflows",
      "zapier integrations",
      "zapier api",
      "zapier platform",
      "zapier no-code",
      "zapier tool",
      "zapier.io",
      "zapier dev",
      "zapier software",
      "zapier login",
      "zaps"
    ]
  },
  {
    "id": "zeabur",
    "displayName": "Zeabur",
    "category": "frontend_and_hosting",
    "website": "https://zeabur.com/",
    "pricing": "Free $0/mo | Dev $5/mo | Pro $19/mo | Team $79/mo | Serverless and Pay-as-you-go options available",
    "pricingUrl": "https://zeabur.com/pricing",
    "capabilities": [
      "serverless-hosting",
      "static-hosting",
      "container-hosting",
      "sql-db"
    ],
    "aliases": [
      "zeabur",
      "zeabur.com",
      "zeabur paas",
      "zeabur hosting",
      "zeabur cloud",
      "zeabur deploy",
      "zeabur platform",
      "zeabur app",
      "zeabur serverless",
      "zeabur frontend"
    ]
  },
  {
    "id": "zitadel",
    "displayName": "Zitadel",
    "category": "authentication",
    "website": "https://zitadel.com",
    "pricing": "Free $0/mo | Pro $100/mo | Enterprise Custom | Self-hosted Free (AGPL)",
    "pricingUrl": "https://zitadel.com/pricing",
    "capabilities": [
      "auth-managed",
      "auth-self-hosted",
      "api-framework",
      "ui-components",
      "workflow-builder"
    ],
    "aliases": [
      "zitadel",
      "zitadel.com",
      "zitadel auth",
      "zitadel identity",
      "zitadel iam",
      "zitadel oidc",
      "zitadel sso",
      "zitadel cloud",
      "zitadel login",
      "zitadel api",
      "zitadel open source",
      "zitadel auth framework",
      "zitadel self hosted"
    ]
  },
  {
    "id": "zustand",
    "displayName": "Zustand",
    "category": "ui_dev_tools",
    "website": "https://zustand-demo.pmnd.rs/",
    "pricing": "Free and Open Source $0/mo",
    "pricingUrl": "https://zustand-demo.pmnd.rs/",
    "capabilities": [
      "frontend-framework",
      "ui-components"
    ],
    "aliases": [
      "zustand",
      "zustand js",
      "zustand react",
      "zustand state management",
      "zustand hooks",
      "react zustand",
      "zustand store",
      "zustand library",
      "zustand npm",
      "zustand ts",
      "zustand typescript",
      "zustand core"
    ]
  }
];
