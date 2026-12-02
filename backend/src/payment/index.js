'use strict';
const crypto = require('node:crypto');
const config = require('../config');

/**
 * Metode pembayaran yang ditawarkan ke pelanggan.
 * Kode metode mengikuti dokumentasi Duitku (PERLU DICEK ulang di dashboard/dokumentasi Duitku
 * akun kalian — metode yang aktif bisa berbeda per merchant). Bisa diganti lewat DUITKU_METHODS.
 * Format DUITKU_METHODS: "SP:qris:QRIS,BC:va:BCA,I1:va:BNI,BR:va:BRI,M2:va:Mandiri"
 */
const DEFAULT_METHODS = 'SP:qris:QRIS,BC:va:BCA Virtual Account,I1:va:BNI Virtual Account,BR:va:BRI Virtual Account,M2:va:Mandiri Virtual Account';
const METHODS = (process.env.DUITKU_METHODS || DEFAULT_METHODS).split(',').map((s) => {
  const [code, type, ...label] = s.split(':');
  return { code: code.trim(), type: type.trim(), label: label.join(':').trim() };
});

const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');
const safeEq = (a, b) => { const x = Buffer.from(String(a)); const y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

/* ---------------- Simulator (pengembangan & demo, TANPA uang sungguhan) ---------------- */
const simulator = {
  name: 'simulator',
  async createTransaction({ order, method, merchantOrderId }) {
    const ref = 'SIM' + crypto.randomBytes(5).toString('hex').toUpperCase();
    if (method.type === 'qris') return { reference: ref, qrString: `NANAKOE-SIMULASI|${merchantOrderId}|${order.total}` };
    const digits = String(order.customer_phone).replace(/^62/, '').padStart(12, '0').slice(-12);
    return { reference: ref, vaNumber: `8077${digits}` };
  },
  async checkStatus() { return null; },
  verifyCallback() { return false; },
};

/* ---------------- Duitku (API v2) ---------------- */
const duitku = {
  name: 'duitku',
  base() { return config.duitku.sandbox ? 'https://sandbox.duitku.com' : 'https://passport.duitku.com'; },
  async post(path, body) {
    const res = await fetch(`${this.base()}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, data };
  },
  /** Inquiry: signature = MD5(merchantCode + merchantOrderId + paymentAmount + apiKey) */
  async createTransaction({ order, method, merchantOrderId, email }) {
    const { merchantCode, apiKey } = config.duitku;
    const minutesLeft = Math.max(1, Math.round((new Date(order.payment_deadline).getTime() - Date.now()) / 60000));
    const body = {
      merchantCode,
      paymentAmount: order.total,
      paymentMethod: method.code,
      merchantOrderId,
      productDetails: `Pesanan ${order.code} - NANAKOE`,
      email,
      phoneNumber: `0${String(order.customer_phone).replace(/^62/, '')}`,
      customerVaName: order.customer_name.slice(0, 20),
      itemDetails: order.items.map((i) => ({ name: i.name.slice(0, 50), price: i.unit_price * i.qty, quantity: i.qty })),
      callbackUrl: `${config.publicApiUrl}/api/v1/payments/duitku/callback`,
      returnUrl: `${config.publicWebUrl}/pesanan/${order.code}`,
      signature: md5(merchantCode + merchantOrderId + order.total + apiKey),
      expiryPeriod: minutesLeft,
    };
    const { data } = await this.post('/webapi/api/merchant/v2/inquiry', body);
    if (data.statusCode !== '00') throw new Error(`Duitku menolak transaksi (${data.statusMessage || data.Message || 'tidak diketahui'}).`);
    return { reference: data.reference, paymentUrl: data.paymentUrl, vaNumber: data.vaNumber || null, qrString: data.qrString || null };
  },
  /** Cek status: signature = MD5(merchantCode + merchantOrderId + apiKey). statusCode "00" = sukses. */
  async checkStatus(merchantOrderId) {
    const { merchantCode, apiKey } = config.duitku;
    const { data } = await this.post('/webapi/api/merchant/transactionStatus', { merchantCode, merchantOrderId, signature: md5(merchantCode + merchantOrderId + apiKey) });
    if (!data || !data.statusCode) return null;
    return { paid: data.statusCode === '00', canceled: data.statusCode === '02', amount: Math.round(Number(data.amount)), reference: data.reference };
  },
  /** Callback: signature = MD5(merchantCode + amount + merchantOrderId + apiKey) */
  verifyCallback(b) {
    const { merchantCode, apiKey } = config.duitku;
    if (!b || !b.signature || b.merchantCode !== merchantCode) return false;
    return safeEq(md5(`${b.merchantCode}${b.amount}${b.merchantOrderId}${apiKey}`), String(b.signature).toLowerCase());
  },
};

const provider = config.paymentProvider === 'duitku' ? duitku : simulator;
module.exports = { provider, METHODS, isSimulator: provider === simulator, md5, _duitku: duitku };
