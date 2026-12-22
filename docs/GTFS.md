# Impor GTFS bus

## Unduh data

1. Buka [PPID TransJakarta](https://ppid.transjakarta.co.id/). Cari “GTFS” atau “General Transit Feed Specification” di informasi berkala. Unduh ZIP jadwal statis terbaru jika tersedia. Jika tautan tidak tersedia, minta arsip melalui layanan informasi PPID. URL unduhan langsung belum terverifikasi.
2. Simpan ZIP di luar repositori, misalnya `~/Downloads/transjakarta.zip`. Periksa tanggal berlaku, izin penggunaan dan izin distribusi sebelum menerbitkan hasil.
3. Pastikan satu folder di ZIP berisi `routes.txt`, `trips.txt`, `shapes.txt` dan `stops.txt` dalam UTF-8. Sertakan `stop_times.txt` untuk mengetahui rute tiap halte. Periksa kode yang tersedia di `routes.txt`. Feed TransJakarta belum tentu memuat BisKita.

## Konversi

Jalankan dari direktori proyek dengan Python 3.11+ dan pustaka standar.

```sh
python3 scripts/gtfs_to_geojson.py ~/Downloads/transjakarta.zip --split-categories
```

Input juga bisa berupa folder TXT. Gunakan `--output ~/Downloads/cek-gtfs` untuk meninjau hasil sebelum mengganti berkas di `public/data/`. Kategori mengikuti `route_short_name` atau `route_id` saat nama pendek kosong. Semua mode melewati ID atau kode berawalan JAK.

| Kategori | Kode | Berkas |
| --- | --- | --- |
| BRT | Tepat 1 sampai 14 | `bus-brt-routes.geojson`, `bus-brt-stops.geojson` |
| Transjabodetabek | Awalan B, D, S, T atau P | `bus-transjabo-routes.geojson`, `bus-transjabo-stops.geojson` |
| Non-BRT | Kode lain setelah pengecualian JAK | `bus-nonbrt-routes.geojson`, `bus-nonbrt-stops.geojson` |

Tambahkan `--routes 1,14,D11,D41` untuk membatasi ID atau kode. Tanpa `--split-categories`, skrip tetap menghasilkan `bus-routes.geojson` dan `bus-stops.geojson` untuk penggunaan terpisah. Aplikasi membaca pasangan berkas per kategori.

- Satu garis mewakili satu `shape_id` per kategori. Rute tambahan tersimpan di `other_routes`. Satu titik mewakili satu `stop_id` dengan `route_ids` dalam kategori tersebut. Tanpa `stop_times.txt`, impor kategori atau berfilter menghasilkan koleksi halte kosong.
- Skrip memeriksa bujur 106,2–107,35 dan lintang −6,95 hingga −5,85 sebelum membulatkan koordinat ke lima desimal. Geometri mengikuti urutan titik GTFS.

## Periksa hasil

Di QGIS, tambahkan keenam GeoJSON dengan WGS 84 (EPSG:4326). Periksa urutan `shape_pt_sequence` dan cocokkan rute di satu halte bersama dengan `stop_times.txt` serta `trips.txt`.

Aktifkan BRT untuk membuka submenu **Rute Non-BRT**. Jika pasangan berkas belum ada saat Vite mulai, aplikasi menampilkan pesan ketersediaan. Saat submenu aktif, garis muncul mulai zoom 13 dan halte mulai zoom 15.

Mulai ulang `npm run dev` setelah impor atau jalankan `npm run build && npm run preview`. Aktifkan tiap kategori di **Lapisan peta**. Berkas diunduh saat pertama diaktifkan. Halte BRT muncul mulai zoom 13, Transjabodetabek mulai zoom 15. Arahkan kursor untuk melihat rute atau klik untuk mempertahankan sorotan. Klik peta kosong sekali untuk membatalkan pilihan sebelum memindahkan pin.

Jalankan `npm test` untuk menguji konversi. Untuk uji interaksi, siapkan Playwright Python dan Chromium (`python3 -m pip install playwright`, `python3 -m playwright install chromium`), lalu jalankan `python3 tests/bus_ui.py`. Tes memakai direktori sementara dan menyimulasikan respons lokal tanpa menyalin fixture ke `public/data/`.
