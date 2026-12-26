// The one list of guide pages. The sidebar, search, page titles, "On this page" lists and
// previous/next links all come from here. "keywords" are other words people search for.

export const DOC_PAGES = {
  "": {
    group: "Start here",
    title: "Introduction",
    description: "What webhooks are, what HookRelay does for you, and how to use this guide.",
    keywords: "overview beginner start",
    sections: {
      webhooks: "What is a webhook?",
      problem: "Why sending them yourself is hard",
      hookrelay: "What HookRelay does",
      fit: "When to use it",
      path: "Your path through this guide",
    },
  },
  concepts: {
    group: "Start here",
    title: "Core concepts",
    description: "The ten words you need, and what happens to an event from start to finish.",
    keywords: "glossary dictionary terms at-least-once",
    sections: {
      map: "How the parts fit together",
      words: "The words, one by one",
      journey: "The journey of one event",
      promise: "What HookRelay promises",
    },
  },
  quickstart: {
    group: "Start here",
    title: "Quickstart",
    description: "Send your first webhook and see it arrive, in about five minutes. You don’t need a server.",
    keywords: "tutorial hello world first",
    sections: {
      account: "1. Create an account and a workspace",
      key: "2. Save your API key",
      inbox: "3. Create a Test Inbox",
      send: "4. Send an event",
      look: "5. See what arrived",
      next: "What to do next",
    },
  },
  "sending-events": {
    group: "Build",
    title: "Send events",
    description: "Tell HookRelay when something happens in your app, without losing or repeating events.",
    keywords: "post publish outbox 429 409 python node curl payload 256 kb",
    sections: {
      request: "The request",
      response: "What the response means",
      design: "Choose good types and payloads",
      idempotency: "Send safely with idempotency keys",
      errors: "Handle errors and retry",
      transactions: "Never lose an event",
    },
  },
  "receiving-webhooks": {
    group: "Build",
    title: "Receive webhooks",
    description: "Build the server side: check the signature, save the event, and answer quickly.",
    keywords: "signature hmac whsec express next.js flask django fastapi raw body",
    sections: {
      request: "What arrives at your server",
      verify: "Verify the signature",
      "other-languages": "Verify in any language",
      respond: "Answer quickly",
      duplicates: "Handle duplicates",
      order: "Don’t rely on order",
    },
  },
  endpoints: {
    group: "Build",
    title: "Manage endpoints",
    description: "Add the addresses that receive webhooks, choose what they get, and change them safely.",
    keywords: "url subscription wildcard rotate disable",
    sections: {
      create: "Create an endpoint",
      rules: "Which URLs are allowed",
      subscriptions: "Event types",
      pause: "Pause and resume",
      rotate: "Change the signing secret",
      delete: "Delete an endpoint",
    },
  },
  customers: {
    group: "Build",
    title: "Webhooks for your customers",
    description: "Let each of your customers receive their own events at their own address.",
    keywords: "multi-tenant customerId tenant",
    sections: {
      match: "How customer IDs work",
      register: "Register a customer’s endpoint",
      send: "Send an event for one customer",
      settings: "Build a webhook settings page",
      mistakes: "Mistakes to avoid",
    },
  },
  testing: {
    group: "Build",
    title: "Test your integration",
    description: "Check your receiver on your own computer, then with real deliveries, then when things fail.",
    keywords: "localhost ngrok cloudflared tunnel test inbox",
    sections: {
      local: "Test your receiver locally",
      tunnel: "Get real deliveries on your computer",
      inbox: "Inspect your own events",
      failures: "Practise a failure",
      environments: "Keep testing and production apart",
    },
  },
  retries: {
    group: "Run in production",
    title: "Retries and replay",
    description: "What happens when a receiver is down, and how to recover afterwards.",
    keywords: "dlq dead letter queue backoff alert email 410",
    sections: {
      failure: "What counts as a failure",
      schedule: "The retry schedule",
      alerts: "Failure emails",
      dlq: "The Dead Letter Queue",
      replay: "Replay after an outage",
      gone: "Stop webhooks with 410",
    },
  },
  troubleshooting: {
    group: "Run in production",
    title: "Monitor and troubleshoot",
    description: "Find out what happened to an event, and fix the most common problems.",
    keywords: "debug error 401 404 500 timeout no subscribers",
    sections: {
      find: "Find out what happened",
      statuses: "What each status means",
      attempts: "Errors on a delivery attempt",
      signature: "The signature doesn’t match",
      missing: "The webhook never arrived",
      requests: "Errors from the API",
    },
  },
  security: {
    group: "Run in production",
    title: "Security",
    description: "How to protect your keys, your receiver and your customers’ data.",
    keywords: "api key leak revoke hr_live whsec",
    sections: {
      secrets: "Two secrets, two jobs",
      leaked: "If a secret leaks",
      receiver: "Protect your receiver",
      built_in: "What HookRelay does for you",
    },
  },
  "go-live": {
    group: "Run in production",
    title: "Go live",
    description: "A checklist to work through before real customers depend on your webhooks.",
    keywords: "production limits rate limit checklist",
    sections: {
      checklist: "Checklist",
      limits: "Limits to plan for",
      incident: "If something breaks",
    },
  },
  "self-hosting": {
    group: "Run in production",
    title: "Host HookRelay",
    description: "For the person who runs the HookRelay server: setup, settings, backups and updates.",
    keywords: "docker install settings environment variables backup admin smtp",
    sections: {
      parts: "The parts",
      start: "Start it",
      public: "Make it reachable",
      settings: "Settings",
      operate: "Backups, updates and scaling",
    },
  },
  api: {
    group: "Reference",
    title: "API reference",
    description: "Every /v1 request, field, status and error.",
    keywords: "rest openapi fields errors",
    sections: {
      basics: "Basics",
      events: "Events",
      endpoints: "Endpoints",
      deliveries: "Deliveries",
      webhooks: "What receivers get",
      statuses: "Statuses",
      errors: "Errors",
    },
  },
} as const;

export type DocSlug = keyof typeof DOC_PAGES;
export type SectionId<S extends DocSlug> = Extract<
  keyof (typeof DOC_PAGES)[S]["sections"],
  string
>;

export const DOC_SLUGS = Object.keys(DOC_PAGES) as DocSlug[];
export const docHref = (slug: DocSlug) => (slug ? `/docs/${slug}` : "/docs");
export const sectionsOf = (slug: DocSlug) =>
  Object.entries(DOC_PAGES[slug].sections) as Array<[id: string, title: string]>;
