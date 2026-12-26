import { Code } from "@/components/docs/Code";
import DocLink from "@/components/docs/DocLink";
import DocPage, { docMetadata } from "@/components/docs/DocPage";
import { Callout, DataTable } from "@/components/docs/elements";
import { CUSTOMER_ENDPOINT, CUSTOMER_EVENT, CUSTOMER_LIST } from "@/components/docs/samples";

export const metadata = docMetadata("customers");

export default function CustomersPage() {
  return (
    <DocPage
      slug="customers"
      body={{
        match: (
          <>
            <p>
              Say ShopFlow hosts many shops, and each shop wants webhooks about its own orders. All their
              endpoints are in one workspace, and a <strong>customer ID</strong> keeps them apart.
            </p>
            <p>
              Put the same <code>customerId</code> on the endpoint and on the event. HookRelay delivers
              only where the two are exactly the same:
            </p>
            <DataTable
              head={["Event sent with", "Endpoint of shop_a", "Endpoint of shop_b", "Endpoint without a customer"]}
              rows={[
                [<code key="a">customerId: shop_a</code>, "Receives it", "—", "—"],
                [<code key="b">customerId: shop_b</code>, "—", "Receives it", "—"],
                ["No customer ID", "—", "—", "Receives it"],
              ]}
            />
            <p>
              Use an ID from your own database that never changes, up to 255 characters. You don’t have to
              create customers in HookRelay first.
            </p>
          </>
        ),
        register: (
          <>
            <p>When a customer enters a webhook URL in your app, your server creates the endpoint:</p>
            <Code title="Terminal" code={CUSTOMER_ENDPOINT} />
            <p>
              Show the <code>signingSecret</code> to this customer once. They need it to verify your
              webhooks, and each customer has their own.
            </p>
          </>
        ),
        send: (
          <>
            <Code title="Terminal" code={CUSTOMER_EVENT} />
            <p>
              If a customer has no endpoint for this type, you still get <code>202</code>, with{" "}
              <code>{`"deliveriesCreated": 0`}</code>. So you can send events for all customers, without
              checking who uses webhooks.
            </p>
            <p>
              Do you need the same event yourself? Send it a second time without a customer ID, and with
              a different idempotency key.
            </p>
          </>
        ),
        settings: (
          <>
            <p>
              Your customers have no access to HookRelay. You build the page in your own app, and your
              server calls the API:
            </p>
            <DataTable
              head={["On the page", "Request from your server"]}
              rows={[
                ["List their endpoints", <code key="a">GET /v1/endpoints?customerId=shop_a</code>],
                ["Add an endpoint", <code key="b">POST /v1/endpoints</code>],
                ["Change the URL or types, or pause", <code key="c">PATCH /v1/endpoints/:id</code>],
                ["Show recent events", <code key="d">GET /v1/events?customerId=shop_a</code>],
                ["Show each attempt", <code key="e">GET /v1/events/:id</code>],
                ["Send failed webhooks again", <code key="f">POST /v1/endpoints/:id/replay</code>],
                ["Create a new secret", <code key="g">POST /v1/endpoints/:id/rotate-secret</code>],
              ]}
            />
            <Code title="Terminal" code={CUSTOMER_LIST} />
            <Callout tone="warning" title="Check who owns the endpoint">
              <p>
                Your API key can change every endpoint in the workspace. Before your server changes one,
                get it with <code>GET /v1/endpoints/:id</code> and compare its <code>customer_id</code>{" "}
                with the signed-in customer. Otherwise one customer could change another’s endpoint.
              </p>
            </Callout>
          </>
        ),
        mistakes: (
          <ul>
            <li>
              <strong>Forgetting the ID on the event.</strong> No customer receives it. It goes to
              endpoints without a customer instead.
            </li>
            <li>
              <strong>One workspace for each customer.</strong> You would need a separate API key for each
              one. Use customer IDs.
            </li>
            <li>
              <strong>Sending the key to the browser.</strong> Always call HookRelay from your server. See{" "}
              <DocLink to="security">Security</DocLink>.
            </li>
          </ul>
        ),
      }}
    />
  );
}
