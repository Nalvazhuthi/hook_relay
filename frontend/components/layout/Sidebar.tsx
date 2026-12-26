"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangleIcon,
  BarChartIcon,
  BookOpenIcon,
  BuildingIcon,
  ChevronDownIcon,
  CloseIcon,
  HomeIcon,
  KeyIcon,
  LayersIcon,
  LinkIcon,
  MoreVerticalIcon,
  RelayMark,
  RetryIcon,
  SettingsIcon,
  ZapIcon,
} from "@/assets/svgExport";
import { getMe } from "@/services/authServices";
import { listProjects } from "@/services/projectServices";
import CreateWorkspaceModal from "@/components/features/CreateWorkspaceModal";

const PRIMARY_NAV = [
  { label: "Overview", href: "/", icon: <HomeIcon /> },
  { label: "Events", href: "/events", icon: <ZapIcon className="h-4 w-4" /> },
  { label: "Deliveries", href: "/deliveries", icon: <LayersIcon className="h-4 w-4" /> },
  { label: "Retry Queue", href: "/retry-queue", icon: <RetryIcon className="h-4 w-4" /> },
  { label: "Dead Letter Queue", href: "/dlq", icon: <AlertTriangleIcon /> },
  { label: "Endpoints", href: "/endpoints", icon: <LinkIcon /> },
  { label: "API Keys", href: "/api-keys", icon: <KeyIcon /> },
  { label: "Analytics", href: "/analytics", icon: <BarChartIcon /> },
];

const SECONDARY_NAV = [
  { label: "Settings", href: "/settings", icon: <SettingsIcon /> },
  { label: "Documentation", href: "/docs", icon: <BookOpenIcon /> },
];

type SidebarProps = {
  open?: boolean;
  onClose?: () => void;
};

type User = {
  id: number;
  name: string;
  email: string;
};

type Project = {
  id: string;
  name: string;
  slug: string;
};

export default function Sidebar({ open = false, onClose }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const loadProjects = () => {
    listProjects()
      .then((data) => {
        const list = data.projects ?? [];
        setProjects(list);
        if (list.length > 0 && !activeProject) {
          setActiveProject(list[0]);
        }
      })
      .catch(() => {
        setProjects([]);
        setActiveProject(null);
      });
  };

  useEffect(() => {
    getMe()
      .then((data) => setUser(data.user ?? data))
      .catch(() => {
        localStorage.removeItem("token");
        sessionStorage.removeItem("token");
        router.replace("/login");
      });

    listProjects()
      .then((data) => {
        const list = data.projects ?? [];
        setProjects(list);
        if (list.length > 0) {
          setActiveProject(list[0]);
        }
      })
      .catch(() => {
        setProjects([]);
        setActiveProject(null);
      });
  }, [router]);

  return (
    <>
      {open && (
        <div
          aria-hidden="true"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs lg:hidden"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-screen w-64 shrink-0 flex-col border-r border-border bg-surface px-3 py-4 transition-transform duration-200 lg:static lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand */}
        <div className="flex items-center justify-between px-2 py-1">
          <Link href="/" onClick={onClose} className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <RelayMark className="h-4 w-4" />
            </span>
            <span className="text-lg font-bold tracking-tight text-foreground">
              HookRelay
            </span>
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            className="rounded-md p-1 text-muted hover:bg-surface-muted hover:text-foreground lg:hidden"
          >
            <CloseIcon />
          </button>
        </div>

        {/* Workspace Switcher */}
        <div className="relative mt-4">
          <button
            type="button"
            onClick={() => setDropdownOpen((prev) => !prev)}
            className="flex w-full items-center justify-between rounded-xl border border-border bg-surface-muted/50 px-3 py-2.5 text-left transition hover:bg-surface-muted"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-muted">
                <BuildingIcon />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-foreground">
                  {activeProject?.name ?? "No Workspace"}
                </p>
                <p className="truncate text-[11px] text-muted">
                  {activeProject?.slug ?? "Create one to start"}
                </p>
              </div>
            </div>
            <ChevronDownIcon
              className={`h-4 w-4 shrink-0 text-muted transition-transform ${
                dropdownOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {dropdownOpen && (
            <div className="absolute left-0 right-0 z-50 mt-1.5 rounded-xl border border-border bg-surface p-1.5 shadow-xl">
              <div className="max-h-48 space-y-0.5 overflow-y-auto">
                {projects.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setActiveProject(p);
                      setDropdownOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                      activeProject?.id === p.id
                        ? "bg-primary/12 font-semibold text-primary"
                        : "text-foreground hover:bg-surface-muted"
                    }`}
                  >
                    <span className="truncate">{p.name}</span>
                    {activeProject?.id === p.id && <span>✓</span>}
                  </button>
                ))}
              </div>
              <div className="my-1 border-t border-border" />
              <button
                type="button"
                onClick={() => {
                  setDropdownOpen(false);
                  setCreateOpen(true);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-primary transition hover:bg-primary/10"
              >
                <span>+</span>
                <span>Create Workspace</span>
              </button>
            </div>
          )}
        </div>

        {/* Primary Navigation */}
        <nav className="mt-5 flex-1 space-y-1 overflow-y-auto">
          {PRIMARY_NAV.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  isActive
                    ? "bg-primary/12 text-primary"
                    : "text-muted hover:bg-surface-muted hover:text-foreground"
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </Link>
            );
          })}

          <div className="my-4 border-t border-border" />

          {SECONDARY_NAV.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  isActive
                    ? "bg-primary/12 text-primary"
                    : "text-muted hover:bg-surface-muted hover:text-foreground"
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* User Profile */}
        <div className="mt-4 flex items-center justify-between border-t border-border pt-4 px-1">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-muted text-xs font-semibold text-foreground">
              {user?.name ? user.name.charAt(0).toUpperCase() : "?"}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-foreground">
                {user?.name ?? "Loading..."}
              </p>
              <p className="truncate text-[11px] text-muted">
                {user?.email ?? ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="User menu"
            className="rounded-md p-1 text-muted transition hover:bg-surface-muted hover:text-foreground"
          >
            <MoreVerticalIcon />
          </button>
        </div>
      </aside>
      <CreateWorkspaceModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => {
          setCreateOpen(false);
          loadProjects();
        }}
      />
    </>
  );
}
