# Audit GTFS TransJakarta untuk skor TJ terpisah

Tahap 1A · 25 Desember 2026 · `feat/tj-scoring` · `v7.1.0` (`1ba7f80`)

**Dari 241 rute, 107 masuk kandidat awal, 36 menunggu keputusan dan 98 termasuk Mikrotrans (kode rute `JAK`).** Seluruh rute punya trip dan pemberhentian. Kandidat awal mencakup 14 koridor utama, 15 varian BRT, 62 Non-BRT reguler dan 16 Transjabodetabek. Audit ini memakai cakupan gabungan semua hari operasi. Hasilnya untuk menilai kesiapan data, tanpa mengubah skor Rel Saja.

| Pertanyaan | Temuan untuk Tahap 1B |
| --- | --- |
| Seberapa besar kesalahan filter lama? | Dari 31 kode berawalan B/D/S/T/P, 13 salah masuk Transjabodetabek. Ada 10 Royaltrans dan 3 Bus Wisata. Dari 18 berlabel Transjabodetabek, dua rute kawasan bandara menunggu keputusan. |
| Berapa titik yang perlu diproses? | Ada 8.149 ID mentah, 7.875 muncul di jadwal dan 2.845 melayani kandidat. Setelah anak dikelompokkan menurut induk, tersisa 2.523 lokasi kandidat. |
| Apakah rute varian menambah fasilitas BRT? | Ke-17 varian berlabel BRT menambah 77 ID terhadap 459 ID utama, tetapi tidak menambah lokasi setelah pengelompokan induk. Empat titik Koridor 4 tanpa induk perlu verifikasi fisik. |
| Berapa potensi pewarisan bobot? | ID utama beririsan dengan 196 ID Non-BRT dan 36 ID Transjabodetabek. Dengan syarat induk BRT yang sama, 255 ID Non-BRT tersebar pada 148 induk dan 44 ID Transjabodetabek pada 31 induk. |
| Bagaimana hasil Transit sesama TJ? | Sedikitnya dua koridor utama bertemu di 59 ID atau 50 klaster 40 m. Koridor utama bertemu Non-BRT atau Transjabodetabek di 200 ID atau 183 klaster 40 m. |
| Berapa beban awal Tahap 2? | Dari 460 ID Transjabodetabek, 424 tidak sama dengan ID utama. Setelah pemeriksaan induk yang ketat, 416 ID di 415 lokasi masih di luar 248 induk BRT. Jumlah hub yang benar-benar membutuhkan isokron belum diketahui. |
| Apakah headway mendukung rasio bobot? | Median koridor utama 1.200 detik, varian 900, Non-BRT 1.090 dan Transjabodetabek 1.200. Angka ini tidak mendukung anggapan bahwa setiap layanan di fasilitas BRT lebih sering datang. |

## 1. Arsip dan kelengkapan

Sumber tunggal adalah `tmp/transjakarta.zip` (2.499.759 byte). SHA-256 arsip adalah `6F0C4F9161F3E930EFE72D0CEFC205DCBCB5FD74D9B8F013A3343D23131FC297`.

Semua entri ZIP bertanggal **20 November 2026 pukul 15.58.16**. Zona waktu +07.00 mengikuti keterangan pemilik arsip dan konsisten dengan `Asia/Jakarta` di tabel agensi. Tanggal unduh lokal **22 Desember 2026** sesuai tanggal modifikasi berkas. Kedua tanggal ini menjadi acuan salinan. ZIP tidak memuat `feed_info.txt` atau `calendar_dates.txt`. Versi resmi, tanggal publikasi, pengecualian hari libur nasional dan perubahan per tanggal tidak bisa dipastikan. Rentang umum 15 Januari 2004 sampai 31 Desember 2027 terlalu lebar untuk menandai tanggal rilis.

Jumlah baris memakai rekaman CSV UTF-8 tanpa header. Audit membaca langsung isi ZIP.

| Berkas | Baris data |
| --- | --- |
| agency.txt | 1 |
| calendar.txt | 7 |
| fare_attributes.txt | 7 |
| fare_rules.txt | 238 |
| frequencies.txt | 747 |
| routes.txt | 241 |
| shapes.txt | 244.416 |
| stops.txt | 8.149 |
| stop_times.txt | 25.715 |
| ticketing_deep_links.txt | 1 |
| ticketing_identifiers.txt | 5.079 |
| transfers.txt | 14 |
| trips.txt | 694 |

| Tabel | Kolom | Terisi | Kosong | Terisi (%) |
| --- | --- | --- | --- | --- |
| routes | route_short_name | 241 | 0 | 100,00% |
| routes | route_long_name | 241 | 0 | 100,00% |
| routes | route_desc | 241 | 0 | 100,00% |
| routes | route_type | 241 | 0 | 100,00% |
| trips | direction_id | 694 | 0 | 100,00% |
| trips | trip_headsign | 694 | 0 | 100,00% |
| trips | service_id | 694 | 0 | 100,00% |
| trips | shape_id | 694 | 0 | 100,00% |
| stops | stop_name | 8.149 | 0 | 100,00% |
| stops | stop_code | 1 | 8.148 | 0,01% |
| stops | location_type | 8.079 | 70 | 99,14% |
| stops | parent_station | 603 | 7.546 | 7,40% |
| stops | stop_lat | 8.149 | 0 | 100,00% |
| stops | stop_lon | 8.149 | 0 | 100,00% |
| stop_times | arrival_time | 25.715 | 0 | 100,00% |
| stop_times | departure_time | 25.715 | 0 | 100,00% |
| frequencies | headway_secs | 747 | 0 | 100,00% |
| frequencies | exact_times | 747 | 0 | 100,00% |

Semua `route_short_name` sama dengan `route_id`. Semua `route_type` bernilai 3. Kolom `direction_id` berisi 482 nilai 0 dan 212 nilai 1. Satu-satunya `stop_code` terisi adalah `01-09` pada induk Dukuh Atas (`H00047P`). Tidak ada kode terisi di titik aktif. Gunakan ID untuk relasi.

### Seluruh isi tiga tabel kecil

**agency.txt**

```csv
agency_id,agency_name,agency_url,agency_timezone,agency_lang,agency_phone,agency_email,ticketing_deep_link_id
Tije,PT Transportasi Jakarta,https://transjakarta.co.id/,Asia/Jakarta,id,1500102,naektije@transjakarta.co.id,tdl-tj
```

**calendar.txt**

```csv
service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date
HK,1,1,1,1,1,0,0,20040115,20271231
HL,0,0,0,0,0,1,1,20040115,20271231
HM,0,0,0,0,0,0,1,20040115,20271231
HR,1,1,1,1,1,1,0,20040115,20271231
SH,1,1,1,1,1,1,1,20040115,20271231
HJ,0,0,0,0,1,0,0,20240101,20251231
X,0,0,0,0,0,0,1,20050101,20050102
```

**transfers.txt**

```csv
from_stop_id,to_stop_id,transfer_type,min_transfer_time
H00027C,H00010P,0,
H00128P,H00129P,0,
H00070P,H00071P,0,
H00035P,H00032P,0,
H00160P,H00181P,0,
H00113P,H00115P,0,
H00270P,H00269P,0,
H00010P,H00027C,0,
H00129P,H00128P,0,
H00071P,H00070P,0,
H00032P,H00035P,0,
H00181P,H00160P,0,
H00115P,H00113P,0,
H00269P,H00270P,0,
```

HK berlaku Senin sampai Jumat, HL Sabtu dan Minggu, HM Minggu, HR Senin sampai Sabtu, SH setiap hari. HJ berakhir pada 2025 dan X pada 2005. Hanya SH (601 trip), HK (55), HM (31) dan HL (7) yang dipakai. HL dan HM tidak menandakan semua tanggal merah.

Ke-14 baris transfer membentuk tujuh pasangan dua arah antarinduk. Semua bertipe 0 dengan waktu minimum kosong. Pertahankan sebagai relasi transfer tersendiri. Dua induk berbeda tidak harus menyatu menjadi satu fasilitas.

## 2. Klasifikasi dan keputusan rute

Audit menghubungkan `routes.route_id` ke `trips.route_id`, lalu `trip_id` ke `stop_times`, dan `stop_id` ke `stops`. Tidak ada ID utama duplikat di ketiga tabel entitas, trip tanpa pemberhentian atau referensi putus pada rantai tersebut. Satu trip berarti satu pola perjalanan yang tercatat. Istilah **aktif** di laporan ini berarti ID muncul minimal sekali dalam pola rute terkait. Jam, hari dan izin naik perlu diperiksa lagi untuk perjalanan tertentu.

### Nilai lengkap `route_desc`

| Deskripsi asli | Rute | Trip | ID halte unik |
| --- | --- | --- | --- |
| Mikrotrans | 98 | 227 | 5.864 |
| Angkutan Umum Integrasi | 64 | 166 | 2.282 |
| BRT | 31 | 162 | 536 |
| Transjabodetabek | 18 | 80 | 518 |
| Rusun | 14 | 28 | 382 |
| Royaltrans | 13 | 26 | 102 |
| Bus Wisata | 3 | 5 | 26 |

### Aturan dan hasil yang saling lepas

Prioritas dimulai dari pengecualian Mikrotrans (kode rute `JAK`). Semua 98 kode cocok dengan deskripsi. Kelompok tinjauan menampung layanan khusus, rute tanpa trip, tujuan bandara dan rute yang hanya memakai HL/HM. Untuk sisanya, deskripsi BRT dipisah menurut kode utama 1–14 atau varian. Angkutan Umum Integrasi masuk Non-BRT reguler dan deskripsi Transjabodetabek menentukan kelompok lintas wilayah. Deskripsi yang belum dikenali masuk `unknown`. Pola halte menguji jenis fasilitas secara terpisah. Rute tidak berpindah kelas hanya karena memakai banyak halte BRT.

Kolom ID aktif menghitung ID unik per kelompok. Induk berarti `parent_station` jika terisi, atau ID asal. Satu ID bisa muncul pada beberapa baris. Tabel halte mentah tidak menyimpan kategori rute.

| Kelompok | Rute | Trip | Baris stop_times | ID aktif | Ada induk | Ada location_type | Lokasi via induk |
| --- | --- | --- | --- | --- | --- | --- | --- |
| brt_main | 14 | 100 | 2.081 | 459 | 455 | 459 | 252 |
| brt_variant_or_cross | 15 | 57 | 1.476 | 346 | 342 | 346 | 173 |
| non_brt_regular | 62 | 162 | 6.362 | 2.247 | 289 | 2.232 | 2.126 |
| transjabodetabek | 16 | 73 | 1.538 | 460 | 50 | 454 | 446 |
| excluded_mikrotrans | 98 | 227 | 12.975 | 5.864 | 13 | 5.816 | 5.857 |
| review_special | 36 | 75 | 1.283 | 649 | 133 | 640 | 598 |
| unknown | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Kandidat | 107 | 392 | 11.457 | 2.845 | 593 | 2.826 | 2.523 |
| Kandidat + tinjauan | 143 | 467 | 12.740 | 3.152 | 593 | 3.125 | 2.830 |
| Seluruh feed | 241 | 694 | 25.715 | 7.875 | 603 | 7.805 | 7.546 |

Memasukkan semua rute tinjauan sekaligus menambah 307 ID dan 307 lokasi berdasarkan induk. Skenario ini mengukur dampak perubahan cakupan. Tidak ada rute tanpa trip dan kelompok `unknown` kosong.

### Kode lengkap di luar varian dan tinjauan

**brt_main** (14)

1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14.

**non_brt_regular** (62)

1A, 1B, 1C, 1E, 1F, 1H, 1M, 1P, 1Q, 1R, 1W, 2B, 2P, 2Q, 3D, 3E, 4B, 4C, 4F, 4K, 5B, 5F, 5M, 5N, 6C, 6D, 6H, 6K, 6M, 6N, 6Q, 6T, 6U, 6W, 7A, 7B, 7C, 7D, 7E, 7P, 7Q, 7R, 7U, 7V, 7W, 8C, 8D, 8E, 8K, 8M, 8N, 9D, 9E, 9H, 11D, 11Q, 11W, 12A, 12B, 12P, 14A, 14B.

**transjabodetabek** (16)

B11, B21, B25, B41, B51, D11, D21, D41, P11, S11, S21, S22, S61, T11, T12, T31.

**excluded_mikrotrans** (98)

JAK.01, JAK.02, JAK.03, JAK.04, JAK.05, JAK.06, JAK.07, JAK.08, JAK.09, JAK.10, JAK.10A, JAK.10B, JAK.11, JAK.12, JAK.13, JAK.14, JAK.15, JAK.16, JAK.17, JAK.18, JAK.19, JAK.20, JAK.21, JAK.22, JAK.23, JAK.24, JAK.25, JAK.26, JAK.27, JAK.28, JAK.29, JAK.30, JAK.31, JAK.32, JAK.33, JAK.34, JAK.35, JAK.36, JAK.37, JAK.38, JAK.39, JAK.40, JAK.41, JAK.42, JAK.43B, JAK.43C, JAK.44, JAK.45, JAK.46, JAK.47, JAK.48A, JAK.49, JAK.50, JAK.51, JAK.52, JAK.53, JAK.54, JAK.56, JAK.58, JAK.59, JAK.60, JAK.61, JAK.64, JAK.71, JAK.72, JAK.73, JAK.74, JAK.75, JAK.76, JAK.77, JAK.78A, JAK.78B, JAK.79, JAK.80, JAK.84, JAK.85, JAK.86, JAK.87, JAK.88, JAK.89, JAK.90, JAK.93, JAK.95, JAK.98, JAK.99, JAK.100, JAK.102, JAK.105, JAK.106, JAK.107, JAK.108, JAK.110A, JAK.112, JAK.113, JAK.115, JAK.117, JAK.118, JAK.120.

### Selisih filter lama dengan deskripsi

[Konverter saat ini](../scripts/gtfs_to_geojson.py#L44) mengambil kode pendek atau ID cadangan, memangkas spasi dan memakai huruf kapital. Setelah pengecualian pada kode atau ID, mode terpisah memilih 14 kode BRT persis, 31 kode dengan awalan B/D/S/T/P dan 98 sisanya sebagai Non-BRT. [Tes pemisahan](../tests/gtfs.test.mjs#L122) mengunci perilaku ini, termasuk contoh 1A.

Semua 18 rute berdeskripsi Transjabodetabek lolos awalan. **13 dari 31 hasil (41,94%) salah positif** terhadap deskripsi. Tidak ada yang terlewat. SH1 dan SH2 cocok dengan deskripsi, tetapi masih memerlukan keputusan cakupan. Tabel ini memuat semua salah positif.

| Kode | route_long_name | route_desc | Trip |
| --- | --- | --- | --- |
| B13 | Summarecon Bekasi - Blok M | Royaltrans | 2 |
| B14 | Bekasi Barat - Kuningan | Royaltrans | 2 |
| BW1 | Sejarah Jakarta | Bus Wisata | 3 |
| BW2 | Monas Explorer | Bus Wisata | 1 |
| BW4 | Pencakar Langit | Bus Wisata | 1 |
| D31 | Cinere - Kuningan | Royaltrans | 2 |
| D32 | Cinere - Bundaran Senayan | Royaltrans | 2 |
| S12 | Term. BSD - Fatmawati | Royaltrans | 2 |
| S12R | Term. BSD - Fatmawati | Royaltrans | 2 |
| S14 | Summarecon Serpong - Lebak Bulus | Royaltrans | 2 |
| S14R | Summarecon Serpong - Lebak Bulus | Royaltrans | 2 |
| S31 | Bintaro - Fatmawati | Royaltrans | 2 |
| S31R | Bintaro - Fatmawati | Royaltrans | 2 |

Sebaliknya, semua 17 varian berdeskripsi BRT masuk Non-BRT di konverter lama. Sisanya dalam kategori Non-BRT lama adalah 64 Angkutan Umum Integrasi, 14 Rusun dan 3 Royaltrans (1K, 1T, 6P). Rute khusus itu tidak memiliki kategori sendiri di konverter. Semua kode yang berselisih dapat dilacak di dua tabel berikut.

### Seluruh varian dan lintas BRT

Dari 31 rute berdeskripsi BRT, 14 koridor utama membentuk acuan M. Dua dari 17 varian berlabel BRT hanya beroperasi pada HL. Keduanya tetap terlihat di tabel ini dan dihitung sekali dalam kelompok tinjauan. Kolom sama menghitung ID identik dengan M. Kolom saudara menghitung ID lain dengan induk yang juga dipakai M. Empat ID tanpa induk milik 4D sudah termasuk dalam kolom sama. Setiap baris memenuhi sama + saudara = ID.

| Kode | route_long_name | route_desc | Trip | Hari | ID | Sama | Saudara | Tanpa induk | Keputusan |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2A | Pulo Gadung - Rawa Buaya via Balai Kota | BRT | 4 | SH | 55 | 48 | 7 | 0 | Varian |
| 3F | Kalideres - Senayan Bank Jakarta | BRT | 3 | HM/SH | 33 | 29 | 4 | 0 | Varian |
| 3H | Damai - Kota | BRT | 4 | HK/SH | 23 | 18 | 5 | 0 | Varian |
| 4D | Pulo Gadung - Kuningan | BRT | 1 | SH | 45 | 32 | 13 | 4 | Varian |
| 5C | Cililitan - Juanda | BRT | 8 | SH | 45 | 37 | 8 | 0 | Varian |
| 6A | Ragunan - Balai Kota via Kuningan | BRT | 5 | SH | 46 | 35 | 11 | 0 | Varian |
| 6B | Ragunan - Balai Kota via Semanggi | BRT | 5 | SH | 46 | 27 | 19 | 0 | Varian |
| 6V | Ragunan - Senayan Bank Jakarta | BRT | 4 | HM/SH | 35 | 25 | 10 | 0 | Varian |
| 7F | Kampung Rambutan - Juanda via Cempaka Putih | BRT | 5 | SH | 44 | 40 | 4 | 0 | Varian |
| 9A | Cililitan - Grogol | BRT | 3 | SH | 38 | 35 | 3 | 0 | Varian |
| 9C | Pinang Ranti - Bundaran Senayan | BRT | 3 | HM/SH | 31 | 25 | 6 | 0 | Varian |
| 9N | Pinang Ranti - Simpang Cawang | BRT | 1 | HL | 7 | 6 | 1 | 0 | Tinjau |
| 9ST | Grogol Reformasi - Roxy | BRT | 1 | SH | 7 | 6 | 1 | 0 | Varian |
| 10H | Tanjung Priok - Bundaran Senayan | BRT | 4 | SH | 31 | 27 | 4 | 0 | Varian |
| 13B | Puri Beta - Pancoran | BRT | 2 | SH | 28 | 21 | 7 | 0 | Varian |
| 13E | Puri Beta - Flyover Kuningan | BRT | 4 | HL | 41 | 22 | 19 | 0 | Tinjau |
| L13E | Puri Beta - Flyover Kuningan (Express) | BRT | 5 | HK | 25 | 6 | 19 | 0 | Varian |

**Tidak ada varian yang seluruh ID-nya persis sama dengan ID utama.** Secara keseluruhan 17 varian memakai 348 ID, 271 di antaranya identik dengan M dan 77 lainnya berbagi induk dengan M. Enam belas varian hanya memakai titik berinduk yang juga dilayani M. Satu pengecualian, 4D, memakai 41 titik berinduk dan empat titik mandiri yang juga dilayani Koridor 4. Seluruh 17 varian tetap berada di 252 lokasi acuan. Penamaan GTFS dan hubungan induk tidak membuktikan keberadaan peron tertutup atau lajur khusus di lapangan.

Kode berakhiran huruf juga muncul pada pengumpan. Contohnya 1A memakai 89 ID, 21 sama dengan M dan 65 tanpa induk. Pada 4C seluruh 85 ID tanpa induk dan tidak satu pun sama dengan M. Sebaliknya 6A berdeskripsi BRT, 35 ID sama dan 11 lagi berbagi induk. Tabel berikut mencakup seluruh Angkutan Umum Integrasi dan Transjabodetabek agar rute campuran dapat diperiksa tanpa menyimpulkan jenis layanan dari akhiran kode.

#### Angkutan Umum Integrasi

| Kode | Trip | Hari | ID | Sama M | ID di induk M | Tanpa induk | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1A | 9 | HL/SH | 89 | 21 | 24 | 65 | Kandidat |
| 1B | 2 | HK/SH | 22 | 4 | 6 | 14 | Kandidat |
| 1C | 2 | SH | 76 | 0 | 0 | 73 | Kandidat |
| 1E | 2 | SH | 45 | 0 | 0 | 45 | Kandidat |
| 1F | 2 | HK/SH | 13 | 4 | 6 | 6 | Kandidat |
| 1H | 4 | SH | 25 | 0 | 0 | 23 | Kandidat |
| 1M | 2 | SH | 96 | 0 | 0 | 94 | Kandidat |
| 1P | 5 | SH | 69 | 0 | 0 | 68 | Kandidat |
| 1Q | 3 | HM/SH | 71 | 2 | 2 | 67 | Kandidat |
| 1R | 2 | SH | 48 | 0 | 0 | 46 | Kandidat |
| 1W | 4 | HM/SH | 18 | 14 | 17 | 1 | Kandidat |
| 2B | 3 | SH | 47 | 0 | 0 | 31 | Kandidat |
| 2P | 1 | SH | 38 | 0 | 0 | 38 | Kandidat |
| 2Q | 3 | SH | 13 | 0 | 0 | 13 | Kandidat |
| 3D | 3 | SH | 52 | 7 | 7 | 45 | Kandidat |
| 3E | 2 | SH | 54 | 1 | 2 | 52 | Kandidat |
| 4B | 3 | HK/SH | 101 | 0 | 0 | 99 | Kandidat |
| 4C | 3 | SH | 85 | 0 | 0 | 85 | Kandidat |
| 4F | 3 | SH | 102 | 0 | 0 | 102 | Kandidat |
| 4K | 3 | SH | 69 | 17 | 21 | 48 | Kandidat |
| 5B | 1 | SH | 16 | 5 | 6 | 10 | Kandidat |
| 5F | 1 | SH | 50 | 0 | 0 | 50 | Kandidat |
| 5M | 8 | SH | 76 | 0 | 0 | 74 | Kandidat |
| 5N | 3 | SH | 121 | 4 | 9 | 112 | Kandidat |
| 6C | 1 | SH | 21 | 0 | 2 | 18 | Kandidat |
| 6D | 3 | HM/SH | 48 | 0 | 0 | 47 | Kandidat |
| 6H | 3 | SH | 87 | 29 | 36 | 51 | Kandidat |
| 6K | 1 | SH | 27 | 0 | 2 | 25 | Kandidat |
| 6M | 3 | HK/SH | 35 | 13 | 29 | 2 | Kandidat |
| 6N | 4 | HK/SH | 56 | 1 | 2 | 53 | Kandidat |
| 6Q | 1 | SH | 28 | 0 | 0 | 28 | Kandidat |
| 6T | 3 | SH | 84 | 0 | 0 | 84 | Kandidat |
| 6U | 3 | SH | 62 | 10 | 12 | 50 | Kandidat |
| 6W | 1 | SH | 61 | 1 | 2 | 59 | Kandidat |
| 7A | 3 | SH | 62 | 0 | 0 | 62 | Kandidat |
| 7B | 4 | HK/SH | 91 | 18 | 21 | 69 | Kandidat |
| 7C | 1 | SH | 4 | 0 | 2 | 2 | Kandidat |
| 7D | 1 | SH | 38 | 9 | 11 | 27 | Kandidat |
| 7E | 2 | SH | 44 | 6 | 7 | 37 | Kandidat |
| 7P | 3 | SH | 69 | 3 | 4 | 65 | Kandidat |
| 7Q | 4 | SH | 67 | 3 | 3 | 63 | Kandidat |
| 7R | 1 | HK | 22 | 20 | 21 | 1 | Kandidat |
| 7T | 1 | HM | 20 | 19 | 19 | 1 | Tinjau |
| 7U | 1 | HK | 21 | 18 | 20 | 1 | Kandidat |
| 7V | 1 | SH | 10 | 0 | 0 | 10 | Kandidat |
| 7W | 1 | SH | 11 | 0 | 0 | 11 | Kandidat |
| 8C | 3 | HK/SH | 64 | 0 | 0 | 63 | Kandidat |
| 8D | 2 | SH | 82 | 1 | 2 | 78 | Kandidat |
| 8E | 3 | HM/SH | 92 | 3 | 4 | 87 | Kandidat |
| 8K | 2 | SH | 49 | 1 | 2 | 47 | Kandidat |
| 8M | 1 | SH | 43 | 3 | 4 | 37 | Kandidat |
| 8N | 2 | SH | 36 | 0 | 3 | 33 | Kandidat |
| 9D | 6 | HK/HM/SH | 94 | 4 | 9 | 83 | Kandidat |
| 9E | 4 | HK/SH | 46 | 8 | 16 | 29 | Kandidat |
| 9H | 3 | SH | 84 | 0 | 0 | 84 | Kandidat |
| 11D | 2 | SH | 62 | 3 | 4 | 58 | Kandidat |
| 11Q | 1 | SH | 56 | 1 | 1 | 55 | Kandidat |
| 11W | 2 | HK/SH | 56 | 0 | 0 | 56 | Kandidat |
| 12A | 2 | SH | 38 | 8 | 8 | 30 | Kandidat |
| 12B | 2 | SH | 68 | 17 | 20 | 48 | Kandidat |
| 12P | 3 | SH | 35 | 6 | 6 | 29 | Kandidat |
| 14A | 2 | SH | 23 | 15 | 16 | 7 | Kandidat |
| 14B | 3 | SH | 73 | 9 | 9 | 64 | Kandidat |
| 51ST | 3 | HM | 34 | 24 | 33 | 1 | Tinjau |

#### Transjabodetabek

| Kode | Trip | Hari | ID | Sama M | ID di induk M | Tanpa induk | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| B11 | 5 | HM/SH | 14 | 0 | 0 | 11 | Kandidat |
| B21 | 3 | SH | 25 | 0 | 0 | 24 | Kandidat |
| B25 | 5 | SH | 48 | 13 | 14 | 30 | Kandidat |
| B41 | 6 | SH | 9 | 0 | 1 | 8 | Kandidat |
| B51 | 6 | SH | 15 | 0 | 0 | 15 | Kandidat |
| D11 | 5 | HM/SH | 27 | 0 | 0 | 27 | Kandidat |
| D21 | 3 | SH | 70 | 0 | 0 | 70 | Kandidat |
| D41 | 6 | HK/SH | 23 | 2 | 2 | 21 | Kandidat |
| P11 | 3 | HK/SH | 19 | 7 | 9 | 10 | Kandidat |
| S11 | 3 | SH | 51 | 0 | 0 | 51 | Kandidat |
| S21 | 3 | SH | 67 | 0 | 0 | 67 | Kandidat |
| S22 | 6 | HK/SH | 45 | 0 | 0 | 45 | Kandidat |
| S61 | 5 | HM/SH | 34 | 14 | 18 | 16 | Kandidat |
| SH1 | 2 | SH | 44 | 0 | 0 | 44 | Tinjau |
| SH2 | 5 | HM/SH | 24 | 0 | 0 | 24 | Tinjau |
| T11 | 6 | SH | 42 | 0 | 0 | 42 | Kandidat |
| T12 | 3 | SH | 38 | 0 | 0 | 38 | Kandidat |
| T31 | 5 | HM/SH | 35 | 10 | 13 | 22 | Kandidat |

Kolom sama M dan ID di induk M bisa tumpang tindih. Di sini N berarti Non-BRT reguler dan T berarti Transjabodetabek kandidat. Seluruh 62 rute N dan 16 rute T memiliki titik tanpa induk. Sebanyak 35 rute N dan 5 rute T memakai ID yang sama dengan M. Jika memakai induk BRT sebagai acuan, jumlahnya menjadi 39 dan 6 rute. Contohnya B41 tidak berbagi ID dengan M, tetapi satu lokasi induknya juga dilayani M.

### Seluruh rute `review_special`

Rekomendasi awal menahan 36 rute berikut dari cakupan dasar sampai ada keputusan tentang akses umum, tarif atau waktu operasi. Kolom tarif memakai `fare_rules` dan `fare_attributes` dalam rupiah. Nilai kosong berarti aturan tarif untuk ID itu tidak ditemukan.

| Kode | route_long_name | route_desc | Hari | Trip | ID | Sama M | Tarif Rp | Alasan |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 7T | Cibubur - Tanjung Priok | Angkutan Umum Integrasi | HM | 1 | 20 | 19 | 3.500 | Minggu 05.00–06.00 |
| 51ST | Shuttle HBKB Ancol | Angkutan Umum Integrasi | HM | 3 | 34 | 24 | 3.500 | HBKB Minggu 06.00–10.00 |
| 9N | Pinang Ranti - Simpang Cawang | BRT | HL | 1 | 7 | 6 | 3.500 | BRT akhir pekan |
| 13E | Puri Beta - Flyover Kuningan | BRT | HL | 4 | 41 | 22 | 3.500 | BRT akhir pekan |
| BW1 | Sejarah Jakarta | Bus Wisata | SH | 3 | 3 | 0 | 0 | Wisata |
| BW2 | Monas Explorer | Bus Wisata | SH | 1 | 10 | 0 | 0 | Wisata |
| BW4 | Pencakar Langit | Bus Wisata | SH | 1 | 18 | 0 | 0 | Wisata |
| 1K | Cibubur Junction - Blok M | Royaltrans | HK | 2 | 16 | 0 | 20.000 | Premium |
| 1T | Cibubur - Balai Kota | Royaltrans | HK | 2 | 26 | 0 | 20.000 | Premium |
| 6P | Cibubur - Kuningan | Royaltrans | HK | 2 | 30 | 0 | 20.000 | Premium |
| B13 | Summarecon Bekasi - Blok M | Royaltrans | HK | 2 | 18 | 0 | 20.000 | Premium |
| B14 | Bekasi Barat - Kuningan | Royaltrans | HK | 2 | 28 | 0 | 20.000 | Premium |
| D31 | Cinere - Kuningan | Royaltrans | HK | 2 | 34 | 0 | 20.000 | Premium |
| D32 | Cinere - Bundaran Senayan | Royaltrans | HK | 2 | 15 | 0 | 20.000 | Premium |
| S12 | Term. BSD - Fatmawati | Royaltrans | HK | 2 | 3 | 0 | 20.000 | Premium |
| S12R | Term. BSD - Fatmawati | Royaltrans | HK | 2 | 3 | 0 | Kosong | Premium |
| S14 | Summarecon Serpong - Lebak Bulus | Royaltrans | HK | 2 | 11 | 0 | 35.000 | Premium |
| S14R | Summarecon Serpong - Lebak Bulus | Royaltrans | HK | 2 | 11 | 0 | Kosong | Premium |
| S31 | Bintaro - Fatmawati | Royaltrans | HK | 2 | 3 | 0 | 20.000 | Premium |
| S31R | Bintaro - Fatmawati | Royaltrans | HK | 2 | 3 | 0 | Kosong | Premium |
| 2F | Rusun Cakung Barat - Pulo Gadung | Rusun | SH | 1 | 36 | 0 | 3.500 | Lingkup rusun |
| 2H | Rusun Jati Rawasari - Senen | Rusun | SH | 1 | 23 | 0 | 3.500 | Lingkup rusun |
| 3A | Rusun Pesakih - Kalideres | Rusun | SH | 2 | 13 | 0 | 3.500 | Lingkup rusun |
| 3B | Rusun Flamboyan - Cengkareng | Rusun | SH | 3 | 23 | 0 | 3.500 | Lingkup rusun |
| 3C | Rusun Kapuk Muara - Rusun Tambora | Rusun | SH | 4 | 36 | 6 | 3.500 | Lingkup rusun |
| 4E | Rusun Jatinegara Kaum - Pulo Gadung | Rusun | SH | 1 | 32 | 0 | 3.500 | Lingkup rusun |
| 10B | Rusun Cipinang Besar Selatan - Halim | Rusun | SH | 3 | 8 | 0 | 3.500 | Lingkup rusun |
| 11B | Rusun Rawa Bebek - Penggilingan | Rusun | SH | 3 | 20 | 0 | 3.500 | Lingkup rusun |
| 11C | Rusun Pulo Gebang - Penggilingan | Rusun | SH | 1 | 19 | 0 | 3.500 | Lingkup rusun |
| 11M | Rusun Rawa Bebek - Bukit Duri | Rusun | SH | 1 | 44 | 24 | 3.500 | Lingkup rusun |
| 11P | Rusun Pondok Bambu - Walikota Jakarta Timur | Rusun | SH | 2 | 48 | 0 | 3.500 | Lingkup rusun |
| 11R | Rusun Cakung KM 2 - Penggilingan via Rusun PIK | Rusun | SH | 1 | 46 | 4 | 3.500 | Lingkup rusun |
| 12C | Rusun Waduk Pluit - Rusun Penjaringan | Rusun | SH | 4 | 16 | 2 | 3.500 | Lingkup rusun |
| 12F | Rusun Marunda - Rusun Waduk Pluit | Rusun | SH | 1 | 75 | 0 | 3.500 | Lingkup rusun |
| SH1 | Kalideres - Perkantoran Soekarno-Hatta | Transjabodetabek | SH | 2 | 44 | 0 | 3.500 | Perkantoran bandara |
| SH2 | Blok M - Bandara Soekarno-Hatta | Transjabodetabek | HM/SH | 5 | 24 | 0 | 15.000 | Bandara, tarif khusus |

- **Wisata, premium dan rusun.** Enam rute dengan kata Rusun pada nama panjang tetap mengikuti aturan Mikrotrans (kode rute `JAK`), yaitu JAK.15, JAK.58, JAK.60, JAK.90, JAK.100 dan JAK.110A. Tiga Bus Wisata, 13 Royaltrans dan 14 Rusun masuk tinjauan berdasarkan deskripsi. S12R, S14R dan S31R masing-masing memiliki nama panjang serta himpunan halte identik dengan pasangan tanpa R. Ketiganya tidak punya baris tarif. Kesamaan ID halte belum membuktikan jadwal yang sama.
- **Bandara.** SH1 bertujuan ke perkantoran Soekarno-Hatta dengan tarif Rp3.500. SH2 menyebut Bandara Soekarno-Hatta dengan tarif Rp15.000. Pertimbangkan SH1 terpisah dari SH2. Keduanya bersama menambah 58 ID pada himpunan Transjabodetabek dan tidak menambah ID yang sama dengan M.
- **Hari terbatas.** HL saja berlaku untuk 9N dan 13E. HM saja berlaku untuk 7T dan 51ST. Layanan HBKB 51ST merupakan kasus kegiatan berkala yang eksplisit. Tidak ada rute lain berlabel event atau sementara secara eksplisit pada nama panjang atau deskripsi. Nama halte temporer belum menetapkan status rute.
- **Hari kerja.** HK saja berlaku untuk 13 Royaltrans, 7R, 7U dan L13E. L13E adalah ekspres BRT. 7R dan 7U tetap kandidat pengumpan berdasar deskripsi dengan catatan keduanya hanya punya satu jendela 05.00–06.00 pada hari kerja. Putuskan apakah skor sepanjang hari perlu menahan dua rute ini juga. 9ST berlabel BRT, SH, 05.00–22.00. Tidak ada bukti kalender bahwa 9ST bersifat sementara.
- **Campuran hari.** Rute dengan HL/HM sekaligus layanan lain tetap dibedakan dari empat rute akhir pekan saja. Daftar lengkapnya adalah 1, 1A, 1Q, 1W, 3, 3F, 4, 6D, 6V, 8, 8E, 9C, 9D, B11, D11, JAK.93, S61, SH2, T31.
- **Malam.** Tidak ada label AMARI atau layanan malam tersendiri pada kode, deskripsi, nama rute, `trip_short_name` atau `trip_headsign`. Ada 88 jendela 00.00–23.59.59, terdiri dari 86 di Koridor 1–14 dan dua di JAK.47. Tiga jendela 22.00–23.59.59 milik JAK.52. Jam tersebut tidak cukup untuk menamai layanan malam terpisah.

### Dampak keputusan cakupan

Setiap baris memakai basis 107 rute yang sama. Penambahan pada baris berbeda tidak boleh dijumlahkan karena halte bisa beririsan.

| Skenario | Rute | ID unik | Selisih ID | Lokasi via induk |
| --- | --- | --- | --- | --- |
| Dasar | 107 | 2.845 | 0 | 2.523 |
| Tanpa 7R dan 7U | 105 | 2.843 | -2 | 2.523 |
| Tambah 9N dan 13E | 109 | 2.845 | 0 | 2.523 |
| Tambah 7T dan 51ST | 109 | 2.846 | 1 | 2.524 |
| Tambah SH1 | 108 | 2.889 | 44 | 2.567 |
| Tambah SH2 | 108 | 2.859 | 14 | 2.537 |
| Tambah dua rute bandara | 109 | 2.893 | 48 | 2.571 |
| Tambah enam rute terbatas dan bandara | 113 | 2.894 | 49 | 2.572 |
| Tambah Rusun | 121 | 3.050 | 205 | 2.728 |
| Tambah Bus Wisata | 110 | 2.848 | 3 | 2.526 |
| Tambah Royaltrans | 120 | 2.897 | 52 | 2.575 |
| Semua tinjauan | 143 | 3.152 | 307 | 2.830 |

## 3. Halte, koordinat dan duplikasi

### Seberapa jauh induk GTFS bisa dipakai?

Dari 8.149 ID mentah, 7.875 muncul dalam `stop_times`. Seluruh 274 ID yang tidak muncul adalah induk bertipe 1 dan semuanya dirujuk anak aktif. Tidak ada induk hilang, anak yang menunjuk ke tipe selain 1, atau pengulangan kombinasi `trip_id` dan `stop_sequence`. Sebanyak 270 induk berawalan H dan empat berawalan B. Jangan menentukan jenis fasilitas dari awalan ID.

| Populasi | ID | Tipe 0 | Tipe 1 | Tipe kosong | location_type terisi | parent_station terisi | Induk berbeda |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Mentah | 8.149 | 7.805 | 274 | 70 | 99,14% | 7,40% | 0 |
| Aktif semua | 7.875 | 7.805 | 0 | 70 | 99,11% | 7,66% | 274 |
| Kandidat | 2.845 | 2.826 | 0 | 19 | 99,33% | 20,84% | 271 |
| brt_main | 459 | 459 | 0 | 0 | 100,00% | 99,13% | 248 |
| brt_variant_or_cross | 346 | 346 | 0 | 0 | 100,00% | 98,84% | 169 |
| non_brt_regular | 2.247 | 2.232 | 0 | 15 | 99,33% | 12,86% | 168 |
| transjabodetabek | 460 | 454 | 0 | 6 | 98,70% | 10,87% | 36 |
| excluded_mikrotrans | 5.864 | 5.816 | 0 | 48 | 99,18% | 0,22% | 6 |
| review_special | 649 | 640 | 0 | 9 | 98,61% | 20,49% | 82 |

Sebanyak 591 titik G dan 12 titik P punya induk di seluruh feed. Di antara 271 induk kandidat, 211 punya sedikitnya dua anak kandidat dan 60 hanya satu. Induk membantu mengelompokkan peron, tetapi 2.252 titik kandidat tetap tanpa induk. Tidak ada jaminan halte pergi dan pulang sudah berpasangan. Jangan menghapus 19 titik aktif kandidat hanya karena tipe lokasinya kosong.

### Integritas lokasi dan nama

Pemeriksaan memakai koordinat asli sebelum pembulatan. Batas inklusif mengikuti parser, yaitu bujur 106,2 sampai 107,35 dan lintang −6,95 sampai −5,85. Kolom sama dan dibulatkan menghitung pasangan tak berurutan dari ID berbeda. Tambahan hanya memuat pasangan yang awalnya berbeda dan menjadi sama setelah Python `round(float, 5)` seperti di konverter.

| Populasi | Kosong/tidak valid | Nol | Luar batas | Sama persis | Dibulatkan | Tambahan |
| --- | --- | --- | --- | --- | --- | --- |
| Mentah | 0 | 0 | 0 | 66 | 71 | 5 |
| Aktif semua | 0 | 0 | 0 | 14 | 15 | 1 |
| Kandidat | 0 | 0 | 0 | 14 | 15 | 1 |
| Kandidat + tinjauan | 0 | 0 | 0 | 14 | 15 | 1 |

Satu tabrakan baru antartitik aktif terjadi pada Kemanggisan Arah Selatan. G00434 berada di (106.797265, -6.189783) dan P00225 di (106.79726, -6.189781), sekitar 0,60 m terpisah. Keduanya anak H00224S. Empat pasangan baru lainnya melibatkan induk, yaitu H00237P/G00369, H00220S/G00433, H00224S/G00434 dan H00101P/G00594.

Tidak ada nama kosong. Ada 269 nama persis yang berulang di tabel mentah, 210 di seluruh titik aktif dan 206 di kandidat. Dari 603 relasi anak dan induk, 17 memiliki teks nama berbeda. Dua hanya berbeda kapitalisasi (Asean/ASEAN) dan 15 menambahkan arah. Nama berulang tidak cukup untuk menghapus ID. Kode `TEMP501` pada 11Q bernama Term. Kampung Melayu 4 perlu diperiksa saat feed berganti.

### Pasangan yang berdekatan

Jarak memakai Haversine dengan radius bumi 6.371.008,8 m. Pencarian memakai sel 0,0005 derajat beserta delapan tetangga, lalu memeriksa jarak asli. Ambang kumulatif meliputi batasnya. Setiap pasangan ID hanya dihitung sekali pada satu ambang meskipun dilayani banyak rute. Nol meter berarti dua angka koordinat sama persis.

Nama **mirip** berarti sama setelah huruf dikecilkan, karakter di luar a–z dan angka diganti spasi, spasi dirapikan, awalan Sbr atau Seberang, bagian mulai kata Arah dan angka akhir satu atau dua digit dihapus berurutan. Hasil kosong tidak dianggap cocok. Aturan longgar ini sengaja menangkap pasangan arah. Angka jalur atau alamat bisa ikut hilang sehingga metrik ini hanya untuk penyaringan.

| Populasi | Ambang m | Pasangan | Mirip | Beda | ID terlibat | Klaster termasuk tunggal |
| --- | --- | --- | --- | --- | --- | --- |
| Kandidat | 0 | 14 | 13 | 1 | 17 | 2.835 |
| Kandidat | 25 | 782 | 656 | 126 | 1.002 | 2.263 |
| Kandidat | 40 | 1.122 | 846 | 276 | 1.384 | 2.050 |
| Kandidat | 50 | 1.271 | 915 | 356 | 1.535 | 1.960 |
| Kandidat + tinjauan | 0 | 14 | 13 | 1 | 17 | 3.142 |
| Kandidat + tinjauan | 25 | 845 | 703 | 142 | 1.090 | 2.520 |
| Kandidat + tinjauan | 40 | 1.225 | 919 | 306 | 1.521 | 2.279 |
| Kandidat + tinjauan | 50 | 1.395 | 997 | 398 | 1.690 | 2.178 |
| Aktif semua | 0 | 14 | 13 | 1 | 17 | 7.865 |
| Aktif semua | 25 | 2.095 | 1.607 | 488 | 3.459 | 6.037 |
| Aktif semua | 40 | 2.927 | 2.056 | 871 | 4.577 | 5.407 |
| Aktif semua | 50 | 3.359 | 2.203 | 1.156 | 5.032 | 5.119 |

### Lima belas pasangan kandidat

Tiap baris menampilkan nama persis dan ID sumber. Nama lengkap Seberang muncul pada B06043P (Seberang Food Street), tetapi tidak ada pasangan kandidat dengan kata lengkap itu dalam 50 m. Catatan menyatakan petunjuk untuk pemeriksaan. Kedekatan tidak membuktikan akses jalan kaki antararah.

| ID, nama dan induk A | ID, nama dan induk B | Meter | Catatan |
| --- | --- | --- | --- |
| B07548P Tol Barat 2 (tanpa induk) | G00675 Bekasi Barat (H00009P) | 0,00 | Koordinat sama, nama dan induk berbeda |
| G00434 Kemanggisan Arah Selatan (H00224S) | P00225 Kemanggisan Arah Selatan (H00224S) | 0,60 | Tabrakan setelah pembulatan |
| B06578P Blok M Jalur 3 (tanpa induk) | G00729 Blok M Jalur 2 (B06577P) | 4,37 | Nomor jalur berbeda |
| B03124P RS Aulia (tanpa induk) | B04275P Sbr. RS Aulia (tanpa induk) | 4,42 | Sbr. walau sangat dekat |
| B04263P Sbr. Puskesmas Setiabudi (tanpa induk) | B06055P Puskesmas Setiabudi (tanpa induk) | 4,59 | Nama dasar sama |
| G00496 Plumpang Arah Utara (H00175P) | G00497 Plumpang Arah Selatan (H00175P) | 5,97 | Dua arah satu induk |
| B00822P Jagal 1 (tanpa induk) | B00823P Jagal 2 (tanpa induk) | 10,00 | Nomor akhir berbeda |
| B06734P Jln. Barito II (tanpa induk) | B06740P Sbr. Jln. Barito II (tanpa induk) | 10,10 | Pertahankan angka Romawi |
| B08168P Simpang Parung Bingung 1 (tanpa induk) | B08171P Simpang Parung Bingung 2 (tanpa induk) | 15,07 | Pasangan 1 dan 2 |
| B08460P Simprug 4 (tanpa induk) | G00380 Simprug (H00216P) | 15,36 | Titik mandiri dekat anak BRT |
| B01882P Kec. Pesanggrahan (tanpa induk) | B03906P Sbr. Kec. Pesanggrahan (tanpa induk) | 20,02 | Penanda seberang |
| B02867P Plaza Kemang 88 (tanpa induk) | B04209P Sbr. Plaza Kemang 88 (tanpa induk) | 25,12 | Sedikit di luar 25 m |
| B00814P ITC Fatmawati (tanpa induk) | B03626P Sbr. ITC Fatmawati (tanpa induk) | 30,43 | Masuk 40 m |
| B04215P Sbr. Polsek Ciracas (tanpa induk) | B08484P Polsek Ciracas (tanpa induk) | 35,44 | Masuk 40 m |
| B01762P Jembatan Pintu Satu (tanpa induk) | B03883P Sbr. Jembatan Pintu Satu (tanpa induk) | 40,45 | Hanya masuk 50 m |

## 4. Pewarisan fasilitas dan pertemuan sesama TJ

M mewakili 14 koridor utama, V mewakili 15 varian kandidat, N mewakili 62 Non-BRT reguler dan T mewakili 16 Transjabodetabek. Angka memakai satu populasi tetap 2.845 ID. Setiap baris menghitung unit unik, bukan jumlah kunjungan atau perkalian rute.

- **ID** mempertahankan semua peron. **Induk** mengganti anak dengan induk dan mempertahankan titik mandiri.
- **25 m dan 40 m** memakai komponen terhubung. Dua titik membentuk sisi jika jaraknya paling jauh sesuai ambang, tanpa syarat nama atau induk. Titik tunggal tetap dihitung. Ini uji sensitivitas penggabungan spasial.
- **Induk + nama** lebih dahulu menggabungkan anak dari induk yang sama. Hanya titik tanpa induk yang boleh berpasangan dengan sesama titik tanpa induk berdasarkan ambang dan nama mirip. Ini simulasi yang masih memerlukan pemeriksaan arah dan diameter.

Di radius 25 m, 36 komponen memiliki diameter di atas 25 m karena sambungan berantai. Satu komponen mencampur dua induk, B06577P (Blok M Jalur 2) dan H00014P (Blok M). Pada 40 m ada 27 komponen melampaui diameter tersebut dan delapan komponen mencampur beberapa induk. Angka berbasis radius bisa memecah induk yang peronnya jauh sekaligus menggabungkan fasilitas berbeda.

### Irisan per unit

B adalah acuan fasilitas dalam skenario. Kolom gabungan menghitung B yang bertemu N atau T, dengan irisan tiga kelas dihitung sekali. Kolom terakhir menghitung unit T di luar B, termasuk yang juga melayani N.

| Unit | B | Semua | Unit B | Unit N | Unit T | B dan N | B dan T | Gabungan | Ketiganya | T di luar B |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ID | M | 2.845 | 459 | 2.247 | 460 | 196 | 36 | 200 | 32 | 424 |
| ID | M + V | 2.845 | 536 | 2.247 | 460 | 238 | 41 | 242 | 37 | 419 |
| Induk | M | 2.523 | 252 | 2.126 | 446 | 150 | 33 | 152 | 31 | 413 |
| Induk | M + V | 2.523 | 252 | 2.126 | 446 | 150 | 33 | 152 | 31 | 413 |
| 25 m | M | 2.263 | 258 | 1.921 | 416 | 174 | 43 | 180 | 37 | 373 |
| 25 m | M + V | 2.263 | 259 | 1.921 | 416 | 174 | 43 | 180 | 37 | 373 |
| 40 m | M | 2.050 | 247 | 1.753 | 384 | 177 | 44 | 183 | 38 | 340 |
| 40 m | M + V | 2.050 | 247 | 1.753 | 384 | 177 | 44 | 183 | 38 | 340 |
| Induk + nama 25 m | M | 2.379 | 252 | 2.004 | 424 | 150 | 33 | 152 | 31 | 391 |
| Induk + nama 25 m | M + V | 2.379 | 252 | 2.004 | 424 | 150 | 33 | 152 | 31 | 391 |
| Induk + nama 40 m | M | 2.281 | 252 | 1.921 | 409 | 150 | 33 | 152 | 31 | 376 |
| Induk + nama 40 m | M + V | 2.281 | 252 | 1.921 | 409 | 150 | 33 | 152 | 31 | 376 |

Semua ID 9N dan 13E sudah ada di M atau V. Memasukkan dua varian akhir pekan ke acuan B menghasilkan irisan yang sama seperti M + V. Varian menambah cakupan ID karena masing-masing peron bisa memiliki ID sendiri. Pada tingkat induk hasilnya tetap sama.

### Berapa ID yang terkena pewarisan?

Tabel ini kembali menghitung **ID asal** dalam unit yang mengandung acuan B. Kolom lokasi T di luar B tetap berupa unit untuk membedakan kedua satuan.

| Unit pencocokan | Acuan | ID N berbagi | ID T berbagi | ID T di luar | Lokasi T di luar |
| --- | --- | --- | --- | --- | --- |
| ID | M | 196 | 36 | 424 | 424 |
| ID | M + V | 238 | 41 | 419 | 419 |
| ID | M berinduk | 194 | 34 | 426 | 426 |
| Induk | M | 257 | 46 | 414 | 413 |
| Induk | M + V | 257 | 46 | 414 | 413 |
| Induk | M berinduk | 255 | 44 | 416 | 415 |
| 25 m | M | 316 | 56 | 404 | 373 |
| 25 m | M + V | 316 | 56 | 404 | 373 |
| 25 m | M berinduk | 314 | 54 | 406 | 375 |
| 40 m | M | 353 | 64 | 396 | 340 |
| 40 m | M + V | 353 | 64 | 396 | 340 |
| 40 m | M berinduk | 350 | 62 | 398 | 342 |

**Usulan ketat untuk bobot fisik.** Gunakan 455 ID berinduk pada M sebagai bukti awal 248 fasilitas kandidat BRT. Dari 459 ID utama, empat ID berikut tidak punya induk. Feed tidak memastikan jenis peronnya. Tahan promosi otomatis di empat titik ini sampai ada konfirmasi.

| ID utama tanpa induk | Nama | Rute yang memakai ID |
| --- | --- | --- |
| B08047P | Simpang Pramuka 1 | 4, 4D |
| B08048P | Simpang Pramuka 2 | 4, 4D |
| B08301P | Halte Manggarai Temporer 1 | 4, 4D, 6M, B25 |
| B08302P | Halte Manggarai Temporer 2 | 4, 4D, 6M, B25 |

Aturan ketat melalui induk menemukan **255 ID N di 148 induk dan 44 ID T di 31 induk**. Dari keduanya, 29 induk memiliki ketiga kelompok. Total 150 induk BRT melayani N atau T. Contoh yang luput jika hanya mencocokkan ID adalah G00719 pada B41, anak Cawang Sentral H00030P. Sebaliknya kedua titik Manggarai Temporer dipakai 6M dan B25, sehingga statusnya memengaruhi kedua kelompok. Jika empat ID mandiri ikut diakui sebagai fasilitas, ada 252 lokasi acuan, 257 ID N dan 46 ID T yang cocok.

### Transit TJ saja, maksimum 15 poin

Koridor berbeda dihitung dari jumlah kode unik 1–14 yang melayani unit. Angka alternatif semua kode BRT memperlihatkan akibat menghitung setiap varian kandidat sebagai koridor sendiri. Kolom terakhir menghitung gabungan lokasi yang memenuhi salah satu kondisi utama. Tidak ada rel atau skor yang dihitung.

| Unit | ≥2 koridor utama | ≥2 kode termasuk V | M dan N | M dan T | M dan (N atau T) | Kedua syarat | Salah satu |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ID | 59 | 326 | 196 | 36 | 200 | 32 | 227 |
| Induk | 53 | 187 | 150 | 33 | 152 | 39 | 166 |
| 25 m | 53 | 192 | 174 | 43 | 180 | 41 | 192 |
| 40 m | 50 | 180 | 177 | 44 | 183 | 42 | 191 |
| Induk + nama 25 m | 53 | 187 | 150 | 33 | 152 | 39 | 166 |
| Induk + nama 40 m | 53 | 187 | 150 | 33 | 152 | 39 | 166 |

Pilih koridor utama unik untuk mencegah dua arah, pola pendek atau cabang satu koridor menambah bonus sendiri. Bedakan pertemuan spasial dari transfer yang benar-benar bisa digunakan. Tujuh pasangan transfer eksplisit berjarak sekitar 119–482 m antarinduk, sehingga radius 40 m tidak menangkap relasi tersebut. Simpan keduanya sebagai lokasi terpisah dan periksa relasi terarah sebelum mengakui perpindahan. Tidak ada waktu jalan minimum untuk memvalidasinya.

### Beban Tahap 2 Hybrid + Dissolve

Dari 446 lokasi T menurut induk, 31 berada di induk BRT dan 415 di luarnya. Di antara 415 lokasi tersebut, 69 dilayani sedikitnya dua kode Transjabodetabek dan 13 dilayani sedikitnya tiga. Sebagai contoh, Pool Taksi Cawang B00232P dipakai B11, B21, B41 dan B51. Banyaknya rute hanya penyaring awal untuk mencari hub. Titik arah berlawanan masih bisa terhitung terpisah.

Untuk perencanaan, 248 induk BRT ditambah 69 kandidat hub menghasilkan **317 lokasi untuk diperiksa** bila syarat awal hub adalah dua kode T. Jika seluruh 415 lokasi T di luar induk BRT diperiksa, jumlahnya 663. Menyetujui empat titik mandiri utama mengubah acuan menjadi 252 lokasi BRT dan 413 lokasi T luar. Jumlah hub dengan penghalang belum diketahui. Tahap 2 hanya akan memakai isokron BRT dan hub Transjabodetabek berpenghalang yang lolos verifikasi, lalu melebur dua kelompok pada tiga ambang menjadi enam MultiPolygon. Audit ini tidak mendeteksi penghalang atau membuat geometri.

## 5. Frekuensi dan keberangkatan

Semua 694 `trip_id` memiliki entri di `frequencies.txt`. Dari 747 jendela waktu, 676 terkait trip yang masing-masing memiliki satu jendela. Sebanyak 18 trip lainnya memiliki beberapa jendela dan seluruhnya milik Royaltrans. Semua referensi trip valid. Jendela pada trip yang sama tidak tumpang tindih. Seluruh durasi dan headway bernilai positif. Pada 392 trip kandidat, masing-masing hanya punya satu jendela.

### Distribusi per kelas

Satuan minimum, median dan maksimum adalah detik per baris frekuensi. Setiap jendela dihitung sekali, tanpa pembobotan durasi, hari aktif, arah atau jumlah penumpang. Dua baris terakhir menguji perubahan jika semua varian atau seluruh rute berdeskripsi Transjabodetabek ikut.

| Kelompok | Trip | Trip tercakup | Cakupan | Jendela | Min | Median | Maks | exact_times 0 | exact_times 1 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| brt_main | 100 | 100 | 100,00% | 100 | 180 | 1.200 | 3.600 | 100 | 0 |
| brt_variant_or_cross | 57 | 57 | 100,00% | 57 | 225 | 900 | 3.600 | 57 | 0 |
| non_brt_regular | 162 | 162 | 100,00% | 162 | 277 | 1.090 | 3.600 | 162 | 0 |
| transjabodetabek | 73 | 73 | 100,00% | 73 | 282 | 1.200 | 3.600 | 73 | 0 |
| excluded_mikrotrans | 227 | 227 | 100,00% | 227 | 360 | 360 | 3.600 | 226 | 1 |
| review_special | 75 | 75 | 100,00% | 128 | 300 | 1.200 | 8.400 | 128 | 0 |
| Semua 17 varian | 62 | 62 | 100,00% | 62 | 225 | 1.200 | 3.600 | 62 | 0 |
| Semua 18 Transjabodetabek | 80 | 80 | 100,00% | 80 | 282 | 1.200 | 3.600 | 80 | 0 |

| Kandidat | ≤300 dtk | 301–600 | 601–900 | 901–1.200 | 1.201–1.800 | >1.800 |
| --- | --- | --- | --- | --- | --- | --- |
| brt_main | 8 | 26 | 7 | 30 | 12 | 17 |
| brt_variant_or_cross | 7 | 15 | 7 | 18 | 3 | 7 |
| non_brt_regular | 2 | 40 | 29 | 48 | 13 | 30 |
| transjabodetabek | 2 | 14 | 7 | 30 | 4 | 16 |

Dari 747 baris, 746 memakai `exact_times=0`. Satu-satunya nilai 1 adalah JAK.20-R02 di luar kandidat. Seluruh kandidat memakai frekuensi perkiraan. Median 20 menit pada koridor utama sama dengan Transjabodetabek, sedangkan Non-BRT 18 menit 10 detik dan varian 15 menit. Sebuah peron dapat dilayani beberapa pola yang saling melengkapi atau tumpang tindih. Selang tiap pola tidak mewakili selang gabungan di peron. **Feed tidak memberikan dasar untuk menafsirkan bobot 1,00 dan 0,60 sebagai rasio frekuensi.** Pertahankan sebagai keputusan tentang fasilitas.

### Perkiraan kasar per hari layanan

Untuk tiap jendela yang aktif, bagi durasi dalam detik dengan `headway_secs`, jumlahkan per kelas, lalu bulatkan sekali ke bilangan terdekat. Contoh hari biasa mengikuti kalender mingguan pada masa arsip. Senin sampai Jumat memakai SH + HK, Sabtu SH + HL, Minggu SH + HL + HM. Angka adalah perkiraan awal perjalanan seluruh pola dan arah dalam kelas. Jumlah rute per kelas berbeda.

| Kelompok | Senin–Jumat per hari | Sabtu | Minggu |
| --- | --- | --- | --- |
| brt_main | 10.458 | 9.938 | 10.665 |
| brt_variant_or_cross | 4.376 | 3.438 | 3.828 |
| non_brt_regular | 10.255 | 9.858 | 10.162 |
| transjabodetabek | 3.958 | 3.863 | 4.490 |

Jangan menjumlahkan lagi baris `stop_times` sebagai keberangkatan independen. Gunakan urutan dan selisih waktu tiap pemberhentian terhadap awal trip jika menghitung kedatangan per titik. Tidak ada data realisasi operasi untuk memeriksa ketepatan hasil.

Pada kandidat, sembilan kunjungan berstatus `pickup_type=1`. Untuk 6K di G00282 (Kuningan) dan D11 di B06781P (Cawang Sentral 2), tidak ada kunjungan lain pada rute dan ID yang sama yang mengizinkan naik. B51 di B06942P memiliki pola lain yang mengizinkan naik. Audit tetap menghitung seluruh kunjungan untuk definisi aktif. Hitungan akses penumpang perlu menyaring izin naik, izin turun dan jam layanan sebelum menetapkan perpindahan.

## 6. Kontrak data dan keputusan Tahap 1B

| Kolom | Rekomendasi dari audit |
| --- | --- |
| `tier` | Tetapkan `brt`, `non_brt` atau `transjabodetabek` pada relasi layanan melalui klasifikasi rute. Simpan kelas asal untuk membedakan utama dan varian. Sebuah lokasi dapat melayani beberapa kelas. |
| `facility_weight` | Terapkan 1,00 di fasilitas BRT Koridor 1–14 yang terverifikasi, termasuk untuk N dan T yang memakai ID atau klaster fisik itu. Di luar fasilitas tersebut, N dan T bernilai 0,60. Jangan meneruskan bobot ke seluruh rute. Tandai empat titik tanpa induk untuk pemeriksaan. |
| `cluster_id` | Pakai ID induk valid sebagai kunci pertama. Untuk titik mandiri, pertahankan ID asal sampai ada bukti untuk menggabungkan. Simpan ID anggota dan koordinat asli. |
| `served_routes` | Bentuk himpunan unik `route_id` dari trip dan pemberhentian yang lolos. Simpan relasi per titik, hari, arah serta izin naik dan turun agar sebuah klaster tidak menghapus perbedaan akses peron. |
| `estimate_mode` | Tetapkan `euclidean` untuk Tahap 1B. Jelaskan bahwa jarak lurus tidak mengukur jalur pedestrian yang benar-benar tersedia. |

### Aturan kerja yang perlu diputuskan

1. **Cakupan rutin.** Mulai dari 107 kandidat. Gunakan deskripsi sebelum awalan, simpan daftar pengecualian eksplisit dan tahan kode baru yang tidak dapat diklasifikasikan. Putuskan kelompok wisata, rusun, premium, dua rute bandara dan empat rute akhir pekan secara terpisah. Periksa 7R dan 7U bila akses sepanjang hari menjadi syarat.
2. **Batas fasilitas.** Periksa empat ID Koridor 4 dan 4D, serta keberadaan peron yang benar-benar sama sebelum pewarisan. Pertahankan anggota klaster untuk pengukuran jarak sehingga penggabungan tidak memindahkan titik akses ke tengah jalan.
3. **Pasangan tanpa induk.** Jadikan nama yang serupa dalam 25 m sebagai antrean pemeriksaan. Pertahankan Sbr., arah, nomor jalur dan angka akhir pada data asli. Jangan menggabungkan induk berbeda, titik mandiri dengan induk hanya karena dekat, atau rangkaian titik yang diameternya melebihi 25 m. Gunakan radius 40 m untuk mencari kandidat transfer dan 50 m untuk menguji sensitivitas. Simpan keputusan pasangan yang diterima dengan kunci stabil lintas pembaruan feed.
4. **Transit 15 poin.** Hitung sesama TJ berdasarkan koridor berbeda dan pertemuan layanan yang dapat digunakan. Hindari bonus ganda untuk peron, arah, pola pendek atau dua syarat yang terjadi di lokasi yang sama. Pertemuan Rel dan TJ tetap untuk mode gabungan nanti.
5. **Batas bukti.** Induk adalah petunjuk pengelompokan dari penerbit. Feed tidak membuktikan akses pejalan kaki, jenis bangunan, adanya penghalang, validitas semua rute pada hari tertentu atau frekuensi aktual. Penilaian fisik dan aturan final memerlukan keputusan terpisah.

Audit hanya membaca arsip dan memperbarui laporan ini. Tidak ada perubahan pada konverter, skor Rel Saja, data produksi, tes atau antarmuka.
