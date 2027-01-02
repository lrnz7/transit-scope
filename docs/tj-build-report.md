# Hasil build data TransJakarta Tahap 1B

> **Koreksi manual setelah build.** Angka di bawah tetap mencatat hasil GTFS awal. Arsip `tmp/transjakarta.zip` tidak tersedia saat koreksi ini dibuat. Verifikasi lapangan mengonfirmasi penumpang bisa naik dan turun P11 di Rest Area TMII (`B03097P`, `[106.8812, -6.29467]`) hanya ke arah Bogor. Ada jalan setapak sempit dari luar tol.
>
> Setelah koreksi, peta dan skor mencakup 20 halte P11. Data skor memuat 2.844 halte dalam 2.524 klaster. Skema halte tidak menyimpan arah perjalanan. Bonus Transjabodetabek memakai radius Euclidean 1.000 m di sini sehingga titik di seberang tol seperti Dukuh 5 juga mendapat bonus. Impor ulang GTFS lama bisa menimpa koreksi ini. Periksa kembali kedua layer sebelum menerbitkan hasil impor.

Sumber `tmp/transjakarta.zip`. Waktu internal routes.txt 2026-11-20 15:58:16 waktu Jakarta. Tanggal unduh 22 Desember 2026. Arsip tidak mencantumkan versi feed.

SHA-256 sumber `6f0c4f9161f3e930efe72d0cefc205dcbcb5fd74d9b8f013a3343d23131fc297`

Sebanyak **105 rute masuk** dan **136 rute keluar**. Seluruh 390 trip terpilih dipakai, termasuk pola HL dan HM.

## Titik dan fasilitas

| Ukuran | Jumlah |
| --- | ---: |
| ID aktif | 2843 |
| ID yang mengizinkan naik | 2843 |
| ID hanya untuk turun | 0 |
| Lokasi menurut cluster_id | 2523 |
| location_type kosong yang dipertahankan | 19 |
| ID koridor utama yang mengizinkan naik | 459 |
| ID koridor utama berinduk | 455 |
| Induk BRT terverifikasi | 248 |
| Seluruh ID berbobot 1,00 | 553 |
| Seluruh ID berbobot 0,60 | 2290 |
| ID Non-BRT berbobot 1,00 (dilayani) | 233 |
| ID Non-BRT berbobot 1,00 (boleh naik) | 233 |
| ID Transjabodetabek berbobot 1,00 (dilayani) | 44 |
| ID Transjabodetabek berbobot 1,00 (boleh naik) | 44 |

Satu ID dapat mewakili beberapa layanan. Pewarisan mengikuti induk koridor utama yang mengizinkan naik. Koordinat setiap anak tetap utuh.

`public/data/tj-stops.geojson` berukuran 1558400 byte. Estimasi gzip level 9 sebesar 87465 byte.

## Pembatasan naik

Ada 9 kunjungan dengan `pickup_type=1`. Satu kunjungan lain yang mengizinkan naik sudah cukup untuk mempertahankan akses pada pasangan rute dan ID yang sama.

| Rute | ID | Kunjungan tanpa izin naik | Status pasangan |
| --- | --- | ---: | --- |
| 6K | G00282 | 1 | Hanya turun |
| B51 | B06942P | 4 | Boleh naik |
| D11 | B06781P | 4 | Hanya turun |

## Titik yang hanya aktif pada HL atau HM (9)

HL berlaku Sabtu dan Minggu, HM hanya Minggu. Skor mencakup gabungan semua hari.

| ID | Nama | Rute |
| --- | --- | --- |
| B03495P | Sbr. Gandaria Jln. Jatayu | 1Q, 8E |
| B03706P | Sbr. Jln. H. Aom | 1Q, 8E |
| B07586P | Simpang Jln. RM Margono | 6D |
| G00129 | Roxy | 8 |
| G00188 | Simpang Pramuka | 4 |
| G00189 | Simpang Pramuka | 4 |
| G00623 | Bermis | 4 |
| G00757 | Pasar Santa | 1 |
| G00758 | Rawa Barat | 1, 3F, 6V, 9C |

## Pemeriksaan manual

[Antrean pemeriksaan](tj-stop-review-queue.csv) mencatat 4 titik utama tanpa induk, 14 pasangan berkoordinat sama dan 144 pasangan mandiri bernama mirip hingga 25 m. Tidak ada penggabungan spasial.

Titik utama yang tetap berbobot 0,60 meliputi B08047P, B08048P, B08301P, B08302P.
Dua titik Manggarai Temporer dipakai juga oleh 6M dan B25.

Sebanyak 7 pasangan berikut dari `transfers.txt` tetap terpisah. Waktu minimum dan jalur perpindahan belum tervalidasi.

| Induk pertama | Induk kedua |
| --- | --- |
| H00010P | H00027C |
| H00032P | H00035P |
| H00070P | H00071P |
| H00113P | H00115P |
| H00128P | H00129P |
| H00160P | H00181P |
| H00269P | H00270P |

## Rute masuk

| Kelompok | Alasan | Jumlah | Seluruh kode |
| --- | --- | ---: | --- |
| brt_main | BRT Koridor 1–14 | 14 | 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14 |
| brt_variant_or_cross | BRT lintas atau cabang terpilih | 15 | 2A, 3F, 3H, 4D, 5C, 6A, 6B, 6V, 7F, 9A, 9C, 9ST, 10H, 13B, L13E |
| non_brt_regular | Angkutan Umum Integrasi reguler | 60 | 1A, 1B, 1C, 1E, 1F, 1H, 1M, 1P, 1Q, 1R, 1W, 2B, 2P, 2Q, 3D, 3E, 4B, 4C, 4F, 4K, 5B, 5F, 5M, 5N, 6C, 6D, 6H, 6K, 6M, 6N, 6Q, 6T, 6U, 6W, 7A, 7B, 7C, 7D, 7E, 7P, 7Q, 7V, 7W, 8C, 8D, 8E, 8K, 8M, 8N, 9D, 9E, 9H, 11D, 11Q, 11W, 12A, 12B, 12P, 14A, 14B |
| transjabodetabek | Transjabodetabek reguler | 16 | B11, B21, B25, B41, B51, D11, D21, D41, P11, S11, S21, S22, S61, T11, T12, T31 |

## Rute keluar

| Kelompok | Alasan | Jumlah | Seluruh kode |
| --- | --- | ---: | --- |
| excluded_mikrotrans | Mikrotrans (kode rute `JAK`) | 98 | JAK.01, JAK.02, JAK.03, JAK.04, JAK.05, JAK.06, JAK.07, JAK.08, JAK.09, JAK.10, JAK.10A, JAK.10B, JAK.11, JAK.12, JAK.13, JAK.14, JAK.15, JAK.16, JAK.17, JAK.18, JAK.19, JAK.20, JAK.21, JAK.22, JAK.23, JAK.24, JAK.25, JAK.26, JAK.27, JAK.28, JAK.29, JAK.30, JAK.31, JAK.32, JAK.33, JAK.34, JAK.35, JAK.36, JAK.37, JAK.38, JAK.39, JAK.40, JAK.41, JAK.42, JAK.43B, JAK.43C, JAK.44, JAK.45, JAK.46, JAK.47, JAK.48A, JAK.49, JAK.50, JAK.51, JAK.52, JAK.53, JAK.54, JAK.56, JAK.58, JAK.59, JAK.60, JAK.61, JAK.64, JAK.71, JAK.72, JAK.73, JAK.74, JAK.75, JAK.76, JAK.77, JAK.78A, JAK.78B, JAK.79, JAK.80, JAK.84, JAK.85, JAK.86, JAK.87, JAK.88, JAK.89, JAK.90, JAK.93, JAK.95, JAK.98, JAK.99, JAK.100, JAK.102, JAK.105, JAK.106, JAK.107, JAK.108, JAK.110A, JAK.112, JAK.113, JAK.115, JAK.117, JAK.118, JAK.120 |
| wisata | Bus Wisata | 3 | BW1, BW2, BW4 |
| premium | Royaltrans, layanan premium | 13 | 1K, 1T, 6P, B13, B14, D31, D32, S12, S12R, S14, S14R, S31, S31R |
| rusun | Layanan khusus Rusun | 14 | 2F, 2H, 3A, 3B, 3C, 4E, 10B, 11B, 11C, 11M, 11P, 11R, 12C, 12F |
| bandara | Kawasan bandara | 2 | SH1, SH2 |
| akhir_pekan | Hanya Sabtu atau Minggu | 4 | 7T, 9N, 13E, 51ST |
| pagi_kerja | Hanya 05.00–06.00 pada hari kerja | 2 | 7R, 7U |
