# Tahap 2 — Isokron jalan kaki TransJakarta

Tahap 2E mempertahankan versi paket 7.2.0 sampai hasil build lokal 316 klaster ditinjau. Lapisan zona TJ opsional dan awalnya mati.

## Cakupan dan prioritas

Jalankan `audit` untuk mencetak kandidat beserta kode rute yang mengizinkan naik. [Audit awal](tj-gtfs-audit.md) mencakup 107 rute. [Build Tahap 1B](tj-build-report.md) mengeluarkan 7R dan 7U. GeoJSON akhirnya memuat 2.843 ID naik, 2.523 klaster dan 105 rute (14 koridor utama, 15 varian, 60 Non-BRT, 16 Transjabodetabek).

| Kelompok | Lokasi | Keputusan awal |
| --- | ---: | --- |
| Induk BRT terverifikasi | 248 | Periksa dahulu 53 induk multikoridor, lalu 195 induk satu koridor |
| Transjabodetabek luar BRT, ≥3 kode naik | 13 | Dahulukan pemeriksaan akses, misalnya Pool Taksi Cawang dan Jatibening 1/2 |
| Luar BRT, tepat 2 kode naik | 55 | Periksa tahap berikutnya, terutama dekat sungai dan tol |
| Luar BRT, satu kode naik | 347 | Jarak lurus, termasuk Term. Depok dan Term. Depok Baru |
| Klaster lain | 1.860 | Jarak lurus |

Dari 459 ID koridor utama, 455 berinduk. Keempat ID mandiri tetap dalam antrean kurasi. Bobot 1,00 diwarisi 553 ID termasuk 44 dari 460 ID Transjabodetabek. Sebanyak 416 ID lain berada di 415 lokasi. Ada 69 lokasi dengan ≥2 kode yang melayani, tetapi D11 di Cawang Sentral 2 (`B06781P`) hanya untuk turun. Tersisa 68 kandidat berdasarkan izin naik, sehingga cakupan produksi 248 + 68 = **316 klaster**. Banyaknya kode tidak membuktikan adanya penghalang atau akses transfer.

## Hybrid

1. Poin jarak hingga 60, pemenang, urutan terdekat, garis dan lingkaran 1.200 m selalu memakai Haversine ke koordinat peron asli.
2. Untuk keragaman dan transit, pertahankan [syarat izin naik dan jarak per anak atau induk](tj-methodology.md). Saat sakelar aktif dan koleksi valid, periksa juga posisi pin terhadap zona klaster. Keragaman BRT dan Transjabodetabek memakai 1.000 m, Non-BRT dan transit BRT memakai 800 m. Batas termasuk. Di luar poligon valid, klaster itu tidak memberi bonus terkait. Pemeriksaan per anak mencegah akses ke satu peron membuka semua layanan anak lain yang terlalu jauh.
3. Di luar cakupan, selama pemuatan, saat data tidak cocok atau ketika lapisan mati, gunakan jarak lurus. Jika evaluasi pin memakai zona, `estimate_mode` hasil skor menjadi `hybrid`. Data halte lokal tetap utuh.

## Dissolve dan kontrak data

- Kelompokkan berdasarkan `cluster_id = parent_station || stop_id`. Hitung dari tiap koordinat asli, tanpa centroid. Gunakan SQLite R-tree, UTM 48S, pemilihan ruas dengan indeks penghalang, Dijkstra sampai 1.200 m dan pemotongan ruas di 800/1.000/1.200 m. Paket rel memakai 400/800/1.200 m sehingga loop radius TJ terpisah.
- Tolak snap di atas 150 m atau garis akses yang memotong penghalang. Seperti pada rel, jarak graf dimulai dari proyeksi ruas. Buffer 28 m dan simplifikasi 9 m dapat menutup celah di tol, sungai atau dua sisi halte. Periksa JPO, gerbang, pintu masuk dan pin kontrol di kedua sisi sebelum persetujuan. Tolak klaster bermasalah meski topologi valid.
- Union per induk dan ambang pada grid 0,00001°. Hitung luas tiap lubang dalam EPSG:32748. Hapus hanya lubang di bawah 2.500 m². Pertahankan lubang lainnya dan setiap bagian terpisah, termasuk bagian kecil. Periksa akses di lapangan karena lubang kecil juga dapat mewakili penghalang. Jangan gabungkan induk berdasarkan nama atau kedekatan. Untuk tampilan regional, union kedua per kelompok BRT/hub dan ambang dapat menghasilkan enam MultiPolygon. Pertahankan indeks per klaster untuk pencarian. Gambar hanya ambang terpilih atau selisih antarambang agar warna tidak menumpuk.
- GeoJSON FeatureCollection memuat `snapshot` OSM, `attribution`, `stops_sha256` dari byte GeoJSON TJ dan tiga Feature Polygon/MultiPolygon per klaster. Properti wajib meliputi `cluster_id`, `stop_ids` terurut, `ringMeters` dan `estimate_mode=network`. Validator memeriksa anggota, ID, duplikasi, batas koordinat, presisi, validitas dan ketercakupan 800 ⊆ 1.000 ⊆ 1.200. Build gagal sebelum penggantian berkas jika satu peron gagal. Periksa status perintah agar tidak memakai berkas sukses terdahulu.
- Setelah pembaruan GTFS, validasi Tahap 1B, cocokkan daftar 16 kode, audit ulang induk dan izin naik, tinjau perubahan ID/koordinat lalu bangun ulang. Cache graf dan penghalang harus bersnapshot sama. Jendela ±0,0255° tiap anak muat dalam bbox rel + 3 km untuk semua 316 kandidat. Sebanyak 31 lokasi satu kode memerlukan indeks lebih luas untuk jendela penuh. Kecocokan bbox tidak menjamin kelengkapan jalan OSM.

## Pilot lokal

Gunakan Python 3.12 dari akar repo. Perintah fetch memerlukan unduhan ekstrak Jawa dan pembuatan indeks jika cache belum ada.

```powershell
python -m venv tmp/osm/venv
$py = ".\tmp\osm\venv\Scripts\python.exe"
& $py -m pip install -r scripts/requirements-osm.txt
& $py scripts/build-tj-isochrones.py audit
& $py tests/test_tj_isochrones.py -v
if (!(Test-Path tmp/osm/walking.sqlite)) { & $py scripts/fetch-osm-walk.py }
& $py scripts/build-tj-isochrones.py build
if ($LASTEXITCODE -eq 0) { & $py scripts/build-tj-isochrones.py validate }
```

Default mencakup Cawang Sentral (`H00030P`, 6 anak), Dukuh Atas (`H00047P`, 4) dan Pool Taksi Cawang (`B00232P`, 1). Tambahkan `--hub H00030P` pada perintah build untuk mengisolasi satu kasus. Buka `tmp/osm/tj-isochrones-pilot.geojson` di QGIS. Catat detik per hub dan byte mentah/gzip. Pilot tidak masuk Git atau PWA.

## Produksi lokal

Gunakan lingkungan Python dan cache di atas. Indeks memerlukan `tmp/osm/snap-barriers-v2.json` atau `java.osm.pbf` yang sesuai dengan snapshot graf. Pastikan proses berhasil sebelum meneruskan ke langkah berikutnya.

```powershell
& $py scripts/build-tj-isochrones.py build --mode full
if ($LASTEXITCODE -ne 0) { throw "Build zona TJ gagal" }
& $py scripts/build-tj-isochrones.py validate --mode full
if ($LASTEXITCODE -ne 0) { throw "Validasi zona TJ gagal" }
npm run build
npm run preview
```

Mode penuh menolak `--hub` dan memerlukan tepat 248 induk serta 68 hub. Hasilnya 948 fitur di `public/data/tj-isochrones.geojson`. File sementara berada di direktori yang sama. Builder memvalidasi byte hasil serialisasi sebelum penggantian atomik. Catat waktu, ukuran mentah dan gzip dari output lokal. Angka sintetis pada tes hanya mengukur grid 31 × 31 dengan dua peron.

## Anggaran, PWA dan rollback

Berkas rel saat ini 2.476.145 byte (519.958 gzip) untuk 125 stasiun. Ekstrapolasi linear tiga zona per lokasi memberi perkiraan berikut dalam MB desimal. Ukuran sebenarnya bergantung pada jumlah peron, kompleksitas jalan, lubang dan hasil union.

| Cakupan | Mentah | Gzip |
| --- | ---: | ---: |
| 248 induk | 4,91 | 1,03 |
| 316 kandidat | 6,26 | 1,31 |
| 663 lokasi BRT dan Transjabodetabek | 13,13 | 2,76 |
| Seluruh 2.523 klaster | 49,98 | 10,49 |

Workbox mengecualikan `tj-isochrones.geojson` dari precache. Cache `transitscope-tj-isochrones-v1` memakai NetworkFirst, batas tunggu jaringan 4 detik sebelum mencari salinan, HTTP 200, maksimal satu berkas selama 30 hari. Jika berkas ada saat Vite dimulai, Vite menyertakan nilai integritas SHA-256 untuk fetch. Bangun ulang aplikasi setelah mengganti berkas. Loader memeriksa `stops_sha256` terhadap byte halte yang benar-benar dimuat, sehingga perbedaan versi cache akan memicu fallback. Web Crypto memerlukan HTTPS atau localhost.

Pilih **TransJakarta saja**, pasang pin, lalu aktifkan **Zona jalan kaki TJ** pada laporan. Canvas hijau menampilkan maksimal tiga klaster dalam 1.200 m dari pin aktif. Bandingkan skor dengan sakelar mati. Pemenang dan jarak harus sama. Periksa juga pergantian mode, pan/zoom di HP, pin di kedua sisi penghalang dan reload offline. Jika perlu rollback, matikan sakelar atau deploy ulang build 7.2.0 dari `8831923`. Pertahankan cache rel, halte dan IndexedDB.
