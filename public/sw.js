// longball's service worker. It only shows reminders: no fetch handler and no cache, so every page is always fresh
// from the server. A push arrives with no message; what it says is decided here from the open round alone, so it
// works the same on a phone that has been signed out.

/**
 * Before a deadline the reminder is about picking. Earlier in the week, more than half a round before the next
 * deadline, the only push the server sends is the halftime one, about the week in play. Halving the round's own
 * length keeps the rule right for short rehearsal rounds as well as real weeks.
 */
function message({ now, round }) {
  const left = round.deadline - now;
  if (left > (round.ends_at - round.deadline) / 2) {
    return { kind: "halftime", title: `Week ${round.id - 1} halftime`, body: "See where your five stand.", url: "/" };
  }
  const hours = Math.max(1, Math.round(left / 3600));
  return {
    kind: "deadline",
    title: `Week ${round.id} closes in ${hours} hour${hours === 1 ? "" : "s"}`,
    body: "Pick your five before Sunday 18:00, Lagos time.",
    url: "/pick",
  };
}

self.addEventListener("push", (event) => {
  event.waitUntil(
    (async () => {
      let m = { kind: "deadline", title: "longball", body: "Your week on longball.", url: "/" };
      try {
        m = message(await (await fetch("/api/round")).json());
      } catch {
        // The fixed text above still goes out: a push must always show a notification.
      }
      await self.registration.showNotification(m.title, { body: m.body, icon: "/icon-192.png", tag: m.kind, data: { url: m.url } });
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(event.notification.data?.url ?? "/"));
});
