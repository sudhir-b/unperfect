import { appendFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { isUnlocked } from "@/lib/auth";

// Saves a stream's timeline, so a take's lines and timing can be checked afterwards, behind the
// passcode. Its video and whole-run files are development only: they're large, and the production
// server is reachable from the internet.
export async function POST(req: NextRequest) {
  if (!isUnlocked(req)) return NextResponse.json({ error: "locked" }, { status: 401 });
  const name = req.nextUrl.searchParams.get("name") ?? "";
  if (!/^[\w.-]{1,120}\.(webm|mp4|json|ndjson)$/.test(name)) return NextResponse.json({ error: "bad name" }, { status: 400 });
  if (process.env.NODE_ENV !== "development" && !(name.endsWith(".ndjson") && req.nextUrl.searchParams.has("append"))) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const dir = path.join(process.cwd(), ".recordings");
  await mkdir(dir, { recursive: true });
  // `append` adds to the file, for a timeline saved one event at a time.
  const save = req.nextUrl.searchParams.has("append") ? appendFile : writeFile;
  await save(path.join(dir, name), Buffer.from(await req.arrayBuffer()));
  return NextResponse.json({ saved: name });
}
