'use strict';
const { onRequest } = require('firebase-functions/v2/https');
const { defineString, defineSecret } = require('firebase-functions/params');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { makeHandler } = require('./rpc.cjs');

const app = initializeApp();
const scriptUrl = defineString('RK_SCRIPT_URL', {description:'Web app URL /exec untuk deployment API Ruang Kerja'});
const signingKey = defineSecret('RK_GATEWAY_KEY');
exports.ruangKerjaApi = onRequest({
  region:'asia-southeast1', timeoutSeconds:60, memory:'512MiB', maxInstances:5,
  concurrency:4, invoker:'public', secrets:[signingKey]
}, makeHandler({
  verify:token => getAuth(app).verifyIdToken(token, true),
  config:() => ({url:scriptUrl.value(), key:signingKey.value()})
}));
