# TransitScope

Peta akses jaringan rel Jabodetabek untuk analisis satu titik. Buka peta, pilih lokasi, lalu pilih salah satu stasiun untuk melihat koridor dan tetangganya. Pin A awal menampilkan contoh di Jakarta. Pencarian menerima nama stasiun atau kota. Tekan `/` untuk mencari. Saat peta mendapat fokus, gunakan tombol panah untuk menggeser peta dan Enter untuk memilih titik tengah.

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

Buka halaman saat terhubung dan tunggu service worker selesai memasang cache. Putuskan koneksi dan muat ulang. Workbox menyimpan aplikasi, font, ikon, peta dasar, serta dua berkas GeoJSON. Analisis tidak mengirim koordinat ke server rute. Setelah mengubah data statis, bangun ulang agar revisi cache ikut berubah.

## Data dan batas analisis

- 96 stasiun, 4 moda, 9 koridor dan 10 LineString. Cabang Cikarang via Pasar Senen punya ID sendiri supaya setiap pasangan tetangga mengikuti satu lintasan.
- Jaringan awal berhenti di Depok, Serpong, Bekasi Timur dan Bekasi Barat pada arah yang keluar cakupan. Ujung data bisa berbeda dari terminus layanan. Posisi merujuk ke titik wakil stasiun, bukan pintu masuk. Garis mengikuti geometri rel yang disederhanakan dan diselaraskan dengan titik stasiun. Ini data awal, belum diverifikasi operator.
- Peta dasar lokal paling rinci di Jakarta. Ada tambahan jalan di sebagian Bekasi, sekitar UI Depok dan Rawa Buntu. Detail di Tangerang dan daerah tepi masih terbatas. Nama wilayah, batas kecamatan dan sungai membantu orientasi. `base.bin` memuat JSON terkompresi gzip. Pembaca di `src/lib/basemap.ts` menguraikan selisih koordinat dalam satuan 0,00001 derajat dari titik acuan [106.8, -6.2].
- `src/lib/scoring.ts` memakai modul jarak dan lingkaran Turf.js. Hanya moda aktif yang masuk analisis. Jarak lurus dibulatkan ke meter, waktu dibulatkan ke atas pada 80 m/menit. Skor jarak turun secara linear per rentang hingga nol pada 3 km. Keragaman menghitung moda unik dalam 1.500 m. Satu atau lebih hub dalam radius itu memberi total 15 poin. Kategori skor memakai ambang 45, 70, dan 85.
- Estimasi belum menghitung akses pintu, jalan memutar, penyeberangan, sungai atau tol. Skor dekat tepi data bisa lebih rendah karena stasiun di luar cakupan.

## Menambah lintasan

1. Tambahkan fitur Point di [stations.geojson](public/data/stations.geojson). Gunakan ID unik, `name`, `city`, `region`, `modes`, `corridors`, `is_hub` dan `neighbors`. Contoh simpul dua koridor ada di stasiun Duri.
2. Isi `neighbors[idKoridor]` dengan `prev` dan `next` sebagai ID stasiun. Gunakan `null` pada ujung lintasan. Perbarui tetangganya juga.
3. Tambahkan LineString di [lines.geojson](public/data/lines.geojson) dengan `id`, `name`, `mode` dan daftar `stations` berurutan. Sisipkan pasangan [lon, lat] stasiun persis sebagai simpul garis. Titik bentuk tambahan boleh berada di antaranya.
4. Moda baru muncul dari `mode`. Gunakan properti `color` untuk koridor baru. Warna yang telah ditetapkan ada di [railColors.ts](src/lib/railColors.ts). Oranye LRT Jakarta bersifat sementara.
5. Jalankan validator. Kotak pemeriksaan awal membentang dari 106,30 sampai 107,35 BT dan 5,85 sampai 6,95 LS. Perluasan keluar Jabodetabek memerlukan peninjauan batas ini.

## Sumber

Data turunan OpenStreetMap © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) tersedia menurut [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Berkas data ada di [public/data](public/data).

- [Relasi rute OSM](https://github.com/rifqifdr/jakarta-transit-3d/blob/HEAD/data/snapshots/osm/2026-09-06/rail-routes.json) untuk titik dan garis. Nama, status transit, pemilihan titik wakil dan cakupan mengikuti kurasi MVP.
- [Jalan Jakarta](https://github.com/XieHuxein/Nmaps/tree/HEAD/data), [Bekasi](https://github.com/csans13/Bekasi-Astar-Routing/tree/HEAD/src/cache), [UI](https://github.com/Amelinda2705/cari-rute/tree/HEAD/data), [Rawa Buntu](https://github.com/niamhramadhaan/bsd-rawa-buntu-isometric/tree/HEAD/data).
- [Taman Jakarta](https://github.com/renaro-labs/jakarta-heat/tree/HEAD/data/processed), [elemen peta Jakarta Pusat](https://github.com/alexandephilia/JakSim/tree/HEAD/public/data), [sungai RiverApp](https://github.com/lrnz7/river-app/tree/HEAD/data), [wilayah Jabodetabek](https://github.com/dekaalif/JABODETABEK_GEOJSON).
- Ikon kereta sementara memakai glif [Phosphor](public/PHOSPHOR-LICENSE.txt). DM Sans tersedia lokal melalui Fontsource.

[Laporan verifikasi Hari 1](VERIFICATION.md)
