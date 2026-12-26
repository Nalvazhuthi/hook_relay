"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangleIcon,
  BookOpenIcon,
  BuildingIcon,
  ChevronDownIcon,
  CloseIcon,
  HomeIcon,
  KeyIcon,
  LinkIcon,
  MoreVerticalIcon,
  RelayMark,
  SettingsIcon,
  ShieldCheckIcon,
  ZapIcon,
} from "@/assets/svgExport";
import axios from "axios";
import { ACCOUNT_CHANGED, clearToken } from "@/lib/session";
import { getMe } from "@/services/authServices";
import { deleteProject, updateProject } from "@/services/projectServices";
import { useProject } from "@/context/ProjectContext";
import CreateWorkspaceModal from "@/components/features/CreateWorkspaceModal";

const PRIMARY_NAV = [
  { label: "Overview", href: "/overview", icon: <HomeIcon /> },
  { label: "Events", href: "/events", icon: <ZapIcon className="h-4 w-4" /> },
  { label: "Dead Letter Queue", href: "/dlq", icon: <AlertTriangleIcon /> },
  { label: "Endpoints", href: "/endpoints", icon: <LinkIcon /> },
  { label: "API Keys", href: "/api-keys", icon: <KeyIcon /> },
  { label: "Test Inbox", href: "/test-inbox", icon: <ZapIcon className="h-4 w-4" /> },
];

const SECONDARY_NAV = [
  { label: "Settings", href: "/settings", icon: <SettingsIcon /> },
  { label: "Documentation", href: "/docs", icon: <BookOpenIcon /> },
];

const ADMIN_NAV = {
  label: "Admin",
  href: "/admin/03052002",
  icon: <ShieldCheckIcon className="h-4 w-4" />,
};

type SidebarProps = {
  open?: boolean;
  onClose?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
};

type User = {
  id: number;
  name: string;
  email: string;
  role: string;
};

export default function Sidebar({
  open = false,
  onClose,
  collapsed = false,
  onToggleCollapse,
}: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const { projects, activeProject, setActiveProject, refreshProjects } =
    useProject();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        switcherRef.current &&
        !switcherRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
        setEditingId(null);
      }
      if (
        userMenuRef.current &&
        !userMenuRef.current.contains(e.target as Node)
      ) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    const load = () => getMe()
      .then((data) => setUser(data.user ?? data))
      .catch((err) => {
        // Any other error, such as a lost connection, must not sign the user out.
        if (!axios.isAxiosError(err) || err.response?.status !== 401) return;
        clearToken();
        router.replace("/login");
      });
    load();
    window.addEventListener(ACCOUNT_CHANGED, load);
    return () => window.removeEventListener(ACCOUNT_CHANGED, load);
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
        className={`fixed inset-y-0 left-0 z-50 flex h-screen shrink-0 flex-col border-r border-border bg-surface py-4 transition-all duration-200 lg:static lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        } ${collapsed ? "lg:w-0 lg:overflow-hidden lg:border-r-0 lg:px-0" : "w-64 px-3"}`}
      >
        {/* Brand */}
        <div className="flex items-center justify-between px-2 py-1">
          <Link href="/overview" onClick={onClose} className="flex items-center gap-2.5">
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
          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="hidden rounded-lg border border-border/60 p-1.5 text-muted transition hover:bg-surface-muted hover:text-foreground lg:inline-flex"
            >
              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect width="18" height="18" x="3" y="3" rx="2" />
                <path d="M9 3v18" />
                <path d="m16 15-3-3 3-3" />
              </svg>
            </button>
          )}
        </div>

        {/* Workspace Switcher */}
        <div ref={switcherRef} className="relative mt-4">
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
              <div className="max-h-48 space-y-0.5 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {projects.map((p) => (
                  <div
                    key={p.id}
                    className={`group flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs transition ${
                      activeProject?.id === p.id
                        ? "bg-primary/12 font-semibold text-primary"
                        : "text-foreground hover:bg-surface-muted"
                    }`}
                  >
                    {editingId === p.id ? (
                      <input
                        type="text"
                        autoFocus
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        onKeyDown={async (e) => {
                          if (e.key === "Enter" && editingName.trim()) {
                            await updateProject(p.id, {
                              name: editingName.trim(),
                            });
                            setEditingId(null);
                            await refreshProjects();
                          } else if (e.key === "Escape") {
                            setEditingId(null);
                          }
                        }}
                        onBlur={async () => {
                          if (
                            editingName.trim() &&
                            editingName.trim() !== p.name
                          ) {
                            await updateProject(p.id, {
                              name: editingName.trim(),
                            });
                            await refreshProjects();
                          }
                          setEditingId(null);
                        }}
                        className="w-full rounded border border-primary bg-surface px-2 py-0.5 text-xs text-foreground outline-none"
                      />
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveProject(p);
                            setDropdownOpen(false);
                          }}
                          className="flex-1 truncate text-left"
                        >
                          {p.name}
                        </button>
                        <div className="ml-2 flex items-center gap-1 transition lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100">
                          <button
                            type="button"
                            aria-label={`Edit ${p.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingId(p.id);
                              setEditingName(p.name);
                            }}
                            className="rounded px-2 py-1 text-[11px] text-muted hover:text-foreground lg:px-1 lg:py-0"
                          >
                            ✎
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${p.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTarget({ id: p.id, name: p.name });
                            }}
                            className="rounded px-2 py-1 text-[11px] text-rose-500 hover:bg-rose-500/10 lg:px-1 lg:py-0"
                          >
                            ✕
                          </button>
                        </div>
                      </>
                    )}
                  </div>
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

          {[...SECONDARY_NAV, ...(user?.role === "admin" ? [ADMIN_NAV] : [])].map((item) => {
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
        <div
          ref={userMenuRef}
          className="relative mt-4 flex items-center justify-between border-t border-border pt-4 px-1"
        >
          {!user ? (
            <div className="flex w-full animate-pulse items-center gap-2.5">
              <div className="h-8 w-8 shrink-0 rounded-full bg-surface-muted" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3 w-24 rounded bg-surface-muted" />
                <div className="h-2.5 w-32 rounded bg-surface-muted" />
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-muted text-xs font-semibold text-foreground">
                  {user.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-foreground">
                    {user.name}
                  </p>
                  <p className="truncate text-[11px] text-muted">
                    {user.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="User menu"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                className="rounded-md p-1 text-muted transition hover:bg-surface-muted hover:text-foreground"
              >
                <MoreVerticalIcon />
              </button>
            </>
          )}

          {userMenuOpen && (
            <div className="absolute bottom-14 right-0 z-50 w-44 rounded-xl border border-border bg-surface p-1.5 shadow-xl">
              <Link
                href="/settings"
                onClick={() => {
                  setUserMenuOpen(false);
                  onClose?.();
                }}
                className="block rounded-lg px-3 py-2 text-xs font-medium text-foreground transition hover:bg-surface-muted"
              >
                Settings
              </Link>
              <button
                type="button"
                onClick={() => {
                  clearToken();
                  router.replace("/login");
                }}
                className="w-full rounded-lg px-3 py-2 text-left text-xs font-medium text-rose-500 transition hover:bg-rose-500/10"
              >
                Log out
              </button>
            </div>
          )}
        </div>
      </aside>
      <CreateWorkspaceModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(project) => {
          setCreateOpen(false);
          setActiveProject(project);
          refreshProjects();
        }}
      />
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-border bg-surface p-6 shadow-2xl">
            <h3 className="text-sm font-bold text-foreground">
              Delete Workspace
            </h3>
            <p className="mt-2 text-xs text-muted">
              Are you sure you want to delete{" "}
              <strong className="text-foreground">{deleteTarget.name}</strong>?
              This action cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-border px-3.5 py-1.5 text-xs font-medium text-foreground hover:bg-surface-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteProject(deleteTarget.id);
                  setDeleteTarget(null);
                  await refreshProjects();
                }}
                className="rounded-lg bg-rose-500 px-3.5 py-1.5 text-xs font-semibold text-white hover:brightness-110"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
