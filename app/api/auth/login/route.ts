import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyPassword, makeSessionToken, sessionCookieName } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const { email, password } = await req.json();
    const db = getDb();
    const user = db
      .prepare("SELECT id, password_hash FROM users WHERE email = ?")
      .get(String(email ?? "").trim().toLowerCase()) as { id: string; password_hash: string } | undefined;
    if (!user || !verifyPassword(String(password ?? ""), user.password_hash)) {
      return NextResponse.json({ error: "invalid_credentials" }, { status: 401 });
    }
    const res = NextResponse.json({ ok: true });
    res.cookies.set(sessionCookieName(), makeSessionToken(user.id), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 7 * 24 * 3600,
    });
    return res;
  } catch (e) {
    console.error("login error", e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
