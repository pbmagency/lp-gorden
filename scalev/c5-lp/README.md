# C5 Gorden Wallpaper Solo di Scalev

Frontend menggunakan **HTML Sales Page**. Sumber tampilan C5 adalah `Landing page single-scroll siap – Landing Gorden Wallpaper Solo.html` di root repo. Ekspor mengubah template editor menjadi HTML dengan interaksi browser untuk mosaik hero, katalog, galeri, carousel ulasan, FAQ, dan WhatsApp. Laravel menyimpan event C5 di laporan Analytics/Labs dengan sumber `/c5-lp`.

## Domain

Gunakan subdomain Scalev seperti `lp.gordenwallpapersolo.com`. Di Scalev, tambahkan subdomain tersebut dan salin record DNS persis seperti yang ditampilkan pada dashboard. `toko.gordenwallpapersolo.com` tetap melayani `/c4-lp`, Laravel, serta dashboard dan endpoint analytics. URL default dari store Scalev juga bisa dipakai. [Panduan domain Scalev](https://docs.scalev.com/en/domain-en)

## Aset dan HTML

1. Ekstrak `output/c5-lp-gambar-scalev.zip` dan unggah 63 file WebP di tab **Media** Scalev. ZIP bisa dibuat ulang dari root repo dengan `node scalev/c5-lp/build.mjs --images`.
2. Isi `scalev-images.json` dengan URL CDN Scalev hasil upload untuk setiap nama file. Hero, katalog, lightbox, ikon, dan carousel memakai mapping yang sama.
3. Jalankan `node scalev/c5-lp/build.mjs` dari root repo untuk membuat `output/c5-lp-scalev.html` dengan semua gambar dari CDN Scalev. Pratinjau lokal dibuat dengan `node scalev/c5-lp/build.mjs --preview` dan membaca isi `output/images/` untuk URL yang belum diisi.
4. Di halaman **HTML Sales Page**, buka **Code → Import HTML** dan impor HTML produksi. Gunakan **Security** untuk mengizinkan domain eksternal. [Panduan HTML Sales Page](https://tutorial.scalev.com/html-sales-page/)

## Backend dan tracking

Tambahkan origin publik yang dipilih ke environment Laravel, dengan skema dan tanpa path atau garis miring di akhir. Contoh untuk subdomain di atas:

```dotenv
SCALEV_C5_ORIGIN=https://lp.gordenwallpapersolo.com
```

Deploy Laravel melalui alur project dan perbarui cache konfigurasi. Endpoint `/analytics/c5-track` memakai sesi tab anonim. Event visit, scroll, waktu baca, section view, klik CTA, dan klik keluar ke WhatsApp masuk ke laporan Laravel. Konversi WhatsApp berarti klik menuju WhatsApp.

| Security di Scalev | Domain |
| --- | --- |
| Connect Sources | `https://toko.gordenwallpapersolo.com`, `https://*.google-analytics.com`, `https://*.analytics.google.com`, `https://www.googletagmanager.com`, `https://*.clarity.ms`, `https://*.plerdy.com` |
| Image Sources | `https://cdn.scalev.com` jika belum diizinkan, serta domain beacon gambar yang dipakai tag GTM |
| Style Sources dan Font Sources | `https://fonts.bunny.net` |
| Script Sources | `https://www.googletagmanager.com`, `https://www.clarity.ms`, `https://a.plerdy.com`, serta domain script yang dimuat oleh tag GTM |
| Frame Sources | `https://www.googletagmanager.com` |

GTM, GA4, Clarity, dan Plerdy memakai konfigurasi yang sama dengan C4. Jika PostHog aktif di C4, jalankan build HTML dengan `VITE_POSTHOG_KEY`, `VITE_POSTHOG_HOST`, dan `VITE_POSTHOG_CLIENT_ID` yang sama. Tambahkan host PostHog dan host aset yang dimuat SDK ke Security. Kredensial Meta CAPI tetap di Laravel dan job `SendMetaPageView` memakai queue `analytics`.

Setelah publish, periksa request `POST /analytics/c5-track` menghasilkan 200 dan event muncul sebagai `/c5-lp` di Labs. Uji domain baru di GTM Preview, GA4 DebugView, dan Meta Test Events. Jika GTM sudah memasang Meta Pixel, gunakan `window.__META_PAGE_VIEW_EVENT_ID` untuk event ID PageView yang sama dengan CAPI sebelum mempertimbangkan tracking Meta native Scalev.
