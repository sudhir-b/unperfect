import { NextRequest, NextResponse } from "next/server";
import { isUnlocked } from "@/lib/auth";

// Only the Director session handshake is proxied; nothing else can spend against the fal key.
const ALLOWED_PATHS = new Set(["/ice", "/session", "/session/heartbeat"]);
const APP_ID = "minimax/h3-max/director";

export const maxDuration = 120;

export async function POST(req: NextRequest) {
  if (!isUnlocked(req)) return NextResponse.json({ error: "locked" }, { status: 401 });
  const key = process.env.FAL_KEY;
  if (!key) return NextResponse.json({ error: "FAL_KEY missing" }, { status: 503 });

  let target: URL;
  try {
    target = new URL(req.headers.get("x-fal-target-url") ?? "");
  } catch {
    return NextResponse.json({ error: "bad target" }, { status: 400 });
  }
  if (target.origin !== "https://wma.fal.run" || !ALLOWED_PATHS.has(target.pathname) || target.search || target.username || target.password) {
    return NextResponse.json({ error: "target not allowed" }, { status: 403 });
  }

  const body = await req.text();
  if (target.pathname !== "/session/heartbeat") {
    const appId = (() => { try { return JSON.parse(body).app_id; } catch { return null; } })();
    if (appId !== APP_ID) return NextResponse.json({ error: "app not allowed" }, { status: 403 });
  }

  const upstream = await fetch(target, {
    method: "POST",
    redirect: "error",
    headers: { Authorization: `Key ${key}`, "Content-Type": "application/json" },
    body,
    signal: AbortSignal.timeout(110_000),
  }).catch(() => null);
  if (!upstream) return NextResponse.json({ error: "could not reach Director" }, { status: 502 });
  return new NextResponse(await upstream.text(), { status: upstream.status, headers: { "Content-Type": "application/json" } });
}
