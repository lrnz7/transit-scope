# v8.3.0 · Rencana Commit 1

Basis `origin/main` = `v8.2.0` = `6ba2c6e`. Commit ini hanya mencatat audit dan usulan. Tunggu keputusan Q1–Q3 sebelum implementasi. Data © OpenStreetMap contributors, ODbL.

## Berkas yang direncanakan

| Commit | Tujuan | Path lengkap |
|---|---|---|
| 2 | Pilihan wilayah, pencarian, tombol Pin dan perbandingan A/B | `src/main.tsx`, `src/PinLocation.tsx`, `src/Comparison.tsx` |
| 2 | Pemuatan, indeks wilayah, gambar dan event peta | `src/AdminControl.tsx`, `src/lib/adminBoundaries.ts`, `src/AdminLayer.tsx`, `src/MapView.tsx` |
| 2 | Presentasi akses, daftar dan tata letak | `src/lib/gateDisplay.ts` (baru), `src/AccessIndex.tsx`, `src/Ranking.tsx`, `src/styles.css`, `src/analysis.css` |
| 2 | Regresi dan dokumentasi perubahan | `tests/admin-boundaries.test.mjs`, `tests/admin_boundaries_ui.py`, `tests/gate-display.test.mjs` (baru), `tests/toll_identity_ui.py`, `ARCHITECTURE.md`, `CHANGELOG.md` |
| 3 | Konsistensi acuan, precache dan uji build | `tests/coverage.test.mjs`, `vite.config.ts`, `tests/pwa-precache.test.mjs` (baru, buat build terisolasi saat tes), `ARCHITECTURE.md`, `CHANGELOG.md` |

Tidak ada perubahan GeoJSON/TopoJSON, ID, koordinat, klaster, manifest dataset, rumus, ekspor, versi paket, `point.md`, `scripts/export-spk-sample-rel.mjs` atau `tmp/`. Dokumentasi rilis di tabel hanya untuk commit implementasi.

## Commit 2 · Sorot satu kabupaten atau kota

**Pin sekarang.** Di `main.tsx`, `pins → visiblePins → points → useAdminLayer(!focus && adminEnabled, points)`. Hook menyediakan `regions` lewat `PinLocations.Provider`. `PinLocation.tsx` baru menampilkan teks dan opsi coba lagi. `PeekRegion` memakai indeks 0 di ringkasan satu Pin (`half`, lebar <760 px). Posisi `closed` hanya menyisakan pegangan. `PinLocation` memakai indeks masing-masing di `full` dan panel desktop. Pemakai lain ialah `AccessIndex.tsx` (Tol/Gabungan), `TjReport.tsx` dan `Comparison.tsx`. Pertahankan kondisi tampil sekarang, termasuk saat membandingkan. Pisahkan tombol wilayah dari tombol slot A/B di `Comparison` agar tidak bersarang atau memanggil `choose`. Pertahankan `aria-describedby`.

**Search sekarang.** `Search` di `main.tsx` mencocokkan nama/kota/inisial stasiun lalu memanggil `inspect`. Alamat tersimpan dan hasil Nominatim lewat `locate → place`. `geocoding.ts` hanya mengembalikan nama dan titik. Belum ada hasil wilayah mandiri. Tambah bagian Wilayah untuk kueri terbuka ≥3 karakter setelah jeda 250 ms. Cari lokal di 22 label TopoJSON, normalkan Kab./Kabupaten, bedakan Kota dan Kab. Bekasi, tampilkan provinsi. Pilih hasil lewat `finish()` lalu sorot berdasarkan `osm_id`, tanpa menaruh Pin, memanggil geocoder atau mengubah skor. Enter di input tetap mencari alamat.

**Pemuatan.** Pakai ulang `useResource` di `AdminControl.tsx`. Pin, sakelar batas atau kueri wilayah memicu `import('./lib/adminBoundaries')` dan fetch TopoJSON paralel. Ekspos metadata dan geometri per ID dari hasil parse yang sudah ada, termasuk MultiPolygon dan lubang. Gunakan `lookupAdminBoundary(lat, lon)` untuk ID Pin. Hanya sakelar aktif atau permintaan sorot yang memuat `import('./AdminLayer')`. Biarkan `adminLabels` di modul gambar dan `topojson-client` di parser. Hanya `import type` dari jalur awal. Hindari chunk baru di luar aturan cache admin. Syarat lulus untuk keempat modul ialah nol kode di entry dan dependensi statisnya, nol modulepreload, nol precache dan nol permintaan saat buka peta kosong. Verifikasi lewat grafik modul build dan Network.

**Interaksi yang diusulkan**

- Simpan satu pilihan sementara `{osm_id, sumber, slot?}` di `main.tsx`, terpisah dari `adminEnabled`, `active`, `navigation` dan data bagikan. Teruskan aksi lewat context ke chip dan langsung ke Search. Tombol native berlabel lengkap, fokus terlihat, target 44 × 44 px. Sesuaikan baris 30 px dan `--peek` agar skor stabil. Enter/Space mengaktifkan tombol, `aria-pressed` mengikuti ID yang tersorot. Tanpa kecocokan, tampilkan teks biasa.
- Di `AdminLayer`, gunakan Canvas noninteraktif, `pointer-events: none`, pane 358, garis `#334EAC` 3 px opasitas 0,9 dan isi 0,12. Ganti tint A/B untuk ID terpilih saja. Saat sakelar mati, gambar sorotan saja. Pertahankan tint 355, garis 360 sesuai `adminStyles.ts`, halo putih OSM 3,8 px mulai z11, label CARTO 365 pada 11 ≤ z < 14 dan tol rencana `#947348`. Lepas renderer dan listener saat dibersihkan.
- Di `MapView`, setelah layout stabil, bandingkan batas poligon dengan ruang bebas panel, header, kontrol dan sheet. Jika muat, kamera diam. Jika terpotong, panggil `fitBounds` sekali dengan padding aktual dan `maxZoom: 13`. Ringkas sheet penuh lewat `makeSpace` bila perlu. Hormati reduced motion. Jangan ulangi saat pan/zoom manual atau render ulang.
- Tanpa timer. Tap ulang ID yang sama, tombol Tutup sorotan, Escape, edit kueri oleh pengguna, pemilihan stasiun/alamat, ganti/geser/hapus Pin atau masuk mode fokus menghapus pilihan. Selama mode fokus, nonaktifkan sorotan agar isolasi layer tetap berlaku. ID lain mengganti sorotan. Bedakan edit dari reset internal `finish()`. Dialog/dropdown punya prioritas Escape, lalu sorotan sebelum `close()`. Kembalikan fokus ke pemicu yang masih terlihat atau input. Pada `drop` dahulukan mode pilih alamat dan hit layer. Tap kosong pertama hanya menutup sorotan, berikutnya kembali ke `place`.
- Gunakan cache SW yang ada (`NetworkFirst` untuk data dan `CacheFirst` untuk dua chunk) dan timeout 15 detik. Abaikan hasil lama saat batal/ganti ID. Bila lookup gagal, pertahankan skor dan pencarian lain, tampilkan status serta Coba lagi. Bila chunk gambar gagal, pertahankan nama, batalkan status aktif, tawarkan ulang dan muat ulang halaman bila impor tetap gagal. Offline tanpa cache tidak memindahkan kamera atau Pin.

**Uji Commit 2.** Cek `half`/`full` dan desktop, keyboard, pergantian Pin saat proses muat, sakelar ON/OFF, wilayah terpotong dan kepulauan. Uji offline dengan dan tanpa cache, kegagalan kedua chunk dan coba lagi. Pastikan status Pin, skor dan URL tidak berubah ketika hanya menyorot.

**Audit Chromium.** Dengan tile tiruan, 1440×900 dan 390×844, permintaan TopoJSON/parser/Canvas berturut-turut 0/0/0 saat kosong, 1/1/0 setelah Pin Kosambi dan 1/1/1 saat batas aktif. Pada pusat (-6,2187, 106,87), kotak 22 label admin tidak saling bertabrakan di z11, z12, z13. Ada irisan dengan teks stasiun, misalnya Kota Depok/Depok Baru di desktop z11 dan Jakarta Timur/Jatinegara di kedua layar z12. Pemeriksaan jarak bebas 8 px horizontal dan 6 px vertikal kini hanya antarsesama label admin. Bila disetujui, sembunyikan label admin yang beririsan dengan label stasiun/akses terlihat setelah layout selesai dan pulihkan saat sudah bebas. Jangan geser koordinat. Teks bawaan tile CARTO asli belum diuji.

## Commit 2 · Kosambi 2 di daftar akses

Jarak garis lurus Turf (Haversine, R = 6.371.008,8 m) dari koordinat produksi. Pasangan timur `7946410271` dan `13962275667` berjarak **34,6538 m** (34,7 m bila dibulatkan satu desimal). Dari `12254426164` di barat jaraknya masing-masing **1.177,1826 m** dan **1.166,3059 m**. Klaster timur `7946410271`, barat tetap `12254426163`. Jl. M. Husni Thamrin dan Jl. Raya Kosambi Barat berasal dari brief. Ketiganya memiliki `highway_name` yang sama, Jalan Tol Kamal–Balaraja. Data itu tidak membedakan jalan lokal.

- `src/lib/saw.ts` memilih tiga titik, menomori nama berulang sebagai Akses 1/2/3 sesuai jarak dan mengembalikan koordinat tanpa ID. Di ketiga titik Kosambi, tiga nama itu muncul bersama. Di `main.tsx`, petakan referensi koordinat asli ke ID dari `gates`. Teruskan ID ke `AccessIndex`, `Ranking` dan `MapView` sebagai prop presentasi terpisah. Jangan ubah `nearest` asli. Cocokkan kedua ID timur lengkap berawalan `toll-access-`, nama dan jarak ≤50 m. Jika satu ID absen, urutan tersela atau identitas meragukan, tampilkan daftar asli.
- `Ranking.tsx → GateList` dipakai oleh `AccessIndex.tsx` (Tol, 1–2 Pin) dan detail peringkat (Tol/Gabungan, 3–5 Pin). Tampilkan satu judul **Gerbang Tol Kosambi 2 · Timur** dengan dua baris jarak dan dua tautan Rute berlabel berbeda. Barat tetap terpisah. Pertahankan urutan, tiga tujuan asli, angka terdekat di panel Pin, skor dan garis peta. Uji kedua urutan timur, barat terdekat, anggota hilang, Parigi dan Tomang.
- `MapView.tsx` menampilkan `.gate-tag` untuk Pin aktif dan menyaring label berdekatan <40 piksel. Usulkan satu label timur pada anggota terdekat dengan jarak minimum dan keterangan dua akses. Jangan saring marker atau garis `pinLayers.ts`. `Roads.tsx` mempertahankan 280 tooltip/label akses individual. Popup koridor menampilkan nama ruas.
- `SharePanel.tsx`, `compare/buildSummary.ts`, `formatWhatsapp.ts` dan PNG (`receipt/builder.ts`, `diagram.ts`) tetap memakai data asli. CSV `Ranking.tsx → sawCsv` berisi label Pin dan komponen skor tanpa kolom nama gerbang. Pertahankan byte ekspor. Biarkan penomoran fallback Tomang dan 79 fitur tanpa nama.

## Commit 3 · Housekeeping terpisah

**Pilih (b), pertahankan 67 titik statis `coverageAnchors` di `src/lib/coverage.ts`.** Import langsung di `src/` berasal dari `main.tsx`, `LocateButton.tsx`, `Hotspot.tsx`, `SharePanel.tsx`, lalu di `src/lib/` dari `storage.ts`, `savedAddresses.ts`, `network.ts`, `isochrones.ts`, `geocoding.ts`, `compare/shareUrl.ts`, `compare/formatWhatsapp.ts` dan `compare/receipt/renderPng.ts`. Hanya `tests/coverage.test.mjs` mengimpor array langsung dari luar modul, tanpa import langsung di `scripts/`. `inArea` memakainya secara sinkron sejak awal.

- (a) Generator saat build bisa mengeluarkan 67 titik saja dengan ukuran JS setara, tetapi menambah langkah sinkronisasi build/test. Runtime yang menyematkan seluruh data gerbang berisiko memperbesar entry (file mentah 345.476 byte, gzip 29.596 byte, delta JS belum diukur). Fetch terpisah menambah I/O awal dan membuat validasi bergantung pada layer yang belum tentu aktif.
- (b) Test yang ada sudah menyusun ulang acuan berurutan dari stations, toll-gates, lalu tj-stops yang bisa dinaiki, memilih titik >5 km dari semua acuan sebelumnya, mengecek `inArea` dan `deepEqual`. Kaitkan ketiga input dengan file, jumlah fitur dan SHA-256 manifest sebelum filter. Pakai `validateSnapshot` dari `scripts/validate-manifest.mjs` untuk jumlah dan tipe. Jangan gandakan algoritme atau ubah radius 10 km. Tambahan JS produksi nol.

**Precache.** `vite.config.ts:84–88` mendeklarasikan kedua ikon. `vite-plugin-pwa` 2.0.0 secara default memakai `includeManifestIcons: true` dan menambahkannya lewat `additionalManifestEntries`. Glob PNG di baris 91 menangkapnya lagi. Build menghasilkan 24 entri, 22 URL unik. Hanya `icon-192.png` dan `icon-512.png` muncul dua kali dengan revisi identik. Usulkan `includeManifestIcons: false` di tingkat `VitePWA`, pertahankan glob, ikon manifest, `autoUpdate`, scope, nama cache, pengecualian dan cleanup. Simulasi Workbox tanpa tambahan ikon memberi 22/22 dengan pasangan URL/revisi persis sama pada build ini. Uji hasil build aktual dan pembaruan SW dari v8.2.0 pada origin/profil yang sama tanpa hapus storage. Periksa aktivasi, reload offline, manifest sekali, kedua PNG 200 dan cache admin sesuai permintaan. Upgrade nyata belum diuji.

## Batas regresi dan keputusan

Validasi GeoJSON, build terisolasi dan 32 tes terarah lulus. Pertahankan **280 fitur** dan hash dataset. Perbandingan langsung dengan data `7484f32` memakai [198 pin rekonstruksi](../admin-boundaries.md#baseline-rekonstruksi-v800) dan [33 koridor](../audit-v8.2.0/koridor.json) pada bobot 30/50/70 menghasilkan **0/594 + 0/99 = 0/693** selisih, [sensitivitas Kosambi](../../tests/fixtures/kosambi-sensitivity.json) **6/6** cocok. Rekonstruksi memakai 15 pin terdokumentasi ditambah 3 titik luar, 80 titik grid dan 100 langkah geser dari `scripts/benchmark-pins.mjs`. JSON baseline eksternal tidak tersedia. Rekonstruksi menemukan 10 pin lama di luar `inArea`, berbeda dari angka 69 di [catatan lama](../audit-v8.2.0/commit-2.md). Semua pin tetap dihitung tanpa filter. Saat menyelaraskan `ARCHITECTURE.md` baris 225/303 dan `docs/TOLL_AND_ARTERIAL.md` baris 80 nanti, bedakan pembulatan Tol dari jarak mentah dan pembulatan akhir SAW setelah pembobotan dan faktor arteri (minimum 0,75). Bekukan kedua langkah.

1. **Q1** Setuju hasil wilayah lokal tanpa Pin, sorotan menetap dan tap kosong pertama hanya menutupnya?
2. **Q2** Setuju pengelompokan hanya untuk dua ID timur di daftar dan label peta, dengan dua rute tetap tersedia?
3. **Q3** Ikut sembunyikan label wilayah yang menabrak teks stasiun/akses di Commit 2 atau tunda?

## Lampiran · Semua nama berulang selain Kosambi 2

Dari 280 fitur di `public/data/toll-gates.geojson`, 201 punya nama. Di luar Kosambi 2 ada **51 nama berulang, 57 pasangan** dengan `name` identik. **28 pasangan ≤50 m** juga punya jalan tol yang sama, tetapi **9 beda klaster**. Parigi punya tiga titik dengan satu pasangan dekat. Karena nama dan jalan tol tidak menjamin akses yang sama, batasi ke dua ID Kosambi timur. Tabel memakai `highway_name` apa adanya. Urutan jarak dan klaster untuk tiga node A/B/C adalah AB, AC, BC. Urut berdasarkan jarak minimum.

| Nama | Node OSM | Jarak (m) | Jalan tol | Satu klaster |
|---|---|---:|---|---|
| Gerbang Tol Pondok Gede Barat 2 | 1345564928, 2655272192 | 14,81 | Jalan Tol Jakarta–Cikampek | ya |
| Gerbang Tol Angke 2 | 316737705, 331479392 | 16,34 | Jalan Tol Cawang–Pluit | ya |
| Cigombong 1 | 7525747299, 7525747315 | 18,89 | Jalan Tol Bogor–Ciawi–Sukabumi | ya |
| Gerbang Tol Gedong Panjang 2 | 1757323330, 1757323362 | 19,34 | Jalan Tol Pelabuhan | ya |
| Gerbang Tol Meruya 2 | 2032069053, 6474335338 | 20,88 | Jalan Tol Jakarta–Merak | ya |
| Gerbang Tol Karanggan | 4585015680, 7643512474 | 22,94 | Jalan Tol Jakarta–Bogor–Ciawi | ya |
| GT Cikarang Barat 1 / 4 | 692713397, 6559350038 | 24,39 | Jalan Tol Jakarta–Cikampek | ya |
| Gerbang Tol Tarumajaya | 8005033951, 10038889719 | 25,01 | Jalan Tol Cibitung–Cilincing | tidak |
| Gerbang Tol Jelupang | 5510309589, 7052508181 | 25,86 | Jalan Tol Kunciran–Serpong | tidak |
| Gedong 2 | 309625268, 3376105893 | 27,04 | Jalan Tol Lingkar Luar Jakarta | ya |
| Gerbang Tol Tunjung Teja | 11286820932, 11286820943 | 27,46 | Jalan Tol Serang–Panimbang | ya |
| Gerbang Tol Limo 1 | 10905165055, 11178931587 | 28,47 | Jalan Tol Cinere-Jagorawi | ya |
| Caringin | 6109547321, 7216745845 | 29,37 | Jalan Tol Bogor–Ciawi–Sukabumi | tidak |
| Meruya Utara 1 | 4181800495, 5487828526 | 30,75 | Jalan Tol Jakarta–Merak | ya |
| Ciawi Selatan | 7305062632, 7305062655 | 31,00 | Jalan Tol Bogor–Ciawi–Sukabumi | ya |
| Gerbang Tol Tirtayasa 3 | 4298503268, 8850550381 | 31,34 | Jalan Tol Cengkareng–Batuceper–Kunciran | tidak |
| Gerbang Tol Gedong Panjang 1 | 4863420446, 4863420451 | 32,36 | Jalan Tol Pelabuhan | ya |
| Gerbang Tol Limo 2 | 5504329998, 7311326525 | 34,51 | Jalan Tol Serpong–Cinere | ya |
| Parigi | 3262788250, 5513028859, 6997103289 | 184,47 / 35,74 / 191,20 | Jalan Tol Kunciran–Serpong | tidak / ya / tidak |
| Jatikarya 2 | 5648723958, 6850237986 | 36,33 | Jalan Tol Cimanggis–Cibitung | ya |
| GT Cimanggis 6 / Cimanggis | 3257424268, 3257424272 | 36,75 | Jalan Tol Jakarta–Bogor–Ciawi | ya |
| Gerbang Tol Rangkasbitung | 10971771928, 10971771969 | 37,92 | Jalan Tol Serang–Panimbang | tidak |
| Gerbang Tol Parungkuda | 10262616243, 12006460978 | 38,27 | Jalan Tol Bogor–Ciawi–Sukabumi | ya |
| Gerbang Tol Pondok Aren 2 | 427541067, 5463991192 | 38,69 | Jalan Tol Ulujami–Serpong | ya |
| GT Cikande | 4742967593, 7453233428 | 40,44 | Jalan Tol Jakarta–Merak | tidak |
| Gerbang Tol Cikeusal | 11286820937, 11286820965 | 41,97 | Jalan Tol Serang–Panimbang | tidak |
| Gerbang Tol Cibatu | 10019125265, 10019125268 | 44,88 | Jalan Tol Jakarta–Cikampek | tidak |
| Ciledug 1 | 4445780651, 6043388380 | 45,83 | Jalan Tol Lingkar Luar Jakarta | tidak |
| Gerbang Tol Cisalak 3 | 3157587428, 3999530648 | 52,30 | Jalan Tol Cinere–Jagorawi | tidak |
| Gerbang Tol Pondok Gede Timur 2 | 1275737873, 6904499100 | 53,24 | Jalan Tol Jakarta–Cikampek | tidak |
| Balaraja Timur | 6797572821, 7415928657 | 53,98 | Jalan Tol Jakarta–Merak | tidak |
| Gerbang Tol Citeureup 2 | 692759570, 5394976836 | 54,31 | Jalan Tol Jakarta–Bogor–Ciawi | tidak |
| Gerbang Tol Legok | 11405507248, 11609981274 | 55,02 | Jalan Tol Serpong–Balaraja | tidak |
| Gerbang Tol Ramp Cikupa | 1103760177, 5411790057, 7257181943 | 359,14 / 344,66 / 56,02 | Jalan Tol Jakarta–Merak | tidak / tidak / tidak |
| Ciledug 2 | 4445780658, 6504413577 | 56,55 | Jalan Tol Lingkar Luar Jakarta | tidak |
| Pinang 1 | 2624760165, 5504161394 | 62,84 | Jalan Tol Cengkareng–Batuceper–Kunciran | tidak |
| Telaga Asih | 6993999197, 11383284373 | 63,67 | Jalan Tol Cibitung–Cilincing | tidak |
| Ciujung | 1806052614, 1806052629 | 67,35 | Jalan Tol Jakarta–Merak | tidak |
| Gerbang Tol Nagrak | 1781243209, 9490004399 | 67,37 | Jalan Tol Cimanggis–Cibitung | tidak |
| Gerbang Tol Kebon Jeruk 2 | 4551163746, 5523935808 | 74,95 | Jalan Tol Jakarta–Merak | tidak |
| Sawangan 4 | 1649139171, 7805090524 | 76,25 | Jalan Tol Depok–Antasari | tidak |
| Gerbang Tol Gunung Putri | 309352428, 4163313888, 7152744674 | 200,97 / 86,79 / 235,25 | Jalan Tol Jakarta–Bogor–Ciawi | tidak / tidak / tidak |
| Gerbang Tol Burangkeng | 6690279371, 9269820273 | 94,53 | Jalan Tol Cimanggis–Cibitung | tidak |
| Gerbang Tol Narogong | 5425899754, 6993924670 | 111,32 | Jalan Tol Cimanggis–Cibitung | tidak |
| Gerbang Tol Tangerang 2 | 316224218, 861108361 | 115,26 | Jalan Tol Jakarta–Merak | tidak |
| Kuningan 2 | 4773955702, 7192321734 | 131,14 | Jalan Tol Cawang–Pluit | tidak |
| Gerbang Tol Ramp Taman Mini 2 | 1581075442, 3854466002 | 179,82 | Jalan Tol Jakarta–Bogor–Ciawi | tidak |
| Gerbang Tol Margajaya 2 | 3470834494, 11365478957 | 224,40 | Jalan Tol Bekasi–Cawang–Kampung Melayu | tidak |
| Gerbang Tol Pamulang | 6994034030, 11295889855 | 350,75 | Jalan Tol Serpong–Cinere | tidak |
| Bitung 2 | 860934320, 10060129907 | 360,79 | Jalan Tol Jakarta–Merak | tidak |
| Gerbang Tol Cikarang Barat 5 | 1782507271, 4367376367 | 512,08 | Jalan Tol Jakarta–Cikampek | tidak |
