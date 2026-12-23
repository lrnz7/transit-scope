# Audit Jaringan Rel 2045 · Visi JUTPI 3

Unggahan JUTPI3_Jangkau.html mencantumkan pembaruan hingga 23 Desember 2026. Nama berbeda dari JUTPI3_Jangkau_2.html sehingga kesamaan isi kedua versi belum dapat dikonfirmasi. Sidik SHA-256 unggahan tersimpan di catalog.json.

Dari 29 lin dan 566 baris, tidak ada bidang koordinat WGS84, piksel, atau geometri. Jalur hanya memuat ID berurutan atau null. Sumber posisi terpisah dari katalog.

## GeoJSON visual tiga tier

Jalankan `node scripts/jutpi3-network.mjs` untuk membangun `public/data/jutpi3.geojson` dan `node scripts/validate-geojson.mjs` untuk memeriksa hasilnya. Semua posisi memakai WGS84 dalam urutan bujur dan lintang. Seluruh fitur memakai `verified: false`. Peta ini menggambarkan keterhubungan, bukan trase konstruksi.

| Tier | Titik eksisting | Titik indikatif | Segmen eksisting | Segmen indikatif |
|---|---:|---:|---:|---:|
| 1 | 21 | 41 | 30 | 40 |
| 2 | 19 | 118 | 0 | 132 |
| 3 termasuk L44–L47 | 29 | 157 | 0 | 177 |
| S tanpa tier | 3 | 0 | 4 | 0 |
| Total | 72 | 316 | 34 | 349 |

`coordinates.json` memetakan ID internal ke ID stasiun repo, ID plan-*, ID lain dengan posisi yang sama, pasangan koordinat perkiraan atau referensi lintasan dan indeks vertex berbasis nol. Posisi stasiun aktif dan geometri yang disalin dari rel aktif memakai `existing_corridor`. Estimasi infill pada vertex rel, titik dari rencana lama, perkiraan wilayah dan segmen usulan memakai `indicative_pdf`. Garis antarposisi indikatif hanya menyatakan urutan. Kode PDF dan nama digunakan untuk tampilan. Simpul dengan posisi identik berbagi popup dan tetap memiliki entri masing-masing.

- BK-14 Bekasi Barat merupakan ujung rel di aplikasi. Katalog menandai BK-15 Jati Mulya aktif. Parser mengizinkan satu segmen tambahan BK-14 ke BK-15 pada Tier 1 berdasarkan plan-bk agar perpanjangan hingga Cibatu terhubung. BK-15 hanya menjadi ujung segmen.
- LT-16 memakai perkiraan posisi pada lintasan Nambo, terpisah dari CB-15. LT-14 ke LT-15 masuk Tier 2. Seluruh J dan bagian LT di atas rel Nambo menggunakan ring. Segmen Rajawali ke Ancol di katalog bersifat indikatif dan tidak digambar sebagai rel baru.
- S-30 ke S-31 masuk Tier 2. S-08 sampai S-10 dan keempat sisi aktif terkait tidak memiliki tier. L-44 sampai L-47 beserta sisi terkait memerlukan Tier 3 dan Cek / Parsial. BT hanya berisi titik. Offset DT dan DC hanya mengubah tampilan.
- LL-07 dan ujung LL-06 ke LL-07 memicu dua peringatan untuk satu lokasi. Koordinat stasiun Rangkasbitung dari repo berada di barat batas lunak 106,4 BT. Validator memastikan posisi keduanya tetap identik dengan stasiun tersebut.

[Daftar awal titik Tier 1 yang perlu verifikasi](missing_coords.md) mencatat kekosongan sebelum estimasi ditambahkan.

## Sinkronisasi QGIS

Setelah mengganti ekspor WGS84, jalankan `node scripts/jutpi3-network.mjs --sync-points` untuk menyinkronkan titik indikatif dan membangun ulang GeoJSON. Titik `existing_corridor` tetap mengikuti `coordinates.json`. Perintah tanpa opsi hanya menghasilkan GeoJSON publik. Pertahankan kedua ekspor QGIS di Git sebagai masukan. ID titik harus cocok dengan key dan segmen harus memakai urutan from>to di katalog.

Sejak v7, semua ujung segmen mengikuti 415 referensi kanonis, termasuk simpul tanpa titik overlay. M-08 Lebak Bulus dan S-06 Velodrome kini tepat bertemu stasiun aktif, seperti S-11 Manggarai. Generator mempertahankan vertex perantara QGIS, membuang posisi identik berurutan dan menghentikan J-07>J-06 saat pertama mencapai Pasar Senen. L-20>L-21, BA-34>BA-35, BA-35>BA-36 dan DT-10>DT-11 masing-masing kehilangan satu langkah nol.

J-06 dan TB-29 memakai `pasar-senen`, S-09 memakai `pasar-pramuka`, S-14 memakai `dukuh-atas` dan PT-12 memakai `bendungan-hilir`. Generator memeriksa jarak 70 titik terhadap stasiun rujukan dengan toleransi 1 m. Hanya L-19 Tanjung Barat dan PT-08 Tebet dikecualikan. Keduanya mengikuti penempatan manual usulan jalur L dan PT, masing-masing 804,8 m dan 213,5 m dari stasiun aktif. Sumber dan catatannya menyebutkan keputusan ini. Seluruh fitur tetap belum terverifikasi. Flag serta catatan katalog menghindari kehilangan teks saat ekspor QGIS.

### Simpul dengan beberapa lokasi

Jarak antartitik dihitung dengan Turf pada koordinat WGS84 hasil regenerasi. Klasifikasi berikut adalah rekomendasi peninjauan. Pertahankan ID dan koordinat masing-masing sampai ada bukti lapangan.

| Simpul | Titik yang dibandingkan | Jarak | Rekomendasi |
|---|---|---:|---|
| C-02 | J-08 Kramat dan S-09 Pasar Pramuka | 941,99 m | Perlakukan sebagai stasiun terpisah. |
| C-12 | TB-25 Cideng dan S-18 Tanah Abang | 1.089,86 m | Periksa kemungkinan pasangan transfer dan akses pejalan kaki. |
| CB-18 | CB-18 dan BG-10 Sukaraja terhadap BT-01 | 860,70 m | CB-18 dan BG-10 berimpit (0 m). Pertahankan halte trem terpisah. |
| T-09 | DT-28 Poris Plawad dan DT-29 Batu Ceper | 470,62 m | Periksa hubungan transfer dan identitas kedua stasiun. |

Pemeriksaan bentuk menunjukkan perubahan arah terakhir pada M-07>M-08 sekitar 68,2° dan pada S-08>S-09 sekitar 42,1°. S-09>S-10 tetap berupa garis dua titik. Ketiganya sederhana dan tidak berbalik arah. Tinjau belokan tersebut pada skala lokal sebelum memakai gambar sebagai acuan trase.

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
