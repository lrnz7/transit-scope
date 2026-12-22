# Arsitektur TransitScope

TransitScope adalah aplikasi satu halaman yang menjalankan analisis rel di browser. Vite membangun React dan TypeScript, Tailwind CSS dan CSS aplikasi mengatur antarmuka. Leaflet menampilkan peta. Turf.js menangani geometri analisis.

## Alur data

1. Saat aplikasi dibuka, `src/lib/network.ts` mengambil dua FeatureCollection dari `public/data/`. Point stasiun menyimpan koordinat [lon, lat], ID, nama, kota, wilayah, moda, koridor, status hub dan tetangga per koridor. LineString menyimpan urutan ID stasiun dan geometri rel.
2. Aplikasi mengindeks stasiun dan lintasan menurut ID. `scripts/validate-geojson.mjs` memeriksa skema, keunikan, batas geografis, urutan titik pada garis, hubungan dua arah, moda dan tetangga. Jalankan validator sebelum build.
3. `src/main.tsx` menyimpan pin A dan B, slot aktif, mode serta filter. Memoisasi membatasi analisis ke perubahan jaringan, pin, mode atau filter. Pan dan zoom diproses di `src/MapView.tsx`.
4. `src/lib/scoring.ts` menyaring stasiun berdasarkan moda aktif. Turf menghitung jarak lurus dan lingkaran 400, 800 dan 1.500 meter. Fungsi analyze mengurutkan jarak, mengambil tiga stasiun terdekat dan membulatkan waktu jalan kaki ke atas pada 80 meter per menit.
5. Skor menggabungkan kedekatan (60), jumlah moda unik dalam 1.500 meter (25) dan akses hub dalam radius itu (15). Fungsi compare menentukan pemenang dan selisih. Estimasi tidak memperhitungkan hambatan fisik.
6. Leaflet mengubah urutan koordinat untuk tampilan dan memakai preferCanvas untuk jalur, lingkaran dan garis penghubung. `src/lib/railColors.ts` memetakan koridor dan cabang ke warna operator.

## Hotspot akses rel

Sakelar Hotspot Akses (Hexbin) awalnya mati. Saat pertama diaktifkan, `hotspot.worker.ts` menjalankan `buildGrid` di `src/lib/hotspot.ts`. Turf membentuk 10.176 segienam bersisi 600 m dalam batas [106.2, -6.75, 107.25, -6]. Fungsi `analyze` menghitung skor dan jarak di pusat tiap sel memakai semua moda rel aktif dalam data. Filter tampilan, rencana dan bus tidak memengaruhi grid. Laporan pin tetap mengikuti lokasi tepat dan filter moda pengguna.

Workbox menyimpan skrip worker dan data rel untuk penggunaan offline. `Hotspot.tsx` menyimpan hasil di memori selama sesi dan menggambar sel di sekitar layar pada canvas terpisah di bawah jalur. Pane memakai `multiply` dan meneruskan klik ke peta. Saat pointer bergerak, `cellAt` menguji batas lalu poligon. CSS meredam tile OSM hanya selama hotspot aktif. Lihat [panduan tampilan](DESIGN.md).

## Lapisan bus opsional

1. [Konverter GTFS](docs/GTFS.md) memisahkan BRT dan Transjabodetabek, melewati JAK, memeriksa batas koordinat lalu membulatkannya ke lima desimal. Tiap kategori menyimpan bentuk dan relasi halte sendiri.
2. Vite mendeteksi setiap pasangan GeoJSON saat mulai. Sakelar awalnya mati dan hanya tersedia jika kedua berkas ada. Workbox mengecualikan bus dari precache. Setelah pengguna mengaktifkan kategori, `useFeed` memuat pasangan itu dan Workbox menyimpan respons dengan strategi NetworkFirst. Mematikan kategori membatalkan permintaan yang masih berlangsung.
3. `BusLayer` mengelola garis dan area interaksi transparan 14 piksel. Saat zoom melintasi 13 atau 15, grup halte diperbarui dan halte bersama digabung menurut `stop_id`. Sorotan lintas kategori mengikuti `route_id`. Saat kursor keluar, pilihan klik sebelumnya kembali disorot.
4. Garis, area interaksi dan halte menghentikan propagasi klik. `MapView` memakai klik kosong pertama untuk menghapus pilihan aktif. Data bus tetap di luar `loadNetwork()`, filter moda rel dan `analyze()`.

## Overlay Rencana 2045

- `public/data/planned-lines.geojson` menyimpan LineString dan moda. `planned-stations.geojson` menyimpan Point dan ID koridor terkait. Validator memeriksa ID, geometri, batas wilayah, kecocokan titik dengan simpul garis, serta nilai persis `status`, `source` dan `disclaimer`. Simpul yang berimpit dengan stasiun aktif seperti Harjamukti cukup disimpan sebagai koordinat garis. Validator menolak status `planned` di berkas aktif.
- `App` memisahkan sakelar `planned` (awalnya `false`) dari `modes`. Saat aktif, efek di `MapView` meminta kedua berkas melalui `src/lib/planned.ts` dan memasang satu Leaflet LayerGroup. Workbox memasukkan keempat GeoJSON ke precache. Kegagalan memuat usulan hanya menampilkan peringatan pada peta. Saat dinonaktifkan, efek membatalkan permintaan dan melepas grup beserta popup.
- Klik pada fitur usulan membuka popup tanpa meneruskan klik ke penempatan pin. Data usulan tidak masuk ke `loadNetwork()`, indeks pencarian, favorit atau dependensi memo laporan A/B. `analyze()` di `src/lib/scoring.ts` hanya menerima koordinat pin, `network.stations` dan filter moda aktif.

## Antarmuka dan lokasi

`ModeIcon.tsx` memakai SVG sesuai moda dan warna dari `colorFor`. Daftar terdekat memakai koridor aktif pertama per stasiun. Inspector menampilkan ikon setiap koridor. Hak cipta aplikasi tercantum di akhir Metodologi.

- `src/main.tsx` mengelola pencarian, inspector dan laporan tunggal. `src/Comparison.tsx` menampilkan pasangan laporan. `src/styles.css` dan `src/analysis.css` mengatur panel desktop dan lembar seluler di bawah 760 piksel.
- `src/SheetHandle.tsx` menangkap pointer dan menggeser lembar lewat transform. React menyimpan posisi akhir closed, half atau full. Media query prefers-reduced-motion mematikan transisi.
- `src/LocateButton.tsx` meminta lokasi hanya setelah tombol ditekan. Browser membutuhkan izin dan konteks aman. Hasil yang valid memindahkan pin aktif. Kegagalan tidak mengganti koordinat.
- Klik peta mempertahankan zoom. Pemilihan hasil pencarian menggunakan flyTo dan pemusatan dua pin menggunakan flyToBounds. Titik awal Jakarta adalah contoh.

## Layanan peta

`src/lib/basemap.ts` memilih CARTO Positron jika VITE_CARTO_API_KEY terisi saat build. Selain itu OSM menjadi satu-satunya pilihan aktif. Nilai VITE_* terlihat di klien. Penyedia menerima permintaan tile sesuai area peta. Pada zoom 19, Leaflet memperbesar tile CARTO level 18 dan meminta tile OSM level 19 sesuai `maxNativeZoom` masing-masing.

Nama stasiun dan kota dicari lokal. Tombol alamat dan Enter mengirim teks ke Nominatim melalui `src/lib/geocoding.ts` dengan batas negara Indonesia, prioritas Jabodetabek dan Jawa, jeda 450 ms, pembatalan kueri lama, pembatasan laju per tab dan cache memori. VITE_NOMINATIM_URL dapat menunjuk proksi sendiri. Lihat [README](README.md) untuk ketentuan penyedia.

## Penyimpanan dan distribusi

- `src/Favorites.tsx` memakai `src/lib/storage.ts` untuk IndexedDB transitscope versi 1. Store favorites memakai id sebagai kunci. Rekaman menyimpan id, name, a, b, modes dan updatedAt. Nilai b kosong untuk Single. Saat dibuka, skor dihitung ulang. Backup JSON berversi divalidasi sebelum transaksi impor. ID yang sudah ada dipertahankan.
- `vite.config.ts` memakai vite-plugin-pwa dan Workbox dengan autoUpdate. Precache menyimpan aplikasi, font, ikon dan GeoJSON. CacheFirst menyimpan hingga 600 tile sukses selama maksimal 14 hari di transitscope-tiles. Area tanpa cache dapat kehilangan detail jalan. Analisis lokal dan favorit tetap tersedia setelah instalasi.
- `vercel.json` mengarahkan rute SPA ke index.html dan mencegah cache HTTP lama untuk sw.js. Vite menghasilkan dist untuk root /.
- `tests/` berisi tes Node untuk data, skor, perbandingan, geocoding dan penyimpanan. Jalankan `node scripts/validate-geojson.mjs`, `npm test` dan `npm run build`. Bukti interaksi browser dicatat di [VERIFICATION.md](VERIFICATION.md).
