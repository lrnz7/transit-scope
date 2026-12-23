# Data gerbang tol dan jalan arteri

Kedua berkas bersifat opsional. Simpan sebagai GeoJSON FeatureCollection berisi sedikitnya satu Feature di `public/data/`. Gunakan WGS 84 (EPSG:4326) dengan urutan [bujur, lintang]. Validator menerima bujur 106,2–107,35 dan lintang −6,95 sampai −5,85.

| Berkas | Geometri | properties |
| --- | --- | --- |
| `toll-gates.geojson` | Point | `id` wajib berupa teks. Isi `name` dengan nama gerbang atau `null` jika belum diketahui |
| `arterial-roads.geojson` | LineString atau MultiLineString | `id` wajib berupa teks berisi nilai. `name` opsional. Pertahankan `highway` untuk koreksi skor |

ID harus unik dalam satu berkas dan stabil setelah pembaruan. Setiap ruas garis perlu sedikitnya dua titik berbeda. Simpan sumber dan tanggal ekstraksi bersama catatan rilis. Cantumkan atribusi © OpenStreetMap contributors dan ikuti ODbL saat mendistribusikan hasil.

## Ekstraksi di Overpass Turbo

Jalankan setiap kueri di [Overpass Turbo](https://overpass-turbo.eu/) dan ekspor hasil sebagai GeoJSON. Kotak pencarian meliputi Jabodetabek daratan dan sebagian wilayah sekitar. Potong hasil mengikuti batas administrasi Jabodetabek sebelum publikasi. Jika server kehabisan waktu, bagi kotak menjadi beberapa bagian dan hapus duplikat berdasarkan ID OSM.

### Gerbang tol

```overpass
[out:json][timeout:180];
nwr["barrier"="toll_booth"](-6.95,106.2,-5.85,107.35);
out center;
```

Periksa posisi hasil `center` untuk way dan relation. Titik gardu belum tentu mewakili akses masuk. Verifikasi nama dan akses terhadap sumber operator.

### Jalan arteri

```overpass
[out:json][timeout:300];
way["highway"~"^(trunk|primary)$"](-6.95,106.2,-5.85,107.35);
out geom;
```

Kelas OSM ini memberi pendekatan visual jaringan arteri. Klasifikasi resmi bisa berbeda.

## Pemeriksaan di QGIS

- [ ] Potong cakupan dan periksa hasil di tepi batas. Singkirkan fitur yang tidak relevan.
- [ ] Kelompokkan gardu dobel menurut nama gerbang yang sudah diverifikasi. Pilih satu titik representatif per nama gerbang dan periksa letaknya pada jalur akses.
- [ ] Sederhanakan geometri jalan dengan Simplify di proyeksi meter seperti EPSG:32748. Periksa simpang dan buang ruas yang runtuh.
- [ ] Gunakan Refactor Fields untuk membentuk properti sesuai tabel. Ekspor ke EPSG:4326 dengan presisi lima desimal dan periksa kembali titik ganda.
- [ ] Jalankan `node scripts/validate-geojson.mjs`. Mulai ulang server Vite atau jalankan ulang build setelah menambah atau menghapus berkas.

## Interpretasi skor

Jarak Euclidean lokal memakai selisih bujur dikalikan kosinus lintang rata-rata dan selisih lintang, keduanya dalam radian. Panjang vektor dikalikan radius bumi 6.371.008,8 m. Gerbang dengan jarak minimum menentukan skor tol, yaitu `round(100 × max(0, 1 − jarak_meter / 5000))`. Batas 5 km adalah asumsi skenario. Proksi akses kendaraan regional ini mengabaikan kemacetan, arah jalan dan rute aktual. Skor Gabungan memakai jarak ke ruas trunk atau primary terdekat. Aplikasi mengabaikan motorway dan fitur tanpa kelas untuk koreksi.

SAW menghitung rata-rata berbobot Transit dan Tol. Faktor arteri bernilai 1 hingga 250 m, turun linear menjadi 0,75 pada 2 km, lalu tetap. Aplikasi membulatkan skor setelah koreksi. Tanpa ruas yang sesuai, faktor tetap 1. Seimbang menjadi pilihan awal. Tanpa salah satu indeks, SAW dan klasifikasi tidak tersedia. Klasifikasi memakai skor asli agar perubahan bobot kebijakan tidak mengubah karakter wilayah. Jika keduanya di bawah 40, hasilnya Akses terbatas. Jika tidak, keunggulan minimal 20 poin untuk Transit menghasilkan Ramah transportasi umum dan untuk Tol menghasilkan Lebih enak bawa mobil. Sisanya Akses seimbang. Ambang ini bersifat heuristik.
