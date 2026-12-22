# Impor GTFS bus

## Unduh data

1. Buka [PPID TransJakarta](https://ppid.transjakarta.co.id/). Cari “GTFS” atau “General Transit Feed Specification” di informasi berkala. Unduh ZIP jadwal statis terbaru jika tersedia. Jika tautan tidak tersedia, minta arsip melalui layanan informasi PPID. URL unduhan langsung belum terverifikasi.
2. Simpan ZIP di luar repositori, misalnya `~/Downloads/transjakarta.zip`. Periksa tanggal berlaku, izin penggunaan dan izin distribusi sebelum menerbitkan hasil.
3. Pastikan satu folder di ZIP berisi `routes.txt`, `trips.txt`, `shapes.txt` dan `stops.txt` dalam UTF-8. Sertakan `stop_times.txt` untuk mengetahui rute tiap halte. Periksa kode yang tersedia di `routes.txt`. Feed TransJakarta belum tentu memuat BisKita.

## Konversi

Gunakan Python 3.11+ dari direktori proyek. Skrip hanya memakai pustaka standar.

```sh
python3 scripts/gtfs_to_geojson.py ~/Downloads/transjakarta.zip \
  --routes 1,2,3,4,5,6,7,8,9,10,11,12,13,14,D11,D41,K1
```

Ganti jalur ZIP dengan folder berisi berkas TXT untuk membaca hasil ekstraksi. Filter mencocokkan `route_id` atau `route_short_name` secara persis. Tanpa filter, semua rute dalam feed diproses. Gunakan feed khusus bus. Setiap impor mengganti kedua berkas keluaran. Gunakan `--output ~/Downloads/cek-gtfs` untuk memeriksa data terlebih dahulu.

- `public/data/bus-routes.geojson` memuat satu garis per `shape_id`. Jika beberapa rute memakai bentuk yang sama, rute lain tercatat di `other_routes`.
- `public/data/bus-stops.geojson` memuat satu titik per `stop_id`. Dengan `stop_times.txt`, hanya halte yang terkait perjalanan terpilih yang masuk. Tanpa berkas ini, impor tanpa filter menghasilkan `route_ids: []`. Impor berfilter hanya menghasilkan garis dan koleksi halte kosong untuk menghindari dugaan layanan.
- Koordinat keluaran mengikuti urutan bujur dan lintang. Impor berhenti jika koordinat terpilih berada di luar 106,2–107,35 BT atau −6,95 hingga −5,85 lintang. Periksa feed sumber bila validasi gagal. Skrip tidak menggeser titik ke jalan.

## Periksa hasil

**QGIS.** Seret kedua GeoJSON ke proyek, gunakan WGS 84 (EPSG:4326), lalu pilih Zoom to Layer. Cocokkan beberapa `shape_id` dengan urutan `shape_pt_sequence` serta `route_ids` halte dengan perjalanan di `stop_times.txt` dan `trips.txt`.

**TransitScope.** Sesudah impor ke `public/data/`, mulai ulang `npm run dev` atau jalankan `npm run build && npm run preview`. Buka alamat lokal dari Vite, lalu aktifkan **Lapisan peta → Bus (TransJakarta / BisKita)**. Ketuk garis dan halte. Bandingkan skor pin sebelum dan sesudah. Jika salah satu berkas belum ada saat Vite dimulai, sakelar nonaktif. Jika ukuran GeoJSON melampaui batas precache Workbox, kurangi jumlah rute dan bangun ulang.

**Tes.** Jalankan `npm test`. Tes membuat keluaran sementara dari `tests/fixtures/gtfs/`. Data uji tidak boleh disalin ke `public/data/`.
