"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * While a week is live, fetch the latest scores every minute the page is on screen. Prices move; the page should too.
 * With Data Saver on, every five minutes: each refresh downloads the page again.
 */
export function LiveRefresh({ seconds = 60 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, seconds * (saveData ? 5 : 1) * 1000);
    return () => clearInterval(timer);
  }, [router, seconds]);
  return null;
}
