# Arsitektur Jangkau

Jangkau adalah aplikasi satu halaman yang menghitung akses rel, akses tol dan skor gabungan di browser. Vite membangun React dan TypeScript, Tailwind CSS dan CSS aplikasi mengatur antarmuka. Leaflet menampilkan peta. Turf.js menangani geometri analisis.

## Cakupan penilaian dan pemulihan

`MAP_BOUNDS` di `src/lib/geocoding.ts` mengatur gerak peta. `inBounds()` di `src/lib/coverage.ts` hanya memeriksa persegi aplikasi, bujur 106,2 sampai 107,35 dan lintang −6,95 sampai −5,85, termasuk tepinya. Validasi jaringan rel dan isokron, prioritas pencarian serta pembacaan data lama tetap memakai persegi ini.

`classifyCoverage([lon, lat])` bekerja sinkron sejak tautan awal dibaca. `inArea()` menerima dua status pertama.

| Status | Kriteria | Penilaian |
|---|---|---|
| `covered` | Daratan dalam domain, jarak ke acuan terdekat ≤10 km | Rumus biasa |
| `distant_land` | Daratan dalam domain, jarak ke semua acuan >10 km | Bisa dinilai, dibandingkan, disimpan dan dibagikan. Skor 0 pada data sekarang. |
| `island` | Salah satu dari sembilan bagian Kepulauan Seribu, termasuk tepinya | Tanpa skor karena model belum memperhitungkan kapal |
| `water` | Ruang di luar poligon daratan dan pulau pada bagian utara klip yang dikenali sebagai perairan | Tanpa skor, pilih titik di darat |
| `outside` | Koordinat tidak valid, luar persegi, luar klip atau celah yang belum bisa dipastikan | Tanpa skor, di luar cakupan |

**Geometri.** Jalankan `node scripts/build-coverage.mjs` setelah memperbarui `public/data/admin-boundaries.topojson` (lihat [sumber dan lisensi](docs/admin-boundaries.md)). Generator memakai `topojson-client.merge` untuk menghapus garis bersama 21 daerah dan memisahkan relasi 5802442. Enam poligon gabungan termasuk lima bagian lepas Jakarta Utara mengikuti aturan daratan. Sembilan bagian Kepulauan Seribu diperiksa sebelum jarak. Bagian yang terpotong di luar klip tidak diekstrapolasi. Batas Jaksel/Jakbar tetap daratan meskipun lookup nama administratif tidak unik.

`src/lib/coverageMask.json` menyimpan selisih koordinat berurutan dengan pengodean polyline, bujur dulu, presisi sumber 10⁻⁷ derajat tanpa simplifikasi tambahan. `src/lib/land.ts` membaca data dari bundle awal, mengelompokkan segmen per pita lintang 0,01° dan menguji titik pada kisi yang sama. Pita hanya mempercepat pencarian. Aplikasi tidak perlu mengunduh TopoJSON atau menunggu lapisan administratif untuk memutuskan cakupan. Tes membandingkan hasil generator dengan berkas yang dikirim.

**Batas interpretasi.** Klip sumber membentang dari [106.1555192, −6.9284331] hingga [107.410143, −5.977]. Dalam irisan klip dan persegi aplikasi, celah pesisir utara mencapai lintang −6.1276755. Hanya ruang kosong di utara atau tepat pada −6.13 yang mendapat status `water` sesuai [audit batas wilayah](docs/admin-boundaries.md#geometri-dan-cakupan). Celah barat dan selatan, sudut barat daya yang meragukan serta titik di selatan klip seperti [106.76655, −6.94] tetap `outside`. Garis pantai bersifat indikatif. Danau, sungai, perubahan pantai dan pulau di luar sumber tidak dapat ditentukan dari data ini. Tinjau kembali celah jika sumber diperbarui.

Bagian Cianjur, Purwakarta, Bandung Barat, Serang, Sukabumi dan Karawang mengikuti aturan titik yang sama. Hanya irisan daratan dengan persegi aplikasi dan klip yang bisa dinilai. Jarak membedakan `covered` dan `distant_land` di dalamnya. Contohnya [107.156701, −6.7985] di Cianjur tergolong jauh, [107.31576, −6.380181] di Karawang dekat acuan, dan [107.355896, −6.765953] di Bandung Barat melewati batas timur. Nama kabupaten tidak memperluas cakupan.

**Makna skor nol.** Urutan pemilihan 67 acuan adalah stasiun, akses tol lalu halte yang bisa dinaiki. Tambahkan titik jika jaraknya lebih dari 5 km dari seluruh acuan sebelumnya. Semua 3.250 titik produksi berada dalam 5 km dari acuan. Karena itu titik yang lebih dari 10 km dari semua acuan juga lebih dari 5 km dari jaringan terpetakan. Di Jonggol, Cariu dan Cibatu Tiga, rumus rel, TJ, tol dan gabungan menghasilkan 0 tanpa penyesuaian angka. Angkutan lokal mungkin tersedia. Panel menandai pin jauh untuk semua mode, menyembunyikan perkiraan menit berjalan dan mempertahankan jarak garis lurus. Ringkasan WhatsApp dan PNG menandai huruf pin sesuai urutan pilihan.

Ketukan, pencarian, GPS dan pembukaan Favorit memeriksa lokasi sebelum menghitung skor. Penolakan menyembunyikan laporan sampai pengguna kembali ke pin sebelumnya. Satu pin yang ditolak membatalkan seluruh tautan, impor, atau ekspor skor. Favorit dan alamat lama di dalam persegi tetap dapat dibaca dan dihapus. Membuka lokasi lama untuk penilaian mengikuti aturan baru.

Peta langsung dibuka. Pemilihan tab berlaku seketika dan mempertahankan posisi lembar. Ketika pemuatan rel selesai, yang diperbarui hanya jaringan, filter dan statusnya. `loadNetwork` memeriksa bentuk data, ID, moda, koridor dan urutan tetangga. Kegagalan rel tetap mengizinkan penilaian tol. Pengguna dapat mencoba memuat ulang data kereta tanpa memuat ulang halaman.

`useRoadData` membedakan idle, loading, ready dan error. Permintaan dibatalkan setelah 15 detik. Setiap fitur tol harus berupa Point dengan tepat dua angka hingga. Satu fitur rusak menahan penilaian tol sampai berkas yang valid berhasil dimuat. Tombol coba lagi memuat ulang lapisan yang gagal. Selama jarak jalan utama belum tersedia, `saw` menandai skor gabungan dengan `provisional` dan panel menahan ekspor. Rincian, koreksi dan CSV hanya muncul pada Kereta + Tol. Laporan jalan kaki tersedia pada Kereta dan Kereta + Tol.

## Batas administratif

`scripts/build-admin-boundaries.py` membaca JSON atau gzip Overpass yang SHA-256 dan waktu sumbernya cocok dengan manifest. Builder merangkai way menjadi ring, memeriksa cakupan provinsi, lalu menyederhanakan batas bersama dengan Shapely. `scripts/encode-admin.mjs` menyimpan tiap arc sekali di `public/data/admin-boundaries.topojson`. Satu arc per baris menjaga waktu pemindaian Tailwind tetap singkat.

`parseAdminBoundaries(data)` di `src/lib/adminBoundaries.ts` menghasilkan dua MultiLineString (`province` dan `regency_city`) serta fungsi `lookupAdminBoundary(lat, lon)`. Setiap bagian poligon memiliki kotak pembatas sendiri. Setelah menyaring kandidat, fungsi memakai `contains` dari modul isokron untuk memeriksa semua ring. Hasilnya objek wilayah atau `null` jika tidak ada kecocokan tunggal. ID wilayah dan provinsi berasal dari relasi OpenStreetMap.

Sakelar Batas wilayah mati saat aplikasi dibuka. Pin pertama, sakelar aktif atau pencarian minimal tiga karakter setelah jeda 250 ms memicu `useAdminLayer` untuk memuat parser `adminBoundaries` dan TopoJSON. Pencarian memfilter 22 nama wilayah lokal berdasarkan label, termasuk singkatan Kab. Memilih wilayah menyimpan relasi OSM tanpa menaruh pin atau mengirim kueri alamat. Sakelar aktif atau permintaan sorotan memuat modul Canvas `AdminLayer`. Ketika tidak ada pemakai, hook membatalkan pemuatan yang masih berjalan. Setelah 15 detik atau jika pemuatan gagal, pengguna dapat mencoba lagi.

Chip wilayah berdiri terpisah dari tombol pemilih pin. Sorotan memakai geometri dari parser yang sama di Canvas noninteraktif tingkat 358. Jika sakelar aktif, arsiran A/B melewati wilayah yang disorot sampai sorotan ditutup. Setelah lembar bawah berhenti bergerak, peta menyesuaikan batas satu kali jika poligon terpotong panel, lembar atau kontrol. Ketuk ulang chip, tombol tutup, Escape atau ketukan pertama di peta kosong menghapus sorotan. Mengganti pin atau mengedit pencarian juga menghapusnya. Sorotan tidak ikut diekspor.

Pada layar ponsel setinggi minimal 565 px, `src/analysis.css` mengatur `--peek` ke 252 px untuk ringkasan Kereta + Tol satu pin dengan wilayah. Jarak antarbaris skor dan jarak di atas rincian akses menyisakan ruang untuk tombol wilayah setinggi 44 px.

Lookup mengikuti posisi pin tanpa menunda skor. Kartu menampilkan nama wilayah dan provinsi atau “Di luar cakupan wilayah” bila lookup menghasilkan `null`. Saat data belum tersedia, PNG dan WhatsApp hanya mencantumkan koordinat di bawah nama pin. Setelah data tersedia, keduanya memakai wilayah dari indeks pin semula, termasuk untuk pilihan sebagian pin. Tautan dan CSV tidak menyimpan wilayah.

Canvas di tingkat 355 mengarsir wilayah Pin A dan B sekali per `osm_id`. Canvas di tingkat 360 menggambar kedua kelas garis dengan ketebalan dan kepekatan sesuai zoom. Pada OSM Standard, arsiran memakai opasitas 0,08 dan garis putih digambar sebelum batas kabupaten dan kota mulai zoom 11. CARTO memakai opasitas 0,05 dan menampilkan label di tingkat 365 pada zoom 11–13. Semua lapisan ini meneruskan klik ke peta.

`python scripts/build-admin-labels.py` membaca TopoJSON produksi dan nama dari `scripts/admin-name-overrides.json`. Untuk tiap wilayah, Shapely mencari titik interior terjauh dari tepi pada poligon terbesar. Jalankan ulang jika geometri atau nama berubah. `src/lib/adminLabels.ts` dimuat bersama `AdminLayer`. Setelah peta bergerak, label yang bertabrakan disembunyikan. Panel ringkas membaca wilayah dari konteks pin yang sama dengan panel penuh.

Backlog verifikasi visual CARTO di z12 mencakup Jakarta Timur dan Jatinegara. Irisan kotak teks terlihat saat memakai tile tiruan. Periksa dengan tile asli sebelum mengubah penempatan label.

Diagram PNG satu pin memakai gaya zoom 12 untuk garis saja. Lookup nama dan sakelar batas tidak memengaruhi penilaian. Geometri statis untuk cakupan berasal dari sumber yang sama. [Audit batas wilayah](docs/admin-boundaries.md) mencatat cara membangun ulang, sumber nama, celah cakupan, dan hasil uji.

## Komparasi dan berbagi

`src/lib/compare/shareUrl.ts` membaca parameter `m=rel|tj|tol|gabungan`, filter rel opsional `f` dan hingga lima parameter `p=lat,lon,nama` sebelum inisialisasi peta. Nama maksimal 24 karakter. Koordinat memakai representasi desimal asli JavaScript. Tautan tidak menyimpan skor atau poligon. Pengguna mengaktifkan sendiri sakelar zona TJ untuk memeriksa bonus. Parameter lokasi dikeluarkan dari Analytics. Aksi Hapus semua menghapus seluruh parameter `p` melalui `history.replaceState`.

`SharePanel` memilih hingga tiga pin terisi dari peta dan memberi huruf A–C sesuai urutan pilihan di peta. Hanya pilihan ini masuk tautan. `buildSummary` memakai laporan skor yang sama dengan peta. Untuk halte atau stasiun terdekat, poligon terkecil yang memuat pin menentukan zona. Di luar zona berbeda dari klaster tanpa data. Jarak dan pemenang terdekat selalu berdasarkan meter lurus, termasuk saat halte penentu skor TJ berbeda. Tabel dan `formatWhatsapp` membaca satu `ComparisonSnapshot`.

Saat masuk dari tautan TJ, aplikasi menunda jaringan rel sampai dibutuhkan. Dialog hanya meminta titik stasiun lewat `loadStations` atau memakai ulang indeks halte dari `createTjLoader`. Setelah 4,5 detik tanpa data pasangan, pengguna tetap dapat membagikan mode aktif. Cache memori menyimpan hasil yang berhasil. Workbox tetap menyimpan jaringan rel saat instalasi PWA.

### Kartu PNG

Dialog memuat `src/lib/compare/receipt/renderPng.ts` secara dinamis. Setelah font siap, `builder.ts` dan `layout.ts` mengukur teks, menyusun baris dan menentukan tinggi sebelum menggambar Canvas 1080 px. `themes.ts` menyimpan warna dan font. `diagram.ts` hanya dipakai untuk satu pin. Diagram memakai proyeksi lokal dengan faktor kosinus lintang, radius lurus, zona yang memuat pin, serta titik akses masuk tol lokal jika tersedia. Tidak ada tile atau permintaan data arteri dari pembuat kartu.

Renderer menyiapkan File PNG selama dialog terbuka. Unduh PNG selalu memakai `<a download>`, termasuk pada desktop yang mendukung Web Share. Bagikan PNG memerlukan `(pointer: coarse)`, `navigator.share` dan `navigator.canShare({ files })`. Jika berbagi gagal, aplikasi mengunduh berkas kecuali pengguna membatalkan. Jalankan `python tests/share_ui.py` pada Vite preview port 4173 untuk memeriksa kedua jalur.

Batas 24 karakter hanya berlaku untuk nama manual. Kartu mempertahankan nama lengkap halte atau stasiun, memakai nama pengganti akses tol bila perlu dan menampilkan batas zona OSM dengan tanda ≤. Keterangan bawah memuat batasan data, tanggal dan sumber peta.

Aturan `*.geojson text eol=lf` di `.gitattributes` menjaga byte GeoJSON saat checkout Windows. Perubahan LF ke CRLF akan membuat SHA-256 halte berbeda dari `stops_sha256` dalam data zona TJ.

## Lapisan per pin

`src/main.tsx` memberi setiap pin terisi ID lokal yang tetap saat pin bergerak atau bertukar posisi. Huruf A–E dan warna mengikuti posisi dalam daftar. Tautan dan Favorit tetap menyimpan koordinat dan label tanpa ID tampilan.

`src/lib/pinLayers.ts` mengelola satu `L.LayerGroup` per ID di `layerGroupByPinId`. Tiap pane berbagi satu Canvas noninteraktif. Radius dan zona berada di bawah jaringan, garis penghubung di atasnya. Saat fokus berpindah, Leaflet memakai ulang geometri, menebalkan garis pin aktif dan menggambarnya paling atas. Label jarak tetap mengikuti satu pin agar mudah dibaca.

Sakelar **Tampilkan zona semua pin** awalnya aktif. Jika mati, hanya pin aktif yang menampilkan radius atau zona OSM. Saat slot aktif masih kosong, zona mengikuti pin terisi pertama seperti laporan. Semua garis tetap terlihat sesuai mode dan filter. Pergantian filter, perpindahan pin dan penghapusan membersihkan geometri yang tidak terpakai. Beralih ke Satu lokasi melepas grup selain A. Renderer dilepas saat pane tidak lagi dipakai.

## Zona jalan kaki dari stasiun aktif

Transit (Kereta) dan Kereta + Tol memuat zona rel saat laporan pin memiliki stasiun terdekat. Tol tidak memulai unduhan. Beralih sebentar ke Tol mempertahankan permintaan yang sudah berjalan dan indeks di memori. `src/lib/isochrones.ts` memeriksa tipe geometri, batas koordinat Jabodetabek, penutupan cincin, ID stasiun dan tiga radius unik sebelum membuat indeks. Menutup semua pin lalu menaruh pin lagi mencoba ulang pemuatan yang gagal.

`src/lib/walkingStatus.ts` menyatukan keputusan untuk banner, detail dan `buildSummary` (tabel, WhatsApp dan PNG). Selama pemuatan, status masih menunggu. Kesalahan jaringan, HTTP, HTML atau validasi menjadi satu status gagal karena komponen menerima `null`. Setelah data siap, kualitas ring 1.200 m didahulukan. Lalu, bila titik stasiun dan pin sama-sama di luar zona dan jarak lurus tidak melebihi `snapMeters + 28` m, laporan menjelaskan jarak ke ruas akses. Barulah cakupan pin dan kemungkinan memutar untuk pin dekat (≤800 m) menentukan keterangan. `fallbackSnap` menambahkan informasi ruas pengganti. Jarak dan menit langsung tetap berasal dari `analyze`.

`WalkingReport` membandingkan jarak lurus dengan zona terkecil yang memuat pin untuk stasiun terdekat sesuai filter. Kolom berdampingan dan angka tabular memudahkan pembacaan. Kolom bertumpuk jika lebar isi di bawah 260 px. Uji titik dalam poligon memperhitungkan lubang dan bagian terpisah. Pengguna bisa menampilkan tiga zona untuk masing-masing dari tiga stasiun terdekat per pin. Warna zona mengikuti pin saat membandingkan beberapa lokasi. Sakelar awalnya mati. Fokus akses masuk tol menyembunyikan lapisan sementara seperti `visiblePlan`. Jarak, waktu dan lingkaran 400/800/1.500 m di laporan lama, skor transit serta SAW tetap memakai perhitungan yang sama.

Saat zona aktif, peta menyembunyikan lingkaran jarak lurus dan label radius agar poligon mudah dibaca. Mematikan zona memulihkan lingkaran. Label garis putus-putus dan daftar stasiun menyebut estimasi lurus. Keduanya tetap memakai hasil `analyze`.

### Regenerasi lokal dengan Python 3.12

Jalankan dari akar repositori di PowerShell. Dependensi GIS hanya dipakai saat pembuatan data dan pengujian.

```powershell
python -m venv tmp/osm/venv
$py = ".\tmp\osm\venv\Scripts\python.exe"
& $py -m pip install -r scripts/requirements-osm.txt
if (!(Test-Path tmp/osm/walking.sqlite)) { & $py scripts/fetch-osm-walk.py }
& $py tests/test_walk.py -v
& $py scripts/build-walk-isochrones.py
& $py scripts/validate-walk-isochrones.py
```

1. Sumber [Geofabrik Jawa](https://download.geofabrik.de/asia/indonesia/java.html) berasal dari [© OpenStreetMap contributors, ODbL 1.0](https://www.openstreetmap.org/copyright). `walk-isochrones.geojson` memakai ekstrak OSM **30 Desember 2026 pukul 21.21.26 UTC**. Skrip memakai ulang `tmp/osm/java.osm.pbf` jika tersedia. Saat mengganti ekstrak, arsipkan PBF lama, tempatkan PBF yang sesuai di jalur tersebut dan jalankan ulang `scripts/fetch-osm-walk.py` meskipun `walking.sqlite` sudah ada. Cocokkan `snapshot` hasil build dengan `scripts/dataset-manifest.json` sebelum rilis.
2. Pyosmium membaca simpul dan way. Indeks R-tree di SQLite menyimpan way yang memotong batas seluruh stasiun ditambah 3 km. Filter di `walk_network.py` mengecualikan jalan tol, busway, konstruksi, rencana dan larangan pejalan kaki. Jalan privat atau tertutup memerlukan izin eksplisit bagi pejalan kaki. Trunk memerlukan izin atau trotoar. Hanya ID simpul yang sama menyambung ruas. Persilangan gambar jalan tidak membuat simpul.
3. Builder membaca SQLite dalam jendela sekitar 2,8 km ke setiap sisi stasiun. `walk_barriers.py` membaca PBF lokal dengan snapshot yang sama untuk membuat indeks penghalang terpisah di `tmp/osm/snap-barriers-v2.json`. Builder berhenti jika PBF dan cache yang sesuai sama-sama tidak tersedia. Tidak ada unduhan dalam builder.
4. Pada UTM 48S, bila proyeksi terdekat berada di komponen dengan kurang dari 500 simpul, builder membandingkan komponen dalam jangkauan 150 m. Kandidat pengganti harus punya setidaknya 50 simpul dan empat kali ukuran komponen awal. Aturan ini menangkap komponen Lebak Bulus yang berisi 310 simpul sambil mempertahankan jaringan yang sudah besar. Pemilihan mengutamakan komponen terbesar yang memenuhi syarat, lalu proyeksi terdekat. Garis dari stasiun dan dari snap lama ke proyeksi baru harus bebas dari sungai, kanal, aliran air, batas perairan, tol, motorway, ramp, dinding dan pagar yang terpetakan. Lihat [audit 19 stasiun](docs/walk-snap-audit.md).
5. Hanya ruas terpilih yang dibagi. Dijkstra mulai di proyeksi dan menginterpolasi kedua ujung ruas pada batas 400, 800 dan 1.200 m. Waktu 5, 10 dan 15 menit memakai 80 m/menit. Jarak dari stasiun ke proyeksi disimpan terpisah sebagai `snapMeters`. Setiap zona menyimpan `fallbackSnap` dan luas aktual `areaM2`. Jika proyeksi berpindah, `originalSnapMeters` menyimpan jarak awal.
6. Zona menggabungkan buffer 28 m di sepanjang ruas terjangkau. Lubang di bawah 25 m² dibersihkan. Penyederhanaan menjaga topologi dengan toleransi 9 m atau 10 m bila ukuran mencapai 2,6 MB. Bila buffer asli terpisah dari sebuah ruas sungai, pemotongan tepi mencegah hasil penyederhanaan melewati sumbu ruas tersebut. Jarak pengaman mengecil dari zona dalam ke luar untuk mengakomodasi pembulatan lima desimal. Builder memeriksa inklusi penuh, mengurutkan hasil menurut ID dan radius, lalu membatasi berkas di bawah 2,6 MB. Lebar buffer masih dapat menjangkau penghalang sempit yang bersinggungan dengan buffer asli.
7. Validator memeriksa 378 geometri isokron rel (tiga radius per stasiun untuk 126 stasiun), metadata, luas, inklusi dan titik Condet Utara [106.85750, -6.264298]. Ketiga zona Pasar Minggu Baru juga harus terpisah dari seluruh sumbu sungai dalam `tests/fixtures/ciliwung-pasar-minggu.geojson`. Fixture ini memuat empat way Ci Liwung dari ekstrak 22 Desember 2026 pada batas [106.837, -6.278, 106.865, -6.250]. Sukatani merupakan titik kelurahan OSM 6448184045 sehingga diagnostik lokal hanya menghitung jarak titik itu ke ruas.

Laporan memberi peringatan bila jarak proyeksi di atas 150 m, jumlah simpul terjangkau di bawah 250 atau luas zona 1.200 m di bawah 400.000 m². Ambang ini membantu pemeriksaan manual. Zona kecil bisa muncul pada jaringan yang jarang. Untuk data terbatas atau pin dekat stasiun yang titiknya di luar zona, laporan menjelaskan ketidakpastian tanpa menyimpulkan perjalanan pasti lebih dari 1.200 m.

### Pengawasan zona rel di CI

`scripts/validate-walk-isochrones.py` membandingkan ring 1.200 m untuk setiap ID dengan `tests/fixtures/walk-v8.4.0.csv` (126 stasiun, fallback 0/1). CI memberi peringatan jika proyeksi ≥140 m, perubahan jarak absolut >25 m, status fallback berganti, luas turun >30% atau simpul turun >40%. Angka ini ambang pengawasan awal dan belum dikalibrasi dengan riwayat OSM. Halim memicu peringatan 149,22 m pada data acuan. Tinjau penyebabnya sebelum memperbarui acuan.

Poligon tidak valid, pelanggaran inklusi dan pelanggaran batas Ciliwung tetap menggagalkan validasi. Tes graf di `tests/test_walk.py` menggagalkan CI jika fallback menyeberangi penghalang pada kasus uji. GeoJSON akhir tidak menyimpan ruas proyeksi dan seluruh penghalang untuk mengulang pemeriksaan itu di semua stasiun.

## Data rencana JUTPI 3

[Audit dan format impor](docs/jutpi3/README.md) berada di luar aplikasi. Skrip Node membaca katalog lokal dan GeoJSON WGS84 dengan jenis sumber serta status verifikasi per fitur. Parser memisahkan visibilitas awal, kebutuhan pemeriksaan stasiun dan peringatan koordinat. Hasil kompilasi ketiga tier masuk ke public dan cache PWA. Katalog dan overlay tidak menjadi input SAW, peringkat atau perhitungan akses.

## v7.0.0

Jangkau — Peta Akses Jabodetabek adalah nama tampilan di web dan manifest PWA. Nama paket `transit-scope`, basis data `transitscope`, kunci penyimpanan dan ikon tetap sama. Unduhan memakai nama `Jangkau-SAW.csv` dan `jangkau-favorit.json`.

Empat label kategori kini memakai bahasa sehari-hari dengan ambang yang sama. Untuk 3–5 pin, tabel mempertahankan empat kolom. Baris terbuka menampilkan tiga indikator di bawah label. Transit, Tol dan jarak Arteri dapat berpindah baris di layar sempit.

### Cakupan Commuter Line Basoetta

Ekspor Overpass Turbo lokal `scripts/basoetta-osm.geojson` dari commit `e15fb95` (23 Desember 2026, 03.11 UTC, © OpenStreetMap contributors, ODbL) memuat [Bandara–Bogor](https://www.openstreetmap.org/relation/17675694) dan [Bogor–Bandara](https://www.openstreetmap.org/relation/17675695). Kedua arah membentuk satu koridor KRL `basoetta`. Manggarai–Bandara merupakan bagian koridor ini. Ekspor tidak mencantumkan relasi terpisah yang berawal di Manggarai. Git mengabaikan salinan mentah setelah ekstraksi.

Urutan pemberhentian mengikuti posisi anggota kedua relasi. Tujuh stasiun menggunakan ID dan koordinat jaringan aktif yang sudah ada, yaitu Bogor, Depok Baru, Manggarai, BNI City, Duri, Rawa Buaya dan Batuceper. Titik berhenti arah berlawanan di sekitar BNI City mengapit titik stasiun yang ada. Jangkau menggabungkan pasangan itu di BNI City. [Node 10246792254](https://www.openstreetmap.org/node/10246792254) menambahkan stasiun Bandara Soekarno-Hatta. Tujuh simpul bersama berstatus transit, termasuk Bogor, Depok Baru dan Rawa Buaya. Semua layanan ini tetap menggunakan satu moda KRL untuk skor keragaman. Karet bergabung dengan BNI City sehingga urutan Cikarang menjadi Tanah Abang, BNI City, Sudirman. Jaringan aktif berisi 126 stasiun dan 12 lintasan.

Geometri memakai komponen utama relasi 17675694 dalam urutan terbalik karena jalurnya paling dekat dengan titik Duri yang ada. Garis berhenti di node bandara. Komponen pendek yang menelusuri ulang jalur di Duri dikeluarkan. Penyederhanaan Douglas–Peucker per ruas antarstasiun memakai toleransi 0,000025 derajat dan mempertahankan setiap simpul stasiun. Penyesuaian ke titik bersama menghasilkan selisih maksimum sekitar 38 m dari geometri sumber yang dipotong di stasiun bandara.

`MapView` menggambar seluruh garis Basoetta setelah rel reguler, termasuk ruas Batuceper–Bandara. Garis navy `#1E3A8A` selebar 3 piksel tanpa tepi putih menjaga jalur KRL di bawahnya tetap terlihat. Legenda dan panel stasiun memakai warna yang sama melalui `colorFor`. Tooltip membaca jalur aktif terdekat saat kursor bergerak atau pengguna mengetuk peta. Klik tetap diteruskan untuk memasang pin.

Alamat produksi Jangkau adalah [jangkau-jabodetabek.vercel.app](https://jangkau-jabodetabek.vercel.app/).

## Jaringan rel dan alur laporan

1. Saat aplikasi dibuka, `src/lib/network.ts` mengambil dua FeatureCollection dari `public/data/`. Point stasiun menyimpan koordinat [lon, lat], ID, nama, kota, wilayah, moda, koridor, status hub dan tetangga per koridor. LineString menyimpan urutan ID stasiun dan geometri rel.
2. Aplikasi mengindeks stasiun dan lintasan menurut ID. `scripts/validate-geojson.mjs` memeriksa skema, keunikan, batas geografis, urutan titik pada garis, hubungan dua arah, moda dan tetangga. Jalankan validator sebelum build.
3. `src/main.tsx` menyimpan array hingga lima pin beserta label, slot aktif, mode serta filter. Memoisasi membatasi analisis ke perubahan jaringan, pin, mode atau filter. Pan dan zoom diproses di `src/MapView.tsx`.
4. `src/lib/scoring.ts` menyaring stasiun berdasarkan moda aktif. Turf menghitung jarak lurus dan lingkaran 400, 800 dan 1.500 meter. Fungsi analyze mengurutkan jarak, mengambil tiga stasiun terdekat dan membulatkan waktu jalan kaki ke atas pada 80 meter per menit.
5. Skor menggabungkan kedekatan (60), jumlah moda unik dalam 1.500 meter (25) dan akses hub dalam radius itu (15). Fungsi compare menentukan pemenang dan selisih. Estimasi tidak memperhitungkan hambatan fisik.
6. Leaflet mengubah urutan koordinat untuk tampilan dan memakai preferCanvas untuk jalur, lingkaran dan garis penghubung. `src/lib/railColors.ts` memetakan koridor dan cabang ke warna operator.

`stationRoutes` menyatukan akhir `cikarang-senen` dan awal `cikarang` di Kampung Bandan hanya untuk panel stasiun. Di Jatinegara, jalur utama punya dua tetangga sehingga cabang tetap terpisah. Tanpa keterangan terminus, panel menulis “Akhir segmen” untuk sisi tanpa tetangga.

### Skor Transit

`src/lib/scoring.ts` menerima koordinat GeoJSON dalam urutan [bujur, lintang]. Filter memilih stasiun yang memiliki setidaknya satu moda aktif. Hanya moda aktif yang menambah keragaman. Jarak Turf dibulatkan ke meter terdekat sebelum pengurutan dan penilaian.

| Komponen | Perhitungan |
| --- | --- |
| Kedekatan | 60 poin hingga 400 m. Dari 401–800 m nilainya 59–45, dari 801–1.500 m nilainya 44–20, lalu dari 1.501–3.000 m nilainya 19–0. Interpolasi linear dengan pembulatan di setiap rentang. |
| Keragaman | 0, 10, 18 atau 25 poin untuk 0, 1, 2 atau minimal 3 moda dalam 1.500 m. |
| Simpul transit | 15 poin sekali jika ada stasiun dengan `is_hub` dalam 1.500 m. |

Skor 85–100 berarti Sangat baik, 70–84 Baik, 45–69 Cukup dan sisanya Terbatas. `compare` mengembalikan selisih absolut dan pin pemenang, atau pemenang kosong jika seri. Perbandingan memerlukan dua laporan dengan stasiun terdekat. Tanpa moda aktif, panel meminta pengguna mengaktifkan moda rel dan skor gabungan tidak dihitung.

### Zona jalan kaki TJ

`closestPlatform` menyimpan jarak minimum dan peron yang sesuai, mempertahankan urutan awal jika seri. Jika klaster hilang atau kosong, fungsi mengembalikan `undefined`. Daftar zona terdekat melewati klaster itu dan laporan transit tetap menampilkan koridor tanpa menebak nama halte. Keterangan poligon gabungan memakai nama fasilitas bersama atau jumlah peron. Peta tetap menampilkan paling banyak tiga klaster dalam 1.200 m.

`hybrid` berarti setidaknya satu pemeriksaan bonus memakai zona. Status halte penentu skor memakai ID klaster pemenang sendiri. `lookup` mengembalikan poligon terkecil yang memuat pin, `null` di luar semua ring, atau `undefined` bila klaster tanpa zona. Indeks menyimpan alasan `skipped_euclidean` yang lolos validasi untuk membedakan kegagalan pembuatan dari halte di luar cakupan. `bonusZone` tetap mengembalikan `true`, `false` atau `undefined`. Pada pin uji Tugu Proklamasi, skor berubah dari 60 ke 37 saat zona aktif, sedangkan peron pemenang dan poin jarak tetap sama.

GeoJSON TJ belum memuat luas dalam m². Tes Python mengukur tiga ring Mambo di UTM 48S (masing-masing 2.893 m²). Kedua peron berada di luar zona dan skor pada tiap peron tetap 90. Penambahan metadata luas untuk evaluasi kualitas menunggu v8.5.0. Browser tidak menghitung luas metrik atau menerapkan penalti otomatis.

Untuk `tj-isochrones.geojson`, kita mempertahankan snapshot OSM `2026-12-22T21:21:12Z`. Berkas ini memuat 897 zona untuk 299 klaster. Sebanyak 16 klaster lain memakai jarak lurus karena proyeksi ke jaringan jalan tidak aman.

Skrip memilih klaster dan titik awal dari `tj-stops.geojson`. Fungsi `walk_network.bounds()` memakai koordinat `stations.geojson` untuk menentukan batas indeks OSM. Hasil `bounds()` dan SHA-256 `tj-stops.geojson` identik sebelum dan sesudah pembaruan LRT Jakarta fase 1B. Semua halte terpilih tetap berada dalam cakupan indeks.

`scripts/build-tj-isochrones.py` mendukung pilot lokal dan produksi berdasarkan data halte aktif. Setelah union per klaster dan radius, `scripts/tj_isochrones.py` menghapus lubang di bawah 2.500 m² dalam UTM 48S. Proyeksi EPSG:32748 memakai meter, bujur 102°–108° BT dan lintang 80° LS hingga khatulistiwa. Di luar batas itu generator berhenti agar proyeksi lokal dipilih ulang. Validator memeriksa hasil serialisasi sebelum mengganti berkas. Lihat [panduan build dan rollback](docs/tj-isochrone-plan.md).

Sakelar **Zona jalan kaki TJ** di laporan memuat `src/lib/tjIsochrones.ts` secara dinamis. Indeks memeriksa SHA-256 data halte dan anggota setiap klaster. Seleksi produksi mencakup 248 klaster BRT terverifikasi, 29 klaster lain dengan minimal dua rute Transjabodetabek yang boleh dinaiki dan 38 klaster yang mempertahankan zona setelah reklasifikasi Non-BRT. Untuk pengecualian ini, `select_hubs` di Python dan `productionClusters` di TypeScript memeriksa ID peron tunggal dan koordinat terhadap `scripts/tj-retained-clusters.json`. Seleksi pilot tetap terpisah. Rute regional dikenali dari halte yang hanya melayani tier tersebut. Setiap klaster membutuhkan tiga radius atau alasan pengecualian eksplisit. Canvas `tjZones` menggambar maksimal sembilan poligon per pin. Mematikan sakelar atau keluar dari mode TJ membatalkan permintaan dan melepas Canvas. Data yang sudah valid dapat dipakai kembali selama sesi. Poin jarak tetap Euclidean. Hanya keragaman dan transit yang mendapat pemeriksaan tambahan di klaster dengan zona valid.

### Mode TransJakarta saja

Kedua builder memakai pemetaan `NONBRT_CODES` di `scripts/gtfs_to_geojson.py`. Kunci asli menghubungkan tabel GTFS saat impor. Pada keluaran, S21, S22 dan D21 menjadi 1X, 7X dan 8P. Layer bus memakai kode baru pada ID rute, nama pendek, referensi halte dan awalan ID lintasan yang memuat kode lama. Builder skor memeriksa deskripsi asli sebelum mengelompokkan ketiga rute sebagai `non_brt`. Perubahan kelompok memerlukan seleksi ulang klaster zona serta pembaruan `stops_sha256` dan manifest.

Di tab Transit, `src/main.tsx` membuka Kereta kecuali saat menerima tautan TJ yang valid. Kedua mode membaca koordinat pin yang sama. Mode TJ menyembunyikan penanda, garis, zona jalan kaki dan hotspot rel tanpa mengubah pilihan moda. Tol, Gabungan dan SAW tetap memakai masukan semula. Beralih ke Tol atau Gabungan mengakhiri mode TJ.

`src/lib/tj.ts` memulai permintaan GeoJSON dan impor dinamis `src/tj-scoring.js` saat TJ pertama kali dipilih. Pemanggilan bersamaan berbagi satu promise. Indeks tetap tersedia selama sesi halaman. Kegagalan mengosongkan promise agar pengguna dapat mencoba lagi. `src/TjReport.tsx` mengabaikan hasil yang terlambat setelah pengguna kembali ke rel. `src/main.tsx` membalik koordinat GeoJSON menjadi lintang, bujur untuk `score()` dan membagikan hasil per pin ke panel dan peta.

Canvas `tjAccess` berada di atas titik halte dan di bawah pin. Setiap pin terisi memiliki lingkaran 1.200 m dan tiga penghubung. `tjConnections` mendahulukan pemenang lalu memilih ID terdekat yang berbeda. Garis pertama utuh dan dua lainnya putus-putus. Halte di luar batas memakai abu-abu, termasuk halte terdekat jika tidak ada pemenang. Peta mengambil koordinat asli anak dari indeks dan memperbarui sasaran tooltip ketika pin atau mode berubah.

Untuk pin aktif, `tjLabels` di `src/MapView.tsx` menempatkan pil jarak di tengah setiap penghubung sepanjang minimal 55 piksel jika ruang tersedia. Pil halte penentu skor mendapat prioritas. Label radius 1.200 m dapat muncul mulai zoom 13,5.

Panel memakai data titik dalam indeks untuk menampilkan peringatan peron. Lapisan pemeriksaan opsional di `src/MapView.tsx` memakai Canvas noninteraktif pada area yang terlihat dan dilepas ketika pengguna menonaktifkan lapisan atau keluar dari mode TJ. [Metodologi TJ](docs/tj-methodology.md) merinci bobot fasilitas dan batas estimasi jarak lurus.

Jalankan `node scripts/validate-tj-data.mjs` untuk memeriksa data. Setelah build, jalankan `python tests/tj_ui.py` dengan Playwright dan Chromium terhadap server preview di port 4173. Tes memeriksa penggunaan ulang indeks, pemulihan rel, kegagalan permintaan, cache dan pemuatan ulang offline.

## Hotspot akses rel pada canvas radial

Hotspot Akses awalnya mati. `Hotspot.tsx` menggambar gradasi radial di sekitar stasiun yang jangkauannya memotong layar. Canvas memakai seperempat resolusi tiap sumbu dan cadangan 96 px untuk pergeseran kecil. `src/lib/hotspot.ts` melewati skor nol dan membatasi radius pada jarak terakhir dengan `distanceScore` positif.

Warna menunjukkan perkiraan akses dari skor di stasiun. Saat pengguna mengarahkan kursor, `analyze` menghitung skor di titik itu untuk semua moda di `network.modes`. Hanya laporan pin yang mengikuti filter pengguna. Intensitas warna berasal dari gradasi yang dapat bertumpuk, sehingga warna saja tidak memberikan skor numerik. Canvas meneruskan klik ke peta. React mengubah atribut `data-hotspot` agar kelas bawaan Leaflet tetap utuh. Filter hanya berlaku pada `.osm-tiles`. Pane hotspot memakai `mix-blend-mode: multiply` agar warna menyatu dengan peta dasar. Opasitas seluruh pane dibatasi setelah gradasi bertumpuk. Nilainya 0,42 hingga zoom 12, turun linear hingga 0,24 pada zoom 15 dan tetap di sana.

Skor di stasiun disimpan sementara berdasarkan ID. `moveend` dan `resize` memicu pemeriksaan batas. Bila zoom tetap dan layar masih di dalam area yang sudah dilukis, Leaflet cukup memindahkan canvas. Jika tidak, komponen menghitung ulang skala meter per piksel dan menggambar ulang. Menonaktifkan hotspot melepas canvas, tooltip dan pendengar peristiwa.

## Edge Auto-Pan

Pada desktop tanpa layar sentuh, `edgePan.ts` memakai `requestAnimationFrame` dan `panBy` di tepi 32 px. Gerakan berhenti saat kursor meninggalkan peta, masuk panel, membuka dialog atau mulai menyeret. Fitur membutuhkan lebar minimal 760 px, kemampuan hover dan pointer presisi. Kecepatan tiap sumbu meningkat dari 60 hingga 300 px/detik saat kursor mendekati batas. Setiap frame membatasi interval waktu hingga 40 ms dan menyimpan sisa perpindahan subpiksel. Saat `data-edge-pan` aktif, `MapView` menunda pembaruan marker 80 ms untuk mengurangi render berulang.

## Indeks spasial dan pengukuran peta

Grid arteri mengindeks garis menurut kotak setiap segmen. Pencarian memakai jendela 0,008° lalu 0,04°. Jarak terbaik harus lebih kecil daripada batas bawah jarak ke luar jendela pada bidang lokal. Jika syarat itu gagal, aplikasi memeriksa semua garis.

Grid halte TJ menyimpan klaster di setiap sel yang memuat peronnya. Aplikasi mempertahankan urutan klaster untuk jarak seri. Di sekitar Jabodetabek, kotak ±0,02° memuat lingkaran 2 km. Jika radius skor melebihi batas itu atau tiga halte terdekat belum terbukti berada di dalamnya, pencarian memakai seluruh jaringan.

Cache menyimpan hingga 32 koordinat tanpa pembulatan per fungsi. Referensi data baru mengganti indeks dan cache. Perubahan filter rel, opsi skor TJ atau fungsi zona juga mengganti cache terkait. Jalankan `node scripts/benchmark-pins.mjs` dari root dengan Node 24 dan commit `90deedf` tersedia di Git untuk membandingkan median waktu per geseran setelah pemanasan.

Klik JUTPI menyaring kandidat pada grid piksel dunia. Filter atau perubahan zoom memperbarui indeks. Jarak layar menentukan hasil akhir. Satu ResizeObserver per komponen marker memantau label dan panel. Untuk dua hingga lima pin, posisi huruf bergeser mengelilingi ujung pin tanpa mengubah titik analisis.

### Label rel dan pemilihan stasiun

`Markers` di `src/MapView.tsx` menempatkan nama stasiun pilihan lebih dulu, lalu stasiun terdekat menurut jarak dari pin aktif, simpul transit dan stasiun lain. Label jarak muncul mulai zoom 12. Nama stasiun biasa menunggu zoom 13,5 pada lebar di bawah 760 px dan 12,75 di layar lain. Hanya kandidat yang memenuhi syarat yang ikut memesan ruang bersama label akses tol dan radius.

Setelah Leaflet berhenti bergerak, `visibleLabels` memeriksa ukuran teks yang dirender dengan jarak bebas 4 px dari tepi layar, panel, penanda dan label sebelumnya. Pemeriksaan berulang saat ukuran berubah dan saat transisi lembar selesai. Keterangan jalur mencoba beberapa sisi titik penunjuk dan tetap tersembunyi jika tidak ada ruang.

Ketukan pada titik atau nama stasiun memakai pilihan yang sama dengan panel detail. Di ponsel, ketukan di peta membuka lembar ringkas agar nama pilihan tetap terlihat. Pengguna dapat membuka lembar penuh untuk melihat jalur dan stasiun tetangga. Ketukan pertama di area kosong menutup detail tanpa memindahkan pin. Sakelar **Label stasiun dan jalur** berlaku selama halaman terbuka. Mematikannya menyembunyikan nama, keterangan jalur dan angka jarak rel di peta. Titik tetap dapat dipilih dan filter moda tetap menentukan skor.

Jalankan `python tests/map_labels_ui.py` dengan Chromium pada preview produksi lokal untuk memeriksa sentuhan, penutupan detail, sakelar dan benturan label.

## Lapisan bus opsional

`routeMotion.ts` menghentikan gerak kamera sebelumnya. Untuk rute yang memotong area peta ditambah margin 10%, aplikasi memanggil `fitBounds` dengan durasi 0,45 detik. Untuk rute lebih jauh, `flyToBounds` memakai durasi 0,65 detik. Jika Leaflet masih menyelesaikan zoom CSS, hanya pilihan terakhir yang menunggu `zoomend`. Keduanya memakai ruang tersisa setelah panel dan batas zoom 16.

Sorotan dan garis bus lain berganti opasitas selama 200 ms melalui `requestAnimationFrame`. Kartu masuk selama 220 ms. Saat pengguna menutupnya, kartu dan sorotan memudar bersama tanpa mengubah posisi kamera. Preferensi pengurangan gerak menonaktifkan transisi kartu, perubahan opasitas bertahap dan animasi kamera.

Vite menyusun indeks ringkas dari metadata rute visual dan `boardable_routes` di `tj-stops.geojson`. Modul rute ikut precache agar pencarian kode tetap tersedia saat offline. `routeSearch.ts` menyatukan bentuk lintasan berdasarkan kode publik, mendahulukan kode persis lalu awalan dan nama. Dari 143 kode, 105 masuk skor dan 38 hanya untuk tampilan. Daftar 13 Royaltrans mengikuti [laporan data TJ](docs/tj-build-report.md).

Pencarian dan peta memakai data kategori yang sama melalui `useBusFeeds`. Pilihan rute menambahkan kategori bila perlu, meredupkan rute lain dan menggambar semua bentuk serta halte terkait di Canvas terpisah. `fitBounds` menyisakan ruang untuk panel dan lembar bawah. Kartu memakai `stop_id` untuk membedakan titik bernama sama. Data visual tidak memuat arah atau urutan perjalanan sehingga daftar halte diurutkan berdasarkan nama. Menutup kartu melepas sorotan dan mengembalikan laporan pin.

`routeContrast.ts` menghitung luminans relatif sRGB. Badge memakai teks dengan rasio kontras tertinggi antara biru gelap dan putih, atau hitam bila keduanya di bawah 4,5:1. Garis, titik dan badge berwarna terang memakai tepi gelap saat kontras terhadap putih kurang dari 3:1. Warna isi mengikuti `route_color`.

1. [Konverter GTFS](docs/GTFS.md) memisahkan BRT, Non-BRT dan Transjabodetabek, melewati JAK, memeriksa batas koordinat lalu membulatkannya ke lima desimal. Tiap kategori menyimpan bentuk dan relasi halte sendiri.
2. Setiap kategori (`brt`, `transjabo`, `nonbrt`) memiliki `bus-{kategori}-routes.geojson` berisi LineString dan `bus-{kategori}-stops.geojson` berisi Point. `route_ids` pada halte merujuk ke `route_id` pada rute atau `other_routes` untuk lintasan bersama. Vite mendeteksi setiap pasangan GeoJSON saat mulai. Sakelar awalnya mati dan hanya tersedia jika kedua berkas ada. Workbox mengecualikan bus dari precache. Setelah pengguna mengaktifkan kategori, `useFeed` memuat pasangan itu dan Workbox menyimpan respons dengan strategi NetworkFirst. Mematikan kategori membatalkan permintaan yang masih berlangsung.
3. `BusLayer` mempertahankan objek per kategori dan memperbarui halte menurut ID yang berubah. Pilihan rute aktif bertahan saat feed lain masuk. Komponen ini mengelola garis dan area interaksi transparan 14 piksel. Saat zoom melintasi 13 atau 15, grup halte diperbarui dan halte bersama digabung menurut `stop_id`. Sorotan lintas kategori mengikuti `route_id`. Pilihan klik tetap disorot saat kursor melewati rute lain. Halte BRT muncul mulai zoom 13 dan Transjabodetabek mulai zoom 15.
4. Garis, area interaksi dan halte menghentikan propagasi klik. `MapView` memakai klik kosong pertama untuk menghapus pilihan aktif. Data bus tetap di luar `loadNetwork()`, filter moda rel dan `analyze()`.
5. Koridor utama, pengumpan dan lintas kota berdiri sendiri. Garis pengumpan muncul mulai zoom 13 dan halte mulai zoom 15. Di bawah zoom 13 hanya garis dan area klik rute terpilih yang bertahan hingga pengguna menutup pilihan.

Sakelar grup membaca jumlah anggota aktif dari daftar datar `modes` dan `bus`. `lastActiveRail` dan `lastActiveTj` mengingat pilihan terakhir selama sesi. Tautan tetap memakai `f` untuk filter skor rel. Tidak ada kunci localStorage untuk lapisan. Menyembunyikan grup Kereta mempertahankan filter skor, label dan preferensi area. Pengguna dapat menampilkan lagi jaringan rel dalam mode TJ tanpa mengganti mode skor. Tombol Hanya ini memulihkan pilihan grup dan menyembunyikan lapisan lain.

## Overlay Rencana 2045

- `public/data/planned-lines.geojson` menyimpan LineString dan moda. `planned-stations.geojson` menyimpan Point dan ID koridor terkait. Validator memeriksa ID, geometri, batas wilayah, kecocokan titik dengan simpul garis, serta nilai persis `status`, `source` dan `disclaimer`. Simpul yang berimpit dengan stasiun aktif seperti Harjamukti cukup disimpan sebagai koordinat garis. Validator menolak status `planned` di berkas aktif.
- `scripts/jutpi3-network.mjs` menyelesaikan kedua ujung setiap segmen melalui 415 referensi di `docs/jutpi3/coordinates.json`. Generator menjaga lengkungan QGIS, membuang langkah nol dan memotong pengulangan di Pasar Senen. Sinkronisasi titik melindungi posisi koridor eksisting. Pemeriksaan GIS-02 menerapkan toleransi 1 m dan hanya mengecualikan L-19 serta PT-08 karena keduanya diposisikan manual pada trase usulan. Validator membandingkan regenerasi dengan berkas publik dan memeriksa dua peringatan Rangkasbitung.
- `App` meneruskan `visiblePlan = focus ? null : planned` ke menu, indikator dan peta. Fokus akses masuk tol menyimpan pilihan pengguna. Mengaktifkan jaringan saat fokus memulihkan pilihan tersebut. Tier 1 aktif saat pertama dibuka. Status melalui `aria-live` membedakan pemuatan, kegagalan dengan tombol coba lagi, pilihan kosong dan fitur yang tampil.
- `loadPlanned()` memeriksa koleksi, kunci unik, tipe geometri, koordinat WGS84, kode lin, tier, warna dan metadata sebelum menyimpan fitur. `MapView` membatasi pemuatan modul melalui Suspense dan error boundary lokal. Mematikan lapisan membatalkan permintaan dan melepas grup, renderer, popup serta pendengar kejadian.
- `JutpiLayer` memakai satu Canvas pada pane tersendiri (padding 0,5). Klik peta memilih geometri terdekat dalam 22 px agar urutan gambar tidak menentukan pilihan. Filter mempertahankan segmen dengan kunci yang sama dan titik dengan simpul, posisi serta anggota yang sama. Saat data dimuat, `routeGroups` mengindeks pasangan searah dan terbalik sekali. Filter hanya mengecek anggota yang terlihat.
- Satu pendengar `zoomend` mengatur detail. Di bawah zoom 12, garis 1,5 px dan titik kecil mengurangi beban gambar. Mulai zoom 12, tujuh pasangan yang tampil lengkap bergeser ±4 px, pola moda dan cincin koridor terlihat penuh. Garis dengan kontras di bawah 3:1 terhadap putih mendapat tepi gelap. Penjelajah mencari seluruh hasil filter, memasang 90 hasil per tahap dan melepas daftar saat ditutup.
- Vite memisahkan Leaflet agar browser dapat menyimpan kode peta secara terpisah. Workbox menyertakan chunk aplikasi dan modul JUTPI dalam precache. GitHub Actions menjalankan instalasi terkunci, validasi, tes, build, audit produksi dan Playwright Chromium pada push dan pull request.
- Penjelajah memakai daftar fitur yang sama dengan peta. Cari nama atau kode, pilih dengan tombol panah dan buka dengan Enter atau Spasi. Escape menutup dialog dan mengembalikan fokus. Klik dekat fitur memakai jarak layar 22 piksel. Popup memuat teks melalui DOM, menyimpan metadata di dalam details dan menghitung ruang dari panel, lembar bawah, menu serta kontrol peta saat dibuka atau tata letak berubah.
- `JutpiOptions` menampilkan legenda dan sakelar KRL, MRT, LRT serta KA Lokal/Trem. Semua moda 2045 aktif saat layer dibuka. `src/lib/planned.ts` memetakan kode lin ke moda, pola, ketebalan dan judul popup. Filter moda diterapkan sebelum pengelompokan simpul agar popup hanya memuat lin yang terlihat. LB memakai variasi garis panjang dan pendek KRL untuk membedakannya dari LT.
- Klik pada fitur usulan membuka popup tanpa meneruskan klik ke penempatan pin. Data usulan tidak masuk ke `loadNetwork()`, indeks pencarian, favorit atau dependensi memo laporan pin. `analyze()` di `src/lib/scoring.ts` hanya menerima koordinat pin, `network.stations` dan filter moda aktif.

## Akses masuk tol, jalan utama dan indeks Kereta + Tol

Vite membentuk `ROAD_FILES` dari keberadaan `public/data/toll-gates.geojson` dan `public/data/arterial-roads.geojson` saat server mulai atau saat build. Setelah perubahan ketersediaan berkas, mulai ulang Vite atau buat build baru. Lihat [panduan persiapan data](docs/TOLL_AND_ARTERIAL.md) untuk skema, kueri dan pemeriksaan QGIS.

* `python scripts/build-toll-access.py --production` membaca `tmp/osm-tol-raw.json` dan menulis hanya akses `entry` dan `both` ke `public/data/toll-gates.geojson`. SAW menghitung semua titik dalam berkas itu. Penelusuran mengikuti arah ramp hingga 4.000 m atau 60 way. Node dalam `scripts/toll-exclusions.json` memutus jalur. `scripts/toll-name-overrides.json` mengatur nama dan status verifikasi tanpa mengubah `gate_names`. Setelah regenerasi, sesuaikan jumlah fitur, waktu snapshot dan SHA-256 di manifest.
* Untuk memperbarui nama tanpa membangun ulang jaringan, jalankan `python scripts/build-toll-access.py --refresh-names`. Kedua mode memakai override berdasarkan `osm_ref` terlebih dahulu. Tanpa override, satu nama gardu yang valid dari `gate_names` menjadi label dengan awalan `Toll Gate` diseragamkan menjadi `Gerbang Tol`. Nama simpang, tujuan dan kedekatan titik tidak menentukan nama gardu. Perbarui SHA-256 di manifest bila hasilnya berubah.
* `gateLabel` di `src/lib/saw.ts` memakai nama terkurasi, kemudian nama jalan dengan awalan “Akses masuk · ”, lalu “Akses masuk tol tanpa nama”. Referensi OSM dan petunjuk tujuan tidak ditampilkan. Dari 79 fitur tanpa nama, 78 memakai nama jalan. Titik `toll-access-11100962830` tidak memiliki keduanya. Akses masuk dimulai di jalan umum dan bisa mendahului gardu pembayaran.
* `nearestGates` memberi nomor sementara untuk label yang sama dalam tiga hasil terdekat per pin. Nomor mengikuti urutan jarak dan tidak mengubah data asal. Tabel, WhatsApp dan PNG mengambil nama yang sama dari hasil tersebut. `src/lib/distance.ts` menampilkan meter sampai 999 m, kemudian kilometer dengan maksimal satu angka desimal. Perhitungan dan kolom meter CSV tetap memakai data numerik.
* `src/lib/gateDisplay.ts` mencocokkan referensi koordinat dari `nearestGates` dengan ID fitur. Hanya pasangan Kosambi 2 timur `7946410271` dan `13962275667` yang berbagi judul Jl. M. Husni Thamrin ketika berurutan di daftar dan label peta. Setiap akses tetap memiliki jarak dan tautan Rute sendiri. Node `12254426164` tampil terpisah di Jl. Raya Kosambi Barat. Nama jalan lokal merupakan keterangan UI. Tooltip individual, skor, laporan bagikan dan CSV tetap memakai data asli.
* Kedua sakelar awalnya mati. Di Transit, menaruh pin, membuka tautan rel atau membagikan lokasi tidak meminta data jalan. Tab Tol meminta `toll-gates.geojson`. Kereta + Tol meminta berkas itu dan `arterial-roads.geojson`. Aturan yang sama berlaku saat tautan langsung memilih tab. Setiap sakelar peta hanya meminta berkas lapisannya. `inArea` tetap memeriksa titik tanpa menunggu jaringan.
* Berkas yang absen tidak memicu permintaan. Permintaan yang tidak diperlukan lagi dibatalkan dengan AbortController. Hasil yang berhasil dimuat tetap tersedia dalam memori komponen. Selama pemuatan, panel menampilkan status. Data kosong atau gagal dimuat menghasilkan pemberitahuan dan nilai kosong, sehingga ketiadaan data tidak berubah menjadi skor nol.
* `src/main.tsx` mengurutkan tiga akses masuk tol terdekat per pin. Hanya akses pertama menentukan skor. Tombol × di Tol dan Gabungan menghapus pin beserta laporannya. Satu lokasi memakai pin A. Bandingkan memakai dua sampai lima pin. `src/AccessIndex.tsx` dan `src/MapView.tsx` menerima hasil yang sama, termasuk nama, koordinat, jarak dan skor. Perubahan bobot tidak memicu pencarian ulang.
* Untuk pin aktif, `placeLabel` di `src/MapView.tsx` berbagi ruang antara nama stasiun dan akses tol. Jika dua ujung garis berjarak kurang dari 40 piksel, label akses terdekat didahulukan. Bila ujung pertama di luar layar atau terlalu padat, label juga bisa mengikuti garis ke tepi peta. Di ponsel, lebar label maksimal 120 px menyisakan ruang di samping kontrol zoom. Peta menghitung ulang ruang saat pengguna menggeser atau memperbesar peta.
* Leaflet membalik koordinat untuk tampilan. Grup tiap pin memuat hingga tiga garis putus-putus noninteraktif dan satu cincin per titik akses. Tautan Rute membuka Google Maps dengan koordinat asal dan tujuan. Garis dan cincin akses tol hilang saat inspector terbuka atau pengguna kembali ke Transit. Sakelar Akses masuk tol mengatur semua titik akses secara terpisah.
* Ikon akses di pane 455 dan contoh pada legenda memakai `src/toll-gate.svg`. Ukurannya 14 px, lalu 20 px mulai zoom 13. Pada layar sentuh targetnya 44 × 44 px. Klik marker diteruskan ke peta agar pemilihan pin dan informasi ruas tetap bekerja.
* Fokus akses masuk tol menyembunyikan lapisan lain sementara. Aksi Hanya ini mengaktifkan jalan dan tol, mematikan bus, hotspot serta rencana dan menyembunyikan rel dengan mempertahankan filter skor. Pemilih peta dasar berada di luar daftar yang bergulir.

### Perbandingan dan koreksi arteri

`src/AccessIndex.tsx` menampilkan skor akhir, predikat, skor Kereta dan Tol serta kedua jarak pada ringkasan satu atau dua pin. Untuk tiga hingga lima pin, skor komponen dan jarak mengikuti pin aktif di tabel. Ketiga profil memakai satu baris tombol dengan urutan bobot Kereta/Tol. Nama profil dan rasio aktif tetap terlihat saat panel ringkas. Tombol **Atur bobot sendiri** membuka penggeser 0–100. Nilai `t` di luar preset tampil sebagai Custom dengan kedua persentase di laporan lengkap. Memilih **Seimbang** mengembalikan 50/50.

Dua pin mempertahankan tampilan berdampingan. Untuk 3–5 pin, `src/Ranking.tsx` memakai `rankAlternatives` sesuai indeks aktif. Urutan pin memecah seri secara stabil. Tabel hanya muncul setelah skor indeks aktif tersedia untuk semua pin. Memilih baris mengaktifkan pin dan membuka indikator. Drawer dan CSV menggunakan data SAW yang sama, termasuk bobot dan skor sebelum koreksi. CSV menggunakan UTF-8 dengan BOM, pemisah titik koma dan desimal koma.

`arterialLines` menyaring kelas OSM trunk dan primary. `nearestArterial` memproyeksikan pin ke tiap segmen pada bidang lokal dan membatasi proyeksi ke kedua ujungnya. Faktor 1 berlaku hingga 250 m, lalu turun linear hingga 0,75 pada 2.000 m dan tetap di sana. Tanpa ruas yang memenuhi syarat, jarak bernilai null dan faktor tetap 1.

### Perhitungan di `src/lib/saw.ts`

`nearestGate` mencari minimum jarak Euclidean pada bidang lokal. Selisih bujur dikalikan kosinus lintang rata-rata. Panjang vektor sudut dalam radian dikalikan radius bumi 6.371.008,8 m. Panel membulatkan jarak ke meter. `tollScore` memakai jarak sebelum pembulatan dan menghitung `round(100 × max(0, 1 − jarak / 5000))`. Proksi ini mengabaikan jaringan jalan, arah akses dan kemacetan.

`weights` membulatkan dan membatasi persentase Transit pada 0–100. Persentase Tol adalah sisanya. Fokus kereta memakai 70/30, Seimbang 50/50 (awal) dan Fokus mobil 30/70. Semua pin memakai bobot yang sama. `saw` menghitung rata-rata berbobot, mengalikannya dengan faktor arteri lalu membulatkan satu kali. Kedua indeks harus tersedia, termasuk saat salah satu bobot nol.

`classify` memakai skor asli agar perubahan prioritas tidak mengubah kategori wilayah. Jika kedua skor di bawah 40, hasilnya Akses terbatas. Jika tidak, keunggulan minimal 20 poin untuk rel berarti Akses kereta lebih unggul dan untuk tol berarti Akses tol lebih unggul. Hasil lainnya Akses seimbang. Rincian hitungan menampilkan klasifikasi dan skor asli. Ringkasan memakai predikat kualitas skor akhir dengan ambang yang sama seperti skor kereta. Ambang klasifikasi dan jarak 5 km merupakan asumsi analisis.

## Antarmuka dan lokasi

`ModeIcon.tsx` memakai SVG sesuai moda dan warna dari `colorFor`. Daftar terdekat memakai koridor aktif pertama per stasiun. Inspector menampilkan ikon setiap koridor. Hak cipta aplikasi tampil di Metodologi dan di kiri bawah peta di samping skala Leaflet. Pada lebar di bawah 460 px, skala disembunyikan untuk memberi ruang bagi atribusi penyedia peta.

- `src/main.tsx` mengelola pencarian, inspector dan laporan tunggal. `src/Comparison.tsx` menampilkan pasangan laporan. `src/styles.css` dan `src/analysis.css` mengatur panel desktop dan lembar seluler di bawah 760 piksel.
- `src/SheetHandle.tsx` menangkap pointer dan menggeser lembar lewat transform. React mempertahankan posisi closed, half atau full saat berpindah tab. Media query prefers-reduced-motion mematikan transisi. Setelah ada Pin A, tombol **Bandingkan** muncul di sisi kanan pegangan pada ponsel dan di bawah nama pin pada desktop. Tombol **Satu lokasi** menyembunyikan pin lain tanpa menghapusnya.
- Mengetuk profil Pin A membuka tiga pilihan dengan indikator geser seperti pemilih moda Transit. Indikator hilang saat bobot Custom aktif. Pegangan penggeser membagi porsi kereta di kiri dan tol di kanan. Geser ke kanan untuk menaikkan bobot kereta, sesuai parameter tautan `t`.
- Pada zoom di bawah 13, `src/MapView.tsx` membuka informasi stasiun jika pusat marker terdekat berjarak maksimal 10 px dari ketukan. Di luar radius ini Leaflet meneruskan interaksi peta. Pada zoom lebih dekat tombol stasiun memakai seluruh area 44 × 44 px. Keyboard tetap membuka stasiun yang mendapat fokus.
- `src/LocateButton.tsx` meminta lokasi hanya setelah tombol ditekan. Browser membutuhkan izin dan konteks aman. Hasil yang valid memindahkan pin aktif. Kegagalan tidak mengganti koordinat.
- Klik peta mempertahankan zoom. Pemilihan hasil pencarian menggunakan flyTo dan pemusatan semua pin menggunakan flyToBounds. Peta berpusat di Monas (−6,1754, 106,8272) pada zoom 11 tanpa pin. Di Bandingkan, Hapus semua muncul mulai dua pin. Aksi ini menghapus pin dan label, mengembalikan tampilan Monas dan mempertahankan mode serta indeks aktif.

## Layanan peta

`src/lib/basemap.ts` memilih CARTO Positron jika VITE_CARTO_API_KEY terisi saat build. Selain itu OSM menjadi satu-satunya pilihan aktif. Nilai VITE_* terlihat di klien. Penyedia menerima permintaan tile sesuai area peta. Pada zoom 19, Leaflet memperbesar tile CARTO level 18 dan meminta tile OSM level 19 sesuai `maxNativeZoom` masing-masing.

`attachBase` memakai satu TileLayer untuk penyedia terpilih. `keepBuffer: 4` mempertahankan tile di sekitar layar saat Leaflet memangkas tile lama. `updateWhenIdle: true` menunggu pan selesai dan `updateWhenZooming: false` menunda pembaruan selama animasi zoom. Pengaturan ini mengurangi kedipan, tetapi area baru tetap memerlukan jaringan atau cache. Pergantian penyedia melepas layer dan listener lama. Status tile mengikuti peristiwa `tileload` dan `tileerror`. Bila semua tile yang memotong layar pada zoom aktif gagal, peta menampilkan peringatan dan mencoba menggambar ulang saat peristiwa `online`. Pemilihan otomatis OSM berlaku saat kunci CARTO kosong. Kegagalan jaringan tidak memindahkan penyedia secara otomatis.

## Pencarian dan alamat pribadi

Kolom kosong menampilkan alamat tersimpan dan **Pilih alamat di peta**. Pengguna bisa mengetuk peta atau memakai panah dan Enter. Tawaran simpan mengikuti titik yang baru dipilih meskipun slot aktif otomatis beralih. Memilih alamat tersimpan menaruh titik di pin aktif tanpa menyalin nama pribadi ke label berbagi.

Database IndexedDB `transitscope` versi 2 menyimpan Favorit dan Alamat Pribadi secara terpisah dalam satu database. Store `addresses` menyimpan daftar pada kunci `book` dengan batas 50 alamat. Setiap alamat berisi nama unik tanpa membedakan kapital (maksimal 80 karakter) dan titik [bujur, lintang]. Alamat baru, favorit dan tautan berbagi memakai klasifikasi cakupan yang sama. Nama alamat pribadi tidak disalin ke label pin atau cadangan Favorit.

`src/lib/savedAddresses.ts` membaca data lama dari `localStorage` pada kunci `jangkau.addresses.v1`. Migrasi melewati entri rusak dan mengutamakan nama yang sudah ada di IndexedDB. Aplikasi menghapus kunci lama hanya setelah transaksi selesai dan isinya masih sama. JSON rusak atau versi yang lebih baru tetap utuh. Jika IndexedDB gagal, daftar lama tersedia untuk dibaca dengan peringatan. Pencarian membaca ulang daftar saat kolom atau jendela mendapat fokus.

Pencocokan nama alamat tersimpan, stasiun dan kota berjalan lokal. Tombol alamat dan Enter mengirim teks ke Nominatim melalui `src/lib/geocoding.ts` dengan batas negara Indonesia, prioritas Jabodetabek dan Jawa, jeda 450 ms, pembatalan kueri lama, pembatasan laju per tab dan cache memori. Jika `VITE_NOMINATIM_URL` memakai proksi di origin lain, tambahkan origin tersebut secara manual ke `connect-src` di `vercel.json`.

Header global `Content-Security-Policy-Report-Only` memberi peringatan tanpa memblokir permintaan. Belum ada endpoint penerima laporan. Setelah deployment, periksa header respons dan Console saat memuat peta, mencari alamat, membuka aplikasi secara offline dan mengekspor PNG.

## Favorit di IndexedDB

`src/Favorites.tsx` memanggil `src/lib/storage.ts`. Database `transitscope` versi 2 memiliki object store `favorites` dengan kunci `id` berupa UUID. Rekaman menyimpan `name`, `a`, `b`, `modes` dan `updatedAt`. Pin B bernilai null pada Satu lokasi. Kolom opsional `extra` menyimpan hingga tiga koordinat tambahan dan `labels` menyimpan label setiap pin. Cadangan lama tetap valid. Setiap pembacaan memvalidasi ulang struktur dan waktu pembaruan. Aplikasi melewati rekaman rusak. Daftar diurutkan dari perubahan terbaru. Saat pemulihan, aplikasi mencocokkan moda dengan jaringan saat ini dan menghitung ulang laporan. Skor, geometri gerbang, bobot dan tile tidak disalin ke favorit.

Setiap operasi menunggu transaksi selesai sebelum menutup koneksi. Ekspor menghasilkan JSON berformat Jangkau versi 1. Impor juga menerima cadangan TransitScope versi 1. Impor memeriksa format, versi, isi setiap rekaman serta ID ganda sebelum menulis. Transaksi menambahkan ID baru dan melewati ID yang sudah tersimpan. Favorit bertahan antar-sesi pada profil browser dan origin yang sama selama data situs tersedia. Penghapusan data situs menghapus favorit lokal. Gunakan ekspor untuk cadangan dan perpindahan perangkat.

## PWA dan distribusi

`src/InstallPrompt.tsx` menampilkan pintasan di panel setelah laporan satu pin siap, mode Bandingkan dibuka, atau favorit maupun alamat berhasil disimpan. Chromium memerlukan event `beforeinstallprompt` sekali pakai. Safari iOS mendapat petunjuk Bagikan. Mode standalone dan event `appinstalled` menonaktifkan strip. `src/lib/installPrompt.ts` menyimpan waktu penutupan selama 30 hari di localStorage. Saat penyimpanan diblokir, penutupan berlaku sampai halaman dimuat ulang.

`vite.config.ts` memakai vite-plugin-pwa dengan `autoUpdate`. Workbox membersihkan precache lama saat aktivasi. Penyimpanan respons HTTP terpisah dari IndexedDB Favorit.

| Sumber | Strategi | Perilaku saat offline |
| --- | --- | --- |
| HTML, JS selain AdminLayer dan adminBoundaries, CSS, font, PNG, GeoJSON rel aktif dan rencana | Precache saat instalasi | Aplikasi dan analisis rel dapat dibuka setelah instalasi berhasil. |
| Batas wilayah | NetworkFirst untuk TopoJSON, CacheFirst untuk dua modul JS dengan hash (maksimal empat entri) | Lookup perlu data dan parser tersimpan. Garis dan arsiran juga perlu modul Canvas tersimpan. |
| Pasangan rute dan halte bus | NetworkFirst di `transitscope-bus` | Tiap kategori memerlukan kedua berkas yang pernah dimuat. |
| `data/tj-isochrones.geojson` | NetworkFirst 4 detik, `transitscope-tj-isochrones-v1`, satu berkas hingga 30 hari | Skor memakai jarak lurus jika salinan valid tidak tersedia. |
| `data/tj-stops.geojson` | Aturan NetworkFirst tersendiri di `transitscope-bus`, batas tunggu 4 detik | Memakai salinan sebelumnya jika tersedia. Aturan lapisan bus tetap tanpa batas waktu. |
| Akses tol dan jalan utama | NetworkFirst di `transitscope-roads` | Hanya berkas yang sudah dimuat dan masih tersimpan dapat digunakan. |
| Zona jalan kaki | StaleWhileRevalidate di `transitscope-walking-<versi>` | Versi cache bergantung pada isi berkas stasiun dan zona. |
| Tile CARTO dan OSM | CacheFirst di `transitscope-tiles`, maksimal 600 entri selama 14 hari | Detail jalan dapat kosong di lokasi atau zoom yang belum tersimpan. |

Vite menyematkan pasangan hash SHA-256 untuk stasiun dan zona jalan kaki ke dalam build. Browser memeriksa setiap berkas melalui opsi `integrity` pada Fetch. Jika permintaan gagal tanpa pembatalan, aplikasi mencoba sekali lagi dengan URL baru dan `cache: reload`, tetap memakai hash yang sama. Zona yang gagal diverifikasi tidak dipakai.

Precache juga memuat `planned-lines.geojson` (5.692 byte) dan `planned-stations.geojson` (24.659 byte). Aplikasi hanya meminta `jutpi3.geojson` untuk overlay. Generator JUTPI membaca titik rencana. Validator dan tes memakai kedua berkas rencana.

Cache runtime menyimpan respons HTTP 200. Data skor TJ, lapisan bus, tol, arteri dan zona jalan kaki dikecualikan dari precache. Pencarian alamat eksternal membutuhkan jaringan untuk kueri baru. Vite menghasilkan `dist/` untuk root `/`. `vercel.json` menangani rute SPA dan mencegah penggunaan salinan HTTP lama untuk `sw.js`.

## Verifikasi

Dengan Node 24 dan lingkungan Python aktif yang memuat dependensi `scripts/requirements-osm.txt`, jalankan `pwsh -File scripts/verify.ps1` dari direktori proyek setelah `npm ci`. Skrip berhenti saat perintah gagal dan membersihkan build sementara. Tambahkan `-WithUi` untuk enam tes browser di CI. Siapkan Playwright dan Chromium serta kosongkan port 4173.

`scripts/dataset-manifest.json` mencatat 20 dataset wajib untuk rilis produksi (19 GeoJSON dan 1 TopoJSON). Vite tetap bisa mendeteksi lapisan opsional saat pengembangan. Manifest berada di luar `public/`. Saat memperbarui data, tinjau sumber, tanggal, jumlah fitur, jenis geometri, dependensi dan SHA-256 berkas sebelum memperbarui entri secara manual. Nilai `null` berarti sumber atau tanggal belum terkonfirmasi. Radius, batas koordinat, skema dan batas ukuran tetap diperiksa oleh validator masing-masing.

1. `node scripts/validate-geojson.mjs` mencocokkan isi direktori dengan manifest, lalu memeriksa rel, rencana, jalan dan tiga pasangan rute serta halte bus. Setiap rute harus punya halte dalam kategorinya. Validator juga membandingkan peringatan JUTPI di berkas publik dan hasil regenerasi dengan `knownWarnings`, termasuk kode, kunci, indeks dan koordinat.
2. `node scripts/validate-tj-data.mjs` memeriksa halte untuk skor TJ secara terpisah dari enam berkas bus visual.
3. Setelah memasang `scripts/requirements-osm.txt`, jalankan `python scripts/validate-walk-isochrones.py` dan `python scripts/build-tj-isochrones.py validate --mode full` untuk memeriksa zona rel dan TJ.

Sesudah build, jalankan `npm run preview -- --host 127.0.0.1` dan `python tests/credibility_ui.py` dengan Playwright dan Chromium. Tes memeriksa dua ukuran ponsel, kegagalan data per lapisan, cakupan, label akses Tomang, pergantian profil, keluaran WhatsApp dan unduhan PNG.

Jalankan `npm test` untuk tes Node termasuk konverter GTFS, lalu `npm run build` untuk TypeScript dan produksi PWA. Uji browser bus dan hotspot tersedia di `tests/bus_ui.py` dan `tests/hotspot_ui.py`. Jalankan `python tests/ranking_ui.py` dengan Vite di localhost:5173, Playwright dan Chromium untuk memeriksa Satu lokasi, Bandingkan, tautan rute, tabel dan ekspor CSV di empat ukuran layar.

## Jalur tol aktif (7.10.0)

Layer ini memberi konteks visual. Skor Tol tetap memakai jarak garis lurus ke titik akses terdekat di `toll-gates.geojson`. SAW menggabungkan skor kereta dan Tol sesuai bobot pengguna, lalu mengalikan hasilnya dengan faktor jalan utama. Faktor 1 berlaku hingga 250 m, turun linear menjadi 0,75 pada 2 km dan tetap 0,75 setelahnya. Pembulatan skor dilakukan di akhir.

Entri `arterial-roads` di `scripts/dataset-manifest.json` menentukan batas cakupan dalam urutan selatan, barat, utara, timur. Vite menyertakan nilainya saat build. Ekor ruas Overpass di luar kotak tetap dipakai untuk menghitung jarak. Peringatan cakupan hanya mengikuti batas kotak sehingga tidak mendeteksi area kosong di dalamnya. Jarak mentah menentukan potongan SAW, termasuk di luar cakupan.

### Membangun ulang data

Sumber OpenStreetMap (© OpenStreetMap contributors, ODbL) berupa pilihan ruas aktif dan ekspor Overpass Turbo untuk motorway_link. Simpan dua masukan lokal di `tmp/toll-roads-active-raw.geojson` dan `tmp/toll-roads-links-raw.geojson`. Setelah memasang dependensi dari `scripts/requirements-osm.txt`, jalankan `python scripts/build-toll-roads.py` dari root. Proses berjalan offline.

Builder membulatkan koordinat ke lima desimal dan membuang garis degenerat serta duplikat, termasuk arah terbalik. Pencarian dimulai dari ramp yang ujungnya berjarak maksimal 28 m dari ruas aktif atau yang melewati titik akses dalam radius 1 m setelah pembulatan. Builder menelusuri semua ramp yang berbagi simpul. Aturan kedua mempertahankan kedua ruas plaza Rangkasbitung tanpa menambah geometri penghubung. Hanya garis dengan nama dan ref yang sama yang digabung melalui simpul tanpa cabang. Douglas-Peucker menjaga simpul percabangan dan ujung ruas dengan toleransi 2 m untuk ruas utama dan 2,7 m untuk ramp. Proyeksi lokal memakai lintang acuan 6,4° LS. Sebelum menulis, builder memeriksa jenis geometri dan jarak setiap titik dari 280 akses ke gabungan kedua jaringan, maksimum 60 m. Build juga gagal bila jarak ke jaringan bertambah lebih dari 5 m dibandingkan gabungan kedua sumber mentah.

Hasil UTF-8 dengan LF masuk ke `public/data/toll-roads.geojson` dan `public/data/toll-road-links.geojson`. Saat sumber berubah, periksa statistik, sesuaikan jumlah fitur dan SHA-256 di `scripts/dataset-manifest.json`, lalu jalankan `node scripts/validate-geojson.mjs`.

### Perilaku peta

PWA mengecualikan data tol dari precache dan menggunakan NetworkFirst setelah permintaan pertama. Aplikasi memuat ruas utama bersama akses tol atau saat pengguna mengaktifkan Jalur tol aktif. Pilihan manual berlaku sampai halaman dimuat ulang. Tanpa pilihan manual, Transit menyembunyikan garis dan kedua mode tol menampilkannya. Ramp hanya dimuat dan digambar saat layer aktif pada zoom 13 ke atas. Setiap pane memakai renderer Canvas tersendiri. Dari bawah ke atas, ramp (390), tepi putih (391), isi grafit hangat (392) dan median putih solid 1 px (393) berada di atas tile dan di bawah rel serta titik akses (400 ke atas). Median muncul mulai zoom 13. Canvas dan legenda memakai `activeStyles` di `src/Roads.tsx`. Garis utuh #48443f memiliki lebar 3,8 px di Tol dan 3,4 px di tab lain. Mulai zoom 13 lebarnya 5,6 dan 5,2 px. Pada zoom 13 ke atas, ketukan dalam 6 piksel dari garis utama membuka informasi ruas. Pemilihan lokasi eksplisit tetap didahulukan.

Jalankan `python tests/toll_corridors_ui.py` dengan Chromium dan Playwright pada hasil build yang disajikan di port 4173. Atur `TOLL_SCREENSHOTS` untuk memilih folder tangkapan layar. Jalankan `python tests/toll_identity_ui.py` untuk memeriksa ikon, koordinat, label, legenda dan Metodologi. Atur `GT_SCREENSHOTS` untuk menyimpan hasil visual.

## Konstruksi dan rencana tol

Legenda Jalan & Tol mengelompokkan akses, jalur aktif, konstruksi dan rencana OSM. Dua status terakhir berbagi sakelar dan memakai `futureStyles` untuk garis Canvas dan contoh legenda. Sakelar ini memuat `toll-roads-planned.geojson` saat pertama kali diaktifkan. File ini memakai NetworkFirst tanpa precache. Canvas 388 dan 389 memuat tepi putih dan garis putus-putus. Popup mulai aktif pada zoom 13 setelah pemeriksaan rel rencana dan tol aktif. Aplikasi memakai layer ini hanya untuk tampilan.

Jalankan `python scripts/build-toll-roads-planned.py toll-roads-planned-raw.geojson --audit toll-future-crosscheck.csv` dengan dependensi `scripts/requirements-osm.txt`. Simpan CSV di luar repo. Gunakan `--date YYYY-MM-DD` hanya jika tanggal ekstraksi OSM diketahui. Tanpa tanggal tersebut, `snapshot` dan `osm_source_date` tetap null. `check_date` menunjukkan pemeriksaan OSM per ruas. Status `osm_only_unverified` berarti belum ada verifikasi BPJT.

Builder mengikuti `highway=construction` atau `highway=proposed` dan memeriksa kelas motorway atau motorway_link pada tag yang sesuai. Jika kedua tag tambahan muncul, nilai highway menentukan status. Ruas memerlukan `toll=yes` atau kata Tol pada nama dan tidak boleh bertanda `toll=no`. Builder menyisihkan garis dengan segmen yang berimpit dengan jalur aktif atau seluruhnya berada dalam jarak 3 m dari satu garis aktif. Persilangan dan sambungan pada satu titik tetap boleh. Pemeriksaan dilakukan sebelum dan setelah simplifikasi 2 m dan pembulatan lima desimal. Batas jarak Hausdorff adalah 3 m.

Sesuaikan jumlah fitur, hash sumber dan hasil, serta tanggal di manifest ketika memperbarui data. Jalankan `python tests/future_toll_ui.py` pada preview produksi untuk menguji permintaan, cache, legenda, popup dan pemulihan saat jaringan gagal.
