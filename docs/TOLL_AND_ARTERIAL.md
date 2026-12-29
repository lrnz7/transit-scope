# Data gerbang tol dan jalan arteri

Kedua berkas bersifat opsional. Simpan sebagai GeoJSON FeatureCollection berisi sedikitnya satu Feature di `public/data/`. Gunakan WGS 84 (EPSG:4326) dengan urutan [bujur, lintang]. Untuk gerbang, validator menerima bujur 106,2–107,35 dan lintang −6,95 sampai −5,85.

| Berkas | Geometri | properties |
| --- | --- | --- |
| `toll-gates.geojson` | Point | `id` wajib berupa teks. Isi `name` dengan nama gerbang atau `null` jika belum diketahui |
| `arterial-roads.geojson` | LineString atau MultiLineString | `id` wajib berupa teks berisi nilai. `name` opsional. Pertahankan `highway` untuk koreksi skor |

ID harus unik dalam satu berkas dan stabil setelah pembaruan. Setiap ruas garis perlu sedikitnya dua titik berbeda. Simpan sumber dan tanggal ekstraksi bersama catatan rilis. Cantumkan atribusi © OpenStreetMap contributors dan ikuti ODbL saat mendistribusikan hasil.

## Ekstraksi di Overpass Turbo

Gunakan [Overpass Turbo](https://overpass-turbo.eu/). Ekspor gerbang sebagai GeoJSON dan simpan respons arteri sebagai JSON OSM mentah.

### Gerbang tol

Kueri gardu ini hanya untuk pemeriksaan. Dataset produksi memakai titik akses dari `scripts/build-toll-access.py` dengan jenis `entry` atau `both`. Simpan bukti nama gardu di `gate_names` dan petunjuk jalur di `osm_hint`. Jika nama belum dapat dipastikan, pertahankan `name: null`.

```overpass
[out:json][timeout:180];
nwr["barrier"="toll_booth"](-6.95,106.2,-5.85,107.35);
out center;
```

Periksa posisi hasil `center` untuk way dan relation. Titik gardu belum tentu mewakili akses masuk. Verifikasi nama dan akses terhadap sumber operator.

### Jalan arteri

Ambil nilai `bbox` dari entri `arterial-roads` di `scripts/dataset-manifest.json`. Ganti `S,W,N,E` dengan angka dalam urutan yang sama.

```overpass
[out:json][timeout:300];
way["highway"~"^(trunk|primary)$"](S,W,N,E);
out geom;
```

Kotak mencakup seluruh GT dengan tambahan minimal 0,03° di setiap sisi dan mempertahankan batas utara lama. Validator mengizinkan ujung ruas hingga 0,08° melewati batas karena Overpass mengembalikan ruas utuh. Batas label tetap mengikuti manifest.

Gunakan Shapely dari `scripts/requirements-osm.txt` dan Node 24. Builder menerima JSON atau gzip. Saat memperbarui sumber, sinkronkan timestamp OSM, jumlah way, SHA-256 JSON mentah dan SHA-256 GeoJSON hasil di manifest.

```sh
python scripts/build-arterial.py arterial-overpass.json public/data/arterial-roads.geojson
node scripts/check-arterial-drift.mjs arterial-overpass.json /workspace/v8-baselines/v7.10.0.json
node scripts/validate-geojson.mjs
```

Builder menyambung ruas sekelas yang bertemu di ujung tanpa percabangan, lalu menyederhanakan garis dengan toleransi 1,3 m yang dikonversi ke derajat memakai radius bumi 6.371.008,8 m. Pembulatan lima desimal dilakukan setelah penyambungan agar ruas pendek tetap terwakili. Setiap kelas menjadi satu MultiLineString dengan ID sesuai kelas. Pemeriksaan jarak membandingkan 198 titik dengan geometri mentah dan menolak selisih di atas 5 m.

Kelas OSM ini memberi pendekatan visual jaringan arteri. Klasifikasi resmi bisa berbeda. Setelah v8.0.0, evaluasi kelas jalan sekitar Kosambi 2 dan cakupan nonpersegi. Pada snapshot arteri 29 Desember 2026, sudut barat daya, tenggara dan timur laut berjarak sekitar 6–15 km dari ruas terdekat.

## Pemeriksaan gerbang di QGIS

- [ ] Potong cakupan dan periksa hasil di tepi batas. Singkirkan fitur yang tidak relevan.
- [ ] Bandingkan `osm_ref`, arah, ramp dan koordinat sebelum menandai duplikat. Pertahankan akses berbeda yang menuju gardu yang sama.
- [ ] Periksa posisi di EPSG:4326 dan pertahankan presisi koordinat sumber saat mengoreksi nama.
- [ ] Jalankan `node scripts/validate-geojson.mjs`. Mulai ulang server Vite atau jalankan ulang build setelah menambah atau menghapus berkas.

## Interpretasi skor

Jarak Euclidean lokal memakai selisih bujur dikalikan kosinus lintang rata-rata dan selisih lintang, keduanya dalam radian. Panjang vektor dikalikan radius bumi 6.371.008,8 m. Gerbang dengan jarak minimum menentukan skor tol, yaitu `round(100 × max(0, 1 − jarak_meter / 5000))`. Batas 5 km adalah asumsi skenario. Proksi akses kendaraan regional ini mengabaikan kemacetan, arah jalan dan rute aktual. Skor Gabungan memakai jarak ke ruas trunk atau primary terdekat. Aplikasi mengabaikan motorway dan fitur tanpa kelas untuk koreksi.

SAW menghitung rata-rata berbobot Transit dan Tol. Faktor arteri bernilai 1 hingga 250 m, turun linear menjadi 0,75 pada 2 km, lalu tetap. Aplikasi membulatkan skor setelah koreksi. Tanpa ruas yang sesuai, faktor tetap 1. Seimbang menjadi pilihan awal. Tanpa salah satu indeks, SAW dan klasifikasi tidak tersedia. Klasifikasi memakai skor asli agar perubahan bobot kebijakan tidak mengubah karakter wilayah. Jika keduanya di bawah 40, hasilnya Akses terbatas. Jika tidak, keunggulan minimal 20 poin untuk Transit menghasilkan Ramah transportasi umum dan untuk Tol menghasilkan Lebih enak bawa mobil. Sisanya Akses seimbang. Ambang ini bersifat heuristik.
