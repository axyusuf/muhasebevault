import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  createHash,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { ml_kem768 } from "@noble/post-quantum/ml-kem";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa";
import { split, combine } from "shamir-secret-sharing";
import type Database from "better-sqlite3";

// ---------- temel yardımcılar ----------

export function masterKey(): Buffer {
  const hex = process.env.APP_MASTER_KEY;
  if (!hex || hex.length !== 64) throw new Error("APP_MASTER_KEY eksik veya geçersiz (.env.local)");
  return Buffer.from(hex, "hex");
}

export function sha256hex(data: Buffer | string): string {
  return createHash("sha256").update(data).digest("hex");
}

export interface AesBox {
  iv: string; // base64
  ct: string; // base64
  tag: string; // base64
}

export function aesEncrypt(key: Buffer, plain: Buffer): AesBox {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([c.update(plain), c.final()]);
  return { iv: iv.toString("base64"), ct: ct.toString("base64"), tag: c.getAuthTag().toString("base64") };
}

export function aesDecrypt(key: Buffer, box: AesBox): Buffer {
  const d = createDecipheriv("aes-256-gcm", key, Buffer.from(box.iv, "base64"));
  d.setAuthTag(Buffer.from(box.tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(box.ct, "base64")), d.final()]);
}

// Master key ile sarmalama — "iv.ct.tag" tek string
export function wrap(plain: Buffer): string {
  const b = aesEncrypt(masterKey(), plain);
  return `${b.iv}.${b.ct}.${b.tag}`;
}

export function unwrap(s: string): Buffer {
  const [iv, ct, tag] = s.split(".");
  return aesDecrypt(masterKey(), { iv, ct, tag });
}

// ---------- onay kodları ----------

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // karışan karakterler yok (I,L,O,0,1)

export function generateApprovalCode(prefix: string): string {
  const bytes = randomBytes(8);
  let s = "";
  for (let i = 0; i < 8; i++) s += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return `${prefix}-${s.slice(0, 4)}-${s.slice(4)}`;
}

export function hashCode(code: string): string {
  const salt = randomBytes(16);
  const h = scryptSync(code.trim().toUpperCase(), salt, 32);
  return `${salt.toString("hex")}:${h.toString("hex")}`;
}

export function verifyCode(code: string, stored: string): boolean {
  const [saltHex, hHex] = stored.split(":");
  const h = scryptSync(code.trim().toUpperCase(), Buffer.from(saltHex, "hex"), 32);
  return timingSafeEqual(h, Buffer.from(hHex, "hex"));
}

// ---------- denetim zinciri (hash-chained + ML-DSA imzalı) ----------

export const GENESIS = "0".repeat(64);

export function appendAudit(
  db: Database.Database,
  caseId: string,
  action: string,
  actor: string,
  details: string,
  dsaSecret: Uint8Array
): void {
  const last = db
    .prepare("SELECT seq, hash FROM audit_log WHERE case_id = ? ORDER BY seq DESC LIMIT 1")
    .get(caseId) as { seq: number; hash: string } | undefined;
  const seq = (last?.seq ?? 0) + 1;
  const prevHash = last?.hash ?? GENESIS;
  const ts = new Date().toISOString();
  const payload = `${caseId}|${seq}|${action}|${actor}|${details}|${ts}`;
  const hash = sha256hex(prevHash + payload);
  const signature = Buffer.from(ml_dsa65.sign(dsaSecret, Buffer.from(hash, "hex"))).toString("base64");
  db.prepare(
    `INSERT INTO audit_log (case_id, seq, action, actor, details, ts, prev_hash, hash, signature)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(caseId, seq, action, actor, details, ts, prevHash, hash, signature);
}

export interface AuditRow {
  seq: number;
  action: string;
  actor: string;
  details: string;
  ts: string;
  prev_hash: string;
  hash: string;
  signature: string;
}

export function verifyAuditChain(
  rows: AuditRow[],
  caseId: string,
  dsaPublicB64: string
): { valid: boolean; brokenAt: number | null } {
  const pub = Buffer.from(dsaPublicB64, "base64");
  let prev = GENESIS;
  for (const r of rows) {
    const payload = `${caseId}|${r.seq}|${r.action}|${r.actor}|${r.details}|${r.ts}`;
    const expect = sha256hex(prev + payload);
    if (r.prev_hash !== prev || r.hash !== expect) return { valid: false, brokenAt: r.seq };
    const sigOk = ml_dsa65.verify(pub, Buffer.from(r.hash, "hex"), Buffer.from(r.signature, "base64"));
    if (!sigOk) return { valid: false, brokenAt: r.seq };
    prev = r.hash;
  }
  return { valid: true, brokenAt: null };
}

// ---------- mühürleme / açma ----------

export const CUSTODIANS = [
  "custodian_notary",
  "custodian_lawyer",
  "custodian_heir_rep",
  "custodian_backup1",
  "custodian_backup2",
] as const;

export const APPROVER_ROLES = [
  { key: "approver_notary", prefix: "NTR" },
  { key: "approver_lawyer", prefix: "AVK" },
  { key: "approver_court", prefix: "MHK" },
] as const;

export interface SealResult {
  dataKey: Buffer;
  aes: AesBox;
  sha256: string;
  signature: string; // base64, ML-DSA-65
  dsaPublic: string; // base64
  dsaSecretWrapped: string;
  kemPublic: string; // base64
  kemCiphertext: string; // base64
  kemWrappedDataKey: string; // AesBox serileşmiş — KEM shared secret ile
  shares: { idx: number; custodian: string; wrapped: string; fingerprint: string }[];
  approvers: { role: string; code: string; hash: string }[];
}

export async function sealDocument(plain: Buffer): Promise<SealResult> {
  // 1) Veri anahtarı + AES-256-GCM
  const dataKey = randomBytes(32);
  const aes = aesEncrypt(dataKey, plain);
  const sha = sha256hex(plain);

  // 2) ML-DSA-65 (FIPS 204) dosya imza anahtarı
  const dsa = ml_dsa65.keygen(randomBytes(32));
  const signature = Buffer.from(ml_dsa65.sign(dsa.secretKey, Buffer.from(sha, "hex"))).toString("base64");

  // 3) ML-KEM-768 (FIPS 203) kuantum-dirençli anahtar zarfı (escrow)
  const kem = ml_kem768.keygen();
  const enc = ml_kem768.encapsulate(kem.publicKey);
  const kemBox = aesEncrypt(Buffer.from(enc.sharedSecret), dataKey);

  // 4) Shamir 3-of-5 anahtar bölme
  const rawShares = await split(new Uint8Array(dataKey), 5, 3);
  const shares = rawShares.map((s, i) => ({
    idx: i + 1,
    custodian: CUSTODIANS[i],
    wrapped: wrap(Buffer.from(s)),
    fingerprint: sha256hex(Buffer.from(s)).slice(0, 16),
  }));

  // 5) Açılış onay kodları (2-of-3)
  const approvers = APPROVER_ROLES.map((r) => {
    const code = generateApprovalCode(r.prefix);
    return { role: r.key, code, hash: hashCode(code) };
  });

  return {
    dataKey,
    aes,
    sha256: sha,
    signature,
    dsaPublic: Buffer.from(dsa.publicKey).toString("base64"),
    dsaSecretWrapped: wrap(Buffer.from(dsa.secretKey)),
    kemPublic: Buffer.from(kem.publicKey).toString("base64"),
    kemCiphertext: Buffer.from(enc.cipherText).toString("base64"),
    kemWrappedDataKey: `${kemBox.iv}.${kemBox.ct}.${kemBox.tag}`,
    shares,
    approvers,
  };
}

export async function reconstructDataKey(wrappedShares: string[]): Promise<Buffer> {
  if (wrappedShares.length < 3) throw new Error("En az 3 anahtar parçası gerekli");
  const parts = wrappedShares.slice(0, 3).map((w) => new Uint8Array(unwrap(w)));
  return Buffer.from(await combine(parts));
}

export function verifyDocumentSignature(sha256Hex: string, signatureB64: string, dsaPublicB64: string): boolean {
  return ml_dsa65.verify(
    Buffer.from(dsaPublicB64, "base64"),
    Buffer.from(sha256Hex, "hex"),
    Buffer.from(signatureB64, "base64")
  );
}
