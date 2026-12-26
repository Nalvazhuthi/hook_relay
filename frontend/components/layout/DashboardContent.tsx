"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import CreateWorkspaceModal from "@/components/features/CreateWorkspaceModal";
import { useProject } from "@/context/ProjectContext";

// These work without a workspace. Overview has its own welcome screen.
const NO_WORKSPACE_NEEDED = ["/overview", "/settings"];

function Notice({
  title,
  text,
  action,
  onAction,
}: {
  title: string;
  text: string;
  action: string;
  onAction: () => void;
}) {
  return (
    <div className="mx-auto max-w-md py-24 text-center">
      <h1 className="text-lg font-bold text-foreground">{title}</h1>
      <p className="mt-2 text-sm text-muted">{text}</p>
      <button
        type="button"
        onClick={onAction}
        className="mt-5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:brightness-110"
      >
        {action}
      </button>
    </div>
  );
}

/** Shows the page, or says why it would be empty: loading failed, or there is no workspace. */
export default function DashboardContent({ children }: { children: React.ReactNode }) {
  const { activeProject, loading, loadFailed, refreshProjects, setActiveProject } = useProject();
  const pathname = usePathname();
  const [createOpen, setCreateOpen] = useState(false);

  if (loadFailed) {
    return (
      <div role="alert">
        <Notice
          title="We can't reach HookRelay"
          text="Your workspaces couldn't be loaded. Your data is safe. Check your connection, then try again."
          action="Try again"
          onAction={refreshProjects}
        />
      </div>
    );
  }
  if (loading || activeProject || NO_WORKSPACE_NEEDED.includes(pathname)) return children;
  return (
    <>
      <Notice
        title="Create a workspace first"
        text="A workspace holds the endpoints, API keys and events of one app. This page fills up once you have one."
        action="Create workspace"
        onAction={() => setCreateOpen(true)}
      />
      <CreateWorkspaceModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(project) => {
          setCreateOpen(false);
          setActiveProject(project);
          refreshProjects();
        }}
      />
    </>
  );
}
