import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { aesDecrypt, unwrap } from "@/lib/crypto";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const download = new URL(req.url).searchParams.get("download") === "1";

  const db = getDb();
  const kase = db
    .prepare("SELECT status, released_key_wrapped FROM cases WHERE id = ? AND owner_id = ?")
    .get(id, user.id) as { status: string; released_key_wrapped: string | null } | undefined;
  if (!kase) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (kase.status !== "opened" || !kase.released_key_wrapped) {
    return NextResponse.json({ error: "still_sealed" }, { status: 403 });
  }

  const doc = db
    .prepare("SELECT filename, mime, iv, tag, ciphertext FROM documents WHERE case_id = ?")
    .get(id) as { filename: string; mime: string; iv: string; tag: string; ciphertext: Buffer };

  const dataKey = unwrap(kase.released_key_wrapped);
  const plain = aesDecrypt(dataKey, {
    iv: doc.iv,
    ct: Buffer.from(doc.ciphertext).toString("base64"),
    tag: doc.tag,
  });

  return new NextResponse(new Uint8Array(plain), {
    headers: {
      "Content-Type": doc.mime || "application/octet-stream",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(doc.filename)}`,
      "Cache-Control": "no-store",
    },
  });
}
