"use client";

import { useEffect, useState } from "react";
import { reminders } from "@/app/actions";
import { Icon } from "@/components/icons";
import { button } from "@/components/ui";
import { inAppBrowser } from "@/components/wallet";

// Reminders for this browser: a day and two hours before picks close, sent only when the player has not entered yet,
// and one at Wednesday halftime. The browser asks for permission only after a tap on "Remind me".

type State = "checking" | "off" | "busy" | "on" | "blocked" | "inapp" | "iphone" | "unsupported";

const key = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function current(publicKey: string): Promise<State> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !publicKey) {
    if (inAppBrowser()) return "inapp";
    // Safari on iPhone offers notifications only to a site added to the home screen.
    return /iPhone|iPad/.test(navigator.userAgent) ? "iphone" : "unsupported";
  }
  if (Notification.permission === "denied") return "blocked";
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  return sub ? "on" : "off";
}

const SAY: Record<State, string> = {
  checking: "",
  off: "Before picks close and at halftime.",
  busy: "Before picks close and at halftime.",
  on: "On for this browser.",
  blocked: "Blocked. Allow notifications in site settings, then reload.",
  inapp: "Open circe in Chrome to get reminders.",
  iphone: "Tap Share, Add to Home Screen, then open it there.",
  unsupported: "This browser cannot show reminders.",
};

/** The reminder switch. `compact` shows only the button, and only while reminders are off. */
export function Reminders({ publicKey, compact }: { publicKey: string; compact?: boolean }) {
  const [state, setState] = useState<State>("checking");
  const [error, setError] = useState("");
  useEffect(() => {
    current(publicKey).then(setState, () => setState("unsupported"));
  }, [publicKey]);

  async function on() {
    setError("");
    setState("busy");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") return setState(permission === "denied" ? "blocked" : "off");
      const registration = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const sub =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key(publicKey) }));
      const saved = await reminders(sub.endpoint, true);
      if (saved.error) {
        await sub.unsubscribe();
        setError(saved.error);
        return setState("off");
      }
      setState("on");
    } catch {
      setError("Could not turn reminders on. Try again, or use Chrome.");
      setState("off");
    }
  }

  async function off() {
    setError("");
    setState("busy");
    const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
    if (sub) {
      await reminders(sub.endpoint, false);
      await sub.unsubscribe();
    }
    setState("off");
  }

  const problem = error && (
    <p role="alert" className="mt-2 text-[14px] font-semibold text-down">
      {error}
    </p>
  );

  if (compact) {
    if (state !== "off" && state !== "busy") return null;
    return (
      <>
        {/* Quieter than the card's own button: an extra, not the next step. */}
        <button type="button" onClick={on} disabled={state === "busy"} className="mt-2 flex min-h-11 items-center gap-2 text-[15px] font-semibold text-volt disabled:text-soft">
          <Icon name="clock" size={18} />
          Remind me at deadlines and halftime
        </button>
        {problem}
      </>
    );
  }

  return (
    <div aria-live="polite">
      <p className="mt-1 text-[14px] text-soft">{SAY[state]}</p>
      {(state === "off" || state === "busy") && (
        <button type="button" onClick={on} disabled={state === "busy"} className={`mt-3 ${button.primary}`}>
          Remind me
        </button>
      )}
      {state === "on" && (
        <button type="button" onClick={off} className={`mt-3 w-full ${button.secondary}`}>
          Stop reminders
        </button>
      )}
      {problem}
    </div>
  );
}
