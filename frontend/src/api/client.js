import axios from 'axios';

export const API_BASE = import.meta.env.VITE_API_URL || '';

export const api = axios.create({
  baseURL: `${API_BASE}/api/v1`,
  withCredentials: true,
  timeout: 30000,
  // Header ini wajib untuk request yang mengubah data (proteksi CSRF di backend).
  headers: { 'X-Requested-With': 'nanakoe' },
});

/** Ubah error Axios jadi pesan yang bisa langsung ditampilkan ke pengguna. */
api.interceptors.response.use(
  (res) => res.data.data,
  (err) => {
    const body = err.response && err.response.data && err.response.data.error;
    const e = new Error(
      body ? body.message
        : err.code === 'ECONNABORTED' ? 'Koneksi lambat. Coba lagi.'
        : !err.response ? 'Tidak dapat terhubung ke server. Periksa koneksi internet.'
        : 'Terjadi kesalahan. Coba lagi.',
    );
    e.status = err.response ? err.response.status : 0;
    e.code = body ? body.code : 'NETWORK';
    e.details = body ? body.details || {} : {};
    return Promise.reject(e);
  },
);

export const mediaUrl = (u) => (u ? `${API_BASE}${u}` : null);
export const rupiah = (n) => 'Rp ' + Number(n || 0).toLocaleString('id-ID');
export const waLink = (phone, text) => `https://wa.me/${encodeURIComponent(phone || '')}?text=${encodeURIComponent(text || '')}`;
export const displayPhone = (p) => (p ? ('0' + String(p).replace(/^62/, '')).replace(/(\d{4})(\d{4})(\d+)/, '$1 $2 $3') : '');

const TZ = 'Asia/Jakarta';
export const fmtDateTime = (iso) => (iso ? new Intl.DateTimeFormat('id-ID', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '-');
export const fmtTime = (iso) => (iso ? new Intl.DateTimeFormat('id-ID', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '');
export function fmtSchedule(s) {
  if (!s) return '';
  const [d, t] = s.split(' ');
  const day = new Intl.DateTimeFormat('id-ID', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'short' }).format(new Date(`${d}T12:00:00+07:00`));
  return `${day} · ${t.replace(':', '.')} WIB`;
}

export const STATUS = {
  menunggu_pembayaran: { label: 'Menunggu Pembayaran', tone: 'amber' },
  pesanan_masuk: { label: 'Pesanan Masuk', tone: 'sky' },
  diproses: { label: 'Diproses', tone: 'rose' },
  siap: { label: 'Siap Diambil', tone: 'green' },
  selesai: { label: 'Selesai', tone: 'gray' },
  dibatalkan: { label: 'Dibatalkan', tone: 'red' },
};
export const statusLabel = (s, method) => (s === 'siap' && method === 'delivery' ? 'Diantar Kurir' : (STATUS[s] || { label: s }).label);
export const statusTone = (s) => (STATUS[s] || { tone: 'gray' }).tone;
