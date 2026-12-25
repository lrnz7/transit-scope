# Tahap 2 — Isokron jalan kaki TransJakarta

Target v7.3.0 masih menunggu tinjauan pilot. Aplikasi tetap v7.2.0. Semua skor, lingkaran dan garis TJ masih memakai jarak lurus. Pipeline ini hanya menghasilkan berkas lokal untuk pemeriksaan.

## Cakupan dan prioritas

Jalankan `audit` untuk mencetak kandidat beserta kode rute yang mengizinkan naik. [Audit awal](tj-gtfs-audit.md) mencakup 107 rute. [Build Tahap 1B](tj-build-report.md) mengeluarkan 7R dan 7U. GeoJSON akhirnya memuat 2.843 ID naik, 2.523 klaster dan 105 rute (14 koridor utama, 15 varian, 60 Non-BRT, 16 Transjabodetabek).

| Kelompok | Lokasi | Keputusan awal |
| --- | ---: | --- |
| Induk BRT terverifikasi | 248 | Periksa dahulu 53 induk multikoridor, lalu 195 induk satu koridor |
| Transjabodetabek luar BRT, ≥3 kode naik | 13 | Dahulukan pemeriksaan akses, misalnya Pool Taksi Cawang dan Jatibening 1/2 |
| Luar BRT, tepat 2 kode naik | 55 | Periksa tahap berikutnya, terutama dekat sungai dan tol |
| Luar BRT, satu kode naik | 347 | Jarak lurus, termasuk Term. Depok dan Term. Depok Baru |
| Klaster lain | 1.860 | Jarak lurus |

Dari 459 ID koridor utama, 455 berinduk. Keempat ID mandiri tetap dalam antrean kurasi. Bobot 1,00 diwarisi 553 ID termasuk 44 dari 460 ID Transjabodetabek. Sebanyak 416 ID lain berada di 415 lokasi. Ada 69 lokasi dengan ≥2 kode yang melayani, tetapi D11 di Cawang Sentral 2 (`B06781P`) hanya untuk turun. Tersisa 68 kandidat berdasarkan izin naik, sehingga batas kajian awal 248 + 68 = **316 klaster**. Banyaknya kode tidak membuktikan adanya penghalang atau akses transfer.

## Hybrid

1. Pakai poligon hanya untuk klaster yang sudah ditinjau, cocok dengan feed dan lengkap untuk ketiga ambang. Untuk hub luar BRT, verifikasi juga hambatan yang membuat jarak lurus kurang representatif. Titik pada batas termasuk. Pin di luar poligon valid tetap di luar.
2. Jika klaster belum dipilih, data hilang, kedaluwarsa, gagal validasi atau akses OSM meragukan, pakai jarak lurus Haversine ke peron yang mengizinkan naik. Fungsi Python `accessible` menerima jarak dalam meter dan hasil `index.get(cluster_id)`. Aplikasi belum memanggil fungsi ini.
3. Pertahankan [aturan skor](tj-methodology.md). Batas **1.200 m** untuk komponen jarak, **1.000 m** untuk keragaman BRT dan Transjabodetabek, **800 m** untuk Non-BRT dan bonus transit BRT. Zona klaster hanya menyatakan akses ke salah satu anak. Keragaman Non-BRT dan Transjabodetabek tetap perlu peron yang melayani tier itu. Pertahankan jarak lurus per anak untuk keduanya sampai ada zona khusus layanan. Tiga ambang tidak memberi jarak kontinu untuk poin, pemenang atau tiga titik terdekat.

## Dissolve dan kontrak data

- Kelompokkan berdasarkan `cluster_id = parent_station || stop_id`. Hitung dari tiap koordinat asli, tanpa centroid. Gunakan SQLite R-tree, UTM 48S, pemilihan ruas dengan indeks penghalang, Dijkstra sampai 1.200 m dan pemotongan ruas di 800/1.000/1.200 m. Paket rel memakai 400/800/1.200 m sehingga loop radius TJ terpisah.
- Tolak snap di atas 150 m atau garis akses yang memotong penghalang. Seperti pada rel, jarak graf dimulai dari proyeksi ruas. Buffer 28 m dan simplifikasi 9 m dapat menutup celah di tol, sungai atau dua sisi halte. Periksa JPO, gerbang, pintu masuk dan pin kontrol di kedua sisi sebelum persetujuan. Tolak klaster bermasalah meski topologi valid.
- Union per induk dan ambang pada grid 0,00001°. Pertahankan lubang dan komponen terpisah. Jangan gabungkan induk berdasarkan nama atau kedekatan. Untuk tampilan regional, union kedua per kelompok BRT/hub dan ambang dapat menghasilkan enam MultiPolygon. Pertahankan indeks per klaster untuk pencarian. Gambar hanya ambang terpilih atau selisih antarambang agar warna tidak menumpuk.
- GeoJSON FeatureCollection memuat `snapshot` OSM, `attribution`, `stops_sha256` dari byte GeoJSON TJ dan tiga Feature Polygon/MultiPolygon per klaster. Properti wajib meliputi `cluster_id`, `stop_ids` terurut, `ringMeters` dan `estimate_mode=network`. Validator memeriksa anggota, ID, duplikasi, batas koordinat, presisi, validitas dan ketercakupan 800 ⊆ 1.000 ⊆ 1.200. Pilot gagal sebelum penggantian berkas jika satu peron gagal. Periksa status perintah agar tidak memakai berkas sukses terdahulu.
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

Sandbox tidak memiliki cache dan kedua endpoint Geofabrik serta Overpass mengembalikan HTTP 403. Benchmark **sintetis** dalam memori memakai grid 31 × 31 simpul berspasi 100 m, dua peron dan tiga zona. Satu pengukuran menghasilkan 0,47 detik, 80.299 byte mentah dan 12.586 byte gzip untuk fitur tanpa metadata koleksi. Waktu mencakup graf, zona, union dan serialisasi, tanpa I/O atau pemuatan penghalang. Ukuran ini tidak mewakili jaringan Jakarta.

## Anggaran, PWA dan rollback

Berkas rel saat ini 2.476.145 byte (519.958 gzip) untuk 125 stasiun. Ekstrapolasi linear tiga zona per lokasi memberi perkiraan berikut dalam MB desimal. Ukuran sebenarnya bergantung pada jumlah peron, kompleksitas jalan, lubang dan hasil union.

| Cakupan | Mentah | Gzip |
| --- | ---: | ---: |
| 248 induk | 4,91 | 1,03 |
| 316 kandidat | 6,26 | 1,31 |
| 663 lokasi BRT dan Transjabodetabek | 13,13 | 2,76 |
| Seluruh 2.523 klaster | 49,98 | 10,49 |

Build saat ini memuat 22 entri precache (1.176,24 KiB). Glob Workbox mencakup GeoJSON. Sebelum menerbitkan `public/data/tj-isochrones.geojson`, tambahkan pengecualian `**/tj-isochrones*.geojson` agar berkas tidak masuk precache atau melampaui batas bawaan 2 MiB per berkas. Gunakan loader terpisah hanya saat mode TJ dan lapisan zona aktif, NetworkFirst 4 detik, HTTP 200, cache khusus versi feed. Abaikan respons terlambat setelah ganti mode. Tanpa cache yang cocok, tampilkan estimasi lurus.

Mulai dengan hub prioritas. Ukur waktu unduh, parse, memori dan pan/zoom di HP. Batasi Canvas ke klaster dekat pin dan viewport. Jika satu berkas terlalu besar, pecah menurut wilayah dengan indeks bbox, deduplikasi ID di perbatasan dan batasi cache. Tunda precompute penuh sampai ada data pilot nyata.

Rollback saat ini cukup memakai build v7.2.0 dari `8831923`. Setelah integrasi, matikan fitur zona TJ, keluarkan loader dan layer, bersihkan hanya cache zona TJ saat aktivasi service worker baru, lalu deploy ulang aset v7.2.0. Uji Rel Saja, pergantian mode dan reload offline. Jangan hapus cache rel, data halte atau IndexedDB pengguna.
