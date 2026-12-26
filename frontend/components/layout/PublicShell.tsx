"use client";

import Link from "next/link";
import { RelayMark } from "@/assets/svgExport";
import { useSavedTheme } from "@/hooks/useSavedTheme";

export default function PublicShell({ children }: { children: React.ReactNode }) {
  useSavedTheme();
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="border-b border-border bg-surface">
        <nav
          aria-label="Main"
          className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6"
        >
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <RelayMark className="h-4 w-4" />
            </span>
            <span className="text-lg font-bold tracking-tight">HookRelay</span>
          </Link>
          <div className="flex items-center gap-4 text-sm font-medium">
            <Link href="/docs" className="text-muted transition hover:text-foreground">
              Docs
            </Link>
            <Link href="/docs/api" className="text-muted transition hover:text-foreground">
              API
            </Link>
            {/* Signed-out visitors are sent on to the sign-in page. */}
            <Link
              href="/overview"
              className="rounded-lg border border-border px-3.5 py-1.5 transition hover:bg-surface-muted"
            >
              Dashboard
            </Link>
          </div>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
