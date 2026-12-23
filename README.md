# Jangkau — Peta Akses Jabodetabek

[Buka Jangkau](https://jangkau-jabodetabek.vercel.app/)

Jangkau adalah PWA untuk menilai akses rel dan gerbang tol di Jabodetabek.
Pilih satu titik atau bandingkan hingga lima lokasi dengan bobot Transit dan Tol yang dapat disesuaikan.
Jarak menggunakan garis lurus. Favorit tersimpan di browser melalui IndexedDB.

## Stack

React, TypeScript, Vite, Tailwind CSS, Leaflet, Turf.js dan Workbox.

## Menjalankan secara lokal

Gunakan Node.js 22.13+ dan npm.

```sh
npm ci
npm run dev
```

Buka alamat lokal yang ditampilkan Vite. Tanpa `VITE_CARTO_API_KEY`, peta memakai OpenStreetMap.

## Lisensi

[MIT](LICENSE) © Lorenzo Calvin (2026)

Data peta © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
