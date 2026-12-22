# Riwayat TransitScope

## Fase 6 · Belum dirilis

- Pergantian CARTO dan OSM mempertahankan kelas Leaflet saat hotspot aktif. Hotspot Akses kini memakai gradasi radial pada canvas dan menghitung skor di posisi kursor.
- Di desktop tanpa layar sentuh, kursor di tepi peta menggeser tampilan. Panel dan dialog menghentikan pergeseran.
- BRT memiliki submenu Rute Non-BRT. Konverter GTFS mengekspor pasangan berkas tambahan untuk rute ini. Rencana 2045 di akhir daftar mencantumkan JUTPI-3 dan menjelaskan bahwa rencana tidak memengaruhi skor.

### Implementasi awal Fase 6

- Hotspot Akses (Hexbin) menampilkan skor rel dan stasiun terdekat secara offline. Saat lapisan aktif, warna OSM lebih lembut dan CARTO tetap seperti biasa.
- Tooltip rute dan halte bus membungkus teks per kata. Setiap rute mendapat baris sendiri.
- Panel dan kontrol mengikuti [panduan desain](DESIGN.md) untuk area sentuh, ruang aman layar, kontras dan umpan balik saat ditekan.

## 5.0.0-alpha / Unreleased · Fase 5

- [Impor GTFS](docs/GTFS.md) memisahkan BRT 1–14 dan Transjabodetabek B/D/S/T/P, mengecualikan JAK dan membulatkan koordinat ke lima desimal.
- Kedua lapisan dimuat saat diaktifkan. Halte muncul mulai zoom 13 dan 15. Sorotan rute dan tooltip memudahkan pemilihan tanpa memindahkan pin. Skor tetap memakai jaringan rel.

## v4.2.1 · Zoom dan ikon moda

- Pada zoom 19, peta CARTO memperbesar tile level 18. OSM tetap memakai level 19.
- Daftar stasiun terdekat dan inspector memakai empat ikon sesuai moda dan warna koridor. Metodologi menampilkan © 2026 Lorenzo Calvin.

## v4.2.0 · Fase 4B

- Menambahkan sakelar **Rencana 2045 (JUTPI-3)** di Lapisan peta. Secara bawaan sakelar mati. Garis putus-putus dan titik kecil membuka keterangan usulan saat diklik.
- Memisahkan 11 koridor dan 77 titik dari jaringan yang dipakai untuk menghitung skor. Validator dan tes memeriksa data rencana serta kesamaan laporan akses.
- Nama dan urutan simpul mengacu pada peta skematik JUTPI Phase-3 / FDTJ (2025). Koordinat masih berupa perkiraan dan tidak menunjukkan trase resmi.

## v4.1.1 · Penyempurnaan UI dan dokumentasi

- Menyelaraskan logo dan kolom pencarian pada ponsel. Tombol pencarian alamat tetap terlihat saat daftar digulir. Enter mengirim kueri alamat.
- Menambahkan tiga posisi lembar laporan, gerakan mengikuti jari dan indikator mode yang bergeser. Animasi mengikuti preferensi pengurangan gerak.
- Menambahkan Posisi Saat Ini beserta informasi akurasi dan alasan kegagalan. Pin lama tetap di tempat jika pencarian lokasi gagal.
- Menambahkan lisensi MIT, [arsitektur](ARCHITECTURE.md), riwayat versi dan aturan pemeliharaan dokumentasi. Koordinat rel tetap sama.

## v4.1.0 · Fase 4A

- Mengaktifkan CARTO Positron melalui API key dan memakai OSM saat key kosong.
- Memisahkan panTo untuk penempatan pin dari flyTo dan flyToBounds untuk navigasi.
- Memperpanjang LRT Jakarta Fase 1B hingga Manggarai sehingga data memuat 125 stasiun. Menambahkan vercel.json untuk rute SPA dan pembaruan service worker.

## v3.0.0 · Fase 3

- Menghapus base.bin, beralih ke peta raster, mengoptimalkan zoom, dan menambahkan pencarian alamat Nominatim.
- Memperluas jaringan KRL hingga jumlah keseluruhan mencapai 121 stasiun.

## v2.0.0 · Fase 2

- Menambahkan Compare A vs B, favorit IndexedDB, serta ekspor dan pemulihan backup JSON.

## v1.0.0 · Fase 1

- Menginisialisasi PWA, peta Leaflet, 96 stasiun dan perhitungan dasar Skor Akses Transit.
