import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { createUser, makeSessionToken, sessionCookieName } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const { email, password, fullName, firm } = await req.json();
    if (!email || !password || !fullName || String(password).length < 6) {
      return NextResponse.json({ error: "invalid_input" }, { status: 400 });
    }
    const db = getDb();
    const exists = db.prepare("SELECT id FROM users WHERE email = ?").get(String(email).trim().toLowerCase());
    if (exists) return NextResponse.json({ error: "email_taken" }, { status: 409 });

    const id = createUser(String(email), String(fullName), String(firm ?? ""), String(password));
    const res = NextResponse.json({ ok: true });
    res.cookies.set(sessionCookieName(), makeSessionToken(id), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 7 * 24 * 3600,
    });
    return res;
  } catch (e) {
    console.error("register error", e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
