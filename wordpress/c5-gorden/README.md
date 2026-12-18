# C5 Gorden di WordPress

Plugin membawa layout C5, gambar lokal, galeri, carousel ulasan, FAQ dan tombol WhatsApp. Kontennya dapat diubah lewat panel WordPress per bagian. Tampilan halaman memakai template C5 sendiri.

## Instal dan edit

1. Di WordPress, buka **Plugins → Add New Plugin → Upload Plugin**. Unggah `output/c5-gorden-wordpress.zip` lalu aktifkan **C5 Gorden Landing Page**.
2. Buka **Pengaturan → C5 Gorden** untuk mengedit teks, judul dan deskripsi SEO, nomor dan tautan WhatsApp, serta gambar. Klik **Pilih gambar** untuk menggunakan Media Library. Satu gambar atau teks yang sama dalam satu bagian bisa dipakai di beberapa elemen. Edit URL WhatsApp untuk mengganti pesan dan gunakan kolom nomor utama untuk mengganti nomor di seluruh halaman.
3. Klik **Simpan perubahan C5**. Dari tombol **Buka halaman C5 Gorden**, buka **Pratinjau** pada draf yang dibuat plugin. Jika sudah ada halaman dengan slug `c5-lp`, plugin memakai halaman itu sebagai pintasan admin. Pilih template **C5 Gorden** pada pengaturan halaman jika ingin memasang desain C5 padanya.
4. Terbitkan saat siap dan cek permalink publik. Untuk mendapatkan `/c5-lp/`, gunakan konfigurasi permalink WordPress yang mendukung slug. Plugin memakai pengaturan konten C5 yang sama untuk setiap halaman yang memilih template ini.

## Analytics dan pindah traffic

Pratinjau draf menonaktifkan tracking. Saat terbit, plugin memuat tag C5 serta mengirim event ke Laravel melalui `/analytics/c5-track`. Data tetap dicatat dengan sumber `/c5-lp`.

Sebelum mengalihkan traffic dari Scalev, setel `SCALEV_C5_ORIGIN` di Laravel ke origin WordPress yang menerima pengunjung, misalnya `https://gordenwallpapersolo.com`, lalu jalankan `php artisan config:cache`. Backend menerima satu origin untuk C5, jadi lakukan perubahan ini ketika URL WordPress sudah siap. Sesuaikan tujuan Worker setelah permalink WordPress bisa dibuka. Uji GTM Preview dan pastikan request `POST /analytics/c5-track` mendapat HTTP 200.

## Build ulang

Dari root repo, jalankan `python3 wordpress/c5-gorden/build.py` setelah dependensi Node terpasang. Build memakai sumber C5 yang sama dengan Scalev. `C5_SOURCE_HTML` dan `VITE_C5_BACKEND_ORIGIN` tersedia bila sumber atau backend memakai lokasi lain.
