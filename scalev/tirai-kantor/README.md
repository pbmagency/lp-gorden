# Tirai Kantor di Scalev

Ekspor ini memakai desain, interaksi, nomor WhatsApp `081325300058`, dan pesan CTA dari `landing-tirai-kantor-standalone-v6.html`. Gambar yang cocok mengambil URL dari `../c5-lp/scalev-images.json`. Gambar khusus V6 tetap tertanam di HTML atau memakai URL asalnya.

## Build dan impor

1. Jalankan `node scalev/tirai-kantor/build.mjs` dari root repo.
2. Buat **HTML Sales Page** dengan slug `tirai-kantor`. Di **Code → Import HTML**, impor `output/tirai-kantor-scalev.html`. [Panduan HTML Sales Page](https://tutorial.scalev.com/html-sales-page/)
3. Atur **Security** sesuai tabel di bawah. Jika halaman memakai domain yang sama dengan C5, gunakan origin tersebut di pengaturan Laravel.

## Analytics

Setel `SCALEV_TIRAI_KANTOR_ORIGIN` di environment Laravel ke origin halaman Scalev, misalnya `https://lp.gordenwallpapersolo.com`, tanpa path atau garis miring di akhir. Deploy Laravel dan perbarui cache konfigurasi. HTML secara default mengirim event ke `https://toko.gordenwallpapersolo.com/analytics/tirai-kantor-track`. Untuk backend HTTPS lain, setel `VITE_TIRAI_KANTOR_BACKEND_ORIGIN` saat build.

Event kunjungan, kedalaman scroll, waktu baca, section view, klik CTA, dan klik keluar ke WhatsApp muncul di Analytics dan Labs sebagai `/tirai-kantor`. Konversi WhatsApp dihitung saat pengunjung membuka WhatsApp. PageView Meta CAPI memakai queue Laravel `analytics` dan event ID yang juga tersedia sebagai `window.__META_PAGE_VIEW_EVENT_ID` untuk deduplikasi dengan Pixel di GTM.

GTM, GA4, Clarity, dan Plerdy memakai konfigurasi C5. Untuk mengaktifkan PostHog, build dengan `VITE_POSTHOG_KEY`, `VITE_POSTHOG_HOST`, dan `VITE_POSTHOG_CLIENT_ID` yang digunakan C5. Izinkan host PostHog dan host aset SDK di Security.

| Security | Sumber |
| --- | --- |
| Connect Sources | `https://toko.gordenwallpapersolo.com`, `https://*.google-analytics.com`, `https://*.analytics.google.com`, `https://www.googletagmanager.com`, `https://*.clarity.ms`, `https://*.plerdy.com` |
| Image Sources | `data:`, `https://cdn.scalev.com`, `https://nanotechprotection.co.id`, `https://uns.ac.id`, `https://ugc.production.linktr.ee`, `https://duanaga.co.id`, `https://gordenwallpapersolo.com`, `https://images.glints.com`, `https://commons.wikimedia.org`, `https://upload.wikimedia.org`, `https://bpvpsurakarta.kemnaker.go.id`, `https://ritra.nl`, serta domain beacon dari tag GTM |
| Font Sources | `data:` untuk font Poppins dan Playfair Display yang tertanam |
| Script Sources | `https://www.googletagmanager.com`, `https://www.clarity.ms`, `https://a.plerdy.com`, serta domain skrip yang dimuat tag GTM |
| Frame Sources | `https://www.googletagmanager.com` |

Jika panel Scalev sudah mengizinkan `data:` untuk gambar dan font, gunakan setelan tersebut. Setelah publish, cek semua logo dan foto, uji CTA WhatsApp, pastikan `POST /analytics/tirai-kantor-track` mendapat 200, dan cari sumber `/tirai-kantor` di Analytics atau Labs. Gunakan GTM Preview, GA4 DebugView, dan Meta Test Events untuk memverifikasi integrasi pada domain publik.

## Pratinjau lokal

Jalankan `node scalev/tirai-kantor/build.mjs --preview` untuk membuat `output/tirai-kantor-preview.html`. Untuk menguji event, sajikan output melalui HTTP dan setel `SCALEV_TIRAI_KANTOR_ORIGIN` di Laravel lokal ke origin server pratinjau. Backend default untuk pratinjau adalah `http://127.0.0.1:8000`. Build pratinjau tidak memuat tag marketing C5.
