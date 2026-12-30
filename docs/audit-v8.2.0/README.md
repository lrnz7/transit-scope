# Audit jaringan tol v8.2.0 · Commit 1

Basis resmi v8.1.1, `3196d84` (parents `005941f`, `1514f48`). Hanya inventaris dan simulasi. Koordinat ditulis bujur, lintang. © OpenStreetMap contributors, ODbL.

[Hasil rekonsiliasi dan keputusan cakupan pada Commit 2](commit-2.md)

[Inventaris per garis dan persilangan](geometri.md) · [33 titik pengujian](koridor.md) · [Nilai mesin](koridor.json)

## Kesimpulan dan batas bukti

| Kasus | Temuan di produksi | Klasifikasi dan tindakan Commit 2 |
|---|---|---|
| Cibitung–Cilincing | 8 fitur aktif ref 17, 6 titik masuk, 0 fitur planned bernama sama atau ref 17 | Belum terbukti ada akses hilang. Cek simpang tengah dan ujung L1060 sebelum mengubah filter atau menambah akses. |
| Kosambi 2 | 3 node entry, 2 klaster, 1 referensi gardu, cabang ramp berbeda | Tidak ada duplikat koordinat. Belum terbukti salah arah atau salah kelas. Pertahankan ketiganya sampai jalur searah diperiksa. |
| Bocimi | 10 fitur aktif ref 2, 28 construction, 0 proposed bernama Bocimi atau Bogor–Ciawi–Sukabumi | 26 way dengan dua tag disebut dalam [catatan lama](../TOLL_AND_ARTERIAL.md), identitasnya belum terpulihkan. Tahan perubahan status sampai ada data mentah dan bukti operasi. |

Kriteria keputusan yang bisa diuji untuk ketiga kasus berikut berlaku per objek.

* **(a) Hilang dari OSM** jika ID atau pendahulunya ada pada riwayat OSM dan kini hilang. Periksa pemecahan way, penggantian ID dan riwayat penghapusan. Jika maksudnya objek OSM hilang saat ekstraksi, bandingkan hasil kueri lengkap dan masukan builder pada tanggal yang sama.
* **(b) Filter atau klasifikasi repo salah** jika objek yang memenuhi syarat ada di masukan mentah namun tertolak, salah status, atau salah arah saat builder dijalankan ulang. Simpan alasan penolakan dan uji regresi sebelum memperbaiki. Hilangnya ID way dari keluaran memang terjadi di builder, tetapi belum membuktikan kesalahan klasifikasi.
* **(c) Belum ada di OSM** memerlukan pembanding operator, pemeriksaan area dan riwayat tanpa padanan. Jangan mengarang ID atau menambahkan gardu sebagai akses. Objek yang sudah terwakili dengan benar tidak termasuk a–c.

Belum ada bukti yang cukup untuk menetapkan salah satu penyebab a–c pada dugaan di atas. Kedua endpoint publik mengembalikan 403 pada koneksi Cloud, termasuk setelah dicoba ulang. Manifest mencatat snapshot gates 2026-12-28T15:46:21Z dan links 2026-12-29T15:14:06Z. Snapshot main dan planned kosong. Perbedaan terhadap OSM terkini bisa berasal dari perubahan waktu. Status operasional perlu konfirmasi BPJT atau operator per seksi, arah dan tanggal efektif.

## Cibitung–Cilincing

Dua rantai ujung yang tersambung adalah R408–351–359 dan R409–352–358–360–47. Sambungan ke Cimanggis–Cibitung muncul di R267 dan R259. Panjang gabungan sekitar 68,39 km, sekitar 57,99 km di luar buffer 1 km dari 280 akses (aproksimasi bidang lokal, kedua jalur dihitung). Pada R351 di 107.050285, -6.118682, akses terdekat berjarak 6.819 m. Periksa apakah ada jalan masuk publik di sekitar celah ini. Jarak panjang sendiri tidak menunjukkan gerbang hilang. P97 dan P100 sekitar 120 dan 111 m dari koridor bernama Akses Timur Priok, jangan dipindah hanya karena dekat.

R = indeks toll-roads, L = toll-road-links, P = toll-roads-planned, mulai nol. Way di tabel berasal dari osm_hint pada akses. Pencocokan geometri terpisah dari petunjuk ID tersebut.

| Akses | Node OSM | Koordinat | Way utama dalam hint | Contoh rantai ramp menuju R |
|---|---:|---|---|---|
| Cilincing, name null | 1709788869 | 106.9350174, -6.1342724 | 888812182 | L1091–1090 → R408 |
| Tarumajaya | 8005033951 | 106.9901849, -6.1039409 | 888812180, 1063804708 | L935–941–938 → R409 |
| Tarumajaya | 10038889719 | 106.9904001, -6.1040102 | sama | L1064–941–938 → R409 |
| Gabus | 11575651340 | 107.0669052, -6.190568 | 748895475, 766520405 | L761–1160 → R351 |
| Telaga Asih | 6993999197 | 107.0970165, -6.2731184 | 866185140, 969542442 | L737–734 → R351 |
| Telaga Asih | 11383284373 | 107.096474, -6.2729258 | sama | L1051–737–734 → R351 |

Setiap akses berjarak kurang dari 1 m ke ramp terdekat. Penelusuran memakai vertex identik tanpa arah. L1083 bernama Simpang Susun Tambun Utara terhubung ke L762 di sekitar Gabus. Jangan menghitungnya sebagai GT tambahan dari nama simpang saja. Cibitung 8 (node 8073716235, 107.0807911, -6.2901934) memiliki hint way 673530375 Jakarta–Cikampek ref 1.

Dari 39 pasangan ramp–utama beririsan, 27 memiliki vertex bersama dan 12 hanya berpotongan dalam proyeksi. Periksa elevasi dan ID node sebelum menyambung. Ujung L513 berjarak 9,2 m ke garis lain tetapi hanya 0,4 m dari Cibitung 8. Ujung L1060 di 106.93811, -6.13886 berjarak 14,6 m dari L397 dan sekitar 370 m dari akses terdekat. Ini kandidat ujung terputus yang perlu dicocokkan dengan jalan umum dan arah keluar. Jangan menyambung otomatis.

## Kosambi 2

Semua bernama Gerbang Tol Kosambi 2, entry, verified=false, oneway_assumed=false. Ketiganya merujuk gardu node 12254426168 dan way 1285757077 Kamal–Balaraja. Angka klaster adalah akhiran toll-access-.

| Node | Koordinat | Klaster | Kelas jalan | Ramp terdekat dan sambungan |
|---|---|---|---|---|
| 7946410271 | 106.6962152, -6.0676534 | 7946410271 | secondary dan tertiary | 5,2 m ke L1171 → L1043 → L1045 → R419 |
| 13962275667 | 106.6960296, -6.0675896 | 7946410271 | secondary | 2,5 m ke L1187 → L1171 → L1043 → L1045 → R419 |
| 12254426164 | 106.6898241, -6.0760696 | 12254426163 | secondary | 0,4 m ke L1023 → L1045 → R419 |

Dua node pertama terpisah 21,7 m, memiliki hint way 1088413163 tujuan Kapuk, Pluit, Soekarno-Hatta dan cabang yang bertemu di 106.69552, -6.06827. Node ketiga berjarak sekitar 1.166–1.172 m dari keduanya. Geometri mendukung cabang berbeda menuju jalur bersama. Belum membuktikan dua arah berlawanan atau tiga akses publik yang sah. Verifikasi apakah tiap cabang bisa dimasuki dari jalan umum tanpa melewati akses lain.

[Builder akses](../../scripts/build-toll-access.py) mengelompokkan titik dengan nama jalan tol sama dalam 50 m, lalu mempertahankan entry dan both. Batas penelusuran 60 way dan 4.000 m, jalan service dan akses terlarang disisihkan. Periksa juga arah oneway dan ruas penghubung non-motorway. [nearestGates](../../src/lib/saw.ts) menyortir titik, tidak menggabungkan klaster. Tiga nama identik bisa mengisi tiga hasil, tetapi hanya jarak minimum menentukan skor Tol. Menghapus node barat menurunkan Tol di pin itu dari 100 ke 77. Menghapus salah satu pasangan dekat mengubah jarak di node itu menjadi 22 m tanpa mengubah skor bulat, tetapi mengubah 99 menjadi 98 di pin sekitar yang diuji.

## Bocimi dan Parungkuda

R454 memakai tanda hubung ASCII, sembilan lainnya memakai en dash. Delapan entry pada empat simpul tercantum di tabel koridor. Parungkuda memakai node 10262616243 dan 12006460978, gardu 12006461013 serta hint way utama 1295715966. L1085 menyentuh R309 dan P25 di 106.77122, -6.84826. L1086 menyentuh R310 dan P15 di 106.77124, -6.84754. L1087 dan L1088 juga bernama Simpang Susun Parungkuda. Ramp menuju GT aktif dapat berdampingan dengan konstruksi lanjutan. Tidak ada panjang garis yang tumpang tindih antara 28 P dan jalur aktif. Hanya P15 dan P25 menyentuh jalur aktif.

Semua P13–15, P25, P126–149 berstatus construction, osm_only_unverified, tanpa check_date. [Builder planned](../../scripts/build-toll-roads-planned.py) memilih status dari highway, memeriksa tag pasangannya, bukti tol, duplikasi serta tumpang tindih. Jika highway=construction dan proposed juga terisi, tag kedua tidak otomatis menjadikannya rencana. File produksi membuang ID dan tag asli. [Builder aktif](../../scripts/build-toll-roads.py) juga menggabungkan way. Jangan menebak 26 ID dari urutan fitur. File toll-future-crosscheck.csv dan toll-roads-planned-raw.geojson tidak ditemukan dalam riwayat Git yang tersedia.

Prioritas pertama adalah memeriksa P15/P25 di batas operasi lalu menelusuri kedua jalur ke selatan hingga P13/P14. Cocokkan kolom output_index0, id, highway, construction, proposed, opening_date dan decision pada CSV lama. Periksa pula R309/R310. Pindahkan hanya rentang yang terbukti berubah, hindari garis ganda dan audit entry secara terpisah.

## Skor dan pendamping

Baseline rekonstruksi 7484f32 di /workspace/v8-baselines/v8.0.0.json tetap utuh. SHA-256 ac7de72ae6a931c592bc13fcba22dfba6bca62746aeb577889536ed4b45d8423. Menghitung ulang 198 koordinat tersimpan dengan analyze, nearestGates, nearestArterial dan saw pada 3196d84 menghasilkan **0/594** selisih. [33 pin terpisah](koridor.md) memberi 99 nilai tambahan. Simulasi hapus atau tambah diuji satu per satu di memori. Belum ada perubahan skor produksi yang diwajibkan sebelum lokasi koreksi terbukti.

Gaya proposed di [Roads.tsx](../../src/Roads.tsx) tetap #947348, 2,6 px, dash 9 7. Legenda di [main.tsx](../../src/main.tsx) dan peta memakai futureStyles yang sama. Tidak ditemukan regresi konfigurasi. Bocimi di planned memakai construction (#a16207, 3 px), sehingga tidak memakai swatch proposed. Perubahan status garis saja wajib menghasilkan nol perubahan skor.

## Verifikasi lokal sebelum Commit 2

Dari root repo, gunakan Bash, curl, Python dengan Shapely 2. Simpan di luar repo. Kueri mengambil jalan tol, jalan terkait pada node bersama, gardu dan node geometri. Bbox mengikuti urutan selatan, barat, utara, timur.

```bash
set -e
out="$HOME/audit-tol-v820"
mkdir -p "$out"
for area in cibitung kosambi bocimi; do
  curl --fail --show-error --silent --max-time 240 \
    --data-urlencode "data@docs/audit-v8.2.0/$area.overpassql" \
    https://overpass-api.de/api/interpreter -o "$out/$area.json"
  python docs/audit-v8.2.0/cek-osm.py "$out/$area.json" > "$out/$area-cek.json"
done
```

Lihat snapshot, candidates (arah, node, way, jejak ramp), matches (kandidat geometri per indeks) dan dual (semua way dengan construction dan proposed di bbox, termasuk jalan lain). Batasi dual ke way yang cocok dengan Bocimi dan periksa tag mentah. Untuk tiap P, cek kedua ujung, panjang dalam buffer 5 m, jarak Hausdorff, pemecahan way dan jalur paralel. Jarak kecil tidak menjamin identitas. Kueri lokal tidak memuat seluruh jaringan, overrides atau exclusions produksi. Hasil kosong di tepi bbox perlu kueri lebih luas. Pembanding diuji dengan fixture sintetis, belum diuji terhadap server langsung. Untuk memulihkan tepat 26 ID historis tetap diperlukan CSV asli atau ekspor mentah sezaman.

**Berhenti di audit.** Tunggu konfirmasi sebelum mengubah data.

### Pemulihan ID historis jika CSV lama tersedia

Simpan CSV asli sebagai `$HOME/audit-tol-v820/toll-future-crosscheck.csv`. Jalankan dari root repo. Perintah ini memeriksa indeks dan kedua ujung terhadap versi produksi serta mencetak semua baris Bocimi, termasuk yang ditolak builder. Periksa baris mana yang benar-benar memuat dua tag sebelum menyimpulkan jumlahnya.

```bash
python - <<'PY'
import csv, json
from pathlib import Path
data = json.loads(Path("public/data/toll-roads-planned.geojson").read_bytes())["features"]
path = Path.home() / "audit-tol-v820/toll-future-crosscheck.csv"
with path.open(encoding="utf-8-sig", newline="") as stream:
    for row in csv.DictReader(stream):
        if not any(k in row["name"].lower() for k in ("sukabumi", "bocimi")):
            continue
        idx = row["output_index0"]
        if idx:
            coords = data[int(idx)]["geometry"]["coordinates"]
            for side, point in [("start", coords[0]), ("end", coords[-1])]:
                for axis, value in zip(("lon", "lat"), point):
                    if abs(float(row[axis + "_" + side]) - value) > 0.000006:
                        raise ValueError("CSV tidak sejajar dengan produksi di P" + idx)
        print(idx, row["id"], row["highway"], row["construction"], row["proposed"], row["decision"])
PY
```
