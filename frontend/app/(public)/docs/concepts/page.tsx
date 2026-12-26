import DocLink from "@/components/docs/DocLink";
import DocPage, { docMetadata } from "@/components/docs/DocPage";
import { Callout, DataTable, Flow, Steps } from "@/components/docs/elements";

export const metadata = docMetadata("concepts");

export default function ConceptsPage() {
  return (
    <DocPage
      slug="concepts"
      body={{
        map: (
          <>
            <p>
              Your app sends an <strong>event</strong>. HookRelay looks for the{" "}
              <strong>endpoints</strong> that want this type of event, and makes one{" "}
              <strong>delivery</strong> for each. A delivery is tried until it works or runs out of{" "}
              <strong>attempts</strong>.
            </p>
            <Flow
              steps={[
                { title: "1 event", text: "order.created" },
                { title: "2 deliveries", text: "One for the warehouse, one for billing" },
                { title: "Attempts", text: "Warehouse: 1. Billing: 3, because it was down" },
              ]}
            />
          </>
        ),
        words: (
          <DataTable
            head={["Word", "Meaning", "At ShopFlow"]}
            rows={[
              ["Workspace", "A separate space for one app or environment, with its own keys, endpoints and events.", "“ShopFlow production” and “ShopFlow test”"],
              ["API key", "The password your app uses to talk to HookRelay. It belongs to one workspace.", <code key="k">hr_live_…</code>],
              ["Event", "Something that happened, saved with its data. It never changes.", "Order 1042 was placed"],
              ["Event type", "The name of what happened. You choose the names.", <code key="t">order.created</code>],
              ["Payload", "The data that belongs to the event, as JSON.", <code key="p">{`{"orderId":"1042"}`}</code>],
              ["Endpoint", "An address that receives webhooks, and the event types it wants.", "The warehouse’s URL"],
              ["Delivery", "The job of bringing one event to one endpoint.", "Order 1042 to the warehouse"],
              ["Attempt", "One try of a delivery, with the answer it got.", "HTTP 503 after 210 ms"],
              ["Signing secret", "A secret shared with one endpoint. It proves that a webhook is genuine.", <code key="s">whsec_…</code>],
              ["Customer ID", "Your own ID for a customer. It keeps customers’ events apart. Optional.", <code key="c">shop_a</code>],
            ]}
          />
        ),
        journey: (
          <Steps
            steps={[
              {
                title: "Your app sends the event",
                body: <p>It calls <code>POST /v1/events</code> with an API key, a type and a payload.</p>,
              },
              {
                title: "HookRelay saves it and answers",
                body: (
                  <p>
                    The event and its deliveries are saved together. Then you get{" "}
                    <code>202 Accepted</code>. That means “saved and on its way”, not “delivered”. Your
                    app never waits for a receiver.
                  </p>
                ),
              },
              {
                title: "HookRelay sends the webhooks",
                body: (
                  <p>
                    This usually starts within a second. Each endpoint gets a signed{" "}
                    <code>POST</code> request and has 15 seconds to answer.
                  </p>
                ),
              },
              {
                title: "The receiver answers",
                body: (
                  <p>
                    Any <code>2xx</code> status means success, and the delivery is done. Anything else
                    is a failure and is <DocLink to="retries">retried</DocLink>.
                  </p>
                ),
              },
              {
                title: "If every retry fails, it waits for you",
                body: (
                  <p>
                    After 7 attempts in about 31 hours, the delivery moves to the{" "}
                    <strong>Dead Letter Queue</strong>. Once the receiver works again, you can replay
                    it.
                  </p>
                ),
              },
            ]}
          />
        ),
        promise: (
          <>
            <ul>
              <li>
                <strong>At least once.</strong> HookRelay prefers sending twice to not sending at all.
                Receivers must be ready for{" "}
                <DocLink to="receiving-webhooks" at="duplicates">duplicates</DocLink>.
              </li>
              <li>
                <strong>In any order.</strong> Deliveries run side by side, and retries come later. See{" "}
                <DocLink to="receiving-webhooks" at="order">order</DocLink>.
              </li>
              <li>
                <strong>One slow receiver doesn’t block the others.</strong> Each endpoint only gets a
                few requests at once.
              </li>
            </ul>
            <Callout tone="warning" title="Endpoints only get new events">
              <p>
                HookRelay picks the endpoints when the event arrives. An endpoint you add later doesn’t
                receive earlier events, so create endpoints before you send.
              </p>
            </Callout>
          </>
        ),
      }}
    />
  );
}
