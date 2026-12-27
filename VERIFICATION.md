# Verifikasi Jangkau v7.5.0

Basis `aa75d08`. Pemeriksaan terbatas pada perbandingan pin dan pencarian alamat. Build produksi lulus dengan 24 entri precache. Validator GeoJSON lulus dengan dua peringatan JUTPI yang sudah ada di Rangkasbitung. `npm test` lulus 106/106, termasuk empat tes penyimpanan alamat.

## Pemeriksaan antarmuka

Jalankan `npm run preview` setelah build, lalu `python tests/pins_addresses_ui.py` dengan Playwright dan Chromium. Tes memakai data lokal, tile pengganti dan respons Nominatim simulasi. Perangkat iOS fisik dan layanan eksternal langsung belum diuji.

* R-02, R-15, R-16, R-36, R-38 PASS. Teks “Pilih alamat di peta” dan “Simpan alamat Pin A” menyebut aksi dan tujuan. Dialog menjelaskan lokasi penyimpanan nama.
* R-03 PASS. Pada lebar 320, 390, 768 dan 1366 px, tombol daftar alamat muat dalam layar dan berukuran minimal 44 × 44 px. Daftar bergulir terpisah dari tombol pencarian alamat.
* R-25 PASS. Rasio biru dan teks sekunder terhadap putih masing-masing 7,43 dan 6,30 banding 1. Huruf pin tebal berukuran minimal 19 px dengan rasio terendah 4,16 banding 1.
* R-26, R-35 PASS. Tes membandingkan ID objek Leaflet saat fokus, tukar dan hapus. Lima pin menghasilkan 15 garis rel dan hingga 45 zona. Mematikan zona semua pin menyisakan sembilan zona untuk satu pin tanpa menghapus garis. Menghapus semua pin melepas Canvas terkait.
* R-27 PASS. Tes mencakup daftar kosong, pencarian berjalan, hasil kosong dan kondisi offline. Tes Node mencakup JSON rusak, versi baru, koordinat salah dan kegagalan penyimpanan.
* R-32, R-39 PASS. Pintasan /, Tab, Enter, Escape dan spasi mengoperasikan pencarian, pemilih titik dan sakelar. Fokus terlihat pada input dan tombol. Pemusatan peta mengikuti preferensi pengurangan gerak.
* R-33, R-34, R-40 PASS. Komponen React dan CSS memakai tema terang yang ada. Daftar hasil melayang di atas peta tanpa menggeser peta atau menambah media eksternal.
* R-04, R-06, R-19 dan C-1–C-5 PASS. Sesuai `DESIGN.md`, DM Sans dan biru utama menandai aksi. Ikon pin dan penanda buku membedakan pilihan lokasi dan penyimpanan. ENERGY 1 / RHYTHM 1 / MOTION 1. Garis tebal dan lingkar luar menandai pin aktif tanpa animasi tambahan.
* Pemeriksaan lain di luar kedua perubahan ini tidak berlaku.

# Fase 6 · Belum dirilis

## Hotspot radial dan Non-BRT

- Basis `16b6e3d`. Validator lulus untuk 125 stasiun, 11 lintasan, 77 titik dan 11 koridor rencana. `npm test` lulus 25/25. `npm run build` menghasilkan 15 entri precache.
- `python tests/hotspot_ui.py` memeriksa ukuran tile yang berhasil dimuat, kelas Leaflet dan filter setelah tiga siklus CARTO ↔ OSM dengan hotspot aktif, lalu setelah hotspot mati. Chromium memakai tile pengganti lokal. Tes juga memeriksa hover D11, pergeseran di tepi kanan, penghentian di panel dan pesan saat data Non-BRT belum ada.
- Pada build produksi di Chromium, tiga aktivasi pertama setelah muat ulang membutuhkan 23,5–32,2 ms pada 1366 × 768 dan 22,5–27,4 ms pada emulasi sentuh 390 × 844. Pengukuran dimulai saat klik dan berakhir ketika piksel pusat canvas berisi warna. Waktu dapat berbeda pada perangkat lain.
- `python tests/bus_ui.py` menguji empat kombinasi ukuran layar dan ketersediaan data. Impor sementara menguji pemuatan Non-BRT sesuai permintaan, garis mulai zoom 13, sorotan dan klik 6 px dari garis tanpa propagasi. Repositori belum memuat sumber GTFS mentah untuk Non-BRT. Semua data uji tetap di luar `public/data/`.

## Implementasi awal dengan hexbin

- Basis `3b30401`. Seluruh `public/data/` dan `src/lib/scoring.ts` tetap sama. `node scripts/validate-geojson.mjs` lulus untuk 125 stasiun, 11 lintasan, 77 titik dan 11 koridor rencana.
- `npm test` lulus 25/25 termasuk geometri, skor pusat sel, identifikasi sel, opasitas dan CSS tooltip. `npm run build` lulus dengan 16 entri precache.
- `python tests/hotspot_ui.py` di Chromium memeriksa sakelar awal mati, aktivasi lewat spasi, filter OSM saat berganti basemap, penggunaan ulang grid, hover dan perpindahan pin. Tes memakai tile lokal pengganti untuk kedua penyedia. GTFS berasal dari repositori. D11 · Depok - Cawang Sentral via Cibubur tampil satu baris, 268,47 × 32 px.
- Pada lebar 320, 360, 768 dan 1366 px, kontrol yang diuji mencapai 44 × 44 px tanpa luapan horizontal halaman. `python tests/bus_ui.py` lulus empat skenario desktop dan ponsel, dengan dan tanpa data uji sementara.
- Setelah service worker produksi siap, Chromium memuat ulang aplikasi secara offline. Aktivasi pertama menggambar sel dan menampilkan skor 62/100 untuk sel dekat Palmerah (603 m). Emulasi 390 × 844 px dengan inset atas 47 px dan bawah 34 px menghasilkan padding bawah 34 px pada lembar terbuka. Perangkat iOS fisik belum diuji.

# Fase 5 · 5.0.0-alpha / Unreleased

- Basis `4a06a8c`. Keempat GeoJSON dan `src/lib/scoring.ts` tidak berubah. Validator lulus untuk 125 stasiun dan 11 lintasan aktif serta 77 titik dan 11 koridor rencana. Build PWA lulus dengan 15 entri precache.
- `npm test` meluluskan 22 tes. Delapan tes menjalankan konverter Python, termasuk filter ZIP, kategori 1–14 dan B/D/S/T/P, pengecualian JAK, halte bersama, validasi sebelum pembulatan dan presisi lima desimal.
- `python3 tests/bus_ui.py` lulus di Chromium 1366 × 740 dan 360 × 740. Tanpa data, kedua sakelar mati dan nonaktif tanpa permintaan bus atau error konsol. Dengan respons fixture sementara, setiap sakelar hanya meminta dua berkas kategorinya. Data operator asli belum diuji.
- Dua garis tetap tampil. Jumlah halte unik pada zoom 12, 13, 14,75 dan 15 berturut-turut 0, 2, 2 dan 3. Hover pada garis, area transparan dan halte menampilkan tooltip. Opasitas berubah dari 0,45 menjadi 1 untuk rute terkait dan 0,15 untuk rute lain.
- Klik 6 piksel dari garis mengenai area 14 piksel. Klik garis, area transparan dan halte menghentikan propagasi serta mempertahankan skor Pin A. Dalam mode perbandingan, klik rute dan klik kosong pertama tidak menaruh Pin B. Klik kosong kedua menaruhnya.

# Verifikasi TransitScope v4.2.1

- Validator GeoJSON, 14 tes Node dan build PWA lulus. Semua GeoJSON dan `src/lib/scoring.ts` identik dengan `b530f9d`.
- Pada zoom 19 di Chromium dengan tile simulasi, permintaan CARTO mencapai level 18 dan OSM level 19 tanpa pesan kegagalan. Ketersediaan server penyedia tidak diuji.
- SVG muncul di daftar terdekat. Inspector Bogor, Bundaran HI, Harjamukti dan Velodrome menampilkan empat bentuk berbeda. Metodologi memuat © 2026 Lorenzo Calvin.

# Verifikasi TransitScope v4.2.0 · Fase 4B

Basis `a6215b5`. Pemeriksaan `git diff` terhadap basis tidak menemukan perubahan pada `public/data/stations.geojson`, `public/data/lines.geojson` atau `src/lib/scoring.ts`.

| Pemeriksaan | Hasil |
| --- | --- |
| `node scripts/validate-geojson.mjs` | Lulus untuk 125 stasiun dan 11 lintasan aktif serta 77 titik dan 11 koridor usulan. Validasi struktur tidak mengesahkan koordinat. |
| `npm test` | 14 dari 14 lulus. Tes isolasi membandingkan seluruh hasil `analyze()` sebelum dan setelah pemuatan usulan di tiga lokasi dengan semua moda, hanya KRL dan tanpa moda. |
| `npm run build` | TypeScript dan Vite lulus. Workbox menghasilkan 15 entri precache termasuk dua berkas rencana. |

| Lokasi dengan semua moda | Sebelum memuat | Setelah memuat |
| --- | ---: | ---: |
| Pin awal | 98 | 98 |
| Sukatani | 14 | 14 |
| Cileungsi | 0 | 0 |

## Delivery Gate antislop DURING

Chromium headless pada 1366 × 850 dan 360 × 740 dengan permintaan tile eksternal diblokir. Uji ini memeriksa lapisan lokal dan interaksi peta. Letak stasiun usulan belum terverifikasi di lapangan.

- Buka Lapisan peta. Sakelar rencana awalnya mati. Tekan Spasi untuk mengaktifkan dan Escape untuk menutup panel. Label muat pada satu baris dan tinggi tombol 44 piksel. Contoh garis putus-putus membedakan usulan dari moda aktif.
- Klik titik Sukatani lalu garis menuju Harjamukti. Kedua popup memuat nama, label usulan, sumber dan catatan pengecualian skor. Pada layar ponsel, teks terbaca di antara kolom pencarian, tombol peta dan lembar laporan.
- Matikan sakelar saat popup terbuka. Semua 88 fitur rencana dan popup hilang. Skor pin awal tetap 98/100 selama siklus mati, aktif, klik dan mati kembali.

# Verifikasi TransitScope v4.1.1

**PASS** untuk perubahan dari `7a6ab1a`. Kedua GeoJSON identik dengan commit tersebut. Validator melaporkan 125 stasiun dan 11 lintasan. Semua 12 tes Node lulus. Build TypeScript dan PWA menghasilkan 13 entri precache. Pengujian browser memakai Chromium headless, tile serta hasil Nominatim simulasi dan lokasi emulasi.

## Delivery Gate antislop untuk patch UI dan dokumentasi

| Pemeriksaan | Bukti |
| --- | --- |
| R-02 | PASS. Teks kontrol menggunakan nama tindakan dan alasan kegagalan yang singkat. |
| R-03 | PASS. Pada 360 × 740, 390 × 844 dan 430 × 932, logo 36 × 36 berada 8 piksel dari atas, bawah dan kiri header setinggi 52 piksel. Gagang memiliki sasaran 44 piksel. |
| R-17 | PASS. Akurasi 35 m dari lokasi uji tampil sesuai angka yang diberikan browser. Rumus analisis tidak berubah. |
| R-23 | PASS. Tombol lokasi menggunakan ikon panah dari Phosphor yang sudah dipakai proyek. |
| R-24 | PASS. Pemusatan pin dan permintaan lokasi memiliki kontrol terpisah. |
| R-25 | PASS. Teks aksi alamat memakai biru pada putih dengan kontras 5,73:1. |
| R-26 | PASS. Mengetik Jakarta selama 600 ms tidak mengirim permintaan. Enter mengirim satu kueri walau ada hasil lokal. Tombol alamat berfungsi ketika tidak ada kecocokan. |
| R-27 | PASS. Izin ditolak dan timeout menampilkan pesan berbeda. Timeout mempertahankan koordinat. Pencarian Manggarai masih membuka inspector saat offline. |
| R-28 | PASS. Panduan pencarian dan izin lokasi masuk ke petunjuk penggunaan di README. |
| R-32 | PASS. Tombol panah atas dan bawah pada gagang mencapai ketiga posisi. Enter bekerja dari kolom pencarian. |
| R-33 | PASS. CSS dan komponen diedit langsung. Prettier merapikan format. |
| R-34 | PASS. Header, hasil pencarian, indikator mode dan laporan mempertahankan tema terang. |
| R-35 | PASS. Build produksi diuji melalui klik, drag, emulasi sentuhan dan keyboard. Tidak ada galat konsol pada alur normal. |
| R-36 | PASS. Satu pengukuran emulasi sentuhan 390 × 844 mencatat 79 callback requestAnimationFrame dalam 1,30 detik. Kinerja HP fisik belum diukur. |
| R-37 | PASS. Arahan awal mempertahankan peta dan memusatkan gerak pada dua kontrol. |
| R-38 | PASS. Saat geolokasi gagal, aplikasi tidak memasukkan lokasi pengganti. |
| R-39 | PASS. Tombol Posisi Saat Ini memiliki nama aksesibel, status dibacakan melalui role=status dan tombol mode memakai aria-pressed. |
| R-40 | PASS. Ukuran logo dan ikon ditetapkan lewat CSS tanpa permintaan aset baru. |
| R-01, R-12 | PASS. Latar putih dan bayangan tipis membedakan mode aktif di atas rel abu-abu. |
| R-19 | PASS. Gerakan pointer 98 piksel menggeser lembar 98 piksel. Preferensi pengurangan gerak menghasilkan durasi transisi 0 detik pada lembar dan indikator. |
| Liveliness | PASS. ENERGY 1 / RHYTHM 2 / MOTION 2. Indikator bergerak 300 ms dan lembar menetap dalam 420 ms. |
| C-1 sampai C-5 | PASS. Aksi alamat tetap terlihat di bawah daftar, lokasi memakai pin aktif, tiga posisi lembar dapat dicapai dan hasil uji tercatat. |
| R-15, R-16, R-31 | PASS. Teks tombol menampilkan kueri dan tujuan. Dokumentasi memisahkan koordinat contoh dari posisi perangkat. |

Blok lain di luar patch mengikuti pemeriksaan versi sebelumnya.

# Verifikasi TransitScope Fase 4A

**PASS** untuk pengujian lokal dari `856f8d8`. Validator memeriksa 125 stasiun dan 11 lintasan. Semua 121 koordinat lama identik dengan commit awal. Dua belas tes Node lulus. Build Vite dengan dan tanpa key uji menghasilkan service worker dan 13 entri precache. JSON Vercel telah diperiksa secara lokal. Deployment, key produksi dan layanan tile langsung belum diuji.

## Delivery Gate antislop untuk perubahan peta

Chromium headless memuat build produksi pada 1366 × 768 dan 390 × 844. Playwright menyediakan gambar tile dan respons alamat simulasi. Leaflet dan Workbox berjalan di browser.

| Pemeriksaan | Bukti |
| --- | --- |
| R-02 | PASS. Pesan kunci CARTO memakai kalimat ringkas tanpa tanda pisah panjang. |
| R-03 | PASS. Kedua ukuran memuat pemilih lapisan dan tiga koridor Manggarai tanpa gulir horizontal. |
| R-17 | PASS. Tes memeriksa bonus transit di titik Manggarai dengan filter KRL dan LRT Jakarta secara terpisah. |
| R-23 | PASS. Positron dan OSM mengikuti pilihan penyedia dalam permintaan. |
| R-24 | PASS. Hasil pencarian Manggarai menampilkan tetangga Matraman LRT. |
| R-25 | PASS. Pemilih aktif mempertahankan kontras teks biru 5,73:1 pada putih. |
| R-26 | PASS. Build berkunci membuka CARTO dan dapat beralih ke OSM. Tanpa key, hanya URL OSM yang diminta. |
| R-27 | PASS. Pilihan CARTO nonaktif saat key kosong dan memiliki penjelasan pada atribut title. |
| R-32 | PASS. Enter membuka hasil pencarian. Tombol lapisan tetap memakai elemen button. |
| R-33 | PASS. Kode aplikasi diedit langsung dan diformat dengan Prettier. |
| R-34 | PASS. Panel terang dan angka tabular dipertahankan. |
| R-35 | PASS. Kedua build, klik A dan B, Compare, pemusatan, alamat Sukatani dan inspector diuji tanpa galat JavaScript. Cache tile awal berisi 48 entri desktop dan 12 seluler untuk masing-masing penyedia default. |
| R-36 | PASS. README mencatat batas akurasi data LRT serta keterlihatan key di klien. |
| R-37 | PASS. Arah awal mempertahankan tampilan peta dan membedakan gerak menurut tindakan pengguna. |
| R-38 | PASS. File contoh memakai nilai kosong. Key uji hanya dipakai saat build terpisah. |
| R-39 | PASS. Status pilihan dan ketersediaan memakai aria-pressed dan disabled. |
| R-40 | PASS. URL raster memakai ukuran tile Leaflet dan cache terbatas tanpa skrip penyedia. |
| R-19 | PASS. Klik A dan B mempertahankan zoom 13,5 di desktop dan 13 di seluler. Emulasi seluler memakai reduced motion. |
| Liveliness | PASS. ENERGY 1 / RHYTHM 2 / MOTION 2. Pan 0,45 detik untuk pin dan penerbangan 0,7 detik untuk navigasi. |
| C-1 sampai C-5 | PASS. Perilaku mengikuti tujuan klik, tetap berfungsi tanpa key, memakai data lokal dan diuji di dua ukuran layar. |
| R-15, R-16, R-31 | PASS. Pesan menyebut penyebab CARTO tidak tersedia. Pemilihan OSM mencegah permintaan CARTO tanpa key. |

Blok lain di luar perubahan ini tetap mengikuti pemeriksaan Fase 3.

# Verifikasi TransitScope Fase 3

**PASS** untuk cakupan uji lokal di atas `f74ff6f`. Cloud menolak koneksi langsung ke layanan peta dan pencarian dengan HTTP 403. Playwright memberikan respons PNG dan JSON simulasi untuk permintaan eksternal di Chromium. Leaflet, service worker, Cache Storage, IndexedDB dan GeoJSON berjalan di browser. Uji ini tidak menilai detail jalan asli, akurasi hasil Nominatim, FPS atau kinerja HP fisik.

## Verifikasi teknis dan interaksi

| Pemeriksaan | Bukti |
| --- | --- |
| Validator dan regresi data | PASS. 121 stasiun, 11 lintasan. Pembandingan dengan Git menemukan kembali seluruh 96 titik lama di koordinat yang sama, dengan urutan stasiun dan simpul lama terjaga pada 10 garis asal. |
| Tes dan build | PASS. 11 tes Node, kompilasi TypeScript dan build Vite. Workbox menghasilkan 13 entri precache, termasuk dua GeoJSON. |
| Lapisan | PASS. Beralih antara Positron dan OSM mengganti URL tile dan atribusi. Keempat filter dapat dimatikan hingga muncul instruksi pilihan moda, kemudian diaktifkan kembali. |
| Zoom dan geser | PASS. Enam gerakan roda dan tiga geseran per mode. Penghitung sementara pada modul Vite menunjukkan jumlah pemanggilan Score, Comparison dan analyze tetap 1/0/1 pada Single dan 1/2/4 pada Compare. Fungsi induk App sempat dipanggil satu kali lagi pada geseran terakhir Compare. Tidak ada tambahan render kedua panel atau perhitungan skor. |
| Navigasi | PASS. Perbesar, perkecil, tampilan seluruh jaringan, pemusatan, pencarian JIS, inspector Ancol, percabangan Citayam ke Pondok Rajeg, serta buka dan tutup Metodologi diuji. Cikarang dan Rangkasbitung terlihat di luar panel pada 1366 × 768. |
| Pencarian | PASS. Mengetik Sukatani selama 600 ms tidak memanggil API. Mengganti teks sebelum 450 ms membatalkan pengiriman sebelumnya. Kueri memakai countrycodes=id dan viewbox. Hasil simulasi menggerakkan A dan B. Kueri ulang memakai cache. Hasil kosong dan HTTP 503 memunculkan pesan berbeda. |
| Offline dengan tile | PASS. Setelah service worker mengontrol halaman, Cache Storage menyimpan 96, 24 dan 18 tile simulasi gabungan pada 1366 × 768, 390 × 844 dan 320 × 568. Setelah intersepsi dimatikan dan koneksi diputus, halaman memuat 48, 12 dan 9 tile Positron. OSM juga bisa dibuka. Filter Kab. Lebak menemukan tiga stasiun. |
| Offline tanpa tile | PASS. Pada 390 × 844, pesan peta jalan tidak tersedia muncul. Pencarian Rangkasbitung, inspector, pemindahan A, analisis dan simpan favorit tetap berfungsi. |
| Responsivitas | PASS. Pengujian pada 1440 × 900, 1150 × 720, 990 × 680, 850 × 850, 760 × 590, 740 × 940, 540 × 720, 430 × 932, 390 × 844, 360 × 640, 320 × 568 dan 667 × 375 memeriksa lebar halaman, panel, ukuran kontrol serta batas label jarak saat diam dan digeser. |

## Delivery Gate antislop Fase 3

### Hard Gate

| Aturan | Bukti |
| --- | --- |
| R-02 | PASS. Teks kontrol baru memakai nama tindakan singkat tanpa tanda pisah panjang. |
| R-03 | PASS. Pada 12 ukuran di atas, tombol dan input minimal 44 × 44 piksel. Nama panjang JIS muat di inspector. |
| R-17 | PASS. Skor berasal dari scoring.ts, dengan data stasiun terpilih. |
| R-18 | PASS. Tidak ada kutipan pengguna atau testimoni. |
| R-23 | PASS. Penyedia peta mengikuti permintaan. Ikon lapisan berasal dari Phosphor. |
| R-24 | PASS. Tombol lapisan mengganti penyedia. Hasil alamat mengarahkan peta ke pin aktif. |
| R-25 | PASS. Teks biru pada tombol aktif berlatar putih memiliki kontras 5,73:1 dan teks sekunder 6,30:1. |
| R-26 | PASS. Interaksi lapisan, pencarian, kontrol peta dan perpindahan pin dicatat di atas. |
| R-27 | PASS. Status mencari, kosong, gagal, offline dan tile tidak tersedia memakai pesan berbeda. |
| R-28 | PASS. Batas analisis dan pengiriman teks pencarian dijelaskan di Metodologi. |
| R-32 | PASS. Tombol asli mendukung fokus keyboard. Pintasan /, Enter dan Escape diuji. |
| R-33 | PASS. Komponen dan CSS diedit langsung. Prettier merapikan format. |
| R-34 | PASS. Kedua pilihan peta mempertahankan panel terang dan angka tabular. |
| R-35 | PASS. Build dan uji kontrol lokal selesai tanpa galat konsol pada skenario normal dengan respons simulasi. |
| R-36 | PASS. Layanan yang disimulasikan dan kebutuhan uji langsung tercatat di awal laporan. |
| R-37 | PASS. Arah visual sebelum implementasi mempertahankan peta terang dan panel analisis. |
| R-38 | PASS. Data uji alamat tidak disertakan di aplikasi. Label jarak memakai hasil analisis. |
| R-39 | PASS. Grup Peta dasar, aria-pressed, status pencarian dan tautan atribusi memberi konteks untuk tiap kontrol. |
| R-40 | PASS. Tile dimuat sesuai tampilan. Tidak ada skrip penyedia eksternal yang menahan startup. |

### Purpose-Gate

| Aturan | Bukti |
| --- | --- |
| R-01 | PASS. Warna resmi membedakan lintasan, cabang Nambo mengikuti induknya. |
| R-04 | PASS. Ikon kaca pembesar dan tumpukan lapisan menandai fungsi yang tersedia. |
| R-06 | PASS. DM Sans lokal dan angka tabular berlaku juga untuk label peta. |
| R-07 | PASS. Peta dasar menyediakan konteks jalan. |
| R-08 | PASS. Panah lapisan desktop menunjukkan keadaan terbuka dan tertutup. |
| R-09 | PASS. Status ditampilkan langsung di daftar pencarian. |
| R-10 | PASS. Latar putih memisahkan nama dan waktu jalan kaki dari warna lintasan. |
| R-12 | PASS. Bayangan memisahkan daftar mengambang dari peta. |
| R-13 | PASS. Pilihan aktif memakai teks tebal dan latar solid. |
| R-14 | PASS. Dua penyedia ditempatkan berdampingan dalam satu pemilih. |
| R-19 | PASS. Gerak flyTo mengikuti tujuan pencarian. Preferensi reduced motion memakai setView. |
| R-22 | PASS. Visual hanya memuat unsur geografi, jaringan dan analisis. |

### Liveliness

| Pemeriksaan | Bukti |
| --- | --- |
| Dial | PASS. ENERGY 1 / RHYTHM 2 / MOTION 2. |
| Konsistensi | PASS. Pemilih peta dan mode memakai pola pilihan aktif yang sama. |
| Fokus | PASS. Tombol lapisan ponsel membuka daftar di bawah kolom pencarian. |
| Ruang | PASS. Daftar lapisan menggulir pada layar pendek. |
| Aksen | PASS. Biru menandai pilihan, oranye mengidentifikasi B. |
| Motif | PASS. Titik stasiun dan garis mempertahankan warna koridor. |
| Design Read | PASS. Tata letak mengikuti keputusan pengguna untuk memilih lokasi dan membandingkan akses. |

### Craftsmanship dan Quality Locks

| Aturan | Bukti |
| --- | --- |
| C-1 | PASS. Hasil alamat memindahkan pin langsung tanpa langkah salin koordinat. |
| C-2 | PASS. Pencarian lokal berfungsi saat jaringan terputus. |
| C-3 | PASS. Penyedia peta berada bersama filter moda. |
| C-4 | PASS. Uji mencakup orientasi mendatar dan tegak, keyboard serta sentuhan emulasi. |
| C-5 | PASS. Label diukur ulang terhadap viewport dan panel setelah pergerakan. |
| R-05 | PASS. Peta mendominasi layar, dengan lembar bawah ringkas pada ponsel. |
| R-11 | PASS. Tombol lapisan mengikuti radius kontrol peta yang ada. |
| R-15 | PASS. Cari alamat menjelaskan tindakan yang mengirim teks ke layanan. |
| R-16 | PASS. Hasil kosong menyarankan penambahan nama kota. |
| R-20 | PASS. Identitas TransitScope dan kode warna operator dipertahankan. |
| R-21 | PASS. Tema terang berlaku juga pada perangkat yang memilih tema gelap. |
| R-29 | PASS. Warna cabang merujuk konfigurasi operator yang sama. |
| R-30 | PASS. Kontrol memperluas antarmuka TransitScope yang ada. |
| R-31 | PASS. Pengiriman eksplisit mematuhi kebijakan penyedia. Label hilang sementara agar teks tidak terpotong. |

# Verifikasi TransitScope Hari 2

**PASS** untuk Compare dan Favorit di atas `1f5f468`. Pengujian menggunakan Node 24 dan Chromium headless melalui Playwright, termasuk emulasi sentuh. Pengujian ini belum mencakup HP fisik atau Safari.

## Verifikasi teknis

| Pemeriksaan | Hasil |
| --- | --- |
| `node scripts/validate-geojson.mjs` | PASS. 96 stasiun dan 10 lintasan konsisten. |
| `npm test` | PASS. Delapan pengujian termasuk selisih, seri, filter, transaksi IndexedDB dengan fake-indexeddb dan penolakan backup rusak. |
| `npm run build` | PASS. TypeScript, Vite, manifest dan service worker. Workbox mencatat 14 entri precache. |
| Browser offline | PASS. Sesudah instalasi service worker, Chromium memuat ulang aplikasi tanpa jaringan pada 1366×768 dan 390×844. Pengujian memakai IndexedDB asli di profil uji terpisah. |
| Tata letak | PASS. Pada 1440×900, 1150×720, 990×680, 850×850, 760×590, 740×940, 540×720, 430×932, 390×844, 360×640, 320×568 dan 667×375, pemeriksaan lebar halaman dan wadah serta ukuran kontrol tidak menemukan masalah. |

## Catatan interaksi Hari 2

| Kontrol | Hasil di Chromium |
| --- | --- |
| Single dan Compare | PASS. A tetap saat Compare dibuka, klik pertama mengisi B. Kembali ke Single menyembunyikan B. |
| Pin A dan Pin B | PASS. Memindahkan masing-masing pin mempertahankan skor pin lain. Centang, label jarak dan penekanan lingkaran mengikuti pin aktif. |
| Tukar A ↔ B | PASS. Skor desktop menjadi 89 dan 100, B unggul 11 poin. Pada titik uji seluler A unggul 1 poin. |
| Reset Compare | PASS. Kedua penanda hilang, penyimpanan pasangan belum tersedia, klik berikutnya mengisi A dan mengaktifkan B. |
| Dua lokasi sama atau berjauhan | PASS. Dua pin di titik sama menghasilkan 98 dan 98 dengan selisih 0. Untuk Tangerang dan Bekasi Timur, kedua pin terlihat di luar panel setelah pemusatan. |
| Panel dan lembar bawah | PASS. Ketuk dan seret membuka laporan. Kolom A dan B tetap sejajar. Tombol tukar, reset dan simpan bisa dijangkau. |
| Simpan ke Favorit | PASS. Nama spasi ditolak, Batal menutup formulir. Penyimpanan tunggal dan pasangan menghasilkan dua rekaman. |
| Favorit | PASS. Tombol buku membuka daftar. Memilih nama mengembalikan mode, lokasi dan filter. Tombol X dan Escape menutup panel. |
| Ganti nama dan Hapus | PASS. Nama baru muncul di ekspor. Batal mempertahankan data pada kedua formulir. Konfirmasi Hapus menghilangkan satu rekaman. |
| Export .json | PASS. Unduhan transitscope-favorit.json memuat dua titik A dan satu B dalam dua rekaman. |
| Import .json | PASS. Impor ulang melewati dua ID. JSON terpotong memunculkan pesan kesalahan tanpa mengubah favorit. Setelah menghapus IndexedDB profil uji dan memuat ulang offline, impor memulihkan dua rekaman yang identik dengan ekspor. |
| Coba lagi | PASS. Simulasi penolakan akses IndexedDB menghasilkan pesan izin. Setelah akses kembali tersedia, Coba lagi menampilkan daftar. |
| Keyboard | PASS. Enter mengaktifkan Compare dan menaruh pin. Spasi memilih pin. Input nama mendapat fokus. Enter menyimpan, Escape menutup dialog. |
| Regresi Hari 1 | PASS. Pencarian, panel, tiga baris stasiun, inspector dan tetangga, keempat filter, hapus pin, kontrol peta, metodologi, dan muat ulang offline tetap berfungsi. |

## Delivery Gate antislop Hari 2

### Hard Gate

| Aturan | Bukti |
| --- | --- |
| R-02 | PASS. Teks baru memakai nama tindakan dan satuan tanpa tanda pisah panjang. |
| R-03 | PASS. Dua kolom muat hingga lebar 320 piksel dan tombol terlihat minimal 44 × 44 piksel. |
| R-17 | PASS. Skor, selisih, jumlah moda dan akses hub berasal dari scoring.ts. |
| R-18 | PASS. Tidak ada testimoni. |
| R-23 | PASS. Penanda A dan B mengikuti brief. Ikon aksi memakai pustaka Phosphor yang sudah ada. |
| R-24 | PASS. Pemilih mode dan Favorit membuka tampilan yang tersedia. |
| R-25 | PASS. Teks skor A terhadap latar aktif 6,44:1 dan B 6,37:1. Huruf putih besar pada penanda oranye 4,17:1. |
| R-26 | PASS. Hasil uji tiap kontrol tercatat di atas. |
| R-27 | PASS. Tersedia status memuat, daftar kosong, pasangan belum lengkap, izin ditolak dan impor rusak. |
| R-28 | PASS. Modal metodologi memuat aturan perbandingan tanpa FAQ. |
| R-32 | PASS. Enter, Spasi dan Escape berfungsi. Fokus terlihat pada tombol dan input. |
| R-33 | PASS. Implementasi langsung di sumber, Prettier untuk format. |
| R-34 | PASS. Seluruh dialog memakai tema terang. |
| R-35 | PASS. Build dan uji interaksi desktop serta sentuh selesai tanpa kesalahan konsol pada alur normal. |
| R-36 | PASS. UI menyebut risiko hilangnya data lokal serta isi backup. |
| R-37 | PASS. Arahan sebelum pengerjaan mengikuti peta terang Hari 1 dengan perbandingan dua kolom. |
| R-38 | PASS. Favorit kosong sebelum pengguna menyimpan atau mengimpor. |
| R-39 | PASS. Tombol asli, aria-pressed, keterangan skor, label nama, status dan dialog mendukung navigasi. |
| R-40 | PASS. Ikon berukuran tetap. Tidak ada aset jarak jauh baru atau klaim performa. |

### Purpose-Gate

| Aturan | Bukti |
| --- | --- |
| R-01 | PASS. Transparansi membedakan buffer aktif dan pasif. |
| R-04 | PASS. Ikon penanda buku, pensil dan tempat sampah menandai simpan, ganti nama dan hapus. |
| R-06 | PASS. DM Sans dan angka tabular menyelaraskan dua skor. |
| R-07 | PASS. Latar mempertahankan geometri peta. |
| R-08 | PASS. Panah dua arah menandai pertukaran lokasi. |
| R-09 | PASS. Lencana menunjukkan pemenang atau seri hasil perhitungan. |
| R-10 | PASS. Latar solid menjaga keterbacaan. |
| R-12 | PASS. Bayangan membedakan pilihan mode aktif dari dasar kontrol. |
| R-13 | PASS. Centang tetap menandai pilihan tanpa efek cahaya. |
| R-14 | PASS. Kolom simetris memungkinkan pembacaan tiap metrik secara sejajar. |
| R-19 | PASS. Peta langsung menyesuaikan kedua pin tanpa animasi otomatis. |
| R-22 | PASS. Geometri, pin dan label merupakan visual analisis. |

### Liveliness

| Pemeriksaan | Bukti |
| --- | --- |
| Dial | PASS. ENERGY 1 / RHYTHM 2 / MOTION 1. |
| Konsistensi | PASS. Warna pin menghubungkan peta dengan kolom. Rincian lebih tenang dari skor. |
| Fokus | PASS. Angka besar dan selisih menjawab lokasi mana yang lebih mudah dijangkau. |
| Ruang | PASS. Pemisah mendatar menjaga kelompok metrik. |
| Aksen | PASS. Oranye khusus B melengkapi biru A sesuai brief. |
| Motif | PASS. Huruf pin muncul kembali pada pemilih lokasi. |
| Design Read | PASS. Arah visual ditetapkan sebelum implementasi. |

### Craftsmanship dan Quality Locks

| Aturan | Bukti |
| --- | --- |
| C-1 | PASS. Setiap kolom juga berfungsi memilih pin yang akan dipindahkan. |
| C-2 | PASS. Simpan dan tukar tersedia setelah datanya lengkap. |
| C-3 | PASS. Laporan hanya berisi metrik, tindakan, dan metodologi. |
| C-4 | PASS. Uji offline, keyboard dan ukuran layar tercatat di atas. |
| C-5 | PASS. Rekaman pemulihan dibandingkan langsung dengan JSON hasil ekspor. |
| R-05 | PASS. Panel melengkapi peta dan berubah menjadi lembar bawah. |
| R-11 | PASS. Bentuk pin membedakan lokasi dari tombol persegi bersudut kecil. |
| R-15 | PASS. Tombol menyebut tindakan seperti Reset Compare dan Simpan ke Favorit. |
| R-16 | PASS. Teks menyebut lokasi dan data yang terdampak. |
| R-20 | PASS. Penanda berhuruf dan radius kembar mengikat peta ke laporan. |
| R-21 | PASS. Mode terang mengikuti permintaan. |
| R-29 | PASS. Warna operator tetap terpisah dari warna pemilih lokasi. |
| R-30 | PASS. Susunan mengikuti alur kerja analisis rel. |
| R-31 | PASS. Alasan untuk pilihan visual utama tercatat di atas. |

Pemeriksaan tambahan UI, mobile, teks, dan komentar **PASS**. Nama panjang membungkus di daftar, dialog memiliki tombol batal atau tutup, dan komentar menjelaskan batas ruang peta serta selesainya transaksi penyimpanan.

# Verifikasi TransitScope Hari 1

**PASS** untuk cakupan Hari 1. Pengujian memakai Chromium headless lewat Playwright, termasuk emulasi sentuh. Perangkat fisik, ketepatan posisi pintu stasiun, performa lapangan, dan jadwal operasi berada di luar pengujian.

## Hasil teknis

| Pemeriksaan | Hasil |
| --- | --- |
| `node scripts/validate-geojson.mjs` | PASS. 96 Point dan 10 LineString. ID, koordinat, urutan, data wajib, moda dan referensi tetangga cocok. |
| `npm test` | PASS. Empat pengujian meliputi batas skor, penurunan monoton, bonus, filter, moda tambahan, dan contoh data rusak. |
| `npm run build` | PASS. TypeScript dan Vite selesai. Workbox menghasilkan service worker dan daftar precache. |
| Offline | PASS. Cache Hari 1 berisi kedua GeoJSON, peta lokal saat itu, HTML, JS, CSS, ikon, manifest dan font. Setelah koneksi diputus, muat ulang dan klik peta menghasilkan Pin A baru pada -6.20212, 106.80667. |

## Catatan interaksi

| Kontrol | Pengamatan di Chromium |
| --- | --- |
| Panel kiri | PASS. Ringkas menyembunyikan laporan, Buka panel mengembalikannya. |
| Pencarian | PASS. Tombol / memfokuskan input. abcxx menghasilkan pesan kosong. Enter pada Manggarai membuka dua lintasan. Klik hasil pencarian kota Tangerang membuka detail. |
| Peta dan Pin A | PASS. Tombol hapus mengosongkan laporan. Klik peta membuat pin, tiga lingkaran, garis dan label baru. Panah kanan dan Enter pada peta mengubah koordinat. |
| Daftar stasiun | PASS. Masing-masing dari tiga baris membuka nama yang dipilih di inspector. |
| Penanda | PASS. Klik Sudirman menampilkan kota dan status transit. Enter pada penanda Setiabudi, Karet dan Sudirman membuka detail yang sesuai. |
| Tetangga dan penutup | PASS. Pilihan tetangga Manggarai membuka Cikini. Duri menunjukkan dua koridor. Tombol X atau Escape mengembalikan laporan. |
| Lapisan peta | PASS. Panel bisa ditutup dan dibuka lagi. Mematikan KRL, MRT, LRT Jabodebek, lalu LRT Jakarta menyisakan 36, 23, 6 dan 0 penanda. Mengaktifkan semuanya kembali memulihkan 96 penanda. |
| Kontrol peta | PASS. Tampilan seluruh jaringan menunjukkan skala 5 km. Pemusatan kembali ke pin, perbesar lalu perkecil mengubah skala ke 300 m lalu 500 m. |
| Metodologi | PASS. Tombol membuka dialog. X dan Escape menutupnya. |
| Lembar bawah | PASS. Seret gagang ke atas untuk melihat daftar. Ketukan meringkasnya. Pada layar sentuh, pemilihan Depok Baru lalu tetangga membuka Pondok Cina. |
| Gagal memuat | PASS. Pemblokiran berkas stasiun memunculkan pesan kesalahan. Muat ulang setelah membuka blokir mengembalikan skor contoh 98. |

## Delivery Gate antislop

### Hard Gate

| Aturan | Hasil dan bukti |
| --- | --- |
| R-02 | PASS. Teks aplikasi memakai kalimat pendek tanpa tanda pisah panjang. |
| R-03 | PASS. Lebar halaman sama dengan lebar layar di 12 ukuran di bawah. Ukuran kontrol yang terlihat minimal 44 × 44 piksel. |
| R-17 | PASS. Skor contoh 98 bersumber dari 58 poin jarak, 25 poin moda dan 15 poin transit. |
| R-18 | PASS. Tidak ada testimoni. |
| R-23 | PASS. Nama tampil sebagai teks. Ikon kereta sementara memakai glif Phosphor. Tata letak mengikuti arahan Hari 1. |
| R-24 | PASS. Navigasi berisi kontrol peta yang berfungsi. |
| R-25 | PASS. Rasio teks utama terhadap putih 16,12:1, teks sekunder 6,30:1, skor biru terhadap latar kartu 5,23:1. Label jalan memakai garis tepi putih. |
| R-26 | PASS. Catatan interaksi mencakup kontrol peta, panel, hasil, dialog, sakelar dan pemulihan data. |
| R-27 | PASS. Ada pesan memuat, pencarian kosong, tanpa pin, tanpa moda, dan gagal memuat dengan tombol pemulihan. |
| R-28 | PASS. Metodologi langsung menjelaskan hitungan tanpa FAQ. |
| R-32 | PASS. Tab dan Enter memilih hasil, Escape menutup dialog dan detail. Kontrol menampilkan garis fokus. |
| R-33 | PASS. Komponen dan CSS ditulis langsung dalam sumber. Prettier hanya mengatur format. |
| R-34 | PASS. Satu tema terang sesuai arahan. |
| R-35 | PASS. Build dan pengujian interaksi di atas selesai tanpa kesalahan konsol saat pemakaian normal. |
| R-36 | PASS. Tidak ada klaim kecepatan atau keamanan. |
| R-37 | PASS. Arahan sebelum implementasi menentukan peta terang, panel ramping, warna operator dan gerakan terbatas. |
| R-38 | PASS. README memuat sumber data dan batas cakupan. Modal menjelaskan asumsi. |
| R-39 | PASS. Bahasa dokumen id, judul, h1, landmark, label, tombol asli dan dialog tersedia. Kontrol punya status fokus dan tekan. Peta tidak memakai animasi zoom otomatis. |
| R-40 | PASS. Peta memakai ruang 100dvh. Ikon dan diagram punya ukuran. Aset lokal tanpa skrip pemblokir pihak ketiga. |

### Purpose-Gate

| Aturan | Hasil dan alasan |
| --- | --- |
| R-01 | PASS. Bidang warna datar membedakan lapisan. Transparansi lingkaran menjaga jalan tetap terlihat. |
| R-04 | PASS. Ikon kereta menghubungkan daftar dengan jaringan. Ikon berjalan membedakan waktu dari jarak. |
| R-06 | PASS. DM Sans menjaga nama stasiun tetap ringkas. Angka tabular membantu perbandingan. |
| R-07 | PASS. Latar menunjukkan geometri geografis yang tersedia. |
| R-08 | PASS. Panah dua arah memisahkan tetangga dalam satu lintasan. |
| R-09 | PASS. Label kecil menandai radius aktual pada peta. |
| R-10 | PASS. Panel putih solid menjaga kontras di atas jalan. |
| R-12 | PASS. Bayangan menunjukkan panel dan anotasi di atas peta. Baris daftar tetap datar. |
| R-13 | PASS. Tidak ada efek cahaya berulang. |
| R-14 | PASS. Satu kartu menekankan skor. Rincian berupa daftar. |
| R-19 | PASS. Perubahan tampilan mengikuti interaksi peta dan gagang. Tanpa animasi dekoratif. |
| R-22 | PASS. Peta dan geometri analisis merupakan visual utama. |

### Liveliness

| Pemeriksaan | Hasil dan bukti |
| --- | --- |
| Dial | PASS. ENERGY 1 / RHYTHM 2 / MOTION 1. |
| Konsistensi | PASS. Peta tenang, skor lebih besar dari rincian, perubahan mengikuti masukan. |
| Fokus | PASS. Pin A mengikat lingkaran, garis, dan laporan. |
| Ruang | PASS. Jarak antarbagian lebih besar dari jarak antarbaris dalam satu kelompok. |
| Aksen | PASS. Biru menunjukkan pilihan dan skor. Warna rel mengidentifikasi koridor. |
| Motif | PASS. Lingkaran skor mengulang bentuk radius pada peta. |
| Design Read | PASS. Arah visual ditetapkan sebelum implementasi dari brief pengguna. |

### Craftsmanship dan Quality Locks

| Aturan | Hasil dan bukti |
| --- | --- |
| C-1 | PASS. Keputusan tata letak dan tipografi mengikuti kebutuhan membaca peta dan angka. |
| C-2 | PASS. Tabel interaksi mencatat perubahan setelah tindakan. |
| C-3 | PASS. Panel mengelompokkan pencarian, skor, stasiun dan metodologi. |
| C-4 | PASS. Uji layar, keyboard, kegagalan pemuatan dan operasi offline berhasil. |
| C-5 | PASS. Angka berasal dari data lokal dan rumus yang bisa diperiksa. |
| R-05 | PASS. Peta mendominasi layar, dengan panel yang berubah menjadi lembar bawah. |
| R-11 | PASS. Penanda bulat, tombol bersudut kecil dan panel bersudut lebih besar. |
| R-15 | PASS. Tombol bernama sesuai aksi, misalnya Hapus Pin A dan Pusatkan peta. |
| R-16 | PASS. Teks menyebut jarak, menit dan moda secara langsung. |
| R-20 | PASS. Lintasan, penanda transit, radius dan angka membentuk identitas peta. |
| R-21 | PASS. Tema terang mengikuti brief. |
| R-29 | PASS. Dasar netral dan aksen biru menyisakan warna lain untuk data operator. |
| R-30 | PASS. Komposisi mengikuti analisis satu pin dan jaringan lokal. |
| R-31 | PASS. Alasan visual tercatat di Purpose-Gate dan Liveliness. |

### Pemeriksaan tambahan

- **UI dan seluler PASS.** Chromium menguji 1440×900, 1150×720, 990×680, 850×850, 760×590, 740×940, 540×720, 430×932, 390×844, 360×640, 320×568 dan 667×375. Setiap ukuran menampilkan tiga label jarak pada titik uji. Panel, header, filter dan footer tidak melampaui lebar wadah. Pada lanskap pendek label hanya memuat jarak dan waktu. Nama tersedia di daftar.
- **Teks PASS.** Audit meninjau bahasa promosi, angka tanpa dasar dan kejelasan instruksi. Teks memakai nama tindakan dan satuan Indonesia. Asumsi berada di Metodologi.
- **Komentar PASS.** Komentar pendek menjelaskan warna sementara serta penempatan label di layar kecil.
