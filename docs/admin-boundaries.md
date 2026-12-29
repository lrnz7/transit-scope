# Audit batas wilayah v8.1.0

Dataset ini **indikatif untuk orientasi peta, bukan rujukan hukum**. Sumber © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL), Overpass per `2026-12-29T23:13:39Z`. Respons lengkap tanpa `remark`. Dari 180 relasi, builder mengabaikan semua 155 kecamatan. Tiga provinsi memverifikasi induk 22 kabupaten dan kota. Hanya geometri level 5 yang disimpan.

## Bangun ulang

Gunakan Node 24, `npm ci` dan dependensi Python di `scripts/requirements-osm.txt`. Simpan sumber di luar repo. Ganti nilai `SOURCE` dengan lokasi JSON atau gzip. SHA-256 dihitung dari byte setelah dekompresi.

```sh
SOURCE=/path/to/admin-overpass.json
python scripts/build-admin-boundaries.py "$SOURCE" /tmp/admin-rebuilt.topojson
cmp /tmp/admin-rebuilt.topojson public/data/admin-boundaries.topojson
node scripts/validate-geojson.mjs
node --test tests/admin-boundaries.test.mjs
python -m unittest discover -s tests -p 'test_admin_boundaries.py'
```

## Nama dan anggota relasi

`scripts/admin-name-overrides.json` memasangkan ID dengan tag `name`, label, jenis, dan ID provinsi. Setiap provinsi harus menutupi seluruh poligon anaknya setelah klip. Tangsel memakai ejaan dari `name` dan jenis dari `place=city`. Tag `official_name` di sumber tertulis “Kota Tangeran Selatan”.

| osm_id | name | official_name | Label | Tipe | Provinsi |
|---:|---|---|---|---|---|
| 2388356 | Banten | - | Banten | province | - |
| 2388361 | Jawa Barat | - | Jawa Barat | province | - |
| 6362934 | Daerah Khusus Ibukota Jakarta | Daerah Khusus Ibukota Jakarta | DKI Jakarta | province | - |
| 5802438 | Jakarta Selatan | Kota Administrasi Jakarta Selatan | Jakarta Selatan | city | DKI Jakarta |
| 5802441 | Jakarta Timur | Kota Administrasi Jakarta Timur | Jakarta Timur | city | DKI Jakarta |
| 5802442 | Kepulauan Seribu | Kabupaten Administrasi Kepulauan Seribu | Kepulauan Seribu | regency | DKI Jakarta |
| 7625977 | Jakarta Pusat | Kota Administrasi Jakarta Pusat | Jakarta Pusat | city | DKI Jakarta |
| 7626001 | Jakarta Barat | Kota Administrasi Jakarta Barat | Jakarta Barat | city | DKI Jakarta |
| 7626002 | Jakarta Utara | Kota Administrasi Jakarta Utara | Jakarta Utara | city | DKI Jakarta |
| 7641582 | Tangerang Selatan | Kota Tangeran Selatan | Kota Tangerang Selatan | city | Banten |
| 7641583 | Tangerang | Kota Tangerang | Kota Tangerang | city | Banten |
| 7641584 | Kabupaten Tangerang | Kabupaten Tangerang | Kab. Tangerang | regency | Banten |
| 7641586 | Lebak | Kabupaten Lebak | Kab. Lebak | regency | Banten |
| 7641587 | Kab Serang | Kabupaten Serang | Kab. Serang | regency | Banten |
| 7641588 | Serang | Kota Serang | Kota Serang | city | Banten |
| 14509733 | Bekasi | Kota Bekasi | Kota Bekasi | city | Jawa Barat |
| 14525364 | Depok | Kota Depok | Kota Depok | city | Jawa Barat |
| 14745927 | Bogor | Kota Bogor | Kota Bogor | city | Jawa Barat |
| 14762112 | Kab Bogor | Kabupaten Bogor | Kab. Bogor | regency | Jawa Barat |
| 14765575 | Kab Bekasi | Kabupaten Bekasi | Kab. Bekasi | regency | Jawa Barat |
| 14918117 | Cianjur | Kabupaten Cianjur | Kab. Cianjur | regency | Jawa Barat |
| 14918118 | Kab Sukabumi | Kabupaten Sukabumi | Kab. Sukabumi | regency | Jawa Barat |
| 14935960 | Bandung Barat | Kabupaten Bandung Barat | Kab. Bandung Barat | regency | Jawa Barat |
| 16368384 | Karawang | Kabupaten Karawang | Kab. Karawang | regency | Jawa Barat |
| 16999796 | Purwakarta | Kabupaten Purwakarta | Kab. Purwakarta | regency | Jawa Barat |

Hanya way `outer` dan `inner` membentuk geometri. Tiga kolom terakhir mencatat anggota yang diabaikan. Tanda minus berarti tag tidak tersedia.

| osm_id | alt_name | short_name | ref dan ref:* | outer | inner | admin_centre | label | subarea |
|---:|---|---|---|---:|---:|---:|---:|---:|
| 2388356 | - | - | ref=BT-22, ref:ID:kemendagri=36 | 194 | 0 | 1 | 1 | 0 |
| 2388361 | - | Jabar | ref=JB-22, ref:ID:kemendagri=32 | 212 | 0 | 1 | 1 | 26 |
| 6362934 | DKI Jakarta;DKI;Jakarta Raya | JKT | ref=JK-22, ref:ID:kemendagri=31 | 229 | 0 | 1 | 0 | 6 |
| 5802438 | Jakarte Belah Udik | Jaksel | - | 426 | 0 | 0 | 0 | 10 |
| 5802441 | Jakarte Belah Wetan;Kota Jakarta Timur | Jaktim | - | 413 | 0 | 0 | 0 | 10 |
| 5802442 | Kabupaten Kepulauan Seribu;Pulau Seribu;Pulo Sribu | Kepser | - | 176 | 0 | 0 | 0 | 0 |
| 7625977 | Kota Jakarta Pusat;Jakarta Sentral;Jakarta Tengah | Jakpus | - | 205 | 0 | 0 | 0 | 8 |
| 7626001 | Jakarte Belah Kulon;Kota Jakarta Barat | Jakbar | - | 328 | 0 | 0 | 0 | 8 |
| 7626002 | Jakarte Belah Ilir;Kota Jakarta Utara | Jakut | - | 368 | 0 | 0 | 0 | 6 |
| 7641582 | South Tangerang City | Tangsel | - | 97 | 0 | 0 | 1 | 0 |
| 7641583 | - | - | - | 97 | 0 | 0 | 1 | 0 |
| 7641584 | - | - | - | 113 | 0 | 0 | 1 | 0 |
| 7641586 | - | - | - | 31 | 0 | 0 | 0 | 0 |
| 7641587 | - | - | - | 99 | 0 | 0 | 0 | 0 |
| 7641588 | - | - | - | 31 | 0 | 0 | 1 | 0 |
| 14509733 | - | - | - | 128 | 0 | 0 | 1 | 0 |
| 14525364 | - | - | - | 112 | 0 | 0 | 1 | 0 |
| 14745927 | Kota Hujan | - | ref:kemendagri=32.71 | 68 | 0 | 0 | 1 | 0 |
| 14762112 | - | - | ref:kemendagri=32.01 | 195 | 68 | 0 | 0 | 0 |
| 14765575 | - | - | - | 117 | 0 | 1 | 0 | 0 |
| 14918117 | - | - | - | 66 | 0 | 0 | 0 | 0 |
| 14918118 | - | - | - | 53 | 6 | 1 | 0 | 0 |
| 14935960 | - | - | - | 23 | 0 | 1 | 0 | 0 |
| 16368384 | - | - | - | 56 | 0 | 1 | 1 | 0 |
| 16999796 | - | - | - | 22 | 0 | 0 | 1 | 0 |

## Geometri dan cakupan

Builder membaca `arterial-roads.bbox` dari manifest dengan urutan selatan, barat, utara, timur. Batas asli `[-6.8884331, 106.1955192, -6.017, 107.370143]` diperluas 0,04° di setiap sisi menjadi `[-6.9284331, 106.1555192, -5.977, 107.410143]`. Angka luas di bawah memakai elipsoid WGS84 dan geometri sumber sebelum simplifikasi. Contoh titik memakai urutan lintang, bujur.

| Penyebab | Bbox resmi | Margin saja | Contoh dan dasar klasifikasi |
|---|---:|---:|---|
| Perairan pesisir | ≈330,07 km² | ≈375,67 km² | Enam bagian terbuka di utara bbox, termasuk Teluk Jakarta (-6.07198, 106.83883). Margin mencakup pesisir utara dan barat daya (-6.91840, 106.16618). |
| Daratan di barat | 0 km² | ≈11,26 km² | (-6.26429, 106.16725), antara geometri Kab. Serang dan Kab. Lebak, lintang -6.31472 hingga -6.25063. ID tetangga tidak tersedia. |
| Daratan di selatan | 0 km² | ≈16,26 km² | (-6.91534, 106.92209), bagian lubang Kab. Sukabumi yang masuk margin. Ring mulai di -6.892417, sekitar 440 m di selatan bbox resmi. ID wilayah dalam lubang tidak tersedia. |
| Ring rusak atau gagal dirangkai | 0 | 0 | Semua ring tertutup dan valid. Tidak ada tumpang tindih atau lubang baru akibat simplifikasi. |

Klasifikasi pesisir adalah perkiraan. File relasi tidak menyertakan tag garis pantai untuk tiap way. Bentuk celah diperiksa terhadap garis pantai GSHHS resolusi penuh dari `basemap-data-hires 2.0.0` hanya untuk audit darat dan laut. Kedua celah darat berada sepenuhnya di daratan acuan. Garis pantai antarsumber berbeda, terutama di lekukan kecil. Satu bagian barat laut seluas 0,084 km² dekat (-6.01767, 106.19862) berada tepat di zona perbedaan itu. Tidak teridentifikasi celah darat regional di tepi timur bbox resmi. Tidak ada poligon tambahan atau nama tetangga yang diambil dari luar sumber.

Kepulauan Seribu memiliki 116 poligon sumber. Empat memotong bbox resmi dan sembilan memotong bbox dengan margin. Kesembilan bagian tersimpan. Jakarta Utara masih memiliki enam bagian. Lubang Kab. Bogor diisi tepat oleh Kota Bogor. Di dua celah darat, laut dan luar klip, lookup mengembalikan `null`.

## Topologi dan ukuran transfer

Shapely 2.2.0 menjalankan `coverage_simplify` pada seluruh wilayah sekaligus dengan toleransi `5 / 111320` derajat dan `simplify_boundary=False`. Nilai ini mengatur ambang luas efektif algoritme Visvalingam-Whyatt. Pergeseran diukur terpisah. Total titik poligon turun dari 54.953 menjadi 49.877. Gabungan poligon tetap sama sebelum pembulatan. Presisi 10⁻⁷ derajat mengubah luas beda simetris gabungan sekitar 2,10 m² pada perpotongan tepi klip.

| Kelas | Arc bersama | Segmen antartitik | Garis setelah mesh |
|---|---:|---:|---:|
| province | 15 | 5.523 | 2 |
| regency_city | 31 | 16.570 | 18 |

Dari 72 arc, 26 hanya punya satu pemilik sehingga dikeluarkan. Uji menghitung pasangan titik tanpa memperhatikan arah di setiap ring hasil decode. Tepat 22.093 segmen dimiliki dua wilayah dan semuanya muncul sekali di kelas yang benar. Nol duplikat, nol segmen tepi klip dan nol segmen sisi luar termasuk pantai. Kelas `province` mensyaratkan dua ID provinsi berbeda.

| Opsi | Data mentah (byte) | Data gzip -9 (byte) | Tambahan JS awal (byte) | Tambahan JS awal gzip -9 (byte) |
|---|---:|---:|---:|---:|
| A, TopoJSON tunggal | 350.556 | 138.309 | 521 | 201 |
| B, GeoJSON poligon | 1.226.434 | 378.057 | | |
| B, GeoJSON garis | 541.803 | 169.069 | | |
| B, total | 1.768.237 | 547.126 | 1.018 | 268 |

Dua GeoJSON pembanding memakai poligon dan mesh dari topologi yang sama, presisi tujuh desimal, JSON ringkas dan LF. Setiap file dikompresi terpisah dengan `gzip -9cn`. Ukuran JS diukur dengan build produksi Vite untuk satu atau dua entri manifest. Entry JS rilis sebesar 434.735 byte, A 435.256 dan B 435.753. Leaflet dan runtime awal tetap sama. Kenaikan berasal dari manifest yang sudah diimpor aplikasi. Kedua opsi belum terhubung ke UI.

**Pilihan A** menghemat 408.817 byte transfer dataset. Pengukuran Vite terpisah untuk `feature` dan `mesh` dari `topojson-client` menghasilkan 3.211 byte atau 1.265 byte gzip. Angka ini belum masuk JS awal. Dengan biaya parser itu pun A tetap lebih kecil. Workbox mengecualikan berkas dari precache dan memakai NetworkFirst setelah ada permintaan.

## Drift dan lookup

Pengukuran memakai UTM 48S (EPSG:32748). Untuk tiap wilayah, hitung jarak semua vertex batas awal ke garis hasil dan sebaliknya. Maksimum diskret 4,5165 m di batas Kab. Bogor dan Kab. Bekasi. Pada 198 titik, perubahan maksimum jarak ke garis internal terdekat 0,9382 m di (-6.295, 107.096153846). Seluruh hasil lookup TypeScript cocok dengan poligon sumber, termasuk 8 hasil kosong (5 di perairan dan 3 di luar klip).

Sampel berikut diambil sekitar 25 m di kedua sisi garis asli. Kolom maksimum mencakup seluruh batas bersama pasangan wilayah, bukan hanya dua titik sampel.

| Lokasi | Sisi pertama (lat, lon) | Sisi kedua (lat, lon) | Maks. diskret |
|---|---|---|---:|
| Cibubur | Jakarta Timur (-6.369795, 106.887985) | Kota Depok (-6.3699581, 106.8884065) | 2.575 m |
| Lenteng Agung | Jakarta Selatan (-6.355722, 106.8312697) | Kota Depok (-6.3561649, 106.83136) | 2.355 m |
| Tangsel | Kota Tangerang Selatan (-6.3608429, 106.7544539) | Kota Depok (-6.3612949, 106.7544407) | 1.554 m |
| Bekasi | Kota Bekasi (-6.2381343, 106.9431128) | Jakarta Timur (-6.2381967, 106.9426653) | 2.110 m |
| Tangerang | Kota Tangerang (-6.1794009, 106.7052619) | Jakarta Barat (-6.178976, 106.705416) | 2.174 m |

## Baseline rekonstruksi v8.0.0

Tag `v8.0.0` mengarah ke `7484f320f8b0f1919520b5aa5ab79ddf1cfe2b4e`. Daftar 15 pin historis tidak tersimpan di tag. Rekonstruksi memakai 5 pin dari `scripts/benchmark-pins.mjs`, 5 dari `tests/planned.test.mjs`, 4 dari `tests/share.test.mjs` dan Tomang dari `tests/coverage.test.mjs`. Sebanyak 183 tambahan berasal dari tiga titik luar, grid 80 titik dan 100 langkah geser unik pada benchmark. Tiga titik luar tetap diuji langsung pada fungsi skor tanpa filter UI.

| Pin | Lintang | Bujur | Hasil lookup | Provinsi | 30/70 | 50/50 | 70/30 |
|---:|---:|---:|---|---|---:|---:|---:|
| 1 | -6.1754 | 106.8272 | Jakarta Pusat | DKI Jakarta | 38 | 41 | 44 |
| 2 | -6.23 | 106.8 | Jakarta Selatan | DKI Jakarta | 65 | 66 | 66 |
| 3 | -6.25 | 106.87 | Jakarta Timur | DKI Jakarta | 82 | 77 | 72 |
| 4 | -6.18 | 106.79 | Jakarta Barat | DKI Jakarta | 65 | 50 | 35 |
| 5 | -6.29 | 106.74 | Kota Tangerang Selatan | Banten | 59 | 51 | 44 |
| 6 | -6.2066 | 106.8187 | Jakarta Pusat | DKI Jakarta | 79 | 85 | 90 |
| 7 | -6.383 | 106.881 | Kota Depok | Jawa Barat | 47 | 37 | 27 |
| 8 | -6.395 | 106.99 | Kab. Bogor | Jawa Barat | 24 | 17 | 10 |
| 9 | -6.183 | 106.823 | Jakarta Pusat | DKI Jakarta | 51 | 57 | 63 |
| 10 | -6.325167215701708 | 107.16908651762935 | Kab. Bekasi | Jawa Barat | 40 | 29 | 17 |
| 11 | -6.204347 | 106.823351 | Jakarta Selatan | DKI Jakarta | 72 | 80 | 88 |
| 12 | -6.257093 | 106.94168 | Kota Bekasi | Jawa Barat | 64 | 57 | 50 |
| 13 | -6.4 | 106.82 | Kota Depok | Jawa Barat | 51 | 58 | 65 |
| 14 | -6.32 | 106.9 | Jakarta Timur | DKI Jakarta | 53 | 43 | 32 |
| 15 | -6.1802147 | 106.7960184 | Jakarta Barat | DKI Jakarta | 75 | 58 | 41 |

Semua moda rel aktif. Perhitungan memakai `analyze`, `nearestGates`, `nearestArterial` dan `saw` dari tag dan cabang secara terpisah. Perbandingan tepat atas 198 × 3 skor memberi **0/594 perubahan**. Komponen rel, tol dan jarak arteri juga identik. Berkas baseline dan JSON Overpass mentah berada di luar Git.
