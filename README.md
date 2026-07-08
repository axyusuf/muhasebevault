# MuhasebeVault / QuantumLedger Vault

**Kuantum-Dirençli Mali Arşiv Kasası** — SMMM / mali müşavirler için e-defter, fatura ve beyanname arşivlerini NIST onaylı post-kuantum kriptografiyle mühürleyen SaaS. 10 yıllık yasal saklama süresi boyunca değiştirilemez, çok taraflı onayla açılır.

KGMP (miras_hukuku/platform) çekirdeğinin mali müşavir dikeyine klonudur — aynı kanıtlanmış kripto motoru, farklı alan/marka.

## Çalıştırma

- **Başlat:** `MUHASEBEVAULT_BASLAT.bat` → http://localhost:3600 (ilk çalıştırmada build yapar)
- Dev: `npm run dev` (port 3600)
- Test: `node scripts\crypto-selftest.mjs` (kripto, 8) + sunucu açıkken `node scripts\e2e.mjs` (uçtan uca, 20)

## Stack

Next.js 16 App Router + better-sqlite3@11 + `@noble/post-quantum` + `shamir-secret-sharing`.
DB: `data\muhasebevault.db` (WAL). Cookie'ler: `mvault_session`, `mvault_lang`.

## Akış

kayıt → arşiv mühürle (AES-256-GCM + Shamir 3-of-5 + ML-KEM-768 zarf + ML-DSA-65 imza) →
tek seferlik 3 onay kodu (SMMM / Mükellef / YMM) → 2-of-3 kodla açılış →
deşifre + hash-zincirli imzalı denetim kaydı → yazdırılabilir **Adli Rapor** (`/cases/[id]/report`).

## ⚠ KRİTİK

`.env.local` içindeki `APP_MASTER_KEY` kaybolursa mühürlü arşivler AÇILAMAZ — yedekle.
Bu dosya git'e girmemeli.

## Satış dili (dürüstlük çerçevesi)

- ✅ "NIST onaylı post-kuantum / kuantum-dirençli kriptografi (FIPS 203/204)", "anahtar 5 parçaya bölünür, 3'süz açılmaz", "değiştirilemez imzalı denetim zinciri + adli rapor", "10 yıllık yasal saklama".
- ❌ "QKD / dolanıklık / fizik yasalarıyla dinleme tespiti" — bu yazılımda fiziksel donanım YOK, iddia etme.

## Outreach

`Desktop\yapay zeka\outreach-otomasyon\kuantum-tarama-kampanya.js` mali müşavir (accountant) nişini
zaten hedefliyor; bu ürünün satış kancası oradaki PQC tarama raporu.
