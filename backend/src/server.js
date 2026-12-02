'use strict';
const config = require('./config');
const app = require('./app');
const db = require('./db');
const { expireUnpaid } = require('./lib/orders');

(async () => {
  await db.migrate();
  const n = await db.get('SELECT COUNT(*) c FROM products');
  if (!n.c) console.log('Database masih kosong → jalankan "npm run seed" untuk mengisi menu NANAKOE & akun pengelola.');
  setInterval(() => expireUnpaid().catch((e) => console.error(e)), 30 * 1000).unref();
  app.listen(config.port, () => console.log(`API NANAKOE di ${config.publicApiUrl} (mode ${config.env}, pembayaran ${config.paymentProvider})`));
})();
