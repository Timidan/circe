"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * While a week is live the page refreshes itself. When a number changes, it flashes green if it went up and red if it
 * went down, once, so the eye finds what moved. The new value is already in place; the flash only points at it.
 */
export function Flash({ value, children, className = "" }: { value: number; children: ReactNode; className?: string }) {
  const last = useRef(value);
  const [dir, setDir] = useState<"up" | "down" | null>(null);
  useEffect(() => {
    if (value === last.current) return;
    const next = value > last.current ? "up" : "down";
    last.current = value;
    // Restart the animation even when the same direction repeats.
    const reset = requestAnimationFrame(() => setDir(null));
    const start = requestAnimationFrame(() => requestAnimationFrame(() => setDir(next)));
    return () => {
      cancelAnimationFrame(reset);
      cancelAnimationFrame(start);
    };
  }, [value]);
  return <span className={`${dir ? `flash-${dir}` : ""} rounded-[6px] ${className}`}>{children}</span>;
}
