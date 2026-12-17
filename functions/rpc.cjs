'use strict';
const { createHmac, randomUUID } = require('node:crypto');

const MAX_BODY = 24 * 1024 * 1024; // Delapan nota 2 MiB dalam base64, termasuk metadata.
function validRequest(body) {
  return body && typeof body === 'object' && !Array.isArray(body) &&
    Object.keys(body).every(k => ['action','payload','room'].includes(k)) &&
    typeof body.action === 'string' && /^[a-z][A-Za-z0-9]{0,63}$/.test(body.action) &&
    body.payload && typeof body.payload === 'object' && !Array.isArray(body.payload) &&
    typeof body.room === 'string' && body.room.length <= 160;
}

async function callScript({url, key}, claims, input, fetchImpl = fetch) {
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec$/.test(url) ||
      !/^[0-9a-f]{64}$/i.test(key)) throw Error('Konfigurasi API');
  const body = JSON.stringify({v:1, issued:Date.now(), nonce:randomUUID(),
    email:claims.email.trim().toLowerCase(), expires:claims.exp * 1000,
    action:input.action, payload:input.payload, room:input.room});
  const sig = createHmac('sha256', key).update(body).digest('hex');
  const signal = AbortSignal.timeout(54000);
  let r = await fetchImpl(url + '/rpc', {method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({body,sig}), redirect:'manual', signal});
  // ContentService merespons lewat GET ke URL hasil sekali pakai milik Google.
  if ([302,303].includes(r.status)) {
    const target = new URL(r.headers.get('location') || '', url);
    if (target.origin !== 'https://script.googleusercontent.com' || target.username || target.password)
      throw Error('Tujuan pengalihan API');
    r = await fetchImpl(target.href, {method:'GET', redirect:'error', signal});
  }
  if (!r.ok || !r.headers.get('content-type')?.toLowerCase().includes('application/json'))
    throw Error('Periksa deployment API Apps Script');
  const result = await r.json();
  if (!result || typeof result.ok !== 'boolean' || (!result.ok && typeof result.error !== 'string'))
    throw Error('Respons API');
  return result;
}

function makeHandler({verify, config, forward = callScript}) {
  return async function rpc(req, res) {
    res.set('Cache-Control','private, no-store');
    if (req.method !== 'POST') return res.set('Allow','POST').status(405).json({error:'Gunakan POST.'});
    if (!req.is('application/json') || !validRequest(req.body))
      return res.status(400).json({error:'Format permintaan tidak valid.'});
    if (req.rawBody?.length > MAX_BODY) return res.status(413).json({error:'Ukuran permintaan terlalu besar.'});
    const bearer = /^Bearer ([^\s,]+)$/.exec(req.get('authorization') || '');
    if (!bearer) return res.status(401).json({error:'SESI: Silakan masuk kembali.'});
    let user;
    try {user = await verify(bearer[1]);}
    catch {return res.status(401).json({error:'SESI: Masuk kembali dengan Google.'});}
    if (user.firebase?.sign_in_provider !== 'google.com' || user.email_verified !== true ||
        typeof user.email !== 'string' || !user.email || !Number.isSafeInteger(user.exp))
      return res.status(403).json({error:'Gunakan akun Google terverifikasi yang didaftarkan Master.'});
    try {
      const result = await forward(config(), user, req.body);
      if (!result.ok) return res.status(result.denied ? 403 : 400).json({error:result.error});
      return res.json({data:result.data ?? null});
    } catch {
      return res.status(502).json({error:'API Ruang Kerja belum dapat dihubungi. Coba lagi dengan isian yang sama. Jika berulang, minta Master memeriksa deployment API.'});
    }
  };
}
module.exports = { makeHandler, callScript };
