"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldCheckIcon } from "@/assets/svgExport";
import { getMe, resendVerification } from "@/services/authServices";
import { getErrorMessage } from "@/lib/errors";
import { ACCOUNT_CHANGED, clearToken } from "@/lib/session";
import AccountSettings from "@/components/features/AccountSettings";
import ErrorNotice from "@/components/ui/ErrorNotice";
import { useProject } from "@/context/ProjectContext";

export default function SettingsPage() {
  const router = useRouter();
  const [user, setUser] = useState<{
    name: string;
    email: string;
    email_verified_at: string | null;
  } | null>(null);
  const [verifyMessage, setVerifyMessage] = useState("");
  const { activeProject: project } = useProject();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState("");
  const [reload, setReload] = useState(0);
  const [theme, setTheme] = useState<"system" | "light" | "dark">(() => {
    if (typeof window !== "undefined") {
      return (
        (localStorage.getItem("hookrelay_theme") as
          | "system"
          | "light"
          | "dark") || "system"
      );
    }
    return "system";
  });

  const applyTheme = (next: "system" | "light" | "dark") => {
    setTheme(next);
    localStorage.setItem("hookrelay_theme", next);
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    if (next === "dark") {
      root.classList.add("dark");
    } else if (next === "light") {
      root.classList.add("light");
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const meData = await getMe();
        if (!active) return;
        setUser(meData.user ?? meData);
        setError(null);
      } catch (err) {
        if (active) setError(getErrorMessage(err, "We couldn't load your account. Reload the page to try again."));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [reload]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl animate-pulse space-y-6">
        <div className="h-8 w-36 rounded-lg bg-surface-muted" />
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="h-44 rounded-xl border border-border bg-surface" />
          <div className="h-44 rounded-xl border border-border bg-surface" />
          <div className="h-44 rounded-xl border border-border bg-surface" />
          <div className="h-44 rounded-xl border border-border bg-surface" />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Settings
        </h1>
        <p className="mt-1 text-sm text-muted">
          Account, workspace configuration, delivery policy, and security
          controls
        </p>
      </div>

      <ErrorNotice message={error} />

      {/* Appearance / Theme */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-surface p-6">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Appearance</h2>
          <p className="mt-1 text-xs text-muted">
            Choose between Light, Dark, or System theme
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-border bg-surface-muted p-1 text-xs">
          {(["light", "dark", "system"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => applyTheme(t)}
              className={`rounded-md px-3 py-1.5 font-medium capitalize transition ${
                theme === t
                  ? "bg-primary text-primary-foreground"
                  : "text-muted hover:text-foreground"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Account */}
        <section className="flex flex-col justify-between rounded-xl border border-border bg-surface p-6">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Account</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted">Name</p>
                <p className="mt-1 text-sm font-medium text-foreground">
                  {user?.name ?? "—"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted">Email</p>
                <p className="mt-1 break-all text-sm font-medium text-foreground">
                  {user?.email ?? "—"}
                </p>
                {user && !user.email_verified_at && (
                  <div className="mt-1 text-xs text-amber-500" role="status">
                    {verifyMessage || (
                      <>
                        Not confirmed.{" "}
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await resendVerification();
                              setVerifyMessage("Check your inbox for a link.");
                            } catch (err) {
                              setVerifyMessage(
                                getErrorMessage(err, "We couldn't send the link."),
                              );
                            }
                          }}
                          className="font-medium underline"
                        >
                          Email me a link
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="mt-6 space-y-3 border-t border-border pt-4">
            {saved && <p role="status" className="text-xs text-emerald-500">{saved}</p>}
            {user && (
              <AccountSettings
                user={user}
                onChanged={(message) => {
                  setSaved(message);
                  setVerifyMessage("");
                  setReload((n) => n + 1);
                  window.dispatchEvent(new Event(ACCOUNT_CHANGED));
                }}
                onDeleted={() => {
                  clearToken();
                  router.replace("/");
                }}
              />
            )}
            <button
              type="button"
              onClick={() => {
                clearToken();
                router.replace("/login");
              }}
              className="rounded-lg border border-border px-3.5 py-1.5 text-xs font-medium text-foreground transition hover:bg-surface-muted"
            >
              Log out
            </button>
          </div>
        </section>

        {/* Active Workspace */}
        <section className="flex flex-col justify-between rounded-xl border border-border bg-surface p-6">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Active Workspace
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted">Workspace Name</p>
                <p className="mt-1 text-sm font-medium text-foreground">
                  {project?.name ?? "No workspace"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted">Slug</p>
                <p className="mt-1 font-mono text-sm text-foreground">
                  {project?.slug ?? "—"}
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-xs text-muted">Workspace ID</p>
                <p className="mt-1 font-mono text-xs text-foreground">
                  {project?.id ?? "—"}
                </p>
              </div>
            </div>
          </div>
          <div className="mt-6 border-t border-border pt-4">
            <Link
              href="/api-keys"
              className="text-xs font-medium text-primary hover:underline"
            >
              Manage API Keys →
            </Link>
          </div>
        </section>

        {/* Delivery & Retry Policy */}
        <section className="rounded-xl border border-border bg-surface p-6">
          <h2 className="text-sm font-semibold text-foreground">
            Delivery &amp; Retry Policy
          </h2>
          <dl className="mt-4 space-y-3 text-xs">
            <div className="flex justify-between">
              <dt className="text-muted">Request Timeout</dt>
              <dd className="font-mono text-foreground">15 seconds</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Retry Schedule</dt>
              <dd className="font-mono text-foreground">
                30s, 2m, 10m, 1h, 6h, 24h (+ jitter)
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">HTTP 410 Handling</dt>
              <dd className="text-foreground">Disable endpoint and email you</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Failure Alerts</dt>
              <dd className="text-foreground">After 5 failures in a row</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Events Kept</dt>
              <dd className="font-mono text-foreground">30 days by default</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Max Payload Size</dt>
              <dd className="font-mono text-foreground">256 KB</dd>
            </div>
          </dl>
        </section>

        {/* Security */}
        <section className="rounded-xl border border-border bg-surface p-6">
          <div className="flex items-center gap-2">
            <ShieldCheckIcon className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground">
              Security &amp; Protection
            </h2>
          </div>
          <dl className="mt-4 space-y-3 text-xs">
            <div className="flex justify-between">
              <dt className="text-muted">Payload Signing</dt>
              <dd className="font-mono text-foreground">
                HMAC-SHA256 (Standard Webhooks)
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">SSRF Protection</dt>
              <dd className="text-foreground">
                HTTPS-only + DNS-pinned IP check
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Event Rate Limit</dt>
              <dd className="font-mono text-foreground">50 events / s, bursts of 500</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">API Key Storage</dt>
              <dd className="text-foreground">SHA-256 hashed</dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
}
