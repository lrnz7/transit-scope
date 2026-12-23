# Riwayat Jangkau

## Belum dirilis

* Memperbaiki sambungan LRT Jakarta di Manggarai dengan menyelaraskan S-11 ke posisi stasiun aktif. Lengkungan perantara hasil QGIS tetap utuh.

* Sinkronisasi QGIS memperbarui 121 posisi titik dan 169 geometri segmen JUTPI 3. Generator mempertahankan lengkungan manual termasuk LRT Jakarta Fase 1B.

* Lapisan peta kini menyediakan filter moda dan contoh garis untuk jaringan 2045. Popup menampilkan moda, kode lin dan rute di atas nama stasiun atau segmen.

* Lapisan JUTPI 3 kini mencakup tiga tier dengan 388 titik dan 383 segmen termasuk data parsial. BK terhubung dari Bekasi Barat ke Cibatu. J dan LT Nambo memakai ring di atas jalur aktif. Popup memuat ID, sumber, status verifikasi dan peringatan. Menu Lapisan peta dan panel analisis menandai saat layer aktif.

* Parser JUTPI 3 membedakan titik tersembunyi dan titik yang perlu diperiksa, mewajibkan jenis sumber koordinat dan memperingatkan posisi di luar Jabodetabek.

* Menambahkan audit ID, klasifikasi tier dan parser GeoJSON JUTPI 3.

## [6.0.0]

* Nama aplikasi menjadi Jangkau — Peta Akses Jabodetabek di web dan PWA. Ekspor memakai nama Jangkau. Favorit dan cadangan lama tetap dapat dibuka.
* Kategori akses menjadi Ramah transportasi umum, Lebih enak bawa mobil, Akses seimbang dan Akses terbatas. Ambang skor tetap sama.
* Baris peringkat yang dibuka menampilkan tiga indikator ringkas di bawah label lokasi.
* Commuter Line Basoetta kini menghubungkan Bogor dan Bandara Soekarno-Hatta melalui Manggarai. Ekspor lokal Overpass Turbo memuat dua arah layanan (OSM 17675694 dan 17675695). Karet bergabung dengan BNI City. Jaringan aktif berisi 125 stasiun dan 12 lintasan.
* Arahkan kursor atau ketuk jalur rel untuk melihat nama layanan. Ketukan tetap memasang pin.
* Garis Basoetta berwarna navy `#1E3A8A` selebar 3 piksel berada di atas rel reguler dan berlanjut dari Batuceper hingga bandara.
* Tautan produksi mengarah ke [Jangkau](https://jangkau-jabodetabek.vercel.app/).
* Peta dimulai di Monas pada zoom 11 tanpa pin otomatis. Hapus semua mengosongkan perbandingan tanpa keluar dari Bandingkan.
* Hotspot menyatu dengan peta dasar dan makin transparan saat diperbesar. Rumus skor tetap sama.
* Fokus penilaian memakai bahasa sehari-hari. Rincian hitungan menjelaskan jarak ke jalan utama dan potongan skor dalam persen.
* Gabungan memperhitungkan jarak ke jalan trunk dan primary. Potongan naik bertahap hingga 25%. Tanpa data arteri, skor tetap utuh.
* Bandingkan mendukung dua hingga lima pin dan label singkat. Tabel mengurutkan tiga sampai lima lokasi menurut indeks aktif. Favorit dan cadangan menyimpan semua pin.
* Peta membatasi garis gerbang ke pin aktif. Tautan Rute membuka Google Maps.
* Ekspor CSV untuk Excel tersedia di bawah rincian skor setiap pin.

## [5.0.0] - 2026-12-22

* Panel skor menyediakan tab Transit, Tol dan Gabungan untuk satu pin maupun perbandingan A/B. Tab Gabungan menampilkan ringkasan akses, dua batang skor, tiga preset dan pengaturan bobot manual. Tombol bantuan menjelaskan metode SAW.
* Tab Tol menampilkan tiga gerbang terdekat beserta jaraknya. Hanya gerbang pertama yang menentukan skor tol.
* Tab Tol dan Gabungan menampilkan garis putus-putus dan cincin untuk tiga gerbang per pin. Tombol × menghapus pin yang dipilih.
* Data gerbang memakai koordinat lima desimal, properti `id` dan `name`, serta awalan GT. Gerbang tanpa nama tampil dengan ID sumber.
* Gerbang tol dan jalan arteri memakai [GeoJSON opsional](docs/TOLL_AND_ARTERIAL.md). Aplikasi memeriksa ketersediaan berkas sebelum meminta data. Validator memeriksa geometri dan properti saat berkas tersedia.
* Lapisan peta mengelompokkan angkutan umum, jalan dan tol, serta rencana 2045. Pemilih peta dasar tetap terlihat saat daftar bergulir. Aksi Hanya ini menampilkan kelompok Jalan & Tol. Rute Non-BRT terpilih tetap tersorot di bawah zoom 13.
* CARTO dan OSM mempertahankan empat baris dan kolom tile di luar tampilan untuk mengurangi kedipan saat zoom. Hak cipta aplikasi kini tampil di kiri bawah peta.
* Metodologi dan petunjuk Favorit menjelaskan penyimpanan lokal di IndexedDB.

## v4.3.0 · Fase 5 dan 6

* [Konverter GTFS](docs/GTFS.md) memisahkan BRT 1–14, Transjabodetabek B/D/S/T/P dan Non-BRT, mengecualikan JAK dan membulatkan koordinat ke lima desimal. Peta memuat setiap kategori saat diaktifkan. Halte muncul mulai zoom 13 atau 15 sesuai kategori.
* Submenu Non-BRT mengikuti sakelar BRT. Area klik selebar 14 piksel, sorotan rute dan keterangan per baris memudahkan pemeriksaan perjalanan tanpa memindahkan pin.
* Hotspot Akses memakai gradasi radial pada canvas untuk menggantikan hexbin dan worker. Pengguna dapat melihat skor di posisi kursor. Pergantian CARTO dan OSM mempertahankan tampilan tile saat hotspot aktif.
* Pada desktop tanpa layar sentuh, peta bergeser saat kursor mendekati tepi. Panel dan dialog menghentikan gerakan.
* Panel dan kontrol mengikuti [panduan desain](DESIGN.md) untuk area sentuh, ruang aman, kontras dan umpan balik. Rencana 2045 berada di akhir daftar dengan sumber JUTPI-3 dan penjelasan pengaruhnya terhadap skor.

## v4.2.1 · Zoom dan ikon moda

* Pada zoom 19, peta CARTO memperbesar tile level 18. OSM tetap memakai level 19.
* Daftar stasiun terdekat dan inspector memakai empat ikon sesuai moda dan warna koridor. Metodologi menampilkan © 2026 Lorenzo Calvin.

## v4.2.0 · Fase 4B

* Menambahkan sakelar **Rencana 2045 (JUTPI-3)** di Lapisan peta. Secara bawaan sakelar mati. Garis putus-putus dan titik kecil membuka keterangan usulan saat diklik.
* Memisahkan 11 koridor dan 77 titik dari jaringan yang dipakai untuk menghitung skor. Validator dan tes memeriksa data rencana serta kesamaan laporan akses.
* Nama dan urutan simpul mengacu pada peta skematik JUTPI Phase-3 / FDTJ (2025). Koordinat masih berupa perkiraan dan tidak menunjukkan trase resmi.

## v4.1.1 · Penyempurnaan UI dan dokumentasi

* Menyelaraskan logo dan kolom pencarian pada ponsel. Tombol pencarian alamat tetap terlihat saat daftar digulir. Enter mengirim kueri alamat.
* Menambahkan tiga posisi lembar laporan, gerakan mengikuti jari dan indikator mode yang bergeser. Animasi mengikuti preferensi pengurangan gerak.
* Menambahkan Posisi Saat Ini beserta informasi akurasi dan alasan kegagalan. Pin lama tetap di tempat jika pencarian lokasi gagal.
* Menambahkan lisensi MIT, [arsitektur](ARCHITECTURE.md), riwayat versi dan aturan pemeliharaan dokumentasi. Koordinat rel tetap sama.

## v4.1.0 · Fase 4A

* Mengaktifkan CARTO Positron melalui API key dan memakai OSM saat key kosong.
* Memisahkan panTo untuk penempatan pin dari flyTo dan flyToBounds untuk navigasi.
* Memperpanjang LRT Jakarta Fase 1B hingga Manggarai sehingga data memuat 125 stasiun. Menambahkan vercel.json untuk rute SPA dan pembaruan service worker.

## v3.0.0 · Fase 3

* Menghapus base.bin, beralih ke peta raster, mengoptimalkan zoom, dan menambahkan pencarian alamat Nominatim.
* Memperluas jaringan KRL hingga jumlah keseluruhan mencapai 121 stasiun.

## v2.0.0 · Fase 2

* Menambahkan Compare A vs B, favorit IndexedDB, serta ekspor dan pemulihan backup JSON.

## v1.0.0 · Fase 1

* Menginisialisasi PWA, peta Leaflet, 96 stasiun dan perhitungan dasar Skor Akses Transit.

