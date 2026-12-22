# Verifikasi TransitScope Hari 1

**PASS** untuk cakupan Hari 1. Pengujian memakai Chromium headless lewat Playwright, termasuk emulasi sentuh. Perangkat fisik, ketepatan posisi pintu stasiun, performa lapangan, dan jadwal operasi berada di luar pengujian.

## Hasil teknis

| Pemeriksaan | Hasil |
| --- | --- |
| `node scripts/validate-geojson.mjs` | PASS. 96 Point dan 10 LineString. ID, koordinat, urutan, data wajib, moda dan referensi tetangga cocok. |
| `npm test` | PASS. Empat pengujian meliputi batas skor, penurunan monoton, bonus, filter, moda tambahan, dan contoh data rusak. |
| `npm run build` | PASS. TypeScript dan Vite selesai. Workbox menghasilkan service worker dan daftar precache. |
| Offline | PASS. Cache berisi kedua GeoJSON, base.bin, HTML, JS, CSS, ikon, manifest dan font. Setelah koneksi diputus, muat ulang dan klik peta menghasilkan Pin A baru pada -6.20212, 106.80667. |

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
