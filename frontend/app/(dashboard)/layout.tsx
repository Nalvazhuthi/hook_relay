"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import DashboardContent from "@/components/layout/DashboardContent";
import Sidebar from "@/components/layout/Sidebar";
import { RelayMark } from "@/assets/svgExport";
import { ProjectProvider } from "@/context/ProjectContext";
import { useSavedTheme } from "@/hooks/useSavedTheme";
import { getToken } from "@/lib/session";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);

  useSavedTheme();

  useEffect(() => {
    if (!getToken()) router.replace("/login");
  }, [router]);

  return (
    <ProjectProvider>
      <div className="flex h-screen flex-col overflow-hidden bg-background text-foreground lg:flex-row">
      {/* Mobile Header */}
      <header className="flex items-center justify-between border-b border-border bg-surface px-4 py-3 lg:hidden">
        <Link href="/overview" className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <RelayMark className="h-4 w-4" />
          </span>
          <span className="text-base font-bold tracking-tight text-foreground">
            HookRelay
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          aria-label="Open sidebar"
          className="rounded-lg border border-border p-1.5 text-foreground hover:bg-surface-muted"
        >
          <svg
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="3" x2="21" y1="6" y2="6" />
            <line x1="3" x2="21" y1="12" y2="12" />
            <line x1="3" x2="21" y1="18" y2="18" />
          </svg>
        </button>
      </header>

      <Suspense fallback={null}>
        <Sidebar
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          collapsed={desktopCollapsed}
          onToggleCollapse={() => setDesktopCollapsed((c) => !c)}
        />
      </Suspense>
      <main className="relative flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
        {desktopCollapsed && (
          <button
            type="button"
            onClick={() => setDesktopCollapsed(false)}
            aria-label="Expand sidebar"
            className="mb-4 hidden items-center gap-2 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-muted transition hover:bg-surface-muted hover:text-foreground lg:inline-flex"
          >
            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect width="18" height="18" x="3" y="3" rx="2" />
              <path d="M9 3v18" />
              <path d="m14 9 3 3-3 3" />
            </svg>
            <span>Sidebar</span>
          </button>
        )}
        <Suspense fallback={null}>
          <DashboardContent>{children}</DashboardContent>
        </Suspense>
      </main>
    </div>
    </ProjectProvider>
  );
}
