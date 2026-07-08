# MuhasebeVault — Quantum-Resistant Financial Archive Vault

SaaS that seals e-ledgers, invoices and tax declarations for **CPAs / financial advisors** using NIST-approved **post-quantum cryptography**. Archives stay tamper-proof for the 10-year legal retention period and can only be opened with multi-party approval.

Built on the same proven crypto core as the KGMP inheritance-security platform — different vertical, same engine.

## How it works

```
register → seal archive → one-time approval codes issued to 3 parties (CPA / taxpayer / sworn auditor)
        → open with any 2-of-3 codes → decrypt + hash-chained signed audit log
        → printable Forensic Report (/cases/[id]/report)
```

Sealing pipeline per archive:

1. **AES-256-GCM** encrypts the document
2. The key is split with **Shamir secret sharing (3-of-5)**
3. Each share is wrapped in an **ML-KEM-768** post-quantum envelope (NIST FIPS 203)
4. The package is signed with **ML-DSA-65** (NIST FIPS 204)

No single person can open an archive alone, and documents sealed today stay secure against "harvest now, decrypt later" quantum attacks.

## Stack

- **Next.js 16** (App Router, TypeScript), bilingual UI (TR/EN)
- **better-sqlite3** (WAL) — local, dependency-free persistence
- [`@noble/post-quantum`](https://github.com/paulmillr/noble-post-quantum) — ML-KEM-768 + ML-DSA-65
- [`shamir-secret-sharing`](https://github.com/privy-io/shamir-secret-sharing) — 3-of-5 key splitting

## Run

```bash
npm install
cp .env.example .env.local   # generate a real APP_MASTER_KEY (see file comments)
npm run dev                  # http://localhost:3600
```

Windows one-click: `MUHASEBEVAULT_BASLAT.bat` (builds on first run).

## Tests

```bash
node scripts/crypto-selftest.mjs   # 8 crypto self-tests
node scripts/e2e.mjs               # 20 end-to-end tests (server must be running)
```

## ⚠ Key management

If `APP_MASTER_KEY` in `.env.local` is lost, sealed archives can **never** be opened again. Back it up securely; never commit it.
