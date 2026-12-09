import { NextRequest, NextResponse } from "next/server";
import { COOKIE, isUnlocked, passToken } from "@/lib/auth";

export async function GET(req: NextRequest) {
  return NextResponse.json({ unlocked: isUnlocked(req) });
}

export async function POST(req: NextRequest) {
  const { passcode } = await req.json().catch(() => ({ passcode: "" }));
  const token = passToken();
  if (!token || typeof passcode !== "string" || passcode.trim() !== process.env.DEMO_PASSCODE) {
    return NextResponse.json({ unlocked: false }, { status: 401 });
  }
  const res = NextResponse.json({ unlocked: true });
  res.cookies.set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 30, path: "/" });
  return res;
}
