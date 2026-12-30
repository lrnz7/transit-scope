# Commit 2 · Koreksi Kosambi 2 dan keputusan cakupan Bocimi

Basis audit `7cedcb1`. Sumber © OpenStreetMap contributors, ODbL. Koordinat titik ditulis dalam urutan bujur, lintang. Ekspor Overpass berasal dari mirror Kumi.

## Kosambi 2

Patch parsial terarah dari [changeset 193973951](https://www.openstreetmap.org/changeset/193973951) pada 29 Desember 2026 pukul 12.33.23 UTC diterapkan di atas snapshot 28 Desember 2026 pukul 15.46.21 UTC. Tidak ada ekstraksi ulang seluruh Jabodetabek. Entri `toll-gates.partialPatch` di [manifest](../../scripts/dataset-manifest.json) mencatat sumber kosambi.json, hash, timestamp Overpass dan field yang berubah. Snapshot dasar tetap sama.

Node | Sebelum | Sesudah | Klaster (akhiran ID)
---|---|---|---
7946410271 | 106.6962152, -6.0676534 | 106.6963453, -6.0677014 | 7946410271
13962275667 | 106.6960296, -6.0675896 | 106.6960484, -6.0676016 | 7946410271
12254426164 | 106.6898241, -6.0760696 | Tetap | 12254426163

Pada node 7946410271, `road_class` berubah dari `secondary|tertiary` menjadi `secondary` sesuai way 742386484. Builder dan alat audit menggunakan atribut ini sebagai metadata. Kode aplikasi tidak membacanya untuk filter atau skor. Ketiga akses tetap entry, total produksi 280. Ketiga jalur menuju gardu 12254426168 melalui way 1524845594 searah. Node 12254426163 adalah ujung keluar Kosambi 1 dan tetap menjadi ID klaster yang dibentuk sebelum penyaringan exit.

Koordinat node 7946410271 juga merupakan satu titik acuan statis di `coverageAnchors`. Uji cakupan merekonstruksi daftar ini dari data produksi sesuai urutan file. Satu pasangan koordinat disinkronkan tanpa mengubah radius atau aturan pemilihan titik. Pergeseran sekitar 15 m dapat memengaruhi tepi cakupan lokal. Hasil `inArea` untuk 233 pin sama sebelum dan sesudah patch.

## Skor

Perbandingan terhadap data sebelum patch dan nilai acuan menggunakan seluruh moda rel, akses terdekat, jarak arteri dan fungsi SAW aplikasi. Bobot ditulis Transit/Tol. Pada baseline rekonstruksi v8.0.0 selisih 0/594, pada [koridor](koridor.json) selisih 0/99 terhadap `before`. Seluruh 693 skor tetap. Perhitungan langsung ini juga menguji titik di luar cakupan aplikasi, yaitu 69 pin lama dan pin koridor 32 (Selatan P13). Tidak ada perubahan akses terdekat. Hanya jarak bulat pada pin koridor 9, 20, 27 dan 28 yang berubah, masing-masing 0 → 15, 0 → 2, 65 → 50 dan 59 → 62 meter.

Dua pin berikut disimpan dalam [fixture sensitivitas](../../tests/fixtures/kosambi-sensitivity.json) terpisah. [Uji regresi](../../tests/kosambi.test.mjs) mengembalikan dua posisi lama pada salinan data di memori untuk menguji nilai sebelum patch. Pembulatan skor Tol pada kedua titik ini menghasilkan selisih satu poin pada tiap bobot.

Pin | Meter | Tol | SAW 30/70 | SAW 50/50 | SAW 70/30
---|---|---|---|---|---
106.69655, -6.0677 | 37 → 23 | 99 → 100 | 52 → 53 | 37 → 38 | 22 → 23
106.695815, -6.06759 | 24 → 26 | 100 → 99 | 53 → 52 | 38 → 37 | 23 → 22

## Bocimi · 21 way di luar batas selatan

Bbox resmi v8.0.0 berasal dari `arterial-roads.bbox` di manifest commit `7484f32` dan tetap sama pada `7cedcb1`. Urutannya selatan, barat, utara, timur. [Builder batas wilayah](../../scripts/build-admin-boundaries.py) menambahkan margin 0,04° untuk klip poligon admin saja.

Cakupan | Selatan | Barat | Utara | Timur
---|---:|---:|---:|---:
Resmi v8.0.0 | -6.8884331 | 106.1955192 | -6.0170000 | 107.3701430
Klip admin dengan margin | -6.9284331 | 106.1555192 | -5.9770000 | 107.4101430

Hasil uji seluruh garis dari 663 posisi vertex di bocimi.json (2026-12-30T13:27:21Z, SHA-256 `197811a610c0f1b07385f3fcbf8102f24e5b83d44503d71a73d954e9416da004`) adalah **0 di dalam, 0 berpotongan dan 21 di luar**. Lintang paling utara -6.8939919 masih sekitar 618 m di selatan batas resmi. Seluruhnya masuk kotak klip admin yang diperluas. Kotak tersebut tidak dipakai untuk menambah jaringan tol.

### Mengapa absen dari ekspor lama

- **(a) Cakupan geografis adalah penjelasan terkuat.** Semua 170 way di raw historis punya minimal satu vertex di bbox resmi. P13 dan P14 melintasi batas, dengan lintang maksimum -6.8882257 dan -6.8880884. Keduanya tetap disimpan utuh. Tidak satu pun dari 21 kandidat menyentuh bbox. Kueri historis persisnya tidak tersedia sehingga penyebab ekstraksi tidak dapat dipastikan sepenuhnya.
- **(b) Filter kelas mungkin ikut berperan pada 17 ramp.** Raw berisi 136 construction dan 34 proposed, semuanya bertipe motorway. Tidak ada motorway_link. Empat kandidat jalur utama memiliki kelas yang sudah ada di raw. Semua 21 kandidat bertag toll=yes dan lolos simulasi builder saat disertakan sebagai input. Ketiadaannya terjadi sebelum tahap build.
- **(c) Penambahan pada 29–30 Desember 2026 gugur.** Versi terbaru dari semua way sudah ada paling lambat 9 Agustus 2026. Timestamp di bawah menunjukkan edit versi way, bukan tanggal pembukaan jalan.

Tidak ada masukan baru ke produksi dari bocimi.json. `toll-roads-planned.geojson` tetap 166 fitur (134 construction, 32 proposed). Hash SHA-256 `5460a77631ce6666165b132b70d84e9320ca1a519d1282c3f044590cced8e774`. Ke-28 way historis Bocimi tetap construction, termasuk 26 dengan tag tambahan proposed=motorway. Empat ramp Parungkuda 1122064902, 1122064940, 1122064941 dan 1194468216 tetap ditahan. Way 1548329754 dan 1548329755 yang keduanya mengarah ke timur tidak dimasukkan.

### Koordinat dan metadata per way

Kelompok di bawah terdiri dari 8 ramp konstruksi SS Sukabumi, 4 jalur utama usulan dan 9 ramp usulan Sukabumi Tengah. Minima dan maksima dihitung dari semua node setiap way.

Way | Status dan kelas | Vertex | Bujur min | Bujur maks | Lintang min | Lintang maks | Timestamp UTC | Versi | Changeset | Bbox
---|---|---:|---:|---:|---:|---:|---|---:|---:|---
1124655527 | construction motorway_link | 7 | 106.8809205 | 106.8833986 | -6.8967828 | -6.8957576 | 2023-12-24T11:48:36Z | 2 | 145466099 | luar
1124655528 | construction motorway_link | 8 | 106.8792836 | 106.8810403 | -6.8966896 | -6.8950859 | 2023-12-24T11:48:36Z | 2 | 145466099 | luar
1124655529 | construction motorway_link | 15 | 106.8785255 | 106.8816540 | -6.8951230 | -6.8939919 | 2023-12-24T11:48:36Z | 2 | 145466099 | luar
1124655530 | construction motorway_link | 14 | 106.8803805 | 106.8815124 | -6.8952833 | -6.8941333 | 2023-12-24T11:48:36Z | 2 | 145466099 | luar
1233804998 | construction motorway_link | 2 | 106.8813300 | 106.8814695 | -6.8958588 | -6.8951026 | 2023-12-24T11:48:36Z | 1 | 145466099 | luar
1233804999 | construction motorway_link | 14 | 106.8721139 | 106.8813300 | -6.9057116 | -6.8958588 | 2025-03-23T12:42:16Z | 2 | 163985231 | luar
1233805000 | construction motorway_link | 13 | 106.8722558 | 106.8814654 | -6.9056908 | -6.8959001 | 2025-03-23T12:42:16Z | 2 | 163985231 | luar
1233805001 | construction motorway_link | 2 | 106.8814654 | 106.8816088 | -6.8959001 | -6.8951230 | 2023-12-24T11:48:36Z | 1 | 145466099 | luar
1233805002 | proposed motorway | 29 | 106.8834184 | 106.9539630 | -6.9060445 | -6.8956262 | 2026-08-09T14:29:04Z | 4 | 187182817 | luar
1233805003 | proposed motorway | 28 | 106.8833986 | 106.9539564 | -6.9061937 | -6.8957645 | 2026-08-09T14:29:04Z | 4 | 187182817 | luar
1548329752 | proposed motorway_link | 72 | 106.9548686 | 106.9566086 | -6.9089108 | -6.9046406 | 2026-08-09T14:32:50Z | 2 | 187183024 | luar
1548329753 | proposed motorway_link | 53 | 106.9555389 | 106.9587743 | -6.9188589 | -6.9089108 | 2026-08-09T14:32:50Z | 2 | 187183024 | luar
1548329754 | proposed motorway | 42 | 106.9539630 | 107.0019540 | -6.9060842 | -6.8953710 | 2026-08-09T14:29:04Z | 1 | 187182817 | luar
1548329755 | proposed motorway | 43 | 106.9539564 | 107.0021508 | -6.9062367 | -6.8955345 | 2026-08-09T14:29:04Z | 1 | 187182817 | luar
1548329756 | proposed motorway_link | 62 | 106.9546272 | 106.9556188 | -6.9060821 | -6.9048977 | 2026-08-09T14:32:50Z | 2 | 187183024 | luar
1548329757 | proposed motorway_link | 51 | 106.9531539 | 106.9548686 | -6.9059694 | -6.9048283 | 2026-08-09T14:32:50Z | 2 | 187183024 | luar
1548329758 | proposed motorway_link | 36 | 106.9559532 | 106.9618983 | -6.9089108 | -6.9061478 | 2026-08-09T14:32:50Z | 2 | 187183024 | luar
1548329759 | proposed motorway_link | 72 | 106.9549187 | 106.9565227 | -6.9088802 | -6.9047259 | 2026-08-09T14:32:50Z | 2 | 187183024 | luar
1548329760 | proposed motorway_link | 45 | 106.9539564 | 106.9561363 | -6.9094921 | -6.9061937 | 2026-08-09T14:32:50Z | 2 | 187183024 | luar
1548329761 | proposed motorway_link | 2 | 106.9556361 | 106.9558729 | -6.9094921 | -6.9088802 | 2026-08-09T14:29:04Z | 1 | 187182817 | luar
1548329762 | proposed motorway_link | 53 | 106.9554438 | 106.9586815 | -6.9188566 | -6.9094921 | 2026-08-09T14:32:50Z | 2 | 187183024 | luar
