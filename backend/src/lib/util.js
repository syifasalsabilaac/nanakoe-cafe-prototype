'use strict';
const crypto = require('node:crypto');

const TZ = 'Asia/Jakarta';

const rupiah = (n) => 'Rp ' + Number(n || 0).toLocaleString('id-ID');

/** Komponen tanggal/jam di zona WIB untuk sebuah Date. */
function wibParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hour12: false,
  }).formatToParts(date);
  const get = (t) => parts.find((p) => p.type === t).value;
  const wd = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[get('weekday')];
  return { y: +get('year'), m: +get('month'), d: +get('day'), hh: +get('hour') % 24, mm: +get('minute'), weekday: wd };
}

/** 'YYYY-MM-DD HH:MM' (WIB) -> Date */
function wibToDate(str) {
  const [d, t] = str.split(' ');
  return new Date(`${d}T${t}:00+07:00`);
}

const pad = (n) => String(n).padStart(2, '0');

function formatDateTime(iso, opts = {}) {
  if (!iso) return '-';
  const d = iso instanceof Date ? iso : new Date(iso);
  return new Intl.DateTimeFormat('id-ID', { timeZone: TZ, day: 'numeric', month: 'short', year: opts.year === false ? undefined : 'numeric', hour: '2-digit', minute: '2-digit' }).format(d).replace(/\./g, ':').replace(/:(\d\d)$/, '.$1');
}
function formatTime(iso) {
  const d = new Date(iso);
  const p = wibParts(d);
  return `${pad(p.hh)}.${pad(p.mm)}`;
}
function formatSchedule(str) {
  const d = wibToDate(str);
  const day = new Intl.DateTimeFormat('id-ID', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' }).format(d);
  return `${day} · ${str.split(' ')[1].replace(':', '.')} WIB`;
}

/** Slot waktu ambil/antar: 7 hari ke depan, hanya hari buka, tiap 30 menit, minimal 30 menit dari sekarang. */
function scheduleSlots(settings, now = new Date()) {
  const openDays = String(settings.open_days || '0,1,2,3,4,5,6').split(',').map(Number);
  const [oh, om] = (settings.open_time || '09:00').split(':').map(Number);
  const [ch, cm] = (settings.close_time || '20:00').split(':').map(Number);
  const minTime = now.getTime() + 30 * 60000;
  const days = [];
  for (let i = 0; i < 7; i++) {
    const base = new Date(now.getTime() + i * 86400000);
    const p = wibParts(base);
    if (!openDays.includes(p.weekday)) continue;
    const dateStr = `${p.y}-${pad(p.m)}-${pad(p.d)}`;
    const times = [];
    for (let mins = oh * 60 + om; mins <= ch * 60 + cm - 30; mins += 30) {
      const t = `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`;
      if (wibToDate(`${dateStr} ${t}`).getTime() >= minTime) times.push(t);
    }
    if (times.length) {
      const label = new Intl.DateTimeFormat('id-ID', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'short' }).format(wibToDate(`${dateStr} 12:00`));
      days.push({ date: dateStr, label: (i === 0 ? 'Hari ini, ' : i === 1 ? 'Besok, ' : '') + label, times });
    }
  }
  return days;
}

/** Apakah cafe sedang dalam jam operasional (WIB) sekarang. Terpisah dari tombol buka/tutup manual. */
function isOpenNow(settings, now = new Date()) {
  const p = wibParts(now);
  const openDays = String(settings.open_days || '0,1,2,3,4,5,6').split(',').map(Number);
  if (!openDays.includes(p.weekday)) return false;
  const toMin = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
  const cur = p.hh * 60 + p.mm;
  return cur >= toMin(settings.open_time || '09:00') && cur < toMin(settings.close_time || '20:00');
}

/** Kode pesanan: NNK-YYMMDD-XXXX (karakter acak tanpa huruf yang mirip). */
function orderCode(now = new Date()) {
  const p = wibParts(now);
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  const bytes = crypto.randomBytes(4);
  for (const b of bytes) s += alphabet[b % alphabet.length];
  return `NNK-${String(p.y).slice(2)}${pad(p.m)}${pad(p.d)}-${s}`;
}

/** Normalisasi nomor WA Indonesia ke format 62xxxxxxxxxx. */
function normalizePhone(raw) {
  let s = String(raw || '').replace(/[^\d+]/g, '');
  if (s.startsWith('+')) s = s.slice(1);
  if (s.startsWith('0')) s = '62' + s.slice(1);
  if (s.startsWith('8')) s = '62' + s;
  return /^62\d{8,13}$/.test(s) ? s : null;
}
function displayPhone(p) {
  if (!p) return '';
  const local = '0' + String(p).replace(/^62/, '');
  return local.replace(/(\d{4})(\d{4})(\d+)/, '$1 $2 $3');
}
const waLink = (phone, text) => `https://wa.me/${encodeURIComponent(phone)}?text=${encodeURIComponent(text || '')}`;

const STATUS = {
  menunggu_pembayaran: { label: 'Menunggu Pembayaran', tone: 'amber' },
  pesanan_masuk: { label: 'Pesanan Masuk', tone: 'blue' },
  diproses: { label: 'Diproses', tone: 'pink' },
  siap: { label: 'Siap Diambil', tone: 'green' },
  selesai: { label: 'Selesai', tone: 'gray' },
  dibatalkan: { label: 'Dibatalkan', tone: 'red' },
};
function statusLabel(status, method) {
  if (status === 'siap' && method === 'delivery') return 'Diantar Kurir';
  return (STATUS[status] || { label: status }).label;
}
const statusTone = (s) => (STATUS[s] || { tone: 'gray' }).tone;

const initials = (name) => String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

module.exports = { TZ, rupiah, wibParts, wibToDate, formatDateTime, formatTime, formatSchedule, scheduleSlots, isOpenNow, orderCode, normalizePhone, displayPhone, waLink, STATUS, statusLabel, statusTone, initials, pad };
