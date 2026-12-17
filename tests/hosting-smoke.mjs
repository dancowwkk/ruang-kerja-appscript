import assert from 'node:assert/strict';

const url = process.env.RK_TEST_ORIGIN || 'http://127.0.0.1:5000';
if (!['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) throw Error('Pakai emulator lokal.');
const page = await fetch(url);
assert.equal(page.status, 200);
const markup = await page.text();
assert.match(markup, /Ruang Kerja/);
const script = markup.match(/src="(\/assets\/firebase-[^"]+\.js)"/)[1];
assert.equal((await fetch(url + script)).status, 200);
assert.equal((await (await fetch(url + '/manifest.webmanifest')).json()).name, 'Ruang Kerja');
const denied = await fetch(url + '/api/rpc', {method:'POST', headers:{'Content-Type':'application/json'},
  body:JSON.stringify({action:'workspaceEntry',payload:{},room:''})});
assert.equal(denied.status, 401);
assert.match((await denied.json()).error, /masuk kembali/i);
console.log('LULUS · Firebase Hosting menyajikan aplikasi dan meneruskan API ke Functions yang memeriksa sesi.');
