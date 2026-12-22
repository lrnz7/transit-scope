# Desain TransitScope

Peta memenuhi layar dalam mode terang. Panel kiri di desktop dan lembar bawah yang bisa digeser di ponsel memberi ruang untuk membandingkan lokasi.

## Warna dan keterbacaan

- Gunakan Royal Blue `#334EAC` untuk aksi utama, sakelar aktif dan hotspot. Pertahankan warna resmi operator pada jalur rel.
- Gunakan teks `#142137` dan teks sekunder `#526177` di atas putih. Jaga kontras minimal 4,5:1 untuk teks biasa dan 3:1 untuk teks besar serta batas kontrol penting. Periksa di atas ruas OSM yang padat.
- Pakai DM Sans dan angka tabular untuk skor, jarak dan waktu. Tampilkan nilai skor dalam teks agar pengguna bisa membaca tingkat akses tanpa membedakan warna.
- Panel melayang memakai putih minimal 96% dan blur ringan hingga 8 px. Teks harus tetap terbaca jika browser mengabaikan blur.

## Tata letak dan interaksi

- Ikuti [Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/). Gunakan kelipatan 4 px untuk jarak. Mulai dari 8 px antarkontrol dan 16 px untuk isi panel.
- Selaraskan pusat sudut. Contohnya, wadah beradius 12 px dengan padding 4 px memuat tombol beradius 8 px.
- Sediakan area sentuh minimal 44 × 44 px termasuk seluruh baris sakelar dan hasil pencarian. Tunjukkan fokus keyboard dan beri umpan balik saat ditekan tanpa menggeser tata letak.
- Gunakan `100dvh` dan `viewport-fit=cover`. Hitung inset bawah satu kali dalam tinggi lembar yang tampak. Sisakan ruang untuk indikator beranda saat lembar terbuka dan untuk takik di sisi layar saat orientasi berubah.
