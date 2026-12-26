import { Code, CodeTabs } from "@/components/docs/Code";
import DocLink from "@/components/docs/DocLink";
import DocPage, { docMetadata } from "@/components/docs/DocPage";
import { Callout, DataTable } from "@/components/docs/elements";
import { OUTBOX, SEND_HELPER, SEND_ORDER, USE_HELPER } from "@/components/docs/samples";

export const metadata = docMetadata("sending-events");

export default function SendingEventsPage() {
  return (
    <DocPage
      slug="sending-events"
      body={{
        request: (
          <>
            <p>Send one request from your server each time something happens:</p>
            <CodeTabs samples={SEND_ORDER} />
            <DataTable
              head={["Part", "What to put there"]}
              rows={[
                [<code key="a">Authorization</code>, <>The word <code>Bearer</code>, a space and your API key. The key also decides which workspace the event goes to.</>],
                [<code key="b">Idempotency-Key</code>, <>Optional, but always send it. It prevents <DocLink to="sending-events" at="idempotency">duplicate events</DocLink>.</>],
                [<code key="c">type</code>, "What happened. Endpoints subscribe to this name."],
                [<code key="d">payload</code>, "Your data: a JSON object or list, up to 256 KB. Receivers get it unchanged."],
                [<code key="e">customerId</code>, <>Optional. Send the event only to <DocLink to="customers">one customer’s endpoints</DocLink>.</>],
              ]}
            />
            <p>
              Other field names are refused. That way a typing mistake can’t send an event to the wrong
              receivers.
            </p>
          </>
        ),
        response: (
          <>
            <p>
              <code>202 Accepted</code> means the event is saved, and HookRelay is now responsible for
              it. It comes with one of these:
            </p>
            <DataTable
              head={["In the response", "Meaning"]}
              rows={[
                [<code key="a">{`"deliveriesCreated": 2`}</code>, "Two endpoints will receive it."],
                [<code key="b">{`"deliveriesCreated": 0`}</code>, "Nobody is subscribed to this type. Nothing will be sent, also not later."],
                [<code key="c">{`"deduplicated": true`}</code>, "You already sent this event. Nothing new was created."],
              ]}
            />
            <p>
              Save the <code>eventId</code> in your logs. With it, you can find the event in the
              dashboard in seconds.
            </p>
          </>
        ),
        design: (
          <>
            <h3>Types</h3>
            <p>
              Name the thing first, then what happened to it, in the past: <code>order.created</code>,{" "}
              <code>order.refunded</code>, <code>invoice.paid</code>. Capital letters count, and
              receivers must match the name exactly. Changing a name later breaks everyone who uses it.
            </p>
            <h3>Payloads</h3>
            <ul>
              <li>Send what receivers need to act: IDs, amounts and the new state.</li>
              <li>
                Include a time or version, such as <code>updatedAt</code>. Receivers need it when events{" "}
                <DocLink to="receiving-webhooks" at="order">arrive out of order</DocLink>.
              </li>
              <li>Add new fields freely, but don’t rename or remove existing ones. Use a new type for that.</li>
              <li>Leave out passwords, card numbers and other secrets. Payloads are stored and shown in the dashboard.</li>
              <li>For large data, send a link instead.</li>
            </ul>
          </>
        ),
        idempotency: (
          <>
            <p>
              Suppose you send an event and the connection breaks before the answer arrives. Was it
              saved? You can’t know. Sending it again could mean two events, and two parcels for the
              customer.
            </p>
            <p>
              An <strong>idempotency key</strong> solves this. It is a name you give to this one event.
              If HookRelay sees the key again, it returns the first event and creates nothing.
            </p>
            <DataTable
              head={["Key", "Good?"]}
              rows={[
                [<code key="a">order-1042-created</code>, "Yes. It is the same each time you retry, and different for each event."],
                ["A new random ID for each try", "No. HookRelay can’t see that it is the same event."],
                [<code key="c">order-1042</code>, "No. The refund of this order would need the same key."],
              ]}
            />
            <p>
              Using a key again with a different type, payload or customer returns{" "}
              <code>409 idempotency_conflict</code>. A key works for as long as its event is kept, which
              is 30 days by default.
            </p>
          </>
        ),
        errors: (
          <>
            <DataTable
              head={["Answer", "What to do"]}
              rows={[
                [<code key="a">429</code>, <>You’re sending too fast. Wait for the seconds in the <code>Retry-After</code> header, then try again.</>],
                [<><code>5xx</code> or no answer</>, "Wait a little, then try again with the same idempotency key."],
                [<>Other <code>4xx</code></>, <>Don’t retry. Something in the request is wrong, and the <code>message</code> says what.</>],
              ]}
            />
            <p>This function does all of that. Copy it into your project:</p>
            <CodeTabs samples={SEND_HELPER} />
            <p>Then sending an event is one call:</p>
            <CodeTabs samples={USE_HELPER} />
          </>
        ),
        transactions: (
          <>
            <p>
              Send the event <strong>after</strong> your own change is saved. If you send it earlier and
              the save fails, the warehouse packs an order that doesn’t exist.
            </p>
            <p>
              One gap is left: your app could stop between saving the order and sending the event. For
              many apps that is rare enough to accept. If it isn’t for you, save the event in your own
              database, together with the order. This is called an <strong>outbox</strong>:
            </p>
            <Code title="PostgreSQL" code={OUTBOX} />
            <p>
              A small background job then reads the rows, sends each one with <code>sendEvent</code> using
              its <code>key</code>, and deletes it after a <code>202</code>. If the job stops halfway, it
              sends a row again. Thanks to the key, that does no harm.
            </p>
            <Callout tone="tip">
              <p>
                Never let a customer’s request fail because an event couldn’t be sent. Log the error, and
                let the outbox or a background job try again.
              </p>
            </Callout>
          </>
        ),
      }}
    />
  );
}
