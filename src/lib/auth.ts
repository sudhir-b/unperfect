import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";

export const COOKIE = "unperfect_pass";

export function passToken() {
  const pass = process.env.DEMO_PASSCODE;
  if (!pass) return null;
  return createHash("sha256").update(`unperfect:${pass}`).digest("hex");
}

export function isUnlocked(req: NextRequest) {
  const token = passToken();
  return !!token && req.cookies.get(COOKIE)?.value === token;
}
