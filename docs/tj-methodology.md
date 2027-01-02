# Cara membaca skor akses TransJakarta

Skor 0–100 merangkum akses dari satu pin ke layanan TransJakarta (TJ). Tiga komponen mengukur jarak ke fasilitas naik terbaik, keragaman layanan di sekitar pin dan pilihan berpindah di satu halte. Skor ini berdiri sendiri. Skor **Rel Saja v7.1.0** tetap memakai data dan rumus sebelumnya. KRL, MRT dan LRT tidak menyumbang poin TJ.

## Membandingkan skor pada pin yang sama

Buka tab **Transit** dan pilih lokasi di peta. Aplikasi selalu mulai dengan **Rel Saja**. Pilih **TransJakarta saja** untuk menghitung ulang pada koordinat yang sama. Pindahkan pin untuk memperbarui hasil. Di ponsel, buka lembar laporan untuk membaca rincian. Dalam mode Bandingkan, pilih huruf pin untuk melihat rincian lokasinya.

Panel menunjukkan poin jarak, keragaman dan transit, halte dengan poin jarak tertinggi, koridor utama, layanan yang memberi bonus dan tiga titik naik terdekat. Dua peron satu halte dapat muncul terpisah. ID di bawah nama membedakan keduanya.

Setiap pin memiliki lingkaran **1.200 m**, batas maksimum komponen jarak lurus. Klik pin untuk memilihnya atau geser ke lokasi baru. Dalam mode Bandingkan, setiap lingkaran mengikuti warna pin masing-masing.

- **Garis utuh berwarna pin** menuju halte dengan poin jarak tertinggi. Bobot fasilitas bisa membuat halte ini berada di luar tiga halte terdekat yang tercantum di panel.
- **Dua garis putus-putus** menuju dua halte terdekat lainnya dengan ID berbeda. Arahkan kursor ke garis atau ketuk ujung halte untuk melihat nama dan jarak.
- **Garis abu-abu pudar** menunjukkan halte di luar 1.200 m yang tidak memberi poin. Jika semuanya di luar batas, garis utuh mengarah ke halte terdekat dan dua garis putus-putus ke urutan berikutnya. Ketiganya tetap abu-abu.

Di laporan TJ, **Zona jalan kaki TJ** menampilkan zona hingga tiga klaster terdekat dalam 1.200 m dari tiap pin. Zona berwarna hijau untuk satu lokasi dan mengikuti warna pin untuk beberapa lokasi. Matikan **Tampilkan zona semua pin** untuk melihat zona pin aktif saja. Pilihan tampilan ini tidak memengaruhi bonus.

Saat **Zona jalan kaki TJ** aktif dan datanya sesuai, aplikasi memeriksa bonus pada 299 klaster dengan poligon jalan kaki. Selain memenuhi syarat jarak lurus dan izin naik, pin harus berada dalam zona 1.000 m untuk keragaman BRT dan Transjabodetabek, atau 800 m untuk Non-BRT dan transit. Sebanyak 16 klaster lain memakai jarak lurus karena posisi halte tidak dapat dicocokkan dengan aman ke jaringan jalan. Batas zona termasuk. Zona 1.200 m membantu membaca peta. Poin jarak, halte penentu dan urutan terdekat tetap memakai jarak lurus. Jika sakelar mati, zona belum tersedia atau halte berada di luar cakupan, aturan jarak lurus berlaku.

Di **Lapisan peta**, aktifkan **Titik halte skor TJ** untuk memeriksa sebaran fasilitas. Biru menandai induk BRT terverifikasi, hijau menandai titik lain dan jingga menandai titik yang perlu diperiksa. Sakelar ini hanya mengubah tampilan. Kembali ke **Rel Saja** untuk memulihkan lapisan rel. Tab Tol dan Gabungan tetap memakai perhitungan yang sudah ada, tanpa kontribusi TJ.

## Layanan yang dihitung

Dari 241 rute dalam GTFS TransJakarta bertanggal arsip 20 November 2026, 105 rute masuk perhitungan. Pemilihan memakai deskripsi resmi, daftar kode yang telah diperiksa dan pola perjalanan. Awalan kode saja bisa memasukkan Bus Wisata atau Royaltrans ke Transjabodetabek.

| Kelompok | Rute | Peran |
| --- | ---: | --- |
| BRT utama | 14 | Koridor 1–14 menjadi acuan fasilitas dan jumlah koridor |
| BRT lintas atau cabang | 15 | Termasuk 9ST dan L13E. Varian tidak menambah jumlah koridor utama |
| Non-BRT reguler | 63 | Termasuk 1X, 7X dan 8P |
| Transjabodetabek | 13 | Layanan lintas wilayah yang lolos seleksi |

Jangkau memakai kode baru **1X** (sebelumnya S21), **7X** (S22) dan **8P** (D21). Ketiganya masuk Non-BRT (`nonbrt` di peta dan `non_brt` dalam skor). Geometri lintasan, daftar halte serta izin naik dan turun masih mengikuti arsip GTFS 20 November 2026 sampai kami mengimpor ulang feed resmi terbaru.

Perubahan kelompok menggeser batas bonus dari 1.000 m ke 800 m. Setelah reklasifikasi, 39 klaster tidak lagi memenuhi syarat dua rute Transjabodetabek yang bisa dinaiki. Sebanyak 38 di antaranya sudah memiliki zona jalan kaki. Satu klaster lain, `B00610P`, tetap memakai jarak lurus.

Jangkau mempertahankan ketiga zona jalan kaki di masing-masing dari 38 klaster itu. Pergantian kode layanan tidak mengubah posisi halte maupun jaringan jalan pada snapshot OpenStreetMap 22 Desember 2026. Menghapus zona akan membuat aplikasi memakai jarak lurus dan bisa memberi bonus meski pin berada di luar zona jalan kaki. [Daftar 38 klaster](../scripts/tj-retained-clusters.json) mencatat ID dan koordinat asli agar perubahan lokasi atau peron bisa diperiksa sebelum zona lama dipakai kembali.

Sebanyak 136 rute berada di luar cakupan. Rinciannya meliputi **Mikrotrans (kode rute `JAK`)** sebanyak 98 rute, 3 Bus Wisata, 13 Royaltrans, 14 Rusun, 2 layanan kawasan bandara (SH1 dan SH2), 4 rute khusus akhir pekan (9N, 13E, 7T dan 51ST) dan 2 rute khusus pagi hari kerja (7R dan 7U).

[Laporan build](tj-build-report.md) mencatat kode dan alasan seleksi saat impor awal. [Audit sumber](tj-gtfs-audit.md) memakai 107 kandidat awal. Keputusan akhir mengeluarkan 7R dan 7U, sehingga jumlah titik aktif turun dari 2.845 menjadi 2.843.

## Dari titik naik ke fasilitas fisik

Satu `stop_id` mewakili titik pemberhentian. Beberapa peron bisa mempunyai satu induk. Kunci klaster adalah `parent_station` yang sah, atau `stop_id` sendiri jika tidak ada induk. Setelah koreksi manual P11 di Rest Area TMII, 2.844 titik membentuk 2.524 klaster. Sembilan belas titik tanpa nilai `location_type` tetap masuk karena memiliki kunjungan aktif.

Setiap titik mempertahankan koordinat aslinya. Dua titik di Kemanggisan Arah Selatan terpisah sekitar 0,60 m dan akan bertabrakan jika dibulatkan menjadi lima desimal. Jarak ke peron diukur dari pin ke titik aslinya. Klaster tidak mengganti posisi peron dengan titik tengah.

**Izin naik diperiksa per rute dan titik.** Nilai `pickup_type` kosong atau 0 mengizinkan naik. Nilai 1 hanya mengizinkan turun dalam model ini. Jika semua kunjungan pasangan rute dan titik melarang naik, rute itu masuk `dropoff_only_routes`. Contohnya 6K di G00282 dan D11 di B06781P. B51 di B06942P tetap bisa digunakan karena pola lain mengizinkan naik. Titik tanpa satu pun rute yang mengizinkan naik tetap disimpan untuk audit dan tidak menyumbang poin. Pada salinan ini seluruh 2.844 titik memiliki sedikitnya satu rute yang bisa dinaiki.

### Alasan bobot 1,00 dan 0,60

Bobot menggambarkan pilihan model untuk memberi nilai lebih tinggi pada akses ke fasilitas BRT yang dapat dikenali melalui struktur GTFS. Pada jarak sama, titik berbobot 0,60 memperoleh 60% poin jarak fasilitas BRT. Bobot ini hanya memengaruhi komponen jarak.

- **1,00** berlaku jika induk sah dipakai oleh sedikitnya satu titik yang mengizinkan naik di Koridor 1–14. Sebanyak 455 ID koridor utama menetapkan 248 induk. Semua anak induk itu mewarisi bobot, termasuk 233 ID Non-BRT dan 44 ID Transjabodetabek. Satu ID dapat melayani beberapa kelompok. Di Cawang Sentral, G00719 hanya melayani B41 dan mewarisi fasilitas melalui H00030P.
- **0,60** berlaku untuk titik lain. Simpang Pramuka 1 dan 2 (B08047P, B08048P) serta Halte Manggarai Temporer 1 dan 2 (B08301P, B08302P) melayani koridor utama tanpa induk. Keempatnya menunggu pemeriksaan dan tidak memberikan bonus BRT atau transit. Aturan ini juga berlaku bagi 6M dan B25 di kedua titik Manggarai.

Status terverifikasi memakai bukti relasi induk pada feed. Pemeriksaan fisik bangunan, peron, akses masuk dan kondisi ruas jalan masih diperlukan. [Antrean kurasi](tj-stop-review-queue.csv) memuat empat kasus ini, titik berkoordinat identik dan pasangan mandiri bernama mirip hingga 25 m. Nama dan jarak saja tidak memicu penggabungan.

### Apa yang ditunjukkan selang keberangkatan

Dalam pengelompokan asli sebelum perubahan kode, semua 390 trip terpilih mempunyai satu jendela frekuensi dengan `exact_times=0`. Median `headway_secs` per pola perjalanan setelah seleksi akhir adalah 1.200 detik untuk koridor utama, 900 untuk varian, 1.080 untuk Non-BRT dan 1.200 untuk Transjabodetabek. Median Non-BRT berubah setelah 7R dan 7U dikeluarkan.

Koridor utama dan Transjabodetabek sama-sama memiliki median 20 menit. Angka tersebut tidak mendukung rasio frekuensi 1,00 terhadap 0,60. Beberapa pola dapat melayani peron yang sama. Selang masing-masing pola belum menunjukkan waktu tunggu gabungan, ketepatan operasi atau kapasitas kendaraan. Skor tidak mengubah frekuensi menjadi poin.

## Perhitungan 0–100

Semua batas radius bersifat inklusif. Jarak lurus `d` dalam meter dihitung dengan Haversine pada bola berjari-jari 6.371.008,8 m. Label `estimate_mode = "euclidean"` menandai estimasi langsung tanpa jaringan jalan kaki.

### 1. Akses jarak efektif hingga 60 poin

Untuk setiap titik yang bisa dinaiki dalam 1.200 m, hitung `60 × (1 − d / 1.200) × bobot`. Ambil nilai tertinggi. Jika tidak ada titik dalam batas, komponen ini bernilai nol.

Tabel berikut membandingkan dua pilihan dari pin yang sama.

| Titik | Jarak | Bobot | Poin jarak |
| --- | ---: | ---: | ---: |
| Non-BRT mandiri | 180 m | 0,60 | 30,6 |
| Fasilitas BRT | 200 m | 1,00 | 50,0 |

Fasilitas BRT menang dengan 50 poin meskipun 20 m lebih jauh. Kedua titik masih dapat menyumbang keragaman.

### 2. Keragaman layanan hingga 25 poin

| Layanan | Syarat | Poin |
| --- | --- | ---: |
| BRT | Sedikitnya satu koridor utama unik di klaster BRT terverifikasi dengan satu titik naik dalam 1.000 m | 12 |
| BRT tambahan | Sedikitnya dua koridor utama unik dalam gabungan klaster tersebut | +3 |
| Transjabodetabek | Sedikitnya satu titik naik layanan ini dalam 1.000 m | +5 |
| Non-BRT reguler | Sedikitnya satu titik naik layanan ini dalam 800 m | +5 |

Koridor 6, 6A dan 6B bersama-sama hanya menyumbang satu koridor utama. Untuk BRT, satu anak dalam radius membuka akses ke himpunan koridor utama di klaster itu. Untuk kedua kelompok lain, titik yang melayani kelompok bersangkutan harus berada dalam radiusnya sendiri.

### 3. Transit sesama TJ hingga 15 poin

Periksa setiap klaster BRT terverifikasi yang memiliki setidaknya satu titik naik dalam 800 m. Hitung layanan yang bisa dinaiki di seluruh klaster tersebut.

| Pilihan di satu klaster | Poin |
| --- | ---: |
| Dua koridor utama unik atau lebih | 15 |
| Satu koridor utama dan sedikitnya satu layanan Non-BRT reguler atau Transjabodetabek | 8 |
| Kondisi lain | 0 |

Ambil nilai tertinggi dari satu klaster. Dua klaster dengan 8 poin masing-masing memberi hasil akhir 8. Dua koridor pada klaster berbeda bisa menambah keragaman tanpa memberikan bonus transit. Tujuh pasangan dua arah dalam `transfers.txt` berjarak sekitar 119–482 m antarinduk. Waktu transfer minimum kosong dan jalurnya belum tervalidasi. Klaster tersebut tetap terpisah.

### Hasil akhir

Jumlahkan ketiga komponen dengan presisi penuh, bulatkan satu kali ke bilangan bulat terdekat dan batasi hasil ke 0–100. Pada contoh 180 m dan 200 m, jika hanya ada satu koridor utama dan satu rute Non-BRT pada klaster yang berbeda, hasilnya **67** dari 50 poin jarak, 17 keragaman dan 0 transit.

## Batas interpretasi

- Skor menggambarkan gabungan pola layanan. Seluruh trip rute terpilih tetap masuk, termasuk HL (Sabtu dan Minggu) dan HM (Minggu). Sembilan titik hanya dilayani pada Minggu. Skor tidak menjamin kendaraan tersedia saat pengguna tiba.
- Tanggal arsip dan unduhan menjadi acuan salinan. Feed tidak menyediakan `feed_info.txt` atau `calendar_dates.txt` untuk memeriksa versi resmi dan pengecualian hari tertentu.
- Jarak langsung bisa meremehkan jarak berjalan akibat sungai, jalan tol, penyeberangan, akses masuk atau perbedaan sisi jalan. Dua peron dengan satu induk belum tentu terhubung secara praktis. Titik mandiri yang sebenarnya satu fasilitas juga bisa tetap terpisah.
- Cakupan terbatas pada layanan TJ terpilih. Di Bodetabek, ketiadaan BisKita lokal dan angkutan pengumpan lain dapat membuat nilai rendah meski pilihan transportasi umum setempat cukup banyak. Nilai nol hanya menyatakan tidak ada kontribusi dari layanan dan radius yang dihitung.
- Skor tidak mengukur tarif, waktu tempuh ke tujuan, kelayakan perpindahan pada jam tertentu, kepadatan, aksesibilitas kursi roda atau keterhubungan dengan rel.

## Pemeriksaan lokal

Dari akar proyek, jalankan perintah berikut dengan Python 3.11+ dan Node.js. ZIP hanya diperlukan saat membangun ulang data.

```sh
python scripts/build-tj-data.py
node scripts/validate-tj-data.mjs
node --test tests/tj-scoring.test.mjs
```

Builder menolak ID atau deskripsi yang belum diaudit. Validator memeriksa daftar rute dan sidik data titik terhadap salinan yang diaudit. Jika sumber berubah, cocokkan kembali ID, induk, tipe, nama dan koordinat presisi penuh dengan tabel sumber sebelum memperbarui acuan validator.

Contoh Node ESM berikut memakai pin Cawang Sentral dari akar proyek.

```js
import { readFileSync } from 'node:fs'
import { indexTjStops } from './src/tj-scoring.js'

const data = JSON.parse(readFileSync('public/data/tj-stops.geojson', 'utf8'))
const tj = indexTjStops(data)
const result = tj.score(-6.250507, 106.873562, { nonBrtWeight: 0.6, maxDistanceM: 1200 })
console.log(result)
```

Buat indeks sekali untuk beberapa pin. Opsi `nonBrtWeight` menerima 0 sampai 1, sedangkan `maxDistanceM` harus positif dan hanya mengubah komponen jarak. Hasil memuat `total`, rincian komponen sebelum pembulatan, `winner`, tiga titik naik terdekat menurut meter (`nearestStops`), rincian `diversity`, koridor utama dan klaster `transit` pemenang. Daftar terdekat juga dapat menampilkan titik di luar radius dengan nol poin jarak.

## Akses offline

Workbox mengecualikan `tj-stops.geojson` dari precache. Aplikasi meminta data pertama kali saat pengguna memilih **TransJakarta saja**, lalu memakai kembali indeks yang sama selama halaman terbuka. PWA menyimpan respons HTTP 200 di `transitscope-bus` dengan strategi NetworkFirst. Setelah halaman dimuat ulang, mode TJ mencoba jaringan saat dipilih. Jika jaringan gagal atau belum merespons setelah empat detik, Workbox mencari salinan tersimpan. Tanpa salinan, aplikasi tetap menunggu hasil jaringan. Buka mode TJ sekali saat terhubung sebelum memakai fitur ini secara offline. Jika data gagal dimuat, pilih **Coba lagi** atau kembali ke **Rel Saja**.
