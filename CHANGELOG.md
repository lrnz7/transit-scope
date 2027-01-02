# Riwayat Jangkau

## [Unreleased]

### Fixed
- Koreksi manual berdasarkan verifikasi lapangan menambahkan Rest Area TMII (`B03097P`) ke peta dan skor P11. Penumpang bisa naik dan turun **hanya ke arah Bogor**. Pejalan kaki bisa masuk dari luar tol lewat jalan setapak sempit.
- P11 kini memiliki 20 halte. Total halte visual Transjabodetabek menjadi 463 dan halte skor TJ menjadi 2.844. Impor ulang GTFS lama bisa menimpa koreksi ini. Radius Euclidean 1.000 m untuk bonus Transjabodetabek masih menjangkau sisi seberang tol, termasuk Dukuh 5.

## [9.3.0] - 2027-01-02

### Added
- Pencarian lokal mencakup 143 rute TransJakarta. Kartu rute menampilkan lintasan, halte dan status skor, termasuk 38 rute visual saja. Memilih rute menyalakan lapisan terkait dan menyorot jalurnya tanpa memindahkan pin.
- Kamera bergerak mengikuti jarak ke rute pilihan. Kartu dan sorotan memudar saat ditutup tanpa menggeser peta kembali. Transisi mengikuti preferensi pengurangan gerak perangkat.
- Sakelar Kereta dan TransJakarta mengingat pilihan terakhir selama sesi. Hanya ini menyembunyikan lapisan lain. Rute pengumpan bisa tampil sendiri, dan Tampilan Transit menyimpan pilihan label serta area saat Kereta nonaktif.

### Fixed
- Kode, halte dan garis TransJakarta berwarna terang kini lebih terbaca di peta terang. Warna rute tetap mengikuti data operator.

## [9.2.1] - 2027-01-02

### Changed
- Reklasifikasi rute TransJakarta `S21 → 1X`, `S22 → 7X`, dan `D21 → 8P` dari kategori `transjabo` ke `nonbrt` (`105` rute skor tetap; layer visual Non-BRT `98 → 101`, Transjabodetabek `31 → 28`; `12` lintasan dan `182` titik naik utuh; `0` perubahan koordinat, geometri, maupun izin naik/turun).
- Dampak skor pada `2.843` halte TJ:
  - **Euclidean (zona mati):** `−5`: `207`, `0`: `2.636`, `+5`: `0` (`207` berubah).
  - **Hybrid (zona aktif):** `−5`: `215`, `0`: `2.627`, `+5`: `1` (`216` berubah; kenaikan tunggal `B04671P` Selapa Polri; `9` titik Ciputat kembali ke `36` setelah poligon dipulihkan).

### Fixed
- Mempertahankan `38` poligon jalan kaki OSM (`scripts/tj-retained-clusters.json` dengan guard `stop_id` + lat/lon) agar cakupan tetap `299` klaster berpoligon / `897` fitur (`315` klaster terpilih, `16` fallback; `B00610P` tetap tanpa poligon).

### Notes
- Integrasi halte `P11` Rest Area TMII (`B03097P`) belum disertakan pada rilis ini.

## [9.2.0] - 2027-01-02

Penambahan strip saran pintasan layar utama dan desktop yang bersifat *non-blocking*, tanpa mengubah rumus skor, domain cakupan GIS, dataset produksi, maupun renderer peta.

### Pintasan Layar Utama & Desktop
- Menambahkan `src/InstallPrompt.tsx` dan `src/lib/installPrompt.ts` menggunakan konfigurasi PWA eksisting (manifest, ikon 192/512, `apple-touch-icon`, dan service worker Workbox tetap tanpa duplikasi).
- Trigger baru aktif setelah minimal satu aksi bernilai (laporan skor `covered`/`distant_land` selesai tampil, membuka mode Bandingkan, atau berhasil menyimpan favorit/alamat) dan tidak pernah muncul di detik awal load.
- Membedakan platform secara eksplisit: `beforeinstallprompt` untuk Chromium (Android & Desktop), panduan pasif `Bagikan → Tambah ke Layar Utama` untuk Safari iOS, dan disembunyikan pada browser tanpa dukungan API, mode `standalone`, maupun setelah `appinstalled`.
- Menyimpan *cooldown* penutupan selama 30 hari di `localStorage` dengan fallback `try/catch` aman untuk mode privat/storage diblokir.
- Menyesuaikan tata letak panel dan `SheetHandle.tsx` agar tidak bertumpuk dengan tombol GPS/kontrol peta serta tetap aman di layar `320×568` (pada tinggi layar `< 565 px`, strip muncul saat panel diperluas).

## [9.1.0] - 2027-01-02

Pembaruan klasifikasi domain cakupan GIS tanpa mengubah rumus skor, bobot, maupun dataset produksi.

### Domain Cakupan GIS
- Memperkenalkan 5 status cakupan sinkron lewat `classifyCoverage()` (`covered`, `distant_land`, `island`, `water`, `outside`) dengan geometri statis hasil derivasi `public/data/admin-boundaries.topojson` (`scripts/build-coverage.mjs`, `src/lib/coverageMask.json`, `src/lib/land.ts`) agar validasi tersedia sejak render awal dan offline.
- Menggabungkan 21 wilayah administratif menjadi 6 poligon daratan tanpa sekat antarkota (batas bersama seperti Jaksel/Jakbar tetap `covered`), serta memisahkan 9 bagian poligon Kepulauan Seribu secara utuh.
- **`distant_land`:** daratan utama dalam domain yang berjarak >10 km dari 67 anchor (termasuk Jonggol, Cariu, Cibatu Tiga) tetap dapat dinilai & dibandingkan dengan skor `0/100`, disertai keterangan keterbatasan jangkauan jaringan dan penyembunyian estimasi jalan kaki yang tidak realistis.
- **`island`:** seluruh 9 bagian poligon Kepulauan Seribu tidak lagi diberi skor `0–100` (ditolak seragam karena akses kapal belum dimodelkan).
- **`water` & `outside`:** perairan pesisir teridentifikasi (termasuk Teluk Jakarta dan titik `[106.92,-6.1]`) ditolak sebagai perairan; titik di luar bounding box, luar klip (seperti `[106.76655,-6.94]`), dan kedua celah klip tetap ditolak secara konservatif sebagai `outside`.
- Menjaga `inBounds()` tetap seperti semula, serta memastikan seluruh `3.249` titik produksi (`126` stasiun, `280` akses tol, `2.843` halte TJ yang dapat dinaiki) dan `67` anchor tetap berstatus `covered`.

### Penyelarasan Pemanggil, UI & Tes
- Menyelaraskan seluruh jalur validasi (`main.tsx`, `Hotspot`, `LocateButton`, `SharePanel`, favorit, alamat tersimpan, URL berbagi, WhatsApp, PNG, dan ekspor CSV). Alamat lama tetap dapat dibaca dan dihapus; WhatsApp & PNG menyertakan catatan jangkauan untuk pin `distant_land`.
- Menyusun ulang kontrol peta secara horizontal saat catatan jangkauan tampil di layar pendek agar tombol GPS tetap dapat dipakai.
- Memindahkan fixture tes `Kantor` dari `[106.92,-6.1]` ke `[106.88145,-6.110601]` (Tanjung Priok) dan menguji koordinat lama sebagai `water`.

## [9.0.0] - 2027-01-02

Rilis milestone performa peta, konsistensi antarmuka mobile, penguatan mode Bandingkan, dan tautan rute Google Maps. Tidak ada *breaking change* pada rumus skor maupun aturan domain cakupan GIS (perubahan domain dan perbaikan batas perairan ditunda ke `v9.1.0`).

### Performa & Renderer Peta
- Memigrasikan 280 marker gerbang tol dari DOM (`L.marker`/`divIcon`) ke Canvas dengan *viewport bounds culling* (`pad(0.1)`), ukuran bertingkat per zoom (`<12`: 8 px, `12–12,9`: 14 px, `≥13`: 20 px dengan label `.gate-tag` ter-collision), dan radius sentuh `22 px` (`coarse pointer`) / `10 px` (mouse).
- Memisahkan layer persisten koridor utama dari cache `median` & `ramp` agar tidak rebuild ulang saat melintasi zoom 13 (pemrosesan fitur GeoJSON skenario zoom 12–14 turun dari `7.038` menjadi `44`).
- Menambahkan cache pengukuran lebar teks (`mapLabels.ts`), cache rect panel per frame, dan throttle `requestAnimationFrame` untuk hover jalur rel (pembacaan rect burst 80 `mousemove` turun dari `1.200` menjadi `15`).

### Antarmuka, Header 1-Pin & Mode Bandingkan
- Menyatukan struktur header 1-pin lintas `Kereta`, `TransJakarta`, `Tol`, dan `Kereta + Tol` dengan datum rata kiri identik, urutan **Wilayah → Koordinat** (5 desimal, `tabular-nums`), tombol `Salin` (dengan fallback auto-select bila Clipboard API gagal), dan `.region-chip` transparan dengan target sentuh `44 px`.
- Mengurangi duplikasi label identitas pin pada header mode dan blok akses.
- Menambahkan indikator mode aktif *sticky* pada mode Bandingkan, mempertahankan *stable sort* & pemilih khusus TransJakarta, menambahkan mikro-subtext tujuan terdekat/jarak di baris `Ranking`, menjaga `Bagikan` di header perbandingan, dan memberi gap `10 px` antara angka skor dan tombol hapus `×` (`44×44 px`).

### Tautan Rute Google Maps
- Menambahkan helper bersama `src/lib/directions.ts` berbasis koordinat `lat,lng` dengan mempertahankan chevron `>` menuju *Station Inspector*.
- `Kereta`: `travelmode=walking` untuk jarak lurus `≤ 2.500 m`, dan `Lihat arah` tanpa `travelmode=walking` di atas `2.500 m`, disertai catatan bahwa tujuan mengarah ke titik stasiun (bukan koordinat pintu masuk terpisah).
- `TransJakarta`: `travelmode=walking` ke halte naik terjangkau (`≤ 1.200 m`); tidak ditampilkan bila tidak ada halte naik terjangkau.
- `Tol`: parameter `travelmode=driving` di akhir URL.
- `Kereta + Tol`: dua tautan terpisah menuju stasiun dan gerbang tol terdekat.

### Dokumentasi & Hak Cipta
- Memperbarui tahun hak cipta ke `2027`.

### Persiapan v8.4.2

* Panel Kampung Bandan menampilkan Rajawali dan Angke dalam satu baris Cikarang Line. Sisi tanpa stasiun tetangga bertuliskan “Akhir segmen”.
* Lembar ringkas Kereta + Tol untuk satu pin memakai 252 px di ponsel, di luar area aman bawah. Tombol wilayah tetap setinggi 44 px.
* Jika data peron TJ tidak tersedia, laporan tetap menampilkan koridor dan peta melewati zona yang jaraknya tidak bisa dihitung.

### Persiapan v8.4.1, PR #2 (label peta)

* Peta mendahulukan stasiun pilihan, stasiun terdekat dari pin aktif dan simpul transit. Nama serta keterangan jalur yang tidak muat disembunyikan.
* Ketuk titik atau nama stasiun untuk mempertahankan pilihan. Di ponsel, buka lembar ringkas untuk melihat semua jalur. Ketuk area kosong untuk menutup detail tanpa mengubah pin.
* Matikan **Label stasiun dan jalur** di **Lapisan peta** untuk menyembunyikan teks rel tanpa menghilangkan titik, jalur atau hasil penilaian.

### Persiapan v8.4.1, PR #1 (status dan pengujian)

* Nama peron terdekat mengikuti titik yang menghasilkan jarak minimum. Zona gabungan Jembatan Tiga dan Sunter Kelapa Gading memakai nama halte tanpa arah peron (A10).
* Panel, ringkasan, WhatsApp dan PNG membedakan data jalan kaki terbatas, selisih titik akses stasiun dan kemungkinan jalur memutar. Pegangsaan Dua tetap mendapat skor 70 pada pin uji berjarak 356 m (A04, A11).
* Laporan TJ memisahkan status zona halte penentu skor dari metode pemeriksaan bonus. Tugu Proklamasi belum masuk cakupan, sedangkan pembuatan zona Jatibening 2 gagal (A05).
* Tol tidak memulai unduhan zona rel. Transit dan Kereta + Tol memakai ulang data yang sudah dimuat (A12).
* CI menjalankan tes isokron TJ dan membandingkan zona rel 1.200 m dengan data v8.4.0. Peringatan perubahan jaringan tidak menggagalkan pemeriksaan (A07).

PR #1 mempertahankan 20 dataset, algoritma proyeksi, radius, bobot dan pemilihan pemenang. Versi paket tetap 8.4.0.

### Backlog v8.4.1

* Tinjau 9 stasiun dengan peringatan luas atau jumlah simpul, termasuk Pegangsaan Dua (3 simpul pada ketiga radius) dan Halim (jarak proyeksi 149,22 m). Periksa juga 21 titik stasiun di luar zona. Pindahkan tindak lanjut ke v8.5.0 hanya jika algoritma pembentuk zona perlu diubah.
* Pantau ukuran `walk-isochrones.geojson`. Berkas saat ini berukuran 2.493.779 byte, tersisa sekitar 106 KB di bawah batas 2,6 MB.

## [8.4.0] - 2026-12-31

### LRT Jakarta fase 1B

* Manggarai LRT kini terpisah dari Manggarai KRL. Proklamasi masuk dalam daftar 11 stasiun LRT Jakarta dan Pasar Pramuka keluar. Posisi Matraman LRT diperbarui. Pramuka BPKP berganti nama menjadi Pramuka dengan ID tetap `pramuka-bpkp`.
* Trase Manggarai LRT–Pegangsaan Dua kini memakai 176 titik, sebelumnya 39. Ujung jalur rencana `plan-s` berpindah ke Manggarai LRT. Generator JUTPI mempertahankan koordinat lama S-09 dan S-10 agar data rencana JUTPI 3 tetap sama.
* Tes jaringan memeriksa urutan 11 stasiun pada garis dan pemisahan Manggarai LRT dari simpul KRL. Jaringan rel kini mencakup 126 stasiun dan 12 lintasan.
* Algoritma penilaian Transit dan SAW tidak berubah, tetapi skor di sekitar koridor LRT Jakarta fase 1B dapat bergeser akibat perubahan koordinat dan komposisi stasiun.

### Zona jalan kaki

* `walk-isochrones.geojson` memuat 378 zona rel dari ekstrak OSM `2026-12-30T21:21:26Z`. Manifest dan validator rel mengikuti jumlah baru. `tj-isochrones.geojson` tetap memakai 897 zona dari ekstrak OSM `2026-12-22T21:21:12Z`.
* `ARCHITECTURE.md` membedakan kedua snapshot, mencatat asal fixture Ci Liwung dan memperbarui inventaris 20 dataset.

### Keterbatasan yang diketahui

* Di Pegangsaan Dua, luas zona jalan kaki tetap 2.714 m² pada radius 400, 800, dan 1.200 m.

## [8.3.0] - 2026-12-31

### Added / Changed

* Ketuk chip Kab./Kota pada Pin tunggal atau perbandingan A/B, atau pilih satu dari 22 wilayah di pencarian untuk menyorot poligon sesuai permintaan. Indikator menampilkan nama wilayah dan tombol ×. Ketukan pertama di peta kosong menutup sorotan. `fitBounds` hanya berjalan jika wilayah terpotong, dengan ruang untuk panel atau lembar bawah. Enter, Space dan Escape didukung. Saat offline, aplikasi memakai cache dan menawarkan coba lagi jika data atau modul gagal dimuat.
* Daftar dan label peta mengelompokkan dua akses Kosambi 2 di Jl. M. Husni Thamrin (`7946410271` dan `13962275667`, terpisah 34,7 m). Kedua jarak dari Pin dan dua tautan Rute tetap langsung tersedia. Akses `12254426164` di Jl. Raya Kosambi Barat tampil terpisah.

### Fixed / Tests

* Tes mencocokkan 67 titik statis `coverageAnchors` dengan koordinat sumber dan memeriksa SHA-256 dataset terhadap manifest.
* `includeManifestIcons: false` mengurangi precache PWA dari 24 menjadi 22 entri. `icon-192.png` dan `icon-512.png` masing-masing tercantum sekali.

### Unchanged / Backlog

* Dataset (280 akses tol, 166 fitur tol rencana), skor, SAW, pembulatan dua tahap dan CSV tetap sama. Selisih skor baseline rekonstruksi dan koridor 0/693. Sensitivitas Kosambi 6/6 cocok. Total JS awal bertambah 5.144 B mentah dan 1.751 B gzip dibanding v8.2.0.
* Pertimbangkan indeks nama wilayah ringan. Pencarian stasiun juga memicu pemuatan TopoJSON setelah ≥3 karakter dan jeda 250 ms. Periksa label Jakarta Timur dan Jatinegara pada tile CARTO asli di z12.
* Telusuri selisih 10 pin di luar cakupan pada rekonstruksi dan 69 di catatan lama saat baseline eksternal tersedia. Verifikasi ulang tag OSM nama jalan lokal Kosambi 2 karena `bukti.md` tidak ada di repo.

## [8.2.0] - Menunggu persetujuan rilis

* [Audit jaringan tol](docs/audit-v8.2.0/README.md) mengonfirmasi topologi enam akses Cibitung–Cilincing, tiga akses searah Kosambi 2 dan 28 way historis Bocimi yang tetap berstatus konstruksi.
* Patch parsial dari changeset `193973951` (29 Des 2026) memperbarui dua koordinat Kosambi 2 dan satu atribut `road_class` di atas snapshot 28 Des 2026. Jumlah akses tetap 280. Metodologi menjelaskan pembaruan ini dan batas selatan data tol.
* Sebanyak 21 way berada di selatan batas resmi `-6.8884331`, termasuk `1548329754` dan `1548329755` yang keduanya mengarah ke timur. Empat ramp Parungkuda juga ditahan tanpa bukti `toll=yes`. Lapisan tetap 166 fitur (134 construction, 32 proposed). Perluasan Sukabumi Raya hanya opsi backlog.
* Satu titik acuan statis di `src/lib/coverage.ts` disinkronkan. Sinkronisasi manual ini masih menjadi utang teknis untuk rilis terpisah.
* Selisih skor baseline dan koridor 0/693. Pada dua pin sensitivitas terpisah, skor Tol mentah bergeser dari 99,252391 ke 99,547307 dan dari 99,525423 ke 99,483205. Keduanya melintasi ambang 99,5. Setelah faktor arteri 0,75, nilai SAW pin pertama naik dari 51,975 ke 52,5 (30/70), 37,125 ke 37,5 (50/50) dan 22,275 ke 22,5 (70/30). Pin kedua bergerak sebaliknya. Pembulatan menghasilkan +1 dan −1 di setiap bobot.

## [8.1.1] - Menunggu QA lokal

* Batas kabupaten dan kota lebih tegas mulai zoom 11. OSM Standard memakai garis putih di bawah batas dan arsiran pin 8%. Gaya garis provinsi tetap sama.
* CARTO menampilkan label kabupaten dan kota pada zoom 11–13. Label yang bertabrakan disembunyikan.
* Panel ringkas satu pin di ponsel menampilkan wilayah dan provinsi di bawah jarak akses. Jika data gagal dimuat, pengguna bisa mencoba lagi langsung dari panel.
* Garis dan contoh legenda Rencana (OSM) kini lebih gelap dan tebal.
* Keterbacaan dan bayangan garis pada tile asli CARTO dan OSM Standard masih perlu diperiksa secara lokal.

## [8.1.0] - Menunggu verifikasi

### Added
* Dataset batas wilayah untuk 22 kabupaten dan kota di tiga provinsi, beserta builder, validasi dan pencarian wilayah offline.
* Sakelar Batas wilayah menampilkan garis provinsi dan kabupaten atau kota serta mengarsir wilayah Pin A dan B. Garis juga tampil di diagram PNG satu pin.
* Kartu pin, perbandingan, PNG dan teks WhatsApp menampilkan wilayah beserta provinsi. Data dimuat saat pin pertama dipasang atau sakelar dinyalakan. Skor dan kolom CSV tetap sama.
* Metodologi menjelaskan sumber OSM, cakupan wilayah dan keterbatasan batas administratif.

### Verifikasi sebelum rilis
* Uji tampilan dengan tile CARTO dan OSM Standard asli masih menunggu pemeriksaan lokal sebelum merge dan tag.

## [8.0.0] - 2026-12-30

### Added
* Sakelar Konstruksi & rencana tol memuat 134 ruas konstruksi dan 32 ruas rencana dari OpenStreetMap. Ketuk garis mulai zoom 13 untuk melihat status dan keterangan sumber. Status belum diverifikasi BPJT. Layer ini tidak memengaruhi skor.

### Changed
* Data jalan utama mencakup semua 280 akses tol. Cakupan bertambah ke barat, selatan dan timur. Peringatan di tepi wilayah mengikuti batas data yang tercatat di manifest.
* Nama 49 akses tol diseragamkan tanpa mengubah lokasi. Untuk 79 akses yang belum bernama, Jangkau memakai nama ruas bila tersedia.
* Ikon gerbang biru membedakan akses tol dari stasiun dan halte. Legenda Jalan & Tol menampilkan jalur aktif dengan garis utuh yang lebih tegas serta dua pola garis putus-putus untuk konstruksi dan rencana.
* Metodologi menjelaskan sumber status tol, keterbatasan cakupan jalan utama dan alasan skor masih bisa terpotong di sekitar Kosambi 2.

## [7.10.0] - 2026-12-29

### Added
* Lapisan Jalur tol menampilkan ruas aktif di mode Tol dan Kereta + Tol. Mulai zoom 13, peta juga menampilkan jalur masuk dan keluar. Ketuk ruas utama untuk melihat nama dan status operasinya.
* Builder offline memeriksa jarak seluruh 280 titik akses ke jaringan tol. PWA memuat garis sesuai kebutuhan.

### Changed
* Jalur tol memakai warna grafit hangat dan menyesuaikan ketebalan dengan zoom dan mode. Median putih solid muncul mulai zoom 13.
* Dua ruas ramp plaza Rangkasbitung kembali terlihat. Builder memeriksa perubahan jarak tiap akses terhadap data mentah.
* Rincian hitungan menjelaskan potongan jalan utama bertahap dari 250 m hingga 2 km.
* Di luar cakupan data jalan utama, panel memberi peringatan dan menyembunyikan angka jarak. Skor Tol, koreksi SAW dan ekspor CSV tetap sama.

## [7.9.0] - 2026-12-29

### Changed
* Panel ponsel memberi lebih banyak ruang untuk peta. Tombol Bandingkan muncul setelah pengguna memilih Pin A.
* Ringkasan Kereta + Tol menampilkan skor kereta dan tol berdampingan dengan skor akhir, predikat, profil aktif dan kedua jarak.
* Tiga profil menempati satu baris. Atur bobot sendiri membuka penggeser. Tautan lama mempertahankan bobot khusus dan pengguna bisa kembali ke Seimbang dengan sekali ketuk.
* Transit menunda unduhan akses tol dan jalan utama sampai pengguna memilih tab atau lapisan yang memerlukannya.

### Fixed
* Kolom nama pin mendapat satu baris penuh di desktop. Ketuk profil Pin A untuk membuka pilihan bobot. Penanda biru mengikuti profil terpilih dan hilang saat bobot khusus aktif. Geser batas biru dan oranye ke kanan untuk menambah bobot kereta.
* Ketukan di dekat stasiun pada zoom jauh bisa menaruh pin. Ketukan tepat di marker tetap membuka informasi stasiun.
* Label akses tol terdekat tetap terbaca dari Monas. Saat peta diperbesar ke Tomang, tiga label mendapat ruang di samping kontrol zoom.

## [7.8.1] - 2026-12-29

### Fixed
* Lokasi di luar cakupan tidak menghasilkan skor, peringkat, simpan, tautan atau kartu PNG. Peta tetap bisa digunakan saat data kereta atau tol gagal dimuat.
* Validasi tiap titik tol dan tombol coba lagi untuk data kereta, akses tol, zona TransJakarta dan rute bus yang gagal.
* Rincian skor gabungan, koreksi jalan utama dan CSV hanya muncul di Kereta + Tol. Ringkasan menampilkan jarak ke jalan utama dan akses tol terdekat. Laporan jalan kaki tidak lagi muncul di Tol.
* Pembulatan jarak di atas 250 m tidak lagi menyamarkan potongan kecil. Istilah di Favorit konsisten dan keterangan perpanjangan jalur dari Tanjung Priok kembali tampil.
* Fokus pencarian mengikuti sudut kolom. Ujung garis akses tol menampilkan nama dan jarak lurus saat ruang peta cukup.

### Changed
* Tab mempertahankan posisi panel. Ringkasan gabungan menampilkan predikat skor dan menyediakan tombol untuk mengaktifkan kembali kereta.
* Nama akses masuk tol memakai nama jalan bila tersedia. Akses bernama sama diberi nomor dalam daftar terdekat. Layar, WhatsApp dan PNG memakai format jarak yang sama.
* Label pencarian, lapisan, cadangan dan perkiraan jalan kaki diperjelas. Fokus keyboard, label perbandingan dan ruang badge pada layar kecil diperbaiki.
* Berkas GeoJSON, manifest data, bobot dan rumus skor tetap sama.

## [7.8.0] - 2026-12-29

### Changed
* Skor tol memakai 280 akses masuk dari jalan umum ke ramp `motorway_link`. Penelusuran dibatasi 4.000 m dan 60 way OSM. Akses khusus keluar tidak masuk skor.
* Nama gardu asli tetap ada di `gate_names` untuk Cimanggis dan Cikarang Barat. Sebanyak 79 akses masih memiliki `name: null` untuk kurasi v7.8.1.

### Fixed
* Penelusuran mencapai Kayu Manis 2 meski ada cabang jalan satu arah. Ruas NPEA berstatus `construction` dan akses berpagar Cakung 1 dikeluarkan. Cikarang Utara terverifikasi sebagai akses umum.

## [7.7.0]

### Fixed
* Tooltip, daftar dan ringkasan gerbang tol menampilkan “Nama belum tersedia” jika nama kosong atau berupa ID OSM.

### Added
* Vercel mengirim CSP Report-Only. Skrip `scripts/verify.ps1` menjalankan validator, tes dan build lokal dengan opsi `-WithUi` untuk Playwright.
* F06 mencatat 16 GeoJSON produksi dalam satu manifest. Validator memeriksa enam berkas bus dan menolak perubahan pada dua peringatan JUTPI di Rangkasbitung.
* CI memeriksa data halte TJ dan seluruh zona jalan kaki TJ.

## [7.6.1]

### Fixed
* Tautan TJ menyimpan metode jarak lurus atau zona jaringan. Skor menunggu data zona dan menjelaskan jika pemuatan gagal.
* Ringkasan perbandingan di ponsel menampilkan pin aktif dan peringkatnya.
* Skor Kedekatan Transit memberi peringatan saat stasiun dekat tetapi akses jalan kaki belum terverifikasi. Formula dan dataset tetap sama.
* Label panel mengikuti posisi panel. Petunjuk awal mencakup peta dan pencarian alamat.
* Favorit yang tidak valid dilaporkan sebelum ekspor. Impor dibatasi 5 MiB dan 5.000 entri serta menolak properti terlarang.
* Ekspor CSV melindungi label berawalan karakter formula, tab atau carriage return. Vercel mengirim header keamanan tambahan.

## [7.6.0]

### Added
* S01–S02 — Indeks spasial untuk ruas arteri dan halte TJ, serta cache per koordinat dan versi data.
* Benchmark perbandingan dengan v7.5.2 untuk satu, tiga dan lima pin.

### Changed
* S03–S04 — Peta memakai kembali ResizeObserver dan membatasi pencarian saat klik JUTPI ke kandidat di sekitar kursor.
* S05 — Lapisan bus hanya menambah atau melepas kategori yang berubah. Rute terpilih tetap terbuka saat kategori lain selesai dimuat.
* S06 — Generator dan aplikasi menentukan cakupan zona TJ dari data halte, lalu memeriksa anggota klaster, geometri dan kelengkapan zona.

### Fixed
* S07 — Dua hingga lima pin berdekatan ditampilkan terpisah dengan ujung tetap pada koordinat asli.
* S08 — Proses pembuatan zona menolak koordinat di luar UTM 48S.

### Notes
* Formula skor, bobot SAW dan isi GeoJSON tetap sama. Cache perhitungan hanya berada di memori.

## [7.5.2]

### Added
* Migrasi otomatis Alamat Pribadi dari `jangkau.addresses.v1` ke IndexedDB. Jika IndexedDB tidak tersedia, Jangkau menampilkan peringatan dan alamat lama tetap bisa dibaca.

### Changed
* Favorit dan Alamat Pribadi memakai database yang sama. Nama alamat pribadi tetap lokal.
* B12 — Hotspot menjelaskan bahwa skornya mencakup semua moda rel. Laporan pin mengikuti filter moda.

### Fixed
* B05 dan B09 — Simpan dan impor memeriksa batas Jabodetabek. Daftar Favorit melewati rekaman rusak, termasuk waktu pembaruan yang tidak valid.
* B06 — **Hapus semua** menghapus koordinat dari URL agar pin tidak muncul lagi setelah halaman dimuat ulang.
* B07 — Peringatan peta dasar hanya memperhitungkan tile di layar pada tingkat zoom aktif.
* B08 — Bantuan bobot dan tombol Escape tetap berfungsi di browser tanpa dukungan penuh untuk popover.
* B10 — Jangkau memeriksa versi stasiun dan zona jalan kaki, lalu mengunduh ulang berkas yang tidak cocok.
* B11 — **Hanya ini, Jalan dan Tol** juga mematikan titik halte TransJakarta.

### Notes
* Cadangan Favorit versi 1 tetap kompatibel dan hanya berisi Favorit. Formula skor dan dataset GeoJSON tetap sama.

## [7.5.1]

### Added
* Tombol **Coba lagi** untuk data arteri dan indikator skor gabungan sementara.

### Changed
* Tautan baru mempertahankan presisi koordinat asli. Ekspor CSV menunggu koreksi arteri saat skor gabungan masih sementara.

### Fixed
* B01. Skor di dekat batas jarak tetap sama setelah tautan dibuka kembali.
* B02. Respons rel yang terlambat tidak lagi mengganti pilihan mode terbaru.
* B03. Pengguna dapat memuat ulang data arteri yang gagal tanpa kehilangan lokasi.
* B04. Jangkau memeriksa koridor, moda dan tetangga sebelum menampilkan jaringan rel. Data yang tidak konsisten memunculkan pilihan pemulihan.

### Notes
* Rumus skor tetap sama. Tautan lama tetap terbaca dengan presisi yang tersimpan.

## [7.5.0] - 2026-12-27

* Kolom pencarian yang kosong menampilkan **Pilih alamat di peta**, alamat tersimpan dan pilihan menyimpan titik pin. Setelah memilih titik atau hasil pencarian alamat, pengguna bisa memberi nama dan menyimpannya di browser.
* Saat mengetik, pengguna bisa memilih alamat tersimpan, stasiun atau kota yang cocok. Tombol **Cari alamat** dan Enter tetap menjalankan pencarian Nominatim.
* Di **Bandingkan**, garis ke stasiun, halte atau gerbang tol serta zona tiap pin tetap terlihat saat fokus berpindah, termasuk saat menambah pin ketiga hingga kelima. Garis pin aktif lebih tebal. Matikan **Tampilkan zona semua pin** untuk membatasi zona tanpa menyembunyikan garis.
* Setiap pin memiliki grup lapisan sendiri. Memindahkan atau menghapus pin membersihkan geometri lama tanpa menghapus garis pin lain.
* Jangkau memeriksa format, nama dan koordinat alamat di `localStorage`. Nama pribadi terpisah dari label yang dibagikan dan cadangan Favorit. Perubahan tampilan zona semua pin tidak mengubah skor.

## [7.4.0] - 2026-12-26

* Unduh PNG selalu menyimpan berkas langsung. Bagikan PNG hanya muncul pada perangkat sentuh yang mendukung berbagi berkas.
* Kartu Jangkau mempertahankan nama lengkap halte dan stasiun, melewati gerbang tanpa nama, serta membedakan batas zona jalan kaki OSM dari jarak lurus.
* Git mempertahankan LF pada GeoJSON agar checksum halte TJ tetap konsisten di Windows.

* Pin tunggal dan perbandingan menerima nama hingga 24 karakter. Bagikan menampilkan hingga tiga pilihan dari lima pin, jarak lurus, zona jalan kaki dan titik terdekat dari moda lain jika tersedia.
* Salin Link membuka kembali lokasi dan mode. Salin Teks WA menyertakan ringkasan dan batas cakupan.
* Kartu PNG menampilkan diagram lokal untuk satu pin atau tabel untuk dua dan tiga lokasi. Pengguna bisa membagikan berkas melalui ponsel atau mengunduhnya.
* Tes memeriksa klaster TJ tanpa zona, termasuk Jatibening 2, serta titik di luar zona Galunggung.

## [7.3.0]

* Builder TJ mendukung 316 klaster dan menyaring lubang di bawah 2.500 m². Sakelar Zona jalan kaki TJ menampilkan zona di Canvas dan memeriksa bonus keragaman serta transit. Poin jarak tetap memakai jarak lurus. Tanpa data zona yang valid, semua komponen kembali memakai jarak lurus.

* Menambahkan [audit dan pilot lokal isokron TJ](docs/tj-isochrone-plan.md), validator zona per klaster dan tes sintetis.

## [7.2.0] - 2026-12-25

* Pada Tahap 1B, sakelar di tab Transit memungkinkan pengguna memilih Rel Saja atau TransJakarta saja untuk pin yang sama. Skor TJ memakai jarak lurus (Euclidean).
* Setiap pin TJ menampilkan lingkaran beradius 1.200 m dan garis ke tiga halte. Garis utuh menuju halte penentu skor atau halte terdekat jika semuanya di luar jangkauan. Dua garis lain putus-putus. Pil jarak muncul pada garis penghubung pin aktif jika ruang cukup.
* Panel laporan TJ memperjelas arti jarak lurus, alasan halte BRT yang lebih jauh bisa menentukan skor dan kondisi saat semua halte berada di luar radius.
* Sakelar Titik halte skor TJ menampilkan fasilitas terverifikasi, titik lain dan lokasi yang perlu diperiksa pada Canvas.
* Data skor TJ dimuat saat mode dipilih. Jika jaringan lambat, strategi NetworkFirst di Workbox memakai salinan cache yang tersedia setelah empat detik.
* GitHub Actions menjalankan `tests/tj_ui.py` pada push dan pull request untuk memeriksa pergantian mode, pemulihan lapisan rel dan pemuatan ulang offline.

## [7.1.0] - 2026-12-24

* Dua belas stasiun kini memakai ruas pada komponen jalan yang lebih besar. Laporan menunjukkan jarak ke ruas pengganti dan memberi peringatan bila zona 1.200 m mencakup kurang dari 250 simpul atau luasnya di bawah 400.000 m².
* Saat zona OSM aktif, peta menyembunyikan lingkaran jarak lurus. Daftar stasiun dan garis putus-putus menandai estimasi lurus.
* Validasi Pasar Minggu Baru memeriksa sumbu Ciliwung di sekitar stasiun serta titik Condet Utara. Indeks penghalang memakai PBF lokal.
* Laporan pin membandingkan jarak lurus ke stasiun terdekat dengan zona jalan kaki 5, 10 dan 15 menit. Skor transit dan SAW tetap sama. Sakelar peta menampilkan zona tiga stasiun terdekat.
* Ekstrak OSM Jawa 22 Desember 2026 menghasilkan 375 zona untuk 125 stasiun. Workbox menyimpan berkas setelah digunakan. Laporan menandai koneksi terbatas dan menampilkan “Belum tersedia” jika berkas gagal dimuat.
* Tes mencakup hambatan sungai, JPO, tol, ketercakupan poligon, Condet Utara dan pemuatan ulang offline.
* Peta JUTPI 3 memakai Canvas dan mengurangi detail di bawah zoom 12. Penjelajah memuat 90 hasil per tahap dan mencari seluruh fitur yang terlihat.
* Build memisahkan Leaflet. GitHub Actions memeriksa data, tes, build, audit produksi dan regresi Chromium.

## [7.0.0] - 2026-12-23

### Added

* Jaringan Rel 2045 JUTPI 3 memuat 771 fitur, terdiri dari 388 titik dan 383 segmen pada tiga tier termasuk data parsial. Empat filter moda bekerja terpisah dari jaringan aktif.
* UX-01, UX-05 dan UX-06. Penjelajah keyboard mengikuti pilihan peta. Status pemuatan, hasil kosong dan tombol coba lagi tersedia bersama ringkasan berbahasa Indonesia dan detail sumber yang bisa dibuka.

### Changed

* ENG-03 dan ENG-04. Satu renderer memperbarui fitur yang berubah. Dengan seluruh opsi aktif, 736 fitur menghasilkan 333 penanda dan 348 garis beserta tepinya. Pengujian 256 kombinasi mempertahankan skor Transit dan SAW untuk 125 stasiun dan 12 lintasan aktif.
* UX-02, UX-03, UX-04 dan UX-07. Tujuh pasang segmen berimpit mendapat jarak layar simetris. Popup menyesuaikan ruang yang tersedia. Tepi gelap menjaga kontras warna pucat, dan area interaksi diperluas menjadi 44 piksel.

### Fixed

* GIS-01 dan GIS-02. Seluruh ujung mengikuti 415 referensi kanonis, termasuk Manggarai, Lebak Bulus dan Velodrome. Lima titik kembali ke koordinat stasiun. L-19 serta PT-08 mempertahankan posisi manual dengan sumber yang diperjelas.
* GIS-03. Menghapus tujuh langkah nol pada lima segmen dan lintasan berulang menuju Pasar Senen. Seluruh 383 garis lulus uji kesederhanaan geometri.
* ENG-01 dan ENG-02. Fokus gerbang menyembunyikan JUTPI sambil mempertahankan pilihan. Validasi GeoJSON dan penanganan galat lokal melindungi peta saat pemuatan gagal.

### Security

* SEC-01. Audit produksi mencatat nol kerentanan. Empat temuan moderat pada perkakas pengembangan ditunda. Versi dependensi tetap.
* SEC-02 dan SEC-03. Git mengabaikan berkas kerja QGIS. Tes regresi memeriksa bahwa popup dan penjelajah menampilkan markup sebagai teks.

### Documentation

* GIS-04 dan GIS-05. Dokumentasi memuat empat simpul dengan lokasi berbeda dan dua peringatan untuk satu posisi Rangkasbitung. Arsitektur menjelaskan alur sinkronisasi, filter, interaksi dan pemisahan skor.

## [6.0.0]

* Nama aplikasi menjadi Jangkau — Peta Akses Jabodetabek di web dan PWA. Ekspor memakai nama Jangkau. Favorit dan cadangan lama tetap dapat dibuka.
* Kategori akses menjadi Ramah transportasi umum, Lebih enak bawa mobil, Akses seimbang dan Akses terbatas. Ambang skor tetap sama.
* Baris peringkat yang dibuka menampilkan tiga indikator ringkas di bawah label lokasi.
* Commuter Line Basoetta kini menghubungkan Bogor dan Bandara Soekarno-Hatta melalui Manggarai. Ekspor lokal Overpass Turbo memuat dua arah layanan (OSM 17675694 dan 17675695). Karet bergabung dengan BNI City. Jaringan aktif berisi 125 stasiun dan 12 lintasan.
* Arahkan kursor atau ketuk jalur rel untuk melihat nama layanan. Ketukan tetap memasang pin.
* Garis Basoetta berwarna navy `#1E3A8A` selebar 3 piksel berada di atas rel reguler dan berlanjut dari Batuceper hingga bandara.
* Tautan produksi mengarah ke [Jangkau](https://jangkau-jabodetabek.vercel.app/).
* Peta dimulai di Monas pada zoom 11 tanpa pin otomatis. Hapus semua mengosongkan perbandingan tanpa keluar dari Bandingkan.
* Hotspot menyatu dengan peta dasar dan makin transparan saat diperbesar. Rumus skor tetap sama.
* Fokus penilaian memakai bahasa sehari-hari. Rincian hitungan menjelaskan jarak ke jalan utama dan potongan skor dalam persen.
* Gabungan memperhitungkan jarak ke jalan trunk dan primary. Potongan naik bertahap hingga 25%. Tanpa data arteri, skor tetap utuh.
* Bandingkan mendukung dua hingga lima pin dan label singkat. Tabel mengurutkan tiga sampai lima lokasi menurut indeks aktif. Favorit dan cadangan menyimpan semua pin.
* Peta membatasi garis gerbang ke pin aktif. Tautan Rute membuka Google Maps.
* Ekspor CSV untuk Excel tersedia di bawah rincian skor setiap pin.

## [5.0.0] - 2026-12-22

* Panel skor menyediakan tab Transit, Tol dan Gabungan untuk satu pin maupun perbandingan A/B. Tab Gabungan menampilkan ringkasan akses, dua batang skor, tiga preset dan pengaturan bobot manual. Tombol bantuan menjelaskan metode SAW.
* Tab Tol menampilkan tiga gerbang terdekat beserta jaraknya. Hanya gerbang pertama yang menentukan skor tol.
* Tab Tol dan Gabungan menampilkan garis putus-putus dan cincin untuk tiga gerbang per pin. Tombol × menghapus pin yang dipilih.
* Data gerbang memakai koordinat lima desimal, properti `id` dan `name`, serta awalan GT. Gerbang tanpa nama tampil dengan ID sumber.
* Gerbang tol dan jalan arteri memakai [GeoJSON opsional](docs/TOLL_AND_ARTERIAL.md). Aplikasi memeriksa ketersediaan berkas sebelum meminta data. Validator memeriksa geometri dan properti saat berkas tersedia.
* Lapisan peta mengelompokkan angkutan umum, jalan dan tol, serta rencana 2045. Pemilih peta dasar tetap terlihat saat daftar bergulir. Aksi Hanya ini menampilkan kelompok Jalan & Tol. Rute Non-BRT terpilih tetap tersorot di bawah zoom 13.
* CARTO dan OSM mempertahankan empat baris dan kolom tile di luar tampilan untuk mengurangi kedipan saat zoom. Hak cipta aplikasi kini tampil di kiri bawah peta.
* Metodologi dan petunjuk Favorit menjelaskan penyimpanan lokal di IndexedDB.

## v4.3.0 · Fase 5 dan 6

* [Konverter GTFS](docs/GTFS.md) memisahkan BRT 1–14, Transjabodetabek B/D/S/T/P dan Non-BRT, mengecualikan JAK dan membulatkan koordinat ke lima desimal. Peta memuat setiap kategori saat diaktifkan. Halte muncul mulai zoom 13 atau 15 sesuai kategori.
* Submenu Non-BRT mengikuti sakelar BRT. Area klik selebar 14 piksel, sorotan rute dan keterangan per baris memudahkan pemeriksaan perjalanan tanpa memindahkan pin.
* Hotspot Akses memakai gradasi radial pada canvas untuk menggantikan hexbin dan worker. Pengguna dapat melihat skor di posisi kursor. Pergantian CARTO dan OSM mempertahankan tampilan tile saat hotspot aktif.
* Pada desktop tanpa layar sentuh, peta bergeser saat kursor mendekati tepi. Panel dan dialog menghentikan gerakan.
* Panel dan kontrol mengikuti [panduan desain](DESIGN.md) untuk area sentuh, ruang aman, kontras dan umpan balik. Rencana 2045 berada di akhir daftar dengan sumber JUTPI-3 dan penjelasan pengaruhnya terhadap skor.

## v4.2.1 · Zoom dan ikon moda

* Pada zoom 19, peta CARTO memperbesar tile level 18. OSM tetap memakai level 19.
* Daftar stasiun terdekat dan inspector memakai empat ikon sesuai moda dan warna koridor. Metodologi menampilkan © 2026 Lorenzo Calvin.

## v4.2.0 · Fase 4B

* Menambahkan sakelar **Rencana 2045 (JUTPI-3)** di Lapisan peta. Secara bawaan sakelar mati. Garis putus-putus dan titik kecil membuka keterangan usulan saat diklik.
* Memisahkan 11 koridor dan 77 titik dari jaringan yang dipakai untuk menghitung skor. Validator dan tes memeriksa data rencana serta kesamaan laporan akses.
* Nama dan urutan simpul mengacu pada peta skematik JUTPI Phase-3 / FDTJ (2025). Koordinat masih berupa perkiraan dan tidak menunjukkan trase resmi.

## v4.1.1 · Penyempurnaan UI dan dokumentasi

* Menyelaraskan logo dan kolom pencarian pada ponsel. Tombol pencarian alamat tetap terlihat saat daftar digulir. Enter mengirim kueri alamat.
* Menambahkan tiga posisi lembar laporan, gerakan mengikuti jari dan indikator mode yang bergeser. Animasi mengikuti preferensi pengurangan gerak.
* Menambahkan Posisi Saat Ini beserta informasi akurasi dan alasan kegagalan. Pin lama tetap di tempat jika pencarian lokasi gagal.
* Menambahkan lisensi MIT, [arsitektur](ARCHITECTURE.md), riwayat versi dan aturan pemeliharaan dokumentasi. Koordinat rel tetap sama.

## v4.1.0 · Fase 4A

* Mengaktifkan CARTO Positron melalui API key dan memakai OSM saat key kosong.
* Memisahkan panTo untuk penempatan pin dari flyTo dan flyToBounds untuk navigasi.
* Memperpanjang LRT Jakarta Fase 1B hingga Manggarai sehingga data memuat 125 stasiun. Menambahkan vercel.json untuk rute SPA dan pembaruan service worker.

## v3.0.0 · Fase 3

* Menghapus base.bin, beralih ke peta raster, mengoptimalkan zoom, dan menambahkan pencarian alamat Nominatim.
* Memperluas jaringan KRL hingga jumlah keseluruhan mencapai 121 stasiun.

## v2.0.0 · Fase 2

* Menambahkan Compare A vs B, favorit IndexedDB, serta ekspor dan pemulihan backup JSON.

## v1.0.0 · Fase 1

* Menginisialisasi PWA, peta Leaflet, 96 stasiun dan perhitungan dasar Skor Akses Transit.

