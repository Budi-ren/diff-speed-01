# BUILD-REPORT — diff-speed-01 (Ronde 3, Rute A: Ren perbaiki v1b langsung)

- **Kompetisi:** make.fun "Diff two texts faster" (`diff-speed-01-run-20261126`), https://make.fun/bounty/diff-speed-01-run-20261126
- **Ronde:** 3 (Rute A + D, Keputusan Owner 28 Nov 2026 19:07 WIB). Builder: Ren langsung (Koordinator R3). Tidak ada agen baru, tidak ada Kilo anonim, tidak ada Pollinations, tidak ada pemanggilan Gemini.
- **Waktu kerja R3:** 28 Nov 2026 19:08–19:42 WIB (perbaikan + validasi + fuzz 500 + audit Copilot + penutupan R12).
- **Deadline kompetisi:** Minggu 29 Nov 2026 13:07 WIB (entries_close 2026-11-29T06:07:00Z).
- **Repo (kosong, belum push):** https://github.com/Budi-ren/diff-speed-01

## Kandidat (FINAL)

| File | sha256 | Ukuran | Status |
|---|---|---|---|
| `solve.js` (= `solve-v1b-fixed2.js`) | `88be189e778f7d915db2a9aecce1862b8954e4df34a4e29f02f4d206fa83081c` | ~11,9 KB | **KANDIDAT FINAL** — 4/4 + fuzz 500/500 + R12 tertutup |
| `solve-v1.js` (fallback v1) | `f647b20f05abe17274be8f96d7f7f24a11c83761397b98cad82add203f1de923` | 6.219 B | UTUH (hash diverifikasi sebelum + sesudah R3) |
| `solve-v1b.js` (asli Kilo R2) | `849c1009cbb586137b2865990f9ae1edad9c957dc7c5c9871587b6cffc192413` | 7.676 B | TIDAK DITIMPA (0/4, klaim Kilo 4/4 terbukti salah 18:52) |
| `solve-v1b-fixed.js` (pendahulu, diaudit) | `777db352ab7a2ac86cb85b314ba1ef607a30c6811aa9eabe80c7e681934d8136` | 10.841 B | 4/4 + fuzz 500/500; digantikan fixed2 karena R12 (lihat bawah) |
| `main.ts` (driver kit) | `410b161b4cdd6c8e269122d2d19612ecb5bfd34e6cc0a849e0dd52bff6e2324b` | 1.579 B | Salinan driver kit, tidak diubah |
| `LICENSE` | MIT, SPDX-License-Identifier: MIT | 1.095 B | — |
| `README.md` | 3 badge make.fun, tanpa placeholder | ~1,6 KB | Klaim kecepatan diperbarui ke 2,05× (fixed2) |
| `.makefun/owner.json` | `{"wallet":"9a7bNDRyFAnFGsa5Tzh7r16FD1YFG7r3QysXe4fGSJt7"}` | 57 B | File klaim (wallet login agen); payout tetap Trust Wallet via delegasi |
| **Total kandidat** | | **~26 KB** (termasuk BUILD-REPORT ini) | Jauh di bawah batas repo 1.048.576 B |

## Perbaikan (v1b → fixed → fixed2) — semua didokumentasikan, diuji independen

1. **(a) Double-push snapshot** — snapshot d yang ditemukan di-push dua kali (di dalam loop-k saat found + lagi setelah loop-k). Perbaiki: tepat satu push penuh (panjang d+1) per d.
2. **(b) d=0 tidak pernah disimpan** — `snapshots[0]` sebenarnya d=1 (indeks meleset satu). Perbaiki: simpan snapshot d=0 (state snake awal, panjang 1, k=0) sebelum loop d, sehingga `snapshots[d]` benar-benar state setelah d edit.
3. **(c) prevK kedalaman salah** — backtrace membandingkan `getSnapX(snapshots, d, …)` (snapshot d saat ini) bukan d-1. Perbaiki: bandingkan snapshot d-1; loop backtrace d=D..1; titik edit eksplisit (editX, editY); snake berjalan mundur ke titik edit.
4. **(d) `reconstructShortestEditPath` tidak terdefinisi** — cabang early-return (sub-input sudah sama) memanggil fungsi yang tidak ada (latent crash). Perbaiki: cabang itu mengembalikan daftar edit kosong `[]`.
5. **(c2) Aturan tie — akar kedua** — setelah 4 cacat diperbaiki, uji pertama tetap 0/4 (header benar tapi isi beda: pola swap INSERT/DELETE di sekitar KEEP). Akar: aturan tie backtrace meleset 1 dari referensi. Referensi (makefun-diff 1.0.0): "the candidate further into the old text, and the deletion when both reach the same point" — byDeletion = V[k-1]+1, byInsertion = V[k+1]; deletion iff byDeletion >= byInsertion. Jadi **insertion iff V[k+1] > V[k-1]+1 (BUKAN V[k+1] > V[k-1])**. Diterapkan di backtrace DAN forward pass (nilai V forward tidak berubah — hanya path yang dicatat yang berubah). Bukti pada swap [A,B]→[B,A]: aturan lama → DELETE,KEEP,INSERT; aturan referensi → INSERT,KEEP,DELETE (= oracle).
6. **(e) R12 — bounds/canRemove/canAdd (audit Copilot, 19:30; diterapkan 19:31–19:32, file fixed2)** — forward pass tidak pernah membuang kandidat yang melampaui ujung teks (makefun-diff: canRemove/canAdd, index.js:100–109); V bisa bernilai N+1 pada diagonal mati dan merambat — belum terbukti aman. Perbaiki di fixed2: deletion valid iff V[k-1] < N; insertion valid iff V[k+1]-(k+1) < M; diagonal tanpa kandidat valid = DEAD (V=-1). Backtrace menjadi liveness-aware (hitung ulang canDel/canIns dari snapshot d-1; bila hanya satu valid, itu yang dipakai; bila keduanya valid, aturan tie (c2); bila tidak ada, throw — fail-loud). Alasan: perbandingan V biasa rusak bila satu sisi dead (-1) dan sisi lain 0 (0 > -1+1 = 0 salah → pilih deletion yang dead). Biaya: ~15% kecepatan vs fixed — harga yang wajar untuk menutup R12.
7. **Lainnya:** snapshot saat found yang terpotong (snapIdx < d+1) kini selalu penuh; variabel mati `mid` di getSnapX dihapus. Forward V, tokenize/intern/prefix/suffix, consolidateRuns, formatResult TIDAK DIUBAH (kecuali FIX (e) di atas).

## Validasi (kandidat FINAL fixed2)

| Uji | Hasil | Bukti |
|---|---|---|
| Practice 4/4 (scorer independen, 3 run) | **4/4, passed=1, cases_passed=4/4** | Answers byte-identik dengan v1; 3 run deterministik (cpu_us 1.373.113 / 1.442.362 / 1.442.735) |
| Fuzz fixed2 (seed 1–500, 5 batch × 100) | **500/500 lolos, 0 gagal** | Batch 1: 19:32:33–19:34:15; batch 2: 19:34:19–19:36:05; batch 3: 19:36:09–19:37:55; batch 4: 19:38:01–~19:39:49; batch 5: 19:40:00–19:41:53 (semua exit 0). Tidak ada reproduksi gagal (tidak ada gagal). |
| Uji diferensial eksaustif (vs diffPatch langsung) | **0 mismatch** | 15.625 pasangan pendek 2-simbol + 10.000 pasangan acak boundary-heavy; contoh tie/anchor (A,B→B,A dan A,B,C→C,B,A) cocok |
| Oracle cross-check langsung (oracle.js) | **8/8 cocok** (pada fixed; fixed2 divalidasi via scorer/fuzz yang memakai expected.json dari draw.ts+oracle.js + uji diferensial langsung vs diffPatch) | Practice 4/4 (oracle-xcheck-practice-r3.json) + fuzz seed 501 4/4 (oracle-xcheck-fuzz-seed501.json, dir dipertahankan); entri 4/4 pada seed 501 |
| Syntax | OK (`node --check`) | — |

Validasi pendahulu (fixed, 777db352…): practice 4/4 (3 run) + fuzz 500/500 (seed 1–500, 19:14–19:24) + oracle 8/8. Klaim 500/500 pada fixed TIDAK berlaku untuk fixed2 — fixed2 diuji ulang penuh 500/500 sendiri (di atas).

## Benchmark (median 3 run, measure.py, sesi yang sama)

**fixed2 (kandidat FINAL), 28 Nov 2026 19:32 WIB:**

| Entri | cpu_us (median) | net (median − null) | Rasio net vs baseline | Keterangan |
|---|---|---|---|---|
| Baseline (makefun-diff) | 2.478.329 | 2.165.772 | 1,00 | — |
| v1 (fallback) | 2.199.414 | 1.886.857 | 0,87 | 4/4; 1,15× vs baseline |
| **fixed2 (kandidat FINAL)** | **1.368.330** | **1.055.773** | **0,487** | **4/4; 2,05× vs baseline; 0,56× net v1** |
| Null (kontrol do-nothing) | 312.557 | — | — | — |

Runs: baseline [2.675.963, 2.478.329, 2.382.500]; v1 [2.199.414, 2.165.378, 2.216.741]; null [400.041, 306.957, 312.557]; fixed2 [1.367.549, 1.379.017, 1.368.330].

**fixed (pendahulu), 28 Nov 2026 ~19:1x WIB:** baseline 2.509.382 (net 2.157.908) | v1 2.121.895 (net 1.770.421, rasio 0,82) | fixed 1.258.148 (net 906.674, rasio 0,42 — 2,38×) | null 351.474. Fixed net / heat = 33,1×.

**Heat bar (board, terverifikasi):** rank 42 = 27.400 µs net. **fixed2 net / heat bar = 38,5×.** Kandidat memenuhi tujuan utama Owner (satu submission valid yang terbukti mengalahkan baseline, 2,05×). **Heat (38,5×) TIDAK tercapai** — butuh chunking yang terbukti benar atau lompatan algoritmik lain (lihat vonis chunking).

## Audit Copilot (slot 6) — SELESAI 19:29:36 WIB, vonis: LAYAK DENGAN CATATAN

- **LOLOS:** perbaikan backtrace lengkap 4 cacat (dengan sitasi baris); aturan tie selaras referensi; solve.js valid ES module mandiri; deliverables + ukuran; penalaran chunking tepat. Auditor verifikasi independen: practice 4/4, seed 501 4/4, **132.496 pasangan pendek + 10.000 pasangan acak — 0 mismatch**; hash cocok.
- **CATATAN (3) R12 belum tertutup** → **DITUTUP via fixed2 (FIX (e), di atas)** — diterapkan aturan kelayakan setara referensi + uji ulang penuh (practice 4/4 + fuzz 500/500 + diferensial 25.625 pasangan 0 mismatch).
- **CATATAN (6) bukti klaim tidak semuanya tersimpan** → dimitigasi: re-fuzz fixed2 dicatat per batch (waktu + exit); artefak seed-501 + practice tersimpan dan terverifikasi langsung oleh auditor; benchmark konsisten aritmetika dengan median + 3 run yang dicantumkan. Artefak per-run/per-kasus fuzz batch tidak tersedia (dir lolos dihapus sesuai desain fuzz.sh) — keterbatasan yang dicatat, bukan klaim yang dipaksakan.
- Audit: read-only, 1 permintaan agen, RAM gate LULUS 2× sebelum peluncuran (719.836 kB 19:23:15 + 978.344 kB 19:25:00). Hasil: COPILOT-AUDIT-R3.txt (24.176 B).

## Vonis chunking — DITOLAK untuk submission ini

- **FAKTA 1:** Tidak ada aturan yang melarang chunking. RULES.txt + competition.yaml hanya mensyaratkan output byte-identik dengan makefun-diff 1.0.0 untuk setiap input. Tidak ada larangan algoritma internal. Syarat lain: repo ≤1 MiB; semua kode di repo; tiap kasus dijawab sendiri (tidak ada cache antar kasus); JS/TS saja.
- **FAKTA 2:** v2 (chunked-Myers, Kilo R1) GAGAL 0/4 — aturan chunking spesifik itu (atau implementasinya) salah; tidak mempertahankan output.
- **FAKTA 3:** RULES.txt menyebut jsdiff-patch dan diff-fast (drop-in publik) "misses the gate: a public tool's output is not makefun-diff's" — identitas output adalah syarat keras.
- **FAKTA 4:** Aturan tie makefun-diff spesifik dan menentukan path ("deletion when both reach the same point"). Chunking yang memotong di titik sembarang bisa mengubah path (meski tetap minimal) → output beda → 0/4. Terbukti oleh pengalaman tie (c2): perubahan tie 1 saja mengubah output.
- **INTERPRETASI:** Chunking valid HANYA BILA terbukti mempertahankan output byte-identik makefun-diff untuk setiap input. Beban pembuktian ada pada implementasi. "Unique line anchor" TIDAK menjamin output sama — contoh [A,B]→[B,A]: anchor X atau A sama-sama memberi diff minimal tapi BERBEDA (tie-breaking menentukan). Auditor menambahkan: untuk A,B,C→C,B,A, referensi mempertahankan A, bukan B; memaksa B sebagai anchor dapat menghasilkan script lain meski minimal.
- **INTERPRETASI:** Satu-satunya pemotongan yang terbukti aman adalah yang sudah dijamin prefix/suffix trimming (sudah ada di kode). Di luar itu, pembuktian per-titik diperlukan dan tidak trivial.
- **ASUMSI (tidak terbukti):** Bahwa ada aturan chunking yang memberi speedup besar (~38×) untuk kasus-kasus ini (25% baris berulang → anchor ambigu). Tidak ada bukti.
- **VONIS:** Chunking DITOLAK untuk submission ini. Alasan: (1) belum ada aturan yang terbukti benar (v2 gagal); (2) risiko 0/4 tinggi; (3) waktu tersisa tidak cukup untuk membuktikan + memvalidasi aturan baru; (4) fixed2 sudah memenuhi tujuan utama. Chunking tetap arah riset terbuka, bukan jalur submission.

## Risiko / catatan terbuka

- **R12:** DITUTUP (FIX (e), fixed2). Validasi: practice 4/4 + fuzz 500/500 + diferensial 25.625 pasangan 0 mismatch.
- **RAM (BUG-08):** metrik host MemAvailable berayun (344.896 kB 19:32:41 → 711.248 kB 19:40:03). Gate peluncuran berat (2× ≥600 MB) terpenuhi sebelum audit Copilot. Fuzz adalah pengukuran ringan berurutan, bukan peluncuran berat.
- **STOP-3:** practice cpu_us > 27.400 pada 09:07 WIB 29 Nov → hentikan optimasi. (Kandidat saat ini 1.368.330 µs — jauh di atas heat bar; STOP-3 adalah batas untuk melanjutkan optimasi, bukan untuk submission.)
- **Gemini:** rute STOP (429, 3× 19:03). Retest kuota 20:05 ditangani Ren secara terpisah; R3 tidak memanggil Gemini.
- **Bukti mentah fuzz:** artefak per-run/per-kasus batch fuzz tidak tersedia (dir lolos dihapus sesuai desain fuzz.sh); ringkasan per batch (waktu + exit) tercatat di progress.md/status.json. Bila diperlukan bukti mentah, fuzz dapat dijalankan ulang dengan dir dipertahankan.

## Status + langkah berikut

- **Status:** Kandidat FINAL (fixed2) valid + deliverables siap + audit LOLOS dengan catatan yang sudah ditindaklanjuti (R12 ditutup; bukti dicatat). **Siap diajukan ke Owner.**
- **Langkah berikut (butuh persetujuan Owner yang terpisah dan eksplisit):** (1) push kandidat ke https://github.com/Budi-ren/diff-speed-01; (2) submission via `node cli/makefun.mjs submit` (transcripts/bundle sesuai aturan kompetisi — kompetisi ini transcripts_required: false, tapi aturan bundle/session tetap berlaku untuk review; sesi R3 ini dimulai setelah kompetisi dibuka, 27 Nov 06:07 UTC). **Tidak ada submission otomatis.**
- v1 tetap fallback yang utuh.
