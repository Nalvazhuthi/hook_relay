"use client";

import {
  BarChartIcon,
  LayersIcon,
  LinkIcon,
  RelayMark,
  ShieldCheckIcon,
  ZapIcon,
} from "@/assets/svgExport";

type OnboardingDashboardProps = {
  onCreateWorkspace?: () => void;
};

const HIGHLIGHTS = [
  {
    title: "Reliable Delivery",
    description: "Automatic retries and failure recovery",
    icon: <ZapIcon className="h-4 w-4 text-primary" />,
  },
  {
    title: "Real-time Monitoring",
    description: "Track events and deliveries",
    icon: <BarChartIcon className="h-4 w-4 text-primary" />,
  },
  {
    title: "Secure & Scalable",
    description: "HMAC signatures, API keys and more",
    icon: <ShieldCheckIcon className="h-4 w-4 text-primary" />,
  },
];

const STEPS = [
  {
    step: "1",
    title: "Create a Workspace",
    description:
      "A workspace keeps your endpoints, events and team organized.",
    icon: <LayersIcon className="h-5 w-5 text-primary" />,
  },
  {
    step: "2",
    title: "Add Endpoints",
    description: "Add the URLs that should receive your webhook events.",
    icon: <LinkIcon className="h-5 w-5 text-primary" />,
  },
  {
    step: "3",
    title: "Send Your First Event",
    description:
      "Use an API key to send an event and see it delivered in real time.",
    icon: (
      <svg
        className="h-5 w-5 text-primary"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <polygon points="5 3 19 12 5 21 5 3" />
      </svg>
    ),
  },
];

export default function OnboardingDashboard({
  onCreateWorkspace,
}: OnboardingDashboardProps) {
  return (
    <div className="mx-auto max-w-6xl space-y-10 py-4">
      {/* Hero Section */}
      <section className="grid items-center gap-10 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3.5 py-1 text-xs font-medium text-primary">
            Welcome to <strong className="font-semibold">HookRelay</strong> ✨
          </span>

          <h1 className="mt-5 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            Let&apos;s set up your <span className="italic">workspace</span>
          </h1>
          <p className="mt-3 max-w-xl text-sm text-muted sm:text-base">
            Create a workspace to start receiving, delivering, and monitoring
            webhooks.
          </p>

          <ul className="mt-7 space-y-3.5">
            {HIGHLIGHTS.map((item) => (
              <li key={item.title} className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10">
                  {item.icon}
                </span>
                <p className="text-sm text-muted">
                  <strong className="font-semibold text-foreground">
                    {item.title}
                  </strong>{" "}
                  — {item.description}
                </p>
              </li>
            ))}
          </ul>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onCreateWorkspace}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition hover:brightness-110"
            >
              <span>+</span>
              <span>Create Workspace</span>
            </button>

            <button
              type="button"
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-5 py-2.5 text-sm font-medium text-foreground transition hover:bg-surface-muted"
            >
              <svg
                className="h-4 w-4 text-primary"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polygon points="5 3 19 12 5 21 5 3" />
              </svg>
              <span>Watch 2-min Tour</span>
            </button>
          </div>
        </div>

        {/* Right Illustration */}
        <div className="flex justify-center lg:col-span-5">
          <div className="relative flex h-64 w-full max-w-sm items-center justify-center rounded-3xl bg-primary/5 p-6">
            <div className="relative flex flex-col items-center">
              <div className="flex h-32 w-48 items-center justify-center rounded-t-xl border-4 border-foreground/80 bg-gradient-to-br from-primary to-[#8B6DFF] shadow-lg">
                <RelayMark className="h-12 w-12 text-white" />
              </div>
              <div className="h-3 w-56 rounded-b-xl bg-foreground/75" />
            </div>
          </div>
        </div>
      </section>

      <div className="border-t border-border" />

      {/* How it works */}
      <section>
        <h2 className="text-lg font-bold tracking-tight text-foreground">
          How it works?
        </h2>
        <p className="mt-1 text-sm text-muted">
          Set up in 3 simple steps and start sending events in minutes.
        </p>

        <div className="mt-6 grid items-stretch gap-4 lg:grid-cols-11">
          {STEPS.map((item, idx) => (
            <div key={item.step} className="contents">
              <div className="flex flex-col justify-between rounded-xl border border-border bg-surface p-5 lg:col-span-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                    {item.step}
                  </span>
                  {item.icon}
                </div>
                <div className="mt-4">
                  <h3 className="text-sm font-semibold text-foreground">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted">
                    {item.description}
                  </p>
                </div>
              </div>

              {idx < STEPS.length - 1 && (
                <div className="hidden items-center justify-center text-primary lg:col-span-1 lg:flex">
                  <span aria-hidden="true" className="text-lg font-semibold">
                    →
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
