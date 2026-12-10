'use strict';
require('dotenv').config({ quiet: true });
const path = require('node:path');

const env = process.env.NODE_ENV || 'development';
const isProd = env === 'production';
const isTest = env === 'test';

const paymentProvider = (process.env.PAYMENT_PROVIDER || 'simulator').toLowerCase();
if (isProd && paymentProvider === 'simulator' && process.env.ALLOW_SIMULATOR_IN_PRODUCTION !== 'true') {
  throw new Error('PAYMENT_PROVIDER=simulator tidak boleh dipakai di production (isi kredensial Duitku), kecuali ALLOW_SIMULATOR_IN_PRODUCTION=true untuk demo.');
}
if (paymentProvider === 'duitku' && (!process.env.DUITKU_MERCHANT_CODE || !process.env.DUITKU_API_KEY)) {
  throw new Error('PAYMENT_PROVIDER=duitku membutuhkan DUITKU_MERCHANT_CODE dan DUITKU_API_KEY.');
}

module.exports = {
  env, isProd, isTest,
  port: Number(process.env.PORT || 4000),
  // Asal frontend yang diizinkan (CORS). Pisahkan dengan koma.
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:5173').split(',').map((s) => s.trim()).filter(Boolean),
  trustProxy: process.env.TRUST_PROXY === 'true',
  // Cookie lintas domain hanya jika frontend & backend beda domain tanpa proxy.
  cookieCrossSite: process.env.COOKIE_CROSS_SITE === 'true',
  db: {
    url: isTest ? `file:${path.join(require('node:os').tmpdir(), `nanakoe-test-${process.pid}.db`)}` : process.env.DATABASE_URL || `file:${path.join(__dirname, '..', 'data', 'nanakoe.db')}`,
    authToken: process.env.DATABASE_AUTH_TOKEN || undefined,
  },
  publicApiUrl: process.env.PUBLIC_API_URL || `http://localhost:${process.env.PORT || 4000}`,
  publicWebUrl: process.env.PUBLIC_WEB_URL || 'http://localhost:5173',
  paymentProvider,
  paymentTimeoutMinutes: Number(process.env.PAYMENT_TIMEOUT_MINUTES || 15),
  duitku: {
    merchantCode: process.env.DUITKU_MERCHANT_CODE || '',
    apiKey: process.env.DUITKU_API_KEY || '',
    sandbox: process.env.DUITKU_SANDBOX !== 'false',
  },
  aiServiceUrl: process.env.AI_SERVICE_URL || 'http://localhost:8000',
  aiServiceKey: process.env.AI_SERVICE_KEY || '',
  maxImageBytes: 6 * 1024 * 1024,
};
