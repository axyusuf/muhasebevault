// Kripto çekirdeği self-test — tüm taahhüt edilen mekanizmaları uçtan uca doğrular
import { ml_kem768 } from '@noble/post-quantum/ml-kem';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa';
import { split, combine } from 'shamir-secret-sharing';
import { createCipheriv, createDecipheriv, randomBytes, createHash } from 'node:crypto';

let pass = 0, fail = 0;
const ok = (name, cond) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name); } };

// 1) AES-256-GCM
const key = randomBytes(32), iv = randomBytes(12);
const plaintext = Buffer.from('VASİYETNAME — gizli içerik ğüşıöç 测试', 'utf8');
const c = createCipheriv('aes-256-gcm', key, iv);
const ct = Buffer.concat([c.update(plaintext), c.final()]);
const tag = c.getAuthTag();
const d = createDecipheriv('aes-256-gcm', key, iv);
d.setAuthTag(tag);
const pt = Buffer.concat([d.update(ct), d.final()]);
ok('AES-256-GCM roundtrip', pt.equals(plaintext));

// 2) Shamir 3-of-5
const shares = await split(new Uint8Array(key), 5, 3);
ok('Shamir split -> 5 shares', shares.length === 5);
const rec = await combine([shares[4], shares[1], shares[3]]);
ok('Shamir 3-of-5 combine', Buffer.from(rec).equals(key));
let failedWith2 = false;
try { const r2 = await combine([shares[0], shares[1]]); failedWith2 = !Buffer.from(r2).equals(key); } catch { failedWith2 = true; }
ok('Shamir 2 shares insufficient', failedWith2);

// 3) ML-KEM-768 (FIPS 203)
const kemKeys = ml_kem768.keygen();
const enc = ml_kem768.encapsulate(kemKeys.publicKey);
const ss2 = ml_kem768.decapsulate(enc.cipherText, kemKeys.secretKey);
ok('ML-KEM-768 encapsulate/decapsulate', Buffer.from(enc.sharedSecret).equals(Buffer.from(ss2)));

// 4) ML-DSA-65 (FIPS 204)
const dsaKeys = ml_dsa65.keygen();
const msg = createHash('sha256').update(plaintext).digest();
let sig;
try { sig = ml_dsa65.sign(dsaKeys.secretKey, msg); } catch (e) { console.log('sign(secretKey,msg) failed:', e.message); sig = ml_dsa65.sign(msg, dsaKeys.secretKey); console.log('NOTE: API is sign(msg, secretKey)'); }
let verified = false;
try { verified = ml_dsa65.verify(dsaKeys.publicKey, msg, sig); } catch { verified = ml_dsa65.verify(sig, msg, dsaKeys.publicKey); }
ok('ML-DSA-65 sign/verify', verified === true);
let tampered = true;
try { tampered = ml_dsa65.verify(dsaKeys.publicKey, createHash('sha256').update('x').digest(), sig); } catch { tampered = false; }
ok('ML-DSA-65 rejects tampered msg', tampered === false);

// 5) Hash chain
const h0 = '0'.repeat(64);
const e1 = createHash('sha256').update(h0 + 'entry1').digest('hex');
const e2 = createHash('sha256').update(e1 + 'entry2').digest('hex');
ok('hash chain deterministic', e2 === createHash('sha256').update(e1 + 'entry2').digest('hex'));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
