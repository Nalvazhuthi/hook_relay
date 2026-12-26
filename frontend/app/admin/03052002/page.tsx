"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import axios from "axios";
import api from "@/lib/axios";
import { RelayMark, ShieldCheckIcon, UserIcon } from "@/assets/svgExport";
import ConfirmModal from "@/components/ui/ConfirmModal";
import Modal from "@/components/ui/Modal";
import { getErrorMessage } from "@/lib/errors";
import { authHeaders } from "@/lib/session";
import { getMe } from "@/services/authServices";

type AdminUser = {
  id: number;
  name: string;
  email: string;
  role: string;
  suspended_at: string | null;
  project_count: number;
  created_at: string;
};

type UserDetail = {
  user: AdminUser;
  projects: Array<{ id: string; name: string; events: number; failing_endpoints: number }>;
};

type Health = {
  events: number;
  delivered: number;
  dead: number;
  failingEndpoints: number;
  due: number;
  oldestDueSeconds: number;
};

/** The worker looks for work every second or so. A longer wait means something is wrong. */
const LATE_AFTER_SECONDS = 60;

const ACTIONS = {
  suspend: {
    title: "Suspend user?",
    confirm: "Suspend",
    effect:
      "They can't sign in or send events, and nothing is delivered to their endpoints. Waiting deliveries are held and sent when you end the suspension.",
  },
  unsuspend: {
    title: "End suspension?",
    confirm: "End suspension",
    effect: "They can sign in and send events again. Held deliveries are sent now.",
  },
  promote: {
    title: "Make this user an admin?",
    confirm: "Make admin",
    effect: "Admins can see, suspend and delete every user, and choose other admins.",
  },
  demote: {
    title: "Remove admin access?",
    confirm: "Remove admin",
    effect: "They keep their own account and workspaces.",
  },
  delete: {
    title: "Delete user?",
    confirm: "Delete user",
    effect:
      "This deletes the account and all its workspaces, with their endpoints, API keys and events. You can't undo this. To stop someone for now, suspend them instead.",
  },
};
type ActionKind = keyof typeof ACTIONS;

const CHANGES: Record<Exclude<ActionKind, "delete">, object> = {
  suspend: { suspended: true },
  unsuspend: { suspended: false },
  promote: { role: "admin" },
  demote: { role: "user" },
};

export default function SuperAdminPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [stats, setStats] = useState({ totalUsers: 0, totalProjects: 0 });
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<UserDetail | null>(null);
  const [action, setAction] = useState<{ kind: ActionKind; user: AdminUser } | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [ownId, setOwnId] = useState<number | null>(null);

  useEffect(() => {
    getMe()
      .then((data) => setOwnId(data.user.id))
      .catch(() => {});
  }, []);

  const loadUsers = useCallback(async () => {
    setError(null);
    setForbidden(false);
    try {
      const res = await api.get("/admin/users", {
        params: { q: search || undefined, page, limit: 10 },
        headers: authHeaders(),
      });
      setUsers(res.data.users ?? []);
      setStats(res.data.stats ?? { totalUsers: 0, totalProjects: 0 });
      setHealth(res.data.health);
      setTotalPages(res.data.pagination?.totalPages ?? 1);
    } catch (err) {
      if (
        axios.isAxiosError(err) &&
        (err.response?.status === 401 || err.response?.status === 403)
      ) {
        setForbidden(true);
      } else {
        setError("Failed to load admin users.");
      }
    } finally {
      setLoading(false);
    }
  }, [search, page]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (active) await loadUsers();
    })();
    return () => {
      active = false;
    };
  }, [loadUsers]);

  const handleViewDetail = async (userId: number) => {
    try {
      const res = await api.get(`/admin/users/${userId}`, { headers: authHeaders() });
      setDetail(res.data);
    } catch (err) {
      setError(getErrorMessage(err, "We couldn't load this user."));
    }
  };

  const handleAction = async () => {
    if (!action) return;
    const path = `/admin/users/${action.user.id}`;
    if (action.kind === "delete") {
      await api.delete(path, { headers: authHeaders() });
    } else {
      await api.patch(path, CHANGES[action.kind], { headers: authHeaders() });
    }
    setAction(null);
    await loadUsers();
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl animate-pulse space-y-6 p-6 lg:p-8">
        <div className="h-8 w-56 rounded-lg bg-surface-muted" />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="h-24 rounded-xl border border-border bg-surface" />
          <div className="h-24 rounded-xl border border-border bg-surface" />
        </div>
        <div className="h-80 rounded-xl border border-border bg-surface" />
      </div>
    );
  }

  if (forbidden) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center">
        <ShieldCheckIcon className="h-10 w-10 text-rose-500" />
        <h1 className="mt-4 text-2xl font-bold text-foreground">
          403 — Admin Access Required
        </h1>
        <p className="mt-2 text-sm text-muted">
          You do not have permission to view the Super Admin Dashboard.
        </p>
        <Link
          href="/overview"
          className="mt-6 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
        >
          Back to Overview
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-6 text-foreground lg:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <RelayMark className="h-5 w-5" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight">
                  Super Admin
                </h1>
                <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                  Console
                </span>
              </div>
              <p className="mt-0.5 text-xs text-muted">
                Manage registered users, workspaces, and platform access
              </p>
            </div>
          </div>
          <Link
            href="/overview"
            className="rounded-lg border border-border bg-surface px-4 py-2 text-xs font-medium transition hover:bg-surface-muted"
          >
            ← Back to App
          </Link>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-500">
            {error}
          </div>
        )}

        {/* Stats */}
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-border bg-surface p-5">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <UserIcon className="h-4 w-4" />
              </span>
              <span className="text-xs font-medium text-muted">Total Users</span>
            </div>
            <p className="mt-4 text-2xl font-bold">{stats.totalUsers}</p>
          </div>
          <div className="rounded-xl border border-border bg-surface p-5">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-500">
                <RelayMark className="h-4 w-4" />
              </span>
              <span className="text-xs font-medium text-muted">
                Total Workspaces
              </span>
            </div>
            <p className="mt-4 text-2xl font-bold">{stats.totalProjects}</p>
          </div>
          <div className="rounded-xl border border-border bg-surface p-5">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-500/15 text-sky-500">
                <ShieldCheckIcon className="h-4 w-4" />
              </span>
              <span className="text-xs font-medium text-muted">
                Avg Workspaces / User
              </span>
            </div>
            <p className="mt-4 text-2xl font-bold">
              {stats.totalUsers > 0
                ? (stats.totalProjects / stats.totalUsers).toFixed(1)
                : "0.0"}
            </p>
          </div>
        </div>

        {health && (
          <section className="rounded-xl border border-border bg-surface p-5">
            <h2 className="text-sm font-semibold">Delivery health, last 24 hours</h2>
            <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-5">
              {[
                { label: "Events received", value: health.events },
                { label: "Delivered", value: health.delivered },
                { label: "Out of retries", value: health.dead },
                { label: "Failing endpoints now", value: health.failingEndpoints },
                { label: "Due now", value: health.due },
              ].map((item) => (
                <div key={item.label}>
                  <dt className="text-xs text-muted">{item.label}</dt>
                  <dd className="mt-1 text-xl font-bold">{item.value}</dd>
                </div>
              ))}
            </dl>
            {health.oldestDueSeconds > LATE_AFTER_SECONDS && (
              <p role="alert" className="mt-4 text-xs text-rose-500">
                The oldest due delivery has waited {Math.round(health.oldestDueSeconds / 60)}{" "}
                minutes. Check that the worker is running.
              </p>
            )}
          </section>
        )}

        {/* Search */}
        <div className="flex items-center justify-between gap-4">
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search by name, email, or user ID..."
            className="w-full max-w-sm rounded-lg border border-border bg-surface px-3.5 py-2 text-xs text-foreground placeholder-muted outline-none focus:border-primary"
          />
        </div>

        {/* Users Table */}
        <div className="rounded-xl border border-border bg-surface">
          {users.length === 0 ? (
            <div className="p-10 text-center text-xs text-muted">
              No users found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted">
                    <th className="px-5 py-3 font-medium">ID</th>
                    <th className="px-5 py-3 font-medium">Name</th>
                    <th className="px-5 py-3 font-medium">Email</th>
                    <th className="px-5 py-3 font-medium">Role</th>
                    <th className="px-5 py-3 font-medium">Workspaces</th>
                    <th className="px-5 py-3 font-medium">Joined</th>
                    <th className="px-5 py-3 font-medium text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-surface-muted/40">
                      <td className="px-5 py-3.5 font-mono text-muted">
                        #{u.id}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-muted text-[11px] font-semibold text-foreground">
                            {u.name.charAt(0).toUpperCase()}
                          </span>
                          <span className="font-medium">{u.name}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-muted">{u.email}</td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            u.role === "admin"
                              ? "bg-primary/15 text-primary"
                              : "bg-surface-muted text-muted"
                          }`}
                        >
                          {u.role}
                        </span>
                        {u.suspended_at && (
                          <span className="ml-1.5 rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-medium text-rose-500">
                            suspended
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">{u.project_count}</td>
                      <td className="px-5 py-3.5 text-muted">
                        {new Date(u.created_at).toLocaleDateString()}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handleViewDetail(u.id)}
                          className="rounded-md border border-border px-2.5 py-1 text-xs hover:bg-surface-muted"
                        >
                          View
                        </button>
                        {/* The server refuses changes to your own account here. */}
                        {u.id !== ownId && (
                          <>
                            {[
                              u.role === "admin"
                                ? { kind: "demote" as const, label: "Remove admin" }
                                : { kind: "promote" as const, label: "Make admin" },
                              u.suspended_at
                                ? { kind: "unsuspend" as const, label: "End suspension" }
                                : { kind: "suspend" as const, label: "Suspend" },
                            ].map(({ kind, label }) => (
                              <button
                                key={kind}
                                type="button"
                                onClick={() => setAction({ kind, user: u })}
                                className="rounded-md border border-border px-2.5 py-1 text-xs hover:bg-surface-muted"
                              >
                                {label}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => setAction({ kind: "delete", user: u })}
                              className="rounded-md border border-rose-500/30 px-2.5 py-1 text-xs text-rose-500 hover:bg-rose-500/10"
                            >
                              Delete
                            </button>
                          </>
                        )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          <div className="flex items-center justify-between border-t border-border px-5 py-3 text-xs text-muted">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded-md border border-border px-3 py-1 disabled:opacity-40"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-md border border-border px-3 py-1 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>

      {detail && (
        <Modal title={detail.user.name} onClose={() => setDetail(null)}>
          <p className="text-xs text-muted">{detail.user.email}</p>
          <h3 className="mt-5 text-xs font-semibold text-muted">
            Workspaces ({detail.projects.length})
          </h3>
          <div className="mt-2 max-h-56 space-y-2 overflow-y-auto">
            {detail.projects.length === 0 ? (
              <p className="text-xs text-muted">No workspaces.</p>
            ) : (
              detail.projects.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-muted/40 px-3 py-2 text-xs"
                >
                  <span className="font-medium">{p.name}</span>
                  <span className="text-muted">
                    {p.events} events
                    {p.failing_endpoints > 0 && (
                      <span className="text-rose-500">
                        {" "}· {p.failing_endpoints} failing{" "}
                        {p.failing_endpoints === 1 ? "endpoint" : "endpoints"}
                      </span>
                    )}
                  </span>
                </div>
              ))
            )}
          </div>
        </Modal>
      )}

      {action && (
        <ConfirmModal
          title={ACTIONS[action.kind].title}
          confirmLabel={ACTIONS[action.kind].confirm}
          busyLabel="Working..."
          errorMessage="That didn't work. Please try again."
          onConfirm={handleAction}
          onClose={() => setAction(null)}
        >
          <p className="break-all text-xs font-medium">{action.user.email}</p>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            {ACTIONS[action.kind].effect}
          </p>
        </ConfirmModal>
      )}
    </div>
  );
}
