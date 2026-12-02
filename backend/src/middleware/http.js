'use strict';
const crypto = require('node:crypto');
const db = require('../db');
const config = require('../config');

/** Error dengan status HTTP & kode yang konsisten untuk frontend. */
class ApiError extends Error {
  constructor(status, code, message, details) { super(message); this.status = status; this.code = code; this.details = details; }
}
const bad = (msg, details) => new ApiError(400, 'VALIDATION_ERROR', msg, details);
const notFound = (msg = 'Data tidak ditemukan.') => new ApiError(404, 'NOT_FOUND', msg);
const conflict = (code, msg) => new ApiError(409, code, msg);

/** Validasi body/query/params dengan Joi. */
const validate = (schema, where = 'body') => (req, res, next) => {
  const { value, error } = schema.validate(req[where], { abortEarly: false, stripUnknown: true, convert: true });
  if (error) {
    const details = {};
    for (const d of error.details) { const k = d.path.join('.') || '_'; if (!details[k]) details[k] = d.message; }
    return next(bad(Object.values(details)[0], details));
  }
  if (where === 'query') Object.defineProperty(req, 'validQuery', { value }); else req[where] = value;
  next();
};

/** Proteksi CSRF: request yang mengubah data wajib membawa header khusus (tidak bisa dikirim form lintas situs). */
function requireAppHeader(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.path.startsWith('/api/v1/payments/duitku/callback')) return next(); // diverifikasi dengan signature
  if (req.get('x-requested-with') === 'nanakoe') return next();
  next(new ApiError(403, 'CSRF', 'Permintaan ditolak.'));
}

/* ---------- Sesi login (cookie httpOnly + token acak yang di-hash di database) ---------- */
const COOKIE = 'nk_sid';
const hash = (t) => crypto.createHash('sha256').update(t).digest('hex');
const cookieOpts = () => ({
  httpOnly: true,
  secure: config.isProd,
  sameSite: config.cookieCrossSite ? 'none' : 'lax',
  path: '/',
  maxAge: 7 * 24 * 3600 * 1000,
});

async function createSession(res, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  await db.run('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)', [hash(token), userId, new Date(Date.now() + 7 * 86400000).toISOString()]);
  res.cookie(COOKIE, token, cookieOpts());
}
async function destroySession(req, res) {
  const t = req.cookies && req.cookies[COOKIE];
  if (t) await db.run('DELETE FROM sessions WHERE token_hash = ?', [hash(t)]);
  res.clearCookie(COOKIE, { ...cookieOpts(), maxAge: undefined });
}
async function loadUser(req, res, next) {
  try {
    const t = req.cookies && req.cookies[COOKIE];
    req.user = null;
    if (t) {
      req.user = await db.get(`SELECT u.id, u.name, u.email, u.phone, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?`, [hash(t), new Date().toISOString()]);
    }
    next();
  } catch (e) { next(e); }
}
const requireCustomer = (req, res, next) => (req.user && req.user.role === 'pelanggan' ? next() : next(new ApiError(401, 'UNAUTHORIZED', 'Silakan masuk sebagai pelanggan.')));
const requireAdmin = (req, res, next) => (req.user && req.user.role === 'admin' ? next() : next(new ApiError(401, 'UNAUTHORIZED', 'Khusus pengelola. Silakan masuk.')));

const asyncH = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof ApiError) return res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: { code: 'TOO_LARGE', message: 'Data terlalu besar.' } });
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: { code: 'TOO_LARGE', message: 'Ukuran foto maksimal 6 MB.' } });
  if (!config.isTest) console.error(err);
  res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Terjadi kesalahan di server. Coba lagi beberapa saat.' } });
}

module.exports = { ApiError, bad, notFound, conflict, validate, requireAppHeader, createSession, destroySession, loadUser, requireCustomer, requireAdmin, asyncH, errorHandler };
