"use client";

import { useEffect } from "react";

/**
 * Sections arrive in order on the first page of a visit. After that the entrance is switched off, so moving between
 * tabs is instant. The flight of the picks is not part of this: it replays, because it shows the result.
 */
export function EntranceOnce() {
  useEffect(() => {
    const html = document.documentElement;
    if (sessionStorage.getItem("lb-seen")) return void html.classList.add("seen");
    const timer = setTimeout(() => {
      sessionStorage.setItem("lb-seen", "1");
      html.classList.add("seen");
    }, 1500);
    return () => clearTimeout(timer);
  }, []);
  return null;
}
