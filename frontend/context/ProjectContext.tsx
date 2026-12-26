"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { listProjects } from "@/services/projectServices";

export type Project = {
  id: string;
  name: string;
  slug: string;
};

type ProjectContextValue = {
  projects: Project[];
  activeProject: Project | null;
  setActiveProject: (project: Project) => void;
  refreshProjects: () => Promise<void>;
  loading: boolean;
  /** True if no workspaces could be loaded, which is different from having none. */
  loadFailed: boolean;
};

const ProjectContext = createContext<ProjectContextValue | undefined>(
  undefined,
);

const STORAGE_KEY = "hookrelay_active_project_id";

export function ProjectProvider({ children }: { children: React.ReactNode }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProject, setActiveProjectState] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  // Saves automatic choices too, so a workspace made later never takes over on a reload.
  useEffect(() => {
    if (activeProject) localStorage.setItem(STORAGE_KEY, activeProject.id);
  }, [activeProject]);

  const loadedOnce = useRef(false);

  const refreshProjects = useCallback(async () => {
    try {
      const data = await listProjects();
      const list: Project[] = data.projects ?? [];
      setProjects(list);
      const savedId =
        typeof window !== "undefined"
          ? localStorage.getItem(STORAGE_KEY)
          : null;
      setActiveProjectState((prev) => {
        const current = prev && list.find((p) => p.id === prev.id);
        if (current) return current;
        if (savedId) {
          const restored = list.find((p) => p.id === savedId);
          if (restored) return restored;
        }
        return list[0] ?? null;
      });
      loadedOnce.current = true;
      setLoadFailed(false);
    } catch {
      // Keep showing what was loaded earlier.
      if (!loadedOnce.current) setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      if (active) {
        await refreshProjects();
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshProjects]);

  return (
    <ProjectContext.Provider
      value={{
        projects,
        activeProject,
        setActiveProject: setActiveProjectState,
        refreshProjects,
        loading,
        loadFailed,
      }}
    >
      {children}
    </ProjectContext.Provider>
  );
}

const NOT_LOADED = {
  projects: [] as Project[],
  activeProject: null,
  loading: true,
  loadFailed: false,
};
const subscribe = () => () => {};

export function useProject() {
  const ctx = useContext(ProjectContext);
  // The workspaces can arrive before React has attached to the whole page. Until then,
  // return what the server rendered with. Otherwise buttons can stay disabled.
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  if (!ctx) {
    throw new Error("useProject must be used within a ProjectProvider");
  }
  return hydrated ? ctx : { ...ctx, ...NOT_LOADED };
}
