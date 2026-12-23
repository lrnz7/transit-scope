# Audit titik akses jalan kaki

Pada commit `a02b34e`, 19 dari 125 stasiun memiliki kurang dari 250 simpul terjangkau atau luas zona 1.200 m di bawah 400.000 m². Audit ini memakai indeks lokal `walking.sqlite` dan tag dari PBF [Geofabrik Jawa](https://download.geofabrik.de/asia/indonesia/java.html), snapshot 22 Desember 2026 pukul 21.21.12 UTC, [© OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright).

## Ruas awal dan komponen jaringan

Kolom **awal** dan **maks.** menghitung seluruh simpul OSM pada komponen dalam jendela kerja ±2,8 km, tanpa simpul proyeksi virtual. Kolom maks. membandingkan komponen yang memiliki proyeksi ruas dalam 150 m dari stasiun, sebelum pemeriksaan penghalang. Jumlah ini berbeda dari simpul yang terjangkau dengan berjalan 1.200 m. Tanda – berarti tag tidak ada. Semua 19 ruas awal tidak memiliki tag `foot` maupun `access` eksplisit.

| ID stasiun | Snap awal (m) | way_id | highway | bridge / layer | Awal | Maks. | way_id terpilih | Snap baru (m) |
|---|---:|---:|---|---|---:|---:|---:|---:|
| bekasi-barat | 9,05 | 1207617939 | service | – / – | 79 | 32.195 | 1207617939 | 9,05 |
| bojong-indah | 15,30 | 1144312728 | footway | – / – | 9 | 27.437 | 513554787 | 125,86 |
| cawang-lrt | 6,76 | 1371990682 | service | – / – | 27 | 29.385 | 781688808 | 43,22 |
| cikunir-1 | 16,41 | 1263988774 | footway | yes / 1 | 7 | 34.053 | 1567076039 | 45,96 |
| ciliwung | 38,40 | 917320128 | service | – / – | 12 | 40.438 | 1228095559 | 62,74 |
| citeras | 35,05 | 516363491 | residential | – / – | 3.628 | 3.628 | 516363491 | 35,05 |
| halim | 62,39 | 1062618120 | footway | yes / 1 | 4 | 182 | 1215254521 | 149,22 |
| harjamukti | 9,01 | 1186364775 | footway | yes / 2 | 31.211 | 31.211 | 1186364775 | 9,01 |
| kranji | 38,87 | 809155184 | service | – / – | 12 | 30.263 | 901450410 | 44,66 |
| lebak-bulus | 8,74 | 1394920575 | service | – / – | 310 | 13.028 | 1239255165 | 19,33 |
| metland-telagamurni | 5,64 | 1555174843 | steps | yes / – | 3 | 19.692 | 564212585 | 18,63 |
| palmerah | 11,12 | 443713127 | footway | yes / 2 | 38.367 | 38.367 | 443713127 | 11,12 |
| pegangsaan-dua | 44,90 | 752821000 | service | – / – | 3 | 3 | 752821000 | 44,90 |
| pesing | 0,77 | 1592329198 | footway | – / – | 5 | 26.973 | 893401196 | 18,51 |
| pondok-ranji | 46,84 | 565247550 | steps | – / – | 6 | 27.644 | 356006399 | 67,31 |
| poris | 2,89 | 1593413364 | footway | – / – | 7 | 30.506 | 568858758 | 11,42 |
| rangkasbitung | 46,57 | 998280942 | service | – / – | 4.852 | 10.761 | 998280942 | 46,57 |
| tanjung-priok | 37,49 | 514093125 | residential | – / – | 11.831 | 11.831 | 514093125 | 37,49 |
| tenjo | 9,07 | 1421404659 | footway | – / – | 2 | 13.660 | 561674456 | 19,81 |

## Bukti dan batas diagnosis

Jarak titik OSM di bawah ini membandingkan koordinat stasiun aktif dengan simpul stasiun OSM terdekat. Simpul stasiun dapat menandai bagian peron yang berbeda. Selisih posisi belum membuktikan bahwa titik aktif salah. Tag jalan yang dikecualikan berasal dari way yang berbagi simpul dengan komponen awal dekat stasiun. Keberadaan tag itu saja belum membuktikan akses publik.

| Stasiun | Selisih titik OSM (m) | Temuan |
|---|---:|---|
| Bekasi Barat | 3,74 | Komponen kecil menyentuh dua trunk_link. Proyeksi ke jaringan besar menyeberangi tol Jakarta–Cikampek. Titik awal dipertahankan. |
| Bojong Indah | 128,06 | Akses pintu utara terputus di dekat service privat. Kandidat 56,60 m melintasi kanal 458241230. Periksa posisi pintu dan alternatif 125,86 m di lapangan. |
| Cawang LRT | 2,22 | Service tertutup atap berakhir pada trunk MT Haryono tanpa tag trotoar. Service lain terhubung ke jaringan utama. |
| Cikunir 1 | 2,85 | JPO hanya tujuh simpul. Tidak ditemukan jalan tersaring yang menjelaskan putusnya koneksi. Ada footway lain yang terhubung. |
| Ciliwung LRT | 1,98 | Service menyentuh trunk MT Haryono. Kandidat 62,04 m melintasi dua jalur tol. Tangga 1228095559 berada di sisi stasiun. |
| Citeras | 6,49 | Sudah di komponen terbesar. Dua trunk bersinggungan dengan jaringan lokal. Kerapatan rendah dalam 1.200 m belum membuktikan kesalahan snap. |
| Halim | 1,64 | JPO empat simpul terisolasi. Kandidat 113,95 m melintasi ramp 1215254526. Kandidat 149,22 m juga terbatas, perlu verifikasi akses fisik. |
| Harjamukti | 2,01 | JPO terhubung ke komponen utama. Sejumlah trunk dan jalan privat membatasi akses sekitar. Luas dekat ambang. |
| Kranji | 122,88 | Service kecil menyentuh trunk. Gang Melati X terhubung. Periksa selisih titik sepanjang kawasan stasiun. |
| Lebak Bulus | 2,42 | Service terhubung ke 310 simpul saja. Ada trunk tanpa tag trotoar di sekitar Pasar Jumat serta akses privat. Kandidat baru bertag footway=sidewalk. Luas lokal masih kecil. |
| Metland Telagamurni | 1,55 | Tangga dalam bangunan terpisah dari jaringan luar. Jalan residential tersedia di dekatnya. |
| Palmerah | 34,20 | JPO berada di komponen utama. Banyak service privat dan trunk di sekitar jaringan. Luas lokal kecil walau komponen besar. |
| Pegangsaan Dua | 26,43 | Simpul OSM terdekat bernama Kelapa Gading. Hanya tiga simpul. Way 491944344 dan 1253920361 bertag private. Tidak ada alternatif dalam 150 m. |
| Pesing | 30,66 | Footway lima simpul tidak tersambung. Footway lain terhubung pada 18,51 m. |
| Pondok Ranji | 160,23 | Tangga indoor enam simpul pada level -1 dan 0 terputus. Periksa posisi pintu karena selisih besar dengan simpul OSM 318718577. |
| Poris | 53,29 | Footway tujuh simpul terputus. Jalan residential terhubung tersedia pada 11,42 m. |
| Rangkasbitung | 1,92 | Jalan Stasiun sudah berada pada komponen 4.852 simpul. Perbedaan luas tidak cukup untuk memindahkan akses ke jalan lain. |
| Tanjung Priok | 11,34 | Jalan Stasiun berada di komponen terbesar. Terdapat sejumlah jalan dengan foot=no dan trunk tanpa izin eksplisit. |
| Tenjo | 1,80 | Footway dua simpul terisolasi. Living street yang terhubung tersedia pada 19,81 m. |

Pemilihan ruas pengganti merupakan perkiraan akses. Tidak ada garis baru dari stasiun ke jalan atau antara komponen. Peta OSM dapat melewatkan pagar, gang, tangga dan pintu masuk. Periksa akses di lapangan sebelum memakai zona untuk keputusan lokasi.
