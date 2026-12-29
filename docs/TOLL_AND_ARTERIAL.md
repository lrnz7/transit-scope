# Data gerbang tol dan jalan arteri

Manifest produksi mewajibkan berkas berikut. Antarmuka tetap bisa membuka Transit ketika data jalan gagal dimuat. Simpan sebagai GeoJSON FeatureCollection berisi sedikitnya satu Feature di `public/data/`. Gunakan WGS 84 (EPSG:4326) dengan urutan [bujur, lintang]. Untuk gerbang, validator menerima bujur 106,2–107,35 dan lintang −6,95 sampai −5,85.

| Berkas | Geometri | properties |
| --- | --- | --- |
| `toll-gates.geojson` | Point | `id` wajib berupa teks. Isi `name` dengan nama gerbang atau `null` jika belum diketahui |
| `toll-roads.geojson` dan `toll-road-links.geojson` | LineString | Ruas aktif dan ramp, dengan `name` atau `ref` bila tersedia |
| `toll-roads-planned.geojson` | LineString | `status`, `osm_source_date`, `verification_status`, serta `check_date` jika ada |
| `arterial-roads.geojson` | LineString atau MultiLineString | `id` wajib berupa teks berisi nilai. `name` opsional. Pertahankan `highway` untuk koreksi skor |

ID harus unik dalam satu berkas dan stabil setelah pembaruan. Setiap ruas garis perlu sedikitnya dua titik berbeda. Simpan sumber dan tanggal ekstraksi bersama catatan rilis. Cantumkan atribusi © OpenStreetMap contributors dan ikuti ODbL saat mendistribusikan hasil.

## Audit v8.0.0

Ukuran terkompresi memakai `gzip -9 -n` tanpa nama berkas atau waktu modifikasi.

| Data | Hasil audit | Ukuran asli | Gzip |
| --- | --- | ---: | ---: |
| Arteri | 2 MultiLineString, 1.874 ruas, 37.873 vertex | 791.022 B | 201.903 B |
| Konstruksi dan rencana tol | 166 fitur, terdiri dari 134 konstruksi dan 32 rencana | 62.430 B | 7.990 B |

**Arteri.** Sumber OSM bertanggal `2026-12-29T16:30:48Z`. Batas resmi di manifest adalah `[-6.8884331, 106.1955192, -6.017, 107.370143]` (selatan, barat, utara, timur). Batas barat, selatan dan timur diperluas. Batas utara tetap. Dengan toleransi 1,3 m, selisih jarak terbesar terhadap data mentah pada 198 titik uji adalah 0,938 m. Sebanyak 19 dari 594 skor berubah dibanding v7.10.0, yaitu 18 karena perluasan dan satu karena kompresi. Audit nama dan perubahan tampilan berikutnya tidak mengubah skor.

**Akses masuk.** Dari 280 titik, 201 bernama dan 79 berstatus audit `unverified_null`. Nilai `name` pada 79 titik itu tetap `null`. Untuk 78 titik, aplikasi menampilkan nama jalan sebagai petunjuk. Satu sisanya memakai “Akses masuk tol tanpa nama”. Audit menyeragamkan 46 awalan `Toll Gate` menjadi `Gerbang Tol` dan memperbaiki kapitalisasi 3 nama. Lima override terverifikasi tetap berlaku. Tidak ada titik yang dihapus atau digeser. Jarak terjauh antara akses dan jaringan tol aktif termasuk ramp adalah 48,52 m di Ciujung.

**Status tol.** Skor Tol hanya memakai titik akses jaringan aktif. Garis jalur aktif, ramp, konstruksi dan rencana memberi konteks visual. Builder menyisihkan 4 fitur yang tidak cukup bukti sebagai tol. Semua fitur yang lolos untuk konstruksi dan rencana memiliki `osm_source_date: null` dan `verification_status: "osm_only_unverified"`. Status belum diverifikasi BPJT. Sebanyak 20 fitur memiliki `check_date` per ruas, ditampilkan sebagai “Cek OSM terakhir”. Tanggal ekstraksi belum diketahui. Sakelar gabungan awalnya mati. Data dimuat pada aktivasi pertama, dikecualikan dari precache PWA dan bisa dibaca dari cache setelah berhasil dimuat. Lihat [arsitektur lapisan jalan](../ARCHITECTURE.md) untuk alur builder dan pengujian.

## Ekstraksi di Overpass Turbo

Gunakan [Overpass Turbo](https://overpass-turbo.eu/). Ekspor gerbang sebagai GeoJSON dan simpan respons arteri sebagai JSON OSM mentah.

### Gerbang tol

Kueri gardu ini hanya untuk pemeriksaan. Dataset produksi memakai titik akses dari `scripts/build-toll-access.py` dengan jenis `entry` atau `both`. Simpan bukti nama gardu di `gate_names` dan petunjuk jalur di `osm_hint`. Jika nama belum dapat dipastikan, pertahankan `name: null`.

```overpass
[out:json][timeout:180];
nwr["barrier"="toll_booth"](-6.95,106.2,-5.85,107.35);
out center;
```

Periksa posisi hasil `center` untuk way dan relation. Titik gardu belum tentu mewakili akses masuk. Verifikasi nama dan akses terhadap sumber operator.

### Jalan arteri

Ambil nilai `bbox` dari entri `arterial-roads` di `scripts/dataset-manifest.json`. Ganti `S,W,N,E` dengan angka dalam urutan yang sama.

```overpass
[out:json][timeout:300];
way["highway"~"^(trunk|primary)$"](S,W,N,E);
out geom;
```

Kotak mencakup seluruh GT dengan tambahan minimal 0,03° di setiap sisi dan mempertahankan batas utara lama. Validator mengizinkan ujung ruas hingga 0,08° melewati batas karena Overpass mengembalikan ruas utuh. Batas label tetap mengikuti manifest.

Gunakan Shapely dari `scripts/requirements-osm.txt` dan Node 24. Builder menerima JSON atau gzip. Saat memperbarui sumber, sinkronkan timestamp OSM, jumlah way, SHA-256 JSON mentah dan SHA-256 GeoJSON hasil di manifest.

```sh
python scripts/build-arterial.py arterial-overpass.json public/data/arterial-roads.geojson
node scripts/check-arterial-drift.mjs arterial-overpass.json /workspace/v8-baselines/v7.10.0.json
node scripts/validate-geojson.mjs
```

Builder menyambung ruas sekelas yang bertemu di ujung tanpa percabangan, lalu menyederhanakan garis dengan toleransi 1,3 m yang dikonversi ke derajat memakai radius bumi 6.371.008,8 m. Pembulatan lima desimal dilakukan setelah penyambungan agar ruas pendek tetap terwakili. Setiap kelas menjadi satu MultiLineString dengan ID sesuai kelas. Pemeriksaan jarak membandingkan 198 titik dengan geometri mentah dan menolak selisih di atas 5 m.

Kelas OSM ini memberi pendekatan visual jaringan arteri. Klasifikasi resmi bisa berbeda.

## Pemeriksaan gerbang di QGIS

- [ ] Potong cakupan dan periksa hasil di tepi batas. Singkirkan fitur yang tidak relevan.
- [ ] Bandingkan `osm_ref`, arah, ramp dan koordinat sebelum menandai duplikat. Pertahankan akses berbeda yang menuju gardu yang sama.
- [ ] Periksa posisi di EPSG:4326 dan pertahankan presisi koordinat sumber saat mengoreksi nama.
- [ ] Jalankan `node scripts/validate-geojson.mjs`. Mulai ulang server Vite atau jalankan ulang build setelah menambah atau menghapus berkas.

## Interpretasi skor

Jarak Euclidean lokal memakai selisih bujur dikalikan kosinus lintang rata-rata dan selisih lintang, keduanya dalam radian. Panjang vektor dikalikan radius bumi 6.371.008,8 m. Gerbang dengan jarak minimum menentukan skor tol, yaitu `round(100 × max(0, 1 − jarak_meter / 5000))`. Batas 5 km adalah asumsi skenario. Proksi akses kendaraan regional ini mengabaikan kemacetan, arah jalan dan rute aktual. Skor Gabungan memakai jarak ke ruas trunk atau primary terdekat. Aplikasi mengabaikan motorway dan fitur tanpa kelas untuk koreksi.

SAW menghitung rata-rata berbobot Transit dan Tol. Faktor arteri bernilai 1 hingga 250 m, turun linear menjadi 0,75 pada 2 km, lalu tetap. Aplikasi membulatkan skor setelah koreksi. Tanpa ruas yang sesuai, faktor tetap 1. Seimbang menjadi pilihan awal. Tanpa salah satu indeks, SAW dan klasifikasi tidak tersedia. Klasifikasi memakai skor asli agar perubahan bobot kebijakan tidak mengubah karakter wilayah. Jika keduanya di bawah 40, hasilnya Akses terbatas. Jika tidak, keunggulan minimal 20 poin untuk Transit menghasilkan Akses kereta lebih unggul dan untuk Tol menghasilkan Akses tol lebih unggul. Sisanya Akses seimbang. Ambang ini bersifat heuristik.

## Pemeriksaan rilis dan tindak lanjut

Sebelum merge dan tag v8.0.0, uji legenda, keterbacaan akses, klik ruas dan urutan lapisan di CARTO dan OSM asli pada desktop dan ponsel. Ikuti pola v7.10.0 dengan menyamakan versi di `package.json` dan dua entri proyek di `package-lock.json`, lalu pindahkan catatan `Unreleased` di `CHANGELOG.md` ke bagian versi dengan tanggal rilis yang disepakati.

Setelah v8.0.0, lanjutkan pemeriksaan berikut.

- Audit akses Cibitung–Cilincing. Sebanyak 57,97 dari 68,39 km geometri jalur utama berada lebih dari 1 km dari titik akses terdekat. Angka ini menjumlahkan geometri kedua arah dan tidak membuktikan ada gerbang yang hilang.
- Periksa ketiga titik Kosambi 2 secara manual dan tinjau apakah kelas jalan saat ini cukup mewakili akses dari jalan umum.
- Cocokkan `toll-future-crosscheck.csv` dengan BPJT, terutama 26 way Bocimi yang memiliki dua tag status dan ruas di sekitar Parungkuda.
- Periksa variasi nama Depok-Antasari dan Antasari–Depok sebelum menyamakan penulisannya.
- Evaluasi cakupan nonpersegi. Sudut barat daya, tenggara dan timur laut berjarak sekitar 6–15 km dari ruas arteri terdekat meski masih di dalam batas. Peringatan di luar cakupan tidak mendeteksi celah tersebut.
