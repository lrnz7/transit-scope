# Audit Jaringan Rel 2045 · Visi JUTPI 3

Unggahan JUTPI3_Jangkau.html mencantumkan pembaruan hingga 23 Desember 2026. Nama berbeda dari JUTPI3_Jangkau_2.html sehingga kesamaan isi kedua versi belum dapat dikonfirmasi. Sidik SHA-256 unggahan tersimpan di catalog.json.

Dari 29 lin dan 566 baris, tidak ada bidang koordinat WGS84, piksel, atau geometri. Jalur hanya memuat ID berurutan atau null. Sumber posisi terpisah dari katalog.

## GeoJSON visual Tier 1

Jalankan `node scripts/jutpi3-tier1.mjs` untuk membangun ulang `public/data/jutpi3-tier1.geojson` dan [daftar 29 titik tanpa koordinat](missing_coords.md). Validator membandingkan hasil dengan sumber dan menolak peringatan wilayah. Dataset untuk analisis akses tetap terpisah.

| Sumber | Titik | Segmen |
|---|---:|---:|
| existing_corridor | 21 | 10 |
| indicative_pdf | 12 | 7 |
| osm_verified | 0 | 0 |

Semua fitur memakai `verified: false`. Overpass dan API OSM mengembalikan HTTP 403 saat pengumpulan. Kode sumber pada tiap fitur merujuk ke berkas dan ID repo. Titik simpul aktif menunjukkan lokasi kompleks transit, bukan posisi peron baru. Untuk S14 digunakan titik Dukuh Atas pada plan-s. M27 dan S30 berbagi simpul B-01. M28 tetap tampil dengan peringatan label. Kategori indicative_pdf menandai koordinat indikatif JUTPI Phase-3 / FDTJ 2025 yang sudah ada dalam planned-stations dan planned-lines.

Segmen memerlukan vertex asal dan tujuan berurutan sesuai katalog pada koridor yang tersedia. J-04 ke J-03 belum memiliki geometri langsung. LT-16 tidak menggunakan koordinat Gunung Putri pada plan-cb. LT-15 ke LT-17 tidak dilompati lewat garis baru. M24 dan M25 tidak menggunakan stasiun KRL bernama sama. Tidak ada titik defaultOff yang tersedia pada rilis ini. Tombol Cek / Parsial tidak mengubah 33 titik Tier 1.

## Pembagian berdasarkan ID

| Tier | Kode lin dan jumlah baris | Lin | Baris | Cek/Parsial | Sisanya |
|---|---|---:|---:|---:|---:|
| 1 | B 1, C 2, R 4, T 3, J 10, M 10, BK 7, CB 1, S 19, LT 5 | 10 | 62 | 10 | 52 |
| 2 | CB 6, M 7, S 20, LT 14, LB 6, TB 48, DC 11, BE 12, LL 7, LJ 6 | 10 | 137 | 3 | 134 |
| 3 | BA 37, DT 32, PT 28, TC 13, L 47, BG 25, BT 4 | 7 | 186 | 10 | 176 |
| Total unik | CB, M, S dan LT terbagi antar-tier | 23 | 385 | 23 | 362 |

Tier 3 mencakup 182 baris utama dan 4 lanjutan. Jumlah merupakan baris layanan, sehingga simpul transit bisa muncul pada beberapa lin. Tidak ada ID berulang lintas tier. C-awal dan C-16 memakai simpul C-16 sehingga C15 hanya dihitung sekali. TP, A, SKY, LM, LW, PG, 21 baris luar peta, PG00, Gambir B06 dan layanan aktif tidak masuk tier. Stasiun aktif pada lin campuran hanya menjadi referensi topologi.

## Urutan aktual S

S-01 → S-02 → S-03 → S-04 → S-05 → S-06 → S-07 → S-08 → S-09 → S-10 → S-11 → S-12 → S-13 → S-14 → S-15 → S-16 → S-17 → S-18 → S-19 → S-20 → S-21 → S-22 → S-23 → S-24 → S-25 → S-26 → S-27 → S-28 → S-29 → S-30 → S-31 → S-32 → S-33 → S-34 → S-35 → S-36 → S-37 → S-38 → S-39 → S-40 → S-41 → S-42 → S-01

S-06 → S-43 → S-44 → S-45 → S-46 → S-47 → S-48 → S-49 → S-50

Tier 1 dimulai di S-12 Guntur, melewati S-14 Dukuh Atas dan berakhir di S-30 Jakarta Kota. Tier 2 dimulai di S-31, berlanjut hingga S-42 dan mencakup cabang S-43 sampai S-50. S-06 dan S-01 merupakan titik sambung aktif. S-08 Pramuka BPKP, S-09 Pasar Pramuka dan S-10 Matraman hanya masuk daftar Cek tanpa tier karena layanan null. S-09 dan S-10 sama-sama tercetak S10. A03 juga ganda.

## Pemeriksaan manual

Kode di daftar berikut mengikuti cetakan PDF. Kunci impor selalu id internal.

- Tier 1, cek_label pada C08a, C10, BK04a, CB04a, M28, S13 tanpa label dan S15 Karet. C08a, C10 dan S13 juga memiliki simpul_aktif null, demikian pula R13, R17 dan LT16. B25, R02a dan R03a tidak memiliki flag sumber.
- Tier 2, cek_label pada TB16, TB25 dan TB34.
- Tier 3, cek_label pada BA17, DT28, PT08, PT10, PT12 dan PT14. PT14 juga memiliki simpul_aktif null. L44–L47 adalah lanjutan L43.
- Di luar flag otomatis, periksa BE11 Bonjong Menteng (kemungkinan Bojong Menteng) dan label kecil LJ di ujung LL. Catatan LL disimpan untuk seluruh lin karena ujungnya tidak ditentukan.
- Periksa BA19 Karet Semanggi ke M-16 Istora, TB25 Cideng ke C-12 Tanah Abang dan TB27 Kebon Sirih ke B-07 Gondangdia. Pada TB34 Pakulonan Timur dan S-04 Pulomas, kedua baris memakai simpul TB-34.
- DT28 Poris Plawad dan DT29 Batu Ceper memakai T-09. S34 Kemayoran belum terhubung ke C-05/J-05. CB14 Gunung Putri (CB-15) tetap terpisah dari LT16 (LT-16).
- Pertahankan ID terpisah untuk Jayakarta S45/S31, Tanah Baru BG08/DT05 dan Sukasari BG12/LT11/DT26. BT01, BT03, BT11, BT15 berkunci BT-01 hingga BT-04. BT hanya menerima titik. BG menutup ke BG-01 tanpa marker tambahan.

## Impor hasil snapping

Jalankan dari root proyek menggunakan Node 22.13+.

```sh
node scripts/jutpi3.mjs audit JUTPI3_Jangkau.html
node scripts/jutpi3.mjs snap hasil-qgis.geojson > hasil-audit.geojson
node --test tests/jutpi3.test.mjs
```

Perintah audit membangun ulang katalog dari JSON satu baris dalam HTML tanpa menjalankan skrip halaman. Aturan ID khusus versi ini. Periksa ulang jika sidik berkas berubah.

Gunakan GeoJSON FeatureCollection WGS84 tanpa crs dengan urutan [bujur, lintang]. Point memerlukan `properties.id` internal. LineString memerlukan `properties.from` dan `properties.to` bertetangga searah jalur katalog. Kirim geometri setiap segmen secara terpisah. Periksa snapping dan kecocokan ujung garis di GIS.

Setiap fitur memerlukan `source` berupa teks asal data, `source_type` dan boolean `verified` di dalam properties. Parser mempertahankan ketiganya beserta `accuracy_m` (angka terbatas ≥ 0 dalam meter) dan `osm_id` (string) bila tersedia.

| source_type | verified |
|---|---|
| osm_verified | true |
| existing_corridor | true atau false sesuai pemeriksaan |
| indicative_pdf | false, hanya untuk perkiraan yang sudah dikonversi ke WGS84 |

## Hasil impor

- `defaultOff` menyembunyikan L44–L47 dan S-08 sampai S-10 secara bawaan saat diterapkan oleh UI. Titik aktif yang menjadi ujung segmen tidak memicu flag ini.
- `needsCheck` menandai 19 stasiun yang tetap tampil bersama tier-nya dengan peringatan. Segmen mewarisi kedua flag dari masing-masing ujung dan memakai nomor tier tertinggi.
- `reviewOnly` tetap mengikuti keberadaan flag lama untuk kompatibilitas. Gunakan `defaultOff` untuk visibilitas. `notes` menyimpan anomali tambahan.
- Parser menolak koordinat di luar 105…108 BT atau −8…−5 lintang. Di luar 106,4…107,3 BT atau −6,8…−5,9 lintang, fitur tetap diterima dalam batas keras. Array `warnings` pada FeatureCollection memuat satu entri per posisi dengan `code` bernilai `outside_jabodetabek`, `key` fitur, `index` mulai dari nol dan `coordinates`. Semua batas inklusif.

Perintah snap sendiri tidak mengubah berkas publik.
