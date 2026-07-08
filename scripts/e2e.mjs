// Uçtan uca API testi: kayıt → dosya mühürle → yanlış kodla dene → doğru kodlarla aç → belgeyi doğrula → sayfaları kontrol et
const BASE = "http://localhost:3600";
let cookie = "";
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) { pass++; console.log("PASS", name); } else { fail++; console.log("FAIL", name, extra); } };

async function req(path, opts = {}) {
  const res = await fetch(BASE + path, { ...opts, headers: { ...(opts.headers || {}), cookie }, redirect: "manual" });
  const setc = res.headers.getSetCookie?.() ?? [];
  for (const c of setc) {
    const kv = c.split(";")[0];
    if (kv.startsWith("mvault_session=")) cookie = kv;
  }
  return res;
}

const email = `test${Date.now()}@kgmp.test`;

// 1) Kayıt
let r = await req("/api/auth/register", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email, password: "sifre123", fullName: "Av. Test Kullanıcı", firm: "Test Hukuk Bürosu" }),
});
ok("register 200", r.status === 200, String(r.status));
ok("session cookie set", cookie.includes("mvault_session="));

// 2) Dosya oluştur + mühürle
const willText = "VASİYETNAME\n\nBen, Ahmet Yılmaz, tüm mal varlığımın %60'ını kızım Ayşe'ye, %40'ını oğlum Mehmet'e bırakıyorum.\nÖzel karakter testi: ğüşıöçİĞÜŞÖÇ";
const fd = new FormData();
fd.set("title", "Yılmaz Ailesi Miras Dosyası");
fd.set("testatorName", "Ahmet Yılmaz");
fd.set("notes", "E2E test dosyası");
fd.set("heirs", JSON.stringify([
  { fullName: "Ayşe Yılmaz", relation: "Kızı", email: "ayse@test.com", sharePercent: 60 },
  { fullName: "Mehmet Yılmaz", relation: "Oğlu", email: "mehmet@test.com", sharePercent: 40 },
]));
fd.set("willText", willText);
r = await req("/api/cases", { method: "POST", body: fd });
const seal = await r.json();
ok("seal 200", r.status === 200, JSON.stringify(seal).slice(0, 200));
ok("3 approval codes", seal.approvalCodes?.length === 3);
ok("5 share fingerprints", seal.shareFingerprints?.length === 5);
const caseId = seal.caseId;

// 3) Mühürlüyken belge erişimi reddedilmeli
r = await req(`/api/cases/${caseId}/document`);
ok("document blocked while sealed (403)", r.status === 403, String(r.status));

// 4) Yanlış kodlarla açılış reddedilmeli
r = await req(`/api/cases/${caseId}/open`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ codes: ["NTR-XXXX-XXXX", "AVK-YYYY-YYYY"] }),
});
ok("wrong codes rejected (403)", r.status === 403, String(r.status));

// 5) Tek doğru kod yetmemeli
r = await req(`/api/cases/${caseId}/open`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ codes: [seal.approvalCodes[0].code, "AVK-YYYY-YYYY"] }),
});
ok("single code rejected (403)", r.status === 403, String(r.status));

// 5b) Aynı kod iki kez — tek onaycı sayılmalı
r = await req(`/api/cases/${caseId}/open`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ codes: [seal.approvalCodes[0].code, seal.approvalCodes[0].code] }),
});
ok("duplicate same code rejected (403)", r.status === 403, String(r.status));

// 6) 2 doğru kodla açılış
r = await req(`/api/cases/${caseId}/open`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ codes: [seal.approvalCodes[0].code, seal.approvalCodes[2].code] }),
});
ok("open with 2 valid codes (200)", r.status === 200, await r.text().catch(() => ""));

// 7) Belge deşifre — içerik birebir aynı mı
r = await req(`/api/cases/${caseId}/document`);
const decrypted = await r.text();
ok("document decrypts (200)", r.status === 200, String(r.status));
// multipart form metin alanlarında LF→CRLF normalizasyonu standart (RFC 7578); içerik karşılaştırması satır sonundan bağımsız
const norm = (s) => s.replace(/\r\n/g, "\n");
ok("decrypted content matches exactly", norm(decrypted) === norm(willText),
  norm(decrypted) === norm(willText) ? "" : JSON.stringify({ got: decrypted.slice(0, 80), want: willText.slice(0, 80) }));

// 8) Tekrar açma reddedilmeli
r = await req(`/api/cases/${caseId}/open`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ codes: [seal.approvalCodes[0].code, seal.approvalCodes[1].code] }),
});
ok("re-open rejected (400)", r.status === 400, String(r.status));

// 9) Sayfalar render oluyor mu
for (const p of ["/dashboard", `/cases/${caseId}`, `/cases/${caseId}/report`]) {
  r = await req(p);
  const html = await r.text();
  ok(`page ${p} 200`, r.status === 200, String(r.status));
  if (p.endsWith("/report")) {
    ok("report: chain verified", html.includes("DOĞRULANDI") || html.includes("VERIFIED"), "");
    ok("report: no broken chain", !html.includes("KIRIK") && !html.includes("BROKEN"));
  }
}

// 10) Yetkisiz erişim: cookie'siz dosya görülmemeli
const saved = cookie; cookie = "";
r = await req(`/api/cases/${caseId}/document`);
ok("unauthorized blocked (401)", r.status === 401, String(r.status));
cookie = saved;

// 11) Başka kullanıcı erişememeli
cookie = "";
await req("/api/auth/register", {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: `other${Date.now()}@kgmp.test`, password: "sifre123", fullName: "Başka Avukat", firm: "" }),
});
r = await req(`/api/cases/${caseId}/document`);
ok("other user blocked (404)", r.status === 404, String(r.status));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
