import { useEffect, useRef } from "react";

/**
 * Repeats a refresh while the page is visible. The next one waits for the last to finish.
 * `view` names what is on the screen, such as the workspace and filters. If it changes
 * during a refresh, isCurrent() turns false and the result must be dropped.
 */
export function usePolling(
  refresh: (isCurrent: () => boolean) => Promise<void>,
  intervalMs: number,
  view: string,
) {
  const latest = useRef({ refresh, view });
  useEffect(() => {
    latest.current = { refresh, view };
  }, [refresh, view]);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const run = async () => {
      if (document.visibilityState === "visible") {
        const started = latest.current;
        const isCurrent = () => !stopped && latest.current.view === started.view;
        // A failed refresh keeps what is on the screen and tries again.
        await started.refresh(isCurrent).catch(() => {});
      }
      if (!stopped) timer = setTimeout(run, intervalMs);
    };
    timer = setTimeout(run, intervalMs);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [intervalMs]);
}
