import { tick } from "@/lib/engine";

// A scheduler calls this every few minutes. It builds lists, locks rounds at the deadline and settles them at the end.
export async function POST(request: Request) {
  // With a secret set, the caller must send it. Without one the route is open in development and shut in production.
  const secret = process.env.TICK_SECRET;
  const allowed = secret ? request.headers.get("authorization") === `Bearer ${secret}` : process.env.NODE_ENV !== "production";
  if (!allowed) return new Response("Not allowed", { status: 401 });
  try {
    return Response.json({ done: await tick({ rebuild: new URL(request.url).searchParams.has("rebuild") }) });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "failed" }, { status: 502 });
  }
}
