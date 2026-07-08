import { scryptSync, randomBytes, timingSafeEqual, createHmac, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { getDb } from "./db";

const COOKIE = "mvault_session";

function sessionSecret(): Buffer {
  const hex = process.env.SESSION_SECRET;
  if (!hex) throw new Error("SESSION_SECRET eksik (.env.local)");
  return Buffer.from(hex, "hex");
}

export function hashPassword(pw: string): string {
  const salt = randomBytes(16);
  const h = scryptSync(pw, salt, 32);
  return `${salt.toString("hex")}:${h.toString("hex")}`;
}

export function verifyPassword(pw: string, stored: string): boolean {
  const [saltHex, hHex] = stored.split(":");
  const h = scryptSync(pw, Buffer.from(saltHex, "hex"), 32);
  return timingSafeEqual(h, Buffer.from(hHex, "hex"));
}

function sign(data: string): string {
  return createHmac("sha256", sessionSecret()).update(data).digest("base64url");
}

export function makeSessionToken(userId: string): string {
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp: Date.now() + 7 * 24 * 3600 * 1000 })).toString(
    "base64url"
  );
  return `${payload}.${sign(payload)}`;
}

export function parseSessionToken(token: string | undefined): string | null {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expect = sign(payload);
  if (sig.length !== expect.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (typeof data.uid !== "string" || Date.now() > data.exp) return null;
    return data.uid;
  } catch {
    return null;
  }
}

export interface SessionUser {
  id: string;
  email: string;
  full_name: string;
  firm: string | null;
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const uid = parseSessionToken(jar.get(COOKIE)?.value);
  if (!uid) return null;
  const db = getDb();
  const user = db.prepare("SELECT id, email, full_name, firm FROM users WHERE id = ?").get(uid) as
    | SessionUser
    | undefined;
  return user ?? null;
}

export function sessionCookieName(): string {
  return COOKIE;
}

export function createUser(email: string, fullName: string, firm: string, password: string): string {
  const db = getDb();
  const id = randomUUID();
  db.prepare("INSERT INTO users (id, email, full_name, firm, password_hash) VALUES (?, ?, ?, ?, ?)").run(
    id,
    email.trim().toLowerCase(),
    fullName.trim(),
    firm.trim() || null,
    hashPassword(password)
  );
  return id;
}
