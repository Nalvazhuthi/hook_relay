"use client";

import { useEffect } from "react";

/** Applies the theme chosen in Settings. Without one, the system theme applies. */
export function useSavedTheme() {
  useEffect(() => {
    const saved = localStorage.getItem("hookrelay_theme");
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    if (saved === "dark" || saved === "light") root.classList.add(saved);
  }, []);
}
