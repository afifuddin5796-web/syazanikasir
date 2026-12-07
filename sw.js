// Service Worker Syazani Kasir (PWA offline)
// PENTING: naikkan nomor CACHE_NAME setiap kali ada pembaruan file (index.html, lib/*),
// supaya HP/PC pengguna otomatis memuat versi terbaru.
const CACHE_NAME = 'syazanikasir-v1.16-1';

// Semua file aplikasi disimpan lokal, tidak ada yang diambil dari internet.
const FILES_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  './favicon.png',
  './apple-touch-icon.png',
  './icon-192x192.png',
  './icon-512x512.png',
  './lib/tailwind.css',
  './lib/html2canvas.min.js',
  './lib/html5-qrcode.min.js',
  './lib/xlsx.full.min.js',
  './lib/localforage.min.js'
];

// Install: simpan file satu per satu. Kalau ada satu file yang gagal, yang lain tetap tersimpan
// (cache.addAll membatalkan SEMUA kalau satu saja gagal).
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(
        FILES_TO_CACHE.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch((err) => {
            console.warn('SW: gagal menyimpan', url, err);
          })
        )
      ))
      .then(() => self.skipWaiting())
  );
});

// Activate: hapus cache versi lama.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // permintaan ke situs lain tidak dicampuri

  const halamanUtama = request.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');

  if (halamanUtama) {
    // Halaman utama: coba internet dulu supaya pembaruan langsung terlihat; kalau offline pakai simpanan.
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const salinan = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, salinan));
          }
          return response;
        })
        .catch(() => caches.match(request).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  // File lain (library, ikon, dll): pakai simpanan dulu (cepat & bisa offline), kalau belum ada ambil dari internet.
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response && response.status === 200) {
          const salinan = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, salinan));
        }
        return response;
      });
    })
  );
});
