import { API_BASE } from "@/lib/apiBase";

// The public /v1 API. docs/openapi.yaml in the repository describes every field.

export type Operation = {
  method: "GET" | "POST" | "PATCH" | "DELETE";
  path: string;
  summary: string;
  fields?: Array<{ name: string; description: string; required?: boolean }>;
  example?: string;
  response?: string;
  notes?: string[];
};

const PAGING = [
  { name: "limit", description: "1 to 100. The default is 50." },
  { name: "cursor", description: "nextCursor from the previous page." },
];

const ENDPOINT_FIELDS = [
  { name: "url", description: "An https:// address on a public server." },
  {
    name: "subscriptions",
    description: "The exact event types to receive, such as [\"order.created\"]. At least one. Wildcards are not supported.",
  },
  {
    name: "customerId",
    description: "If set, the endpoint only receives events sent with the same customerId.",
  },
];

const post = (path: string, body: string, extra = "") => `curl -X POST ${API_BASE}${path} \\
  -H "Authorization: Bearer $HOOKRELAY_API_KEY" \\
  -H "Content-Type: application/json" \\${extra}
  -d '${body}'`;

export const SECTIONS: Array<{ id: string; title: string; operations: Operation[] }> = [
  {
    id: "events",
    title: "Events",
    operations: [
      {
        method: "POST",
        path: "/v1/events",
        summary: "Send an event",
        fields: [
          { name: "type", required: true, description: "The event type, such as order.created." },
          { name: "payload", required: true, description: "Your data as a JSON object or list, up to 256 KB. Receivers get it unchanged." },
          { name: "customerId", description: "Deliver only to this customer's endpoints. Up to 255 characters." },
          { name: "Idempotency-Key (header)", description: "Sending the same key again returns the first event instead of a duplicate." },
        ],
        example: post(
          "/v1/events",
          '{"type":"order.created","payload":{"orderId":"3001"}}',
          '\n  -H "Idempotency-Key: order-3001-created" \\',
        ),
        response: `202 Accepted
{ "eventId": "evt_...", "deliveriesCreated": 1 }`,
        notes: [
          "deliveriesCreated is 0 if no endpoint is subscribed. Nothing is sent then, also not later.",
          "Deliveries to a disabled endpoint are held until you enable it.",
        ],
      },
      {
        method: "GET",
        path: "/v1/events",
        summary: "List events, newest first",
        fields: [
          { name: "type, customerId", description: "Only events that match exactly." },
          { name: "status", description: "pending, processing, retrying, succeeded, paused, dead, canceled or no_subscribers." },
          { name: "range", description: "24h, 7d, 30d or all." },
          { name: "q", description: "Part of an event ID or type." },
          ...PAGING,
        ],
      },
      {
        method: "GET",
        path: "/v1/events/:id",
        summary: "Get an event with its deliveries and every attempt",
        notes: ["payload_text holds the payload exactly as received, for numbers too large for your JSON parser."],
      },
    ],
  },
  {
    id: "endpoints",
    title: "Endpoints",
    operations: [
      {
        method: "POST",
        path: "/v1/endpoints",
        summary: "Create an endpoint",
        fields: ENDPOINT_FIELDS.map((field, index) => ({ ...field, required: index < 2 })),
        example: post(
          "/v1/endpoints",
          '{"url":"https://your-app.com/webhooks","subscriptions":["order.created"]}',
        ),
        response: `201 Created
{ "endpoint": { "id": "ep_...", ... }, "signingSecret": "whsec_..." }`,
        notes: ["signingSecret is only shown here. Save it to verify webhooks."],
      },
      {
        method: "GET",
        path: "/v1/endpoints",
        summary: "List endpoints, newest first",
        fields: [{ name: "customerId", description: "Only this customer's endpoints." }, ...PAGING],
      },
      { method: "GET", path: "/v1/endpoints/:id", summary: "Get one endpoint" },
      {
        method: "PATCH",
        path: "/v1/endpoints/:id",
        summary: "Change an endpoint",
        fields: [...ENDPOINT_FIELDS, { name: "status", description: "active or disabled." }],
        notes: ["Fields you leave out stay as they are.", "Setting status to active sends the held deliveries."],
      },
      {
        method: "DELETE",
        path: "/v1/endpoints/:id",
        summary: "Delete an endpoint",
        notes: ["Waiting deliveries are canceled. Past events keep their history."],
      },
      {
        method: "POST",
        path: "/v1/endpoints/:id/rotate-secret",
        summary: "Create a new signing secret",
        fields: [{ name: "replacePrevious", description: "true rotates even if the previous secret still works. It then stops working at once." }],
        response: `200 OK
{ "message": "Signing secret rotated", "signingSecret": "whsec_..." }`,
        notes: ["Webhooks are signed with both secrets for 24 hours. Rotating again in that time returns 409 rotation_in_progress."],
      },
      {
        method: "POST",
        path: "/v1/endpoints/:id/replay",
        summary: "Send every failed delivery from a period again",
        fields: [
          { name: "since", required: true, description: "ISO 8601 time, such as 2026-01-31T09:00:00Z." },
          { name: "until", description: "The end of the period. The default is now." },
        ],
        example: post("/v1/endpoints/ep_.../replay", '{"since":"2026-01-31T09:00:00Z"}'),
        response: `200 OK
{ "replayed": 12 }`,
        notes: ["This includes deliveries that are still waiting for their next retry."],
      },
    ],
  },
  {
    id: "deliveries",
    title: "Deliveries",
    operations: [
      {
        method: "GET",
        path: "/v1/deliveries?status=dead",
        summary: "List deliveries that ran out of retries",
        fields: [{ name: "endpointId", description: "Only this endpoint's deliveries." }, ...PAGING],
      },
      { method: "POST", path: "/v1/deliveries/:id/replay", summary: "Send one delivery again" },
    ],
  },
];

export const ERRORS: Array<[status: string, code: string, meaning: string]> = [
  ["400", "invalid_request", "A field is missing, wrong or misspelled. \"field\" names it."],
  ["400", "invalid_json", "The body is not valid JSON."],
  ["401", "unauthorized", "The API key is missing, wrong or revoked."],
  ["403", "account_suspended", "An admin suspended this account."],
  ["404", "not_found", "It doesn't exist in this workspace."],
  ["409", "idempotency_conflict", "The idempotency key was used for a different event."],
  ["409", "endpoint_disabled", "Enable the endpoint, then try again."],
  ["409", "endpoint_deleted", "The delivery's endpoint no longer exists."],
  ["409", "rotation_in_progress", "The previous signing secret still works."],
  ["413", "payload_too_large", "The payload is larger than 256 KB."],
  ["429", "rate_limited", "Wait for the seconds in the Retry-After header."],
  ["500", "internal_error", "Our fault. Try again, and use the same idempotency key."],
];

export const STATUSES: Array<[status: string, meaning: string]> = [
  ["pending", "Waiting for the first attempt."],
  ["retrying", "The last attempt failed. Another one follows automatically."],
  ["processing", "Being sent right now."],
  ["succeeded", "The receiver answered with a 2xx status."],
  ["paused", "Held because the endpoint is disabled."],
  ["dead", "Out of retries. It waits in the Dead Letter Queue for a replay."],
  ["canceled", "The endpoint was deleted before this was sent."],
  ["no_subscribers", "For events only: no endpoint was subscribed."],
];
