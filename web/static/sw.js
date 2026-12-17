// Jika halaman utama dibuka tanpa jaringan, tawarkan untuk mencoba kembali.
// Data akun, bukti, dan jawaban API selalu diminta langsung ke server.
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.mode !== 'navigate' || event.request.method !== 'GET' ||
      url.origin !== self.location.origin || !['/', '/index.html'].includes(url.pathname)) return;
  event.respondWith(fetch(event.request).catch(() => new Response(
    '<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ruang Kerja</title><main><h1>Ruang Kerja</h1><p>Koneksi terputus. Sambungkan internet untuk membuka ruang kerja.</p><a href="/">Coba lagi</a></main></html>',
    {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}}
  )));
});
