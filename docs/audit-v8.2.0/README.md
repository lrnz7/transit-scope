# Audit jaringan tol v8.2.0

**Hasil akhir.** Topologi ketiga kasus sesuai dengan jaringan yang terpetakan di OpenStreetMap. Koreksi produksi terbatas pada dua koordinat Kosambi 2, satu atribut kelas jalan dan satu titik acuan cakupan. Jumlah akses masuk tetap 280. Tidak ada perubahan pada builder, rumus skor atau status ruas.

Audit membandingkan v8.1.1 (`3196d84`) dengan tiga ekspor Overpass dari mirror Kumi pada 30 Desember 2026 dan data mentah ruas nonaktif 29 Desember. Sumber © OpenStreetMap contributors, ODbL. Audit ini tidak memverifikasi izin lalu lintas di lapangan atau tanggal operasi resmi.

[Inventaris awal sebelum rekonsiliasi](commit-1.md) · [Geometri](geometri.md) · [Patch dan koordinat 21 way](commit-2.md) · [Titik koridor](koridor.md)

## Keputusan per koridor

### Cibitung–Cilincing

Keenam titik masuk cocok. Di Gabus, jalur dari node `11575651340` bercabang setelah satu akses publik. Di Cilincing, jalur dari `1709788869` tidak melewati gardu bernama sehingga `name=null` tetap sesuai. Tarumajaya dan Telaga Asih masing-masing punya dua akses yang bertemu sebelum gardu. Dua gardu Marunda terletak di jalur utama.

L1060 tersambung ke jalan umum `way/594445940` di node `12751893567`. Jalan itu tidak digambar di lapisan tol. Menutup celah 14,6 m ke L397 justru akan menghubungkan jalan berbeda tingkat. Dua belas persilangan lain tanpa simpul bersama juga berbeda tingkat menurut data jembatan atau terowongan.

### Kosambi 2

Ketiga akses berasal dari jalan umum dan mengikuti ramp searah ke node `12254449476`, lalu melewati gardu `12254426168` pada `way/1524845594`. Ekspor tidak menunjukkan larangan akses di sepanjang ramp. Ketiga titik tetap dipakai untuk skor, termasuk `12254426164` dalam klaster `12254426163`.

Patch parsial [changeset 193973951](https://www.openstreetmap.org/changeset/193973951) tanggal 29 Desember 2026 memperbarui koordinat `7946410271` dan `13962275667` di atas snapshot 28 Desember 2026. Data Jabodetabek lainnya tetap memakai snapshot dasar. Atribut `road_class` pada titik pertama berubah dari `secondary|tertiary` menjadi `secondary`. Aplikasi tidak memakai atribut ini dalam filter atau skor.

**Utang teknis.** Commit `0439407` menyinkronkan satu pasangan koordinat di [coverageAnchors](../../src/lib/coverage.ts) untuk `7946410271`. Radius dan aturan cakupan tetap sama. Daftar statis ini masih menduplikasi koordinat produksi. Pembuatan otomatis dan pemeriksaan konsistensinya bisa ditangani pada rilis terpisah.

### Bocimi dan batas selatan

Ke-28 way historis cocok dengan data mentah dan tetap berstatus `highway=construction` serta `construction=motorway`. Sebanyak 26 juga memiliki `proposed=motorway`. Dua lainnya adalah P15 (`1122064933`) dan P25 (`1194468217`). R309/P25 bertemu di node `12006461037` dan R310/P15 di `12006461021`. Catatan `fixme=estimate finish last 2026` hanya perkiraan. Ekspor ringkas tidak menunjukkan motorway aktif atau gardu baru di selatan Parungkuda. Kueri ini tidak mencakup semua jalan pengumpan non-tol.

Seluruh 21 way tambahan berada di selatan batas resmi `-6.8884331`. Margin 0,04° hanya untuk pemotongan poligon administratif. Urutan titik `way/1548329754` dan `1548329755` sama-sama menuju timur sehingga arah keduanya perlu diperiksa jika cakupan diperluas. Empat ramp Parungkuda juga ditahan karena tidak memiliki `toll=yes` atau kata Tol pada nama. **Lapisan nonaktif tetap 166 fitur** (134 construction dan 32 proposed).

Perluasan penuh ke Sukabumi Raya masuk backlog sebagai opsi jika ada kebutuhan. Belum ada jadwal rilis.

## Mengapa dua pin berubah satu poin

Pada 198 pin baseline rekonstruksi v8.0.0 dan 33 pin [koridor](koridor.json), selisih skor akhir masing-masing **0/594 dan 0/99**. Dua pin [sensitivitas](../../tests/fixtures/kosambi-sensitivity.json) diuji terpisah dengan [uji regresi](../../tests/kosambi.test.mjs). Keenam hasilnya cocok dengan nilai yang diharapkan.

[Perhitungan aplikasi](../../src/lib/saw.ts) memakai jarak sebelum pembulatan untuk menghitung skor Tol. Pada 25 m nilainya tepat 99,5. Pin A kini lebih dekat dari 25 m dan pin B lebih jauh. Jarak dan nilai Tol mentah di tabel ditampilkan sampai enam desimal.

Pin (bujur, lintang) | Jarak (m) | Tol sebelum pembulatan | Tol untuk SAW
---|---|---|---
A (106.69655, -6.0677) | 37,380437 → 22,634651 | 99,252391 → 99,547307 | 99 → 100
B (106.695815, -6.06759) | 23,728826 → 25,839754 | 99,525423 → 99,483205 | 100 → 99

Kedua pin memiliki skor Transit 0 dan jarak arteri di atas 2 km, sehingga faktor arteri sama-sama 0,75. SAW memakai skor Tol yang sudah dibulatkan. Setelah dikalikan faktor arteri, nilai yang berakhir tepat di 0,5 dibulatkan ke atas oleh `Math.round`.

Pin | Transit/Tol | SAW mentah | Setelah faktor 0,75 | Skor akhir
---|---|---|---|---
A | 30/70 | 69,3 → 70 | 51,975 → 52,5 | 52 → 53
A | 50/50 | 49,5 → 50 | 37,125 → 37,5 | 37 → 38
A | 70/30 | 29,7 → 30 | 22,275 → 22,5 | 22 → 23
B | 30/70 | 70 → 69,3 | 52,5 → 51,975 | 53 → 52
B | 50/50 | 50 → 49,5 | 37,5 → 37,125 | 38 → 37
B | 70/30 | 30 → 29,7 | 22,5 → 22,275 | 23 → 22
