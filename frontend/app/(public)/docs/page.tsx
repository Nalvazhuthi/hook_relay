import DocLink from "@/components/docs/DocLink";
import DocPage, { docMetadata } from "@/components/docs/DocPage";
import { DataTable, Flow } from "@/components/docs/elements";

export const metadata = docMetadata("");

export default function IntroductionPage() {
  return (
    <DocPage
      slug=""
      body={{
        webhooks: (
          <>
            <p>
              A <strong>webhook</strong> is a message that one app sends to another when something
              happens. It is an ordinary HTTP request: a <code>POST</code> with some JSON in it.
            </p>
            <p>
              Imagine an online shop called ShopFlow. A customer places an order, and the warehouse
              needs to know. The warehouse could ask “any new orders?” every minute. With a webhook,
              ShopFlow tells the warehouse right when it happens.
            </p>
            <Flow
              steps={[
                { title: "ShopFlow", text: "An order is placed" },
                { title: "Webhook", text: "POST with the order as JSON" },
                { title: "Warehouse", text: "Starts packing" },
              ]}
            />
            <p>We use ShopFlow as the example in the whole guide.</p>
          </>
        ),
        problem: (
          <>
            <p>
              One <code>fetch()</code> to the warehouse is easy. Then real life happens:
            </p>
            <DataTable
              head={["What happens", "What you then have to build"]}
              rows={[
                ["The warehouse is down for an hour", "Retries that wait longer each time, and survive your own restarts"],
                ["The warehouse is slow", "A background queue, so your customer isn’t kept waiting"],
                ["Billing wants the same event", "A list of receivers for each type of event"],
                ["Someone sends the warehouse a fake order", "Signatures that prove who sent the message"],
                ["“We never got order 1042”", "A history of each attempt and each answer"],
              ]}
            />
          </>
        ),
        hookrelay: (
          <>
            <p>
              HookRelay does all of that for you. Your app sends <strong>one request</strong> to
              HookRelay and carries on. HookRelay takes care of the rest:
            </p>
            <Flow
              steps={[
                { title: "Your app", text: "Sends one event" },
                { title: "HookRelay", text: "Saves, signs, sends and retries" },
                { title: "Receivers", text: "Each gets its own copy" },
              ]}
            />
            <ul>
              <li><strong>Saves</strong> the event before it answers you, so a restart loses nothing.</li>
              <li><strong>Sends</strong> it to every address that asked for this type of event.</li>
              <li><strong>Signs</strong> each request, so receivers can tell it is really from you.</li>
              <li><strong>Retries</strong> for about 31 hours when a receiver fails.</li>
              <li><strong>Records</strong> each attempt, and lets you send failed ones again.</li>
              <li><strong>Emails you</strong> when a receiver keeps failing.</li>
            </ul>
          </>
        ),
        fit: (
          <DataTable
            head={["Use HookRelay to…", "Use something else to…"]}
            rows={[
              ["Tell your customers’ systems about things that happen in your app", "Get an answer back in the same request. Call an API instead"],
              ["Connect your own services, when each can be reached over HTTPS", "Update a web page live. Use WebSockets or server-sent events"],
              ["Notify partners who can’t reach into your network", "Move large files. Send a link to the file in the event"],
            ]}
          />
        ),
        path: (
          <>
            <p>
              New to webhooks? Read from top to bottom. The <em>Next</em> link at the end of each page
              takes you through it all. In a hurry? Pick what you need:
            </p>
            <DataTable
              head={["I want to…", "Go to"]}
              rows={[
                ["See it work in five minutes", <DocLink key="a" to="quickstart">Quickstart</DocLink>],
                ["Understand the words", <DocLink key="b" to="concepts">Core concepts</DocLink>],
                ["Send events from my app", <DocLink key="c" to="sending-events">Send events</DocLink>],
                ["Write the code that receives them", <DocLink key="d" to="receiving-webhooks">Receive webhooks</DocLink>],
                ["Offer webhooks to my customers", <DocLink key="e" to="customers">Webhooks for your customers</DocLink>],
                ["Fix a problem", <DocLink key="f" to="troubleshooting">Monitor and troubleshoot</DocLink>],
                ["Prepare for production", <DocLink key="g" to="go-live">Go live</DocLink>],
                ["Look up a field or an error", <DocLink key="h" to="api">API reference</DocLink>],
              ]}
            />
            <p>
              You need to know a little JavaScript or Python, and how to run a command in a terminal.
              You don’t need to know anything about HookRelay.
            </p>
          </>
        ),
      }}
    />
  );
}
