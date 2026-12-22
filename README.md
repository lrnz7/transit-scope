# TransitScope

[Riwayat versi](CHANGELOG.md) · [Arsitektur teknis](ARCHITECTURE.md) · [Lisensi MIT](LICENSE)

TransitScope mengukur akses ke jaringan rel Jabodetabek dari satu atau dua lokasi. Pilih lokasi di peta atau pilih penanda stasiun untuk melihat koridor dan tetangganya. Pin A awal menampilkan contoh di Jakarta. Saat peta mendapat fokus, gunakan tombol panah untuk menggeser peta dan Enter untuk menaruh pin aktif di tengah.

## Peta dan pencarian

- Tekan `/` atau pilih kolom pencarian. Hasil stasiun dan kota muncul seketika dari GeoJSON lokal, termasuk saat offline. Pilih stasiun untuk membuka rinciannya.
- Untuk mencari alamat, kelurahan atau area di Indonesia, tekan Enter di kolom pencarian atau pilih **Cari alamat** di bawah daftar, termasuk saat ada hasil lokal. Pilih alamat untuk memindahkan pin aktif. Gunakan **Pusatkan peta** untuk menampilkan kedua pin kembali.
- Pilih tombol panah **Posisi Saat Ini** untuk meminta lokasi perangkat. Browser memerlukan izin dan HTTPS atau localhost. Periksa perkiraan akurasi, terutama di desktop. Jika permintaan gagal, posisi pin tidak berubah. Pin A awal hanya contoh.
- Pada ponsel, geser gagang laporan ke posisi tertutup, setengah atau penuh. Ketuk gagang untuk membuka atau meringkas laporan. Saat gagang mendapat fokus, gunakan tombol panah atas atau bawah.
- Mengikuti [kebijakan Nominatim publik](https://operations.osmfoundation.org/policies/nominatim/), aplikasi hanya mengirim teks setelah permintaan eksplisit. Hindari mengirim informasi pribadi. Ada jeda 450 ms, pembatalan saat teks berubah, interval minimal 1,05 detik per tab dan cache memori untuk 50 kueri. Pencarian mengutamakan Jabodetabek hingga Rangkasbitung, lalu Jawa. Batas tampilan mencakup 93 sampai 120 BT dan 12 LS sampai 8 LU.
- Untuk banyak pengguna, siapkan server Nominatim sendiri atau proksi dengan cache dan batas laju bersama. Batas layanan publik berlaku untuk seluruh aplikasi. Atur `VITE_NOMINATIM_URL` sebelum build dengan URL absolut endpoint pencarian yang kompatibel. Periksa juga [ketentuan tile OSM](https://operations.osmfoundation.org/policies/tiles/) dan ketentuan CARTO sebelum distribusi.
- **Lapisan peta** memakai **Bersih (CARTO)** dengan Positron jika key tersedia. Jika kosong, **OSM (Standar)** aktif dan tombol CARTO dinonaktifkan. Pilihan peta tidak mengubah skor.
- Klik peta untuk memindahkan pin tanpa mengubah zoom. Pilih stasiun, alamat, kolom pin yang sudah terisi atau tombol pemusatan untuk berpindah tampilan. Pengaturan pengurangan gerak pada perangkat menonaktifkan animasi navigasi.

## Rencana 2045 (JUTPI-3)

Buka **Lapisan peta** dan aktifkan **Rencana 2045 (JUTPI-3)**. Sakelar ini selalu mati saat aplikasi dibuka. Perkecil peta untuk melihat koridor di luar Jakarta. Ketuk garis putus-putus atau titik kecil untuk membaca nama, sumber dan batas penggunaan data. Pin dan Skor Akses Transit tetap sama.

Peta skematik *Jakarta Urban Railway Network Proposal* dan *Jabodetabekpunjur Urban Railway Network Proposal* (JUTPI Phase-3 / FDTJ, PDF 13 Juni 2025, hlm. 1–2) menjadi acuan nama dan urutan simpul. Koordinat merupakan perkiraan geografis untuk visualisasi. Garis menghubungkan simpul terpilih secara langsung. Jangan gunakan gambar ini untuk menentukan trase konstruksi, letak pintu stasiun atau kepastian layanan tahun 2045.

[11 koridor](public/data/planned-lines.geojson) dan [77 titik usulan](public/data/planned-stations.geojson) mencakup sebagian proposal.

- MRT Utara–Selatan diperpanjang di kedua ujung. Koridor lain mencakup Timur–Barat, Lingkar Luar dan Bandara–Depok.
- LRT Jabodebek berlanjut ke Baranangsiang dan Cibatu. LRT Jakarta berlanjut dari Manggarai melalui Dukuh Atas menuju Kota. Lin Depok Baru–Cileungsi melewati Sukatani dan Harjamukti.
- KRL Lingkar Barat menghubungkan Parung Panjang dan Citayam. Bagian baru Lingkar Timur menghubungkan Tanjung Priok dan Nambo. Segmen Nambo–Citayam sudah ada pada peta dasar jaringan rel.

## CARTO dan Vercel

Untuk mengaktifkan Positron `light_all` secara lokal, salin `.env.example` ke `.env` jika file tersebut belum ada. Isi `VITE_CARTO_API_KEY`, lalu mulai ulang Vite. Nilai kosong atau spasi saja memakai OSM. Key yang terisi tetapi ditolak penyedia tetap perlu diperbaiki.

Vite menyertakan nilai `VITE_*` dalam aplikasi klien. Key terlihat di browser, URL tile dan cache. Gunakan key publik dengan izin minimum dan pembatasan domain yang sesuai. Jangan memasukkan kredensial privat. Git mengabaikan `.env`.

Di Vercel, gunakan preset Vite, root repositori, perintah `npm run build` dan direktori keluaran `dist`. Atur `VITE_CARTO_API_KEY` untuk lingkungan tujuan sebelum build dan deploy ulang setelah mengubahnya. Aplikasi disajikan di `/`. Konfigurasi `vercel.json` mengarahkan rute SPA ke `/index.html` dan mencegah penyimpanan HTTP untuk `/sw.js`. Sesudah deploy, periksa bahwa `/sw.js` mengembalikan JavaScript dengan `Cache-Control: no-store` dan keempat URL GeoJSON mengembalikan data.

## Membandingkan dua lokasi

1. Pilih lokasi A di **Single (A)**. Beralih ke **Compare (A vs B)** dan pilih B di peta. Jika kedua posisi masih kosong, aplikasi mengaktifkan A lebih dulu.
2. Pilih kolom A atau B untuk memindahkan pin itu. Tanda centang menunjukkan pin aktif. Kedua pin punya tiga lingkaran dan garis menuju tiga stasiun terdekat. Garis pin lain lebih tipis dan transparan. Peta mengutamakan label jarak pin aktif ketika ruang cukup.
3. Bandingkan skor, stasiun terdekat, waktu jalan kaki, moda dan akses transit pada dua kolom. Di ponsel, ketuk atau tarik gagang panel ke atas untuk melihat rincian dan tombol tindakan. Kedua lokasi memakai filter moda yang sama.
4. **Tukar A ↔ B** menukar lokasi. **Reset Compare** mengosongkan kedua pin tanpa mengubah favorit. Kembali ke Single menyembunyikan B selama sesi. Membuka favorit menggantikan titik yang sedang ditampilkan.

## Favorit dan backup offline

Pilih **Simpan ke Favorit** pada laporan dengan satu titik atau pasangan lengkap. Beri nama sepanjang 1 sampai 80 karakter. Buka **Favorit** dari ikon penanda buku untuk membuka, mengganti nama atau menghapus entri. Saat dibuka, aplikasi menghitung ulang skor dari koordinat dan filter tersimpan. Jika semua moda tersimpan sudah tidak tersedia, aplikasi mengaktifkan semua moda yang tersedia.

Browser menyimpan data per origin di IndexedDB `transitscope` versi 1, object store `favorites`, dengan `keyPath: "id"`. Sebelum menghapus data situs atau berganti browser, pilih **Export .json** dan simpan berkas di tempat aman. Koordinat dalam backup berupa teks biasa. Aplikasi tidak menyinkronkan favorit ke akun atau server.

Contoh struktur `transitscope-favorit.json` untuk satu lokasi memakai urutan [lon, lat]. Untuk pasangan, `b` berisi koordinat kedua. Aplikasi membuat UUID untuk tiap penyimpanan baru dan mencatat waktu perubahan dalam ISO 8601 UTC.

```json
{
  "format": "TransitScope",
  "version": 1,
  "favorites": [
    {
      "id": "c01825bd-1085-473b-83e5-bfab7a7af780",
      "name": "Contoh lokasi A",
      "a": [106.8187, -6.2066],
      "b": null,
      "modes": ["KRL", "MRT"],
      "updatedAt": "2026-01-01T00:00:00.000Z"
    }
  ]
}
```

Pilih **Import .json** untuk memulihkan backup. Aplikasi memeriksa format, versi dan semua entri sebelum menambah data dalam satu transaksi. ID ganda di dalam berkas membatalkan impor. Bila ID sudah ada di browser, versi lokal tetap berlaku. Dua ID berbeda boleh memakai nama yang sama.

## Menjalankan proyek

Lingkungan pengujian memakai Node.js 24 dan npm 11.

```sh
npm ci
npm run dev
```

Untuk menguji PWA, gunakan hasil build di localhost atau HTTPS.

```sh
node scripts/validate-geojson.mjs
npm test
npm run build
npm run preview
```

Buka halaman saat terhubung dan tunggu service worker selesai memasang cache. Workbox menyimpan aplikasi, font, ikon dan keempat GeoJSON. Setelah service worker aktif, kunjungi area dan zoom yang ingin diuji, lalu putuskan koneksi dan muat ulang. CacheFirst menyimpan tile yang berhasil dimuat di `transitscope-tiles` dengan batas gabungan 600 entri dan umur maksimal 14 hari. Detail jalan bisa kosong di area atau zoom lain, atau bila browser membuang cache. Rel, pencarian lokal, skor dan favorit tetap berfungsi. Setelah mengubah data statis, bangun ulang agar revisi cache ikut berubah.

## Data dan batas analisis

- 125 stasiun unik, 4 moda, 9 koridor warna dan 11 LineString. Cikarang via Pasar Senen dan cabang Citayam ke Nambo punya ID sendiri.
- LRT Jakarta Fase 1B mengikuti cakupan proyek dari Velodrome melalui Rawamangun, Pramuka BPKP, Pasar Pramuka dan Matraman LRT ke Manggarai. Manggarai memakai titik bersama KRL. Matraman KRL dan Matraman LRT memiliki lokasi berbeda.
- [Referensi komunitas](https://github.com/iqbalShafiq/daily-route/blob/HEAD/research/data/rail-jakarta.json) memakai nama Pramuka, Matraman dan Proklamasi. Model ini mengikuti penamaan permintaan proyek. Letak Pasar Pramuka dan bentuk perpanjangan berupa perkiraan. Proklamasi belum dimodelkan sebagai pemberhentian tersendiri. Nama, lokasi, dan status layanan perlu dikonfirmasi ke operator. Skor memperhitungkan stasiun dari jaringan eksisting sesuai filter moda.
- KRL mencakup Bogor, Nambo, Cikarang, Rangkasbitung, Tangerang dan Tanjung Priok. Data tidak memodelkan jadwal, arah perjalanan atau perubahan layanan sementara.
- Titik baru bertanda transit mencakup percabangan Citayam, koneksi kereta bandara di BNI City, layanan lanjutan di Cikarang dan Rangkasbitung. Karet dan Grogol tetap mengikuti data awal. Cek jadwal operator sebelum perjalanan, khususnya untuk Karet, JIS, Jatake dan cabang Nambo.
- `src/lib/scoring.ts` memakai modul jarak dan lingkaran Turf.js. Hanya moda aktif yang masuk analisis. Jarak lurus dibulatkan ke meter, waktu dibulatkan ke atas pada 80 m/menit. Skor jarak turun secara linear per rentang hingga nol pada 3 km. Keragaman menghitung moda unik dalam 1.500 m. Satu atau lebih hub dalam radius itu memberi total 15 poin. Kategori skor memakai ambang 45, 70, dan 85.
- Estimasi belum menghitung akses pintu, jalan memutar, penyeberangan, sungai atau tol. Skor dekat tepi data bisa lebih rendah karena stasiun di luar cakupan.

## Menambah lintasan

1. Tambahkan fitur Point di [stations.geojson](public/data/stations.geojson). Gunakan ID unik, `name`, `city`, `region`, `modes`, `corridors`, `is_hub` dan `neighbors`. Contoh simpul dua koridor ada di stasiun Duri.
2. Isi `neighbors[idKoridor]` dengan `prev` dan `next` sebagai ID stasiun. Gunakan `null` pada ujung lintasan. Perbarui tetangganya juga.
3. Tambahkan LineString di [lines.geojson](public/data/lines.geojson) dengan `id`, `name`, `mode` dan daftar `stations` berurutan. Sisipkan pasangan [lon, lat] stasiun persis sebagai simpul garis. Titik bentuk tambahan boleh berada di antaranya.
4. Moda baru muncul dari `mode`. Gunakan properti `color` untuk koridor baru. Warna yang telah ditetapkan ada di [railColors.ts](src/lib/railColors.ts). Oranye LRT Jakarta bersifat sementara.
5. Jalankan validator. Kotak pemeriksaan rel membentang dari 106,20 sampai 107,35 BT dan 5,85 sampai 6,95 LS. Tinjau batas ini sebelum menambah rute di luar cakupan.

## Sumber

Data turunan OpenStreetMap © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) tersedia menurut [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Berkas data ada di [public/data](public/data).

- [Relasi rute OSM](https://github.com/rifqifdr/jakarta-transit-3d/blob/HEAD/data/snapshots/osm/2026-09-06/rail-routes.json) untuk titik dan garis. Nama, status transit, pemilihan titik wakil dan cakupan mengikuti kurasi MVP.
- [GTFS komunitas KRL](https://github.com/lippbyte/smartroute-app/blob/HEAD/backend/otp2-krl-experiment/data/krl_gtfs.zip) untuk pemeriksaan urutan dan proyeksi titik baru ke rel. [Wilayah Jabodetabek](https://github.com/dekaalif/JABODETABEK_GEOJSON) untuk memeriksa batas sekitar stasiun.
- [CARTO Positron](https://carto.com/attributions), [OpenStreetMap](https://www.openstreetmap.org/copyright) dan [Nominatim](https://nominatim.openstreetmap.org/).
- Ikon kereta sementara memakai glif [Phosphor](public/PHOSPHOR-LICENSE.txt). DM Sans tersedia lokal melalui Fontsource.

[Laporan verifikasi TransitScope](VERIFICATION.md)

## Lisensi & Copyright

© 2026 Lorenzo Calvin. Kode dan dokumentasi proyek tersedia di bawah [Lisensi MIT](LICENSE). Data turunan OpenStreetMap tetap tunduk pada ODbL. Aset pihak ketiga dan layanan peta mengikuti lisensi serta ketentuan masing-masing.
