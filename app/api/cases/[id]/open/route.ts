import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import {
  appendAudit,
  reconstructDataKey,
  verifyCode,
  aesDecrypt,
  sha256hex,
  verifyDocumentSignature,
  wrap,
  unwrap,
} from "@/lib/crypto";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;

  try {
    const body = await req.json();
    const codes: string[] = Array.isArray(body.codes) ? body.codes.map((c: unknown) => String(c).trim()) : [];
    const db = getDb();

    const kase = db
      .prepare("SELECT * FROM cases WHERE id = ? AND owner_id = ?")
      .get(id, user.id) as Record<string, string> | undefined;
    if (!kase) return NextResponse.json({ error: "not_found" }, { status: 404 });
    if (kase.status === "opened") return NextResponse.json({ error: "already_opened" }, { status: 400 });

    const approvers = db
      .prepare("SELECT id, role_label, code_hash FROM approvers WHERE case_id = ?")
      .all(id) as { id: string; role_label: string; code_hash: string }[];

    // Her kod hangi onaycıya ait — en az 2 FARKLI onaycı doğrulanmalı
    const matched = new Map<string, string>(); // approverId -> role
    for (const code of codes) {
      if (!code) continue;
      for (const a of approvers) {
        if (!matched.has(a.id) && verifyCode(code, a.code_hash)) {
          matched.set(a.id, a.role_label);
          break;
        }
      }
    }
    if (matched.size < 2) {
      return NextResponse.json({ error: "invalid_codes" }, { status: 403 });
    }

    const shares = db
      .prepare("SELECT share_wrapped FROM key_shares WHERE case_id = ? ORDER BY idx LIMIT 3")
      .all(id) as { share_wrapped: string }[];
    const dataKey = await reconstructDataKey(shares.map((s) => s.share_wrapped));

    const doc = db
      .prepare("SELECT id, iv, tag, ciphertext, sha256_plain, signature FROM documents WHERE case_id = ?")
      .get(id) as { id: string; iv: string; tag: string; ciphertext: Buffer; sha256_plain: string; signature: string };

    const plain = aesDecrypt(dataKey, {
      iv: doc.iv,
      ct: Buffer.from(doc.ciphertext).toString("base64"),
      tag: doc.tag,
    });
    const shaOk = sha256hex(plain) === doc.sha256_plain;
    const sigOk = verifyDocumentSignature(doc.sha256_plain, doc.signature, kase.dsa_public);
    if (!shaOk || !sigOk) {
      return NextResponse.json({ error: "integrity_failure" }, { status: 500 });
    }

    const dsaSecret = new Uint8Array(unwrap(kase.dsa_secret_wrapped));
    const now = new Date().toISOString();
    const finalize = db.transaction(() => {
      for (const [apprId, role] of matched) {
        db.prepare("UPDATE approvers SET approved_at = ? WHERE id = ?").run(now, apprId);
        appendAudit(db, id, "APPROVAL_GRANTED", role, `verified approval code (${role})`, dsaSecret);
      }
      appendAudit(db, id, "KEY_RECONSTRUCTED", "system", "Shamir 3-of-5: data key reconstructed from 3 shares", dsaSecret);
      appendAudit(db, id, "DOCUMENT_DECRYPTED", user.email, `sha256 verified=${shaOk}; ML-DSA-65 signature verified=${sigOk}`, dsaSecret);
      appendAudit(db, id, "CASE_OPENED", user.email, `opened with ${matched.size}-of-3 approvals`, dsaSecret);
      db.prepare("UPDATE cases SET status = 'opened', opened_at = ?, released_key_wrapped = ? WHERE id = ?").run(
        now,
        wrap(dataKey),
        id
      );
    });
    finalize();

    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("open error", e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
