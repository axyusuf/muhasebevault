import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { sealDocument, appendAudit, unwrap } from "@/lib/crypto";

const MAX_FILE = 5 * 1024 * 1024;

interface HeirInput {
  fullName: string;
  relation?: string;
  email?: string;
  sharePercent?: number;
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  try {
    const form = await req.formData();
    const title = String(form.get("title") ?? "").trim();
    const testatorName = String(form.get("testatorName") ?? "").trim();
    const notes = String(form.get("notes") ?? "").trim();
    const heirs: HeirInput[] = JSON.parse(String(form.get("heirs") ?? "[]"));
    const willText = String(form.get("willText") ?? "").trim();
    const file = form.get("file") as File | null;

    if (!title || !testatorName) return NextResponse.json({ error: "invalid_input" }, { status: 400 });
    if (!willText && !(file && file.size > 0)) return NextResponse.json({ error: "no_content" }, { status: 400 });
    if (file && file.size > MAX_FILE) return NextResponse.json({ error: "file_too_large" }, { status: 400 });

    let plain: Buffer;
    let filename: string;
    let mime: string;
    if (file && file.size > 0) {
      plain = Buffer.from(await file.arrayBuffer());
      filename = file.name || "vasiyetname.bin";
      mime = file.type || "application/octet-stream";
    } else {
      plain = Buffer.from(willText, "utf8");
      filename = "vasiyetname.txt";
      mime = "text/plain; charset=utf-8";
    }

    const seal = await sealDocument(plain);
    const db = getDb();
    const caseId = randomUUID();
    const docId = randomUUID();

    const insertAll = db.transaction(() => {
      db.prepare(
        `INSERT INTO cases (id, owner_id, title, testator_name, notes, status,
          dsa_public, dsa_secret_wrapped, kem_public, kem_ciphertext, kem_wrapped_datakey)
         VALUES (?, ?, ?, ?, ?, 'sealed', ?, ?, ?, ?, ?)`
      ).run(
        caseId,
        user.id,
        title,
        testatorName,
        notes || null,
        seal.dsaPublic,
        seal.dsaSecretWrapped,
        seal.kemPublic,
        seal.kemCiphertext,
        seal.kemWrappedDataKey
      );

      db.prepare(
        `INSERT INTO documents (id, case_id, filename, mime, size, ciphertext, iv, tag, sha256_plain, signature)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        docId,
        caseId,
        filename,
        mime,
        plain.length,
        Buffer.from(seal.aes.ct, "base64"),
        seal.aes.iv,
        seal.aes.tag,
        seal.sha256,
        seal.signature
      );

      const heirStmt = db.prepare(
        "INSERT INTO heirs (id, case_id, full_name, relation, email, share_percent) VALUES (?, ?, ?, ?, ?, ?)"
      );
      for (const h of heirs) {
        if (!h.fullName?.trim()) continue;
        heirStmt.run(randomUUID(), caseId, h.fullName.trim(), h.relation ?? null, h.email ?? null, h.sharePercent ?? null);
      }

      const shareStmt = db.prepare(
        "INSERT INTO key_shares (id, case_id, idx, custodian, share_wrapped) VALUES (?, ?, ?, ?, ?)"
      );
      for (const s of seal.shares) shareStmt.run(randomUUID(), caseId, s.idx, s.custodian, s.wrapped);

      const apprStmt = db.prepare(
        "INSERT INTO approvers (id, case_id, role_label, code_hash) VALUES (?, ?, ?, ?)"
      );
      for (const a of seal.approvers) apprStmt.run(randomUUID(), caseId, a.role, a.hash);

      const dsaSecret = new Uint8Array(unwrap(seal.dsaSecretWrapped));
      appendAudit(db, caseId, "CASE_CREATED", user.email, `title=${title}; testator=${testatorName}`, dsaSecret);
      appendAudit(db, caseId, "DOCUMENT_SEALED", "system", `sha256=${seal.sha256}; algo=AES-256-GCM+ML-KEM-768; sig=ML-DSA-65`, dsaSecret);
      appendAudit(db, caseId, "SHARES_DISTRIBUTED", "system", `scheme=Shamir 3-of-5; custodians=${seal.shares.map((s) => s.custodian).join(",")}`, dsaSecret);
      appendAudit(db, caseId, "APPROVERS_ASSIGNED", "system", "threshold=2-of-3 (notary, lawyer, court)", dsaSecret);
    });
    insertAll();

    return NextResponse.json({
      ok: true,
      caseId,
      approvalCodes: seal.approvers.map((a) => ({ role: a.role, code: a.code })),
      shareFingerprints: seal.shares.map((s) => ({ custodian: s.custodian, idx: s.idx, fingerprint: s.fingerprint })),
      sha256: seal.sha256,
    });
  } catch (e) {
    console.error("case create error", e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
