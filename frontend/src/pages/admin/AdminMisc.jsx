import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, Info, Trash2 } from 'lucide-react';
import { api, displayPhone, fmtDateTime, mediaUrl, rupiah } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { Button, Empty, ErrorState, Field, Notice, PageLoader, Stars } from '../../components/ui';
import ImageEditor from '../../components/ImageEditor';

const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export function AdminSettings() {
  const { toast, loadCatalog } = useApp();
  const [s, setS] = useState(null);
  const [f, setF] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [slot, setSlot] = useState(null);
  const load = useCallback(() => api.get('/admin/settings').then((d) => {
    setS(d);
    setF({ cafe_name: d.cafe_name, tagline: d.tagline, address: d.address, hours_text: d.hours_text, open_days: d.open_days.split(',').map(Number), open_time: d.open_time, close_time: d.close_time, whatsapp: displayPhone(d.whatsapp), instagram: d.instagram, halal: d.halal });
  }).catch((e) => toast(e.message, 'error')), [toast]);
  useEffect(() => { load(); }, [load]);
  if (!s || !f) return <PageLoader />;
  const set = (k) => (e) => { const v = e.target.value; setF((x) => ({ ...x, [k]: v })); setErrors((x) => (x[k] ? { ...x, [k]: undefined } : x)); };

  async function save(e) {
    e.preventDefault(); setBusy(true); setErrors({});
    try { await api.put('/admin/settings', f); toast('Pengaturan tersimpan.'); load(); loadCatalog(); }
    catch (ex) { setErrors({ ...ex.details, _: ex.message }); } finally { setBusy(false); }
  }

  const IMG = {
    logo: { title: 'Logo cafe', aspect: 1, output: [400, 400], round: true, shrink: true },
    hero: { title: 'Foto utama beranda', aspect: 5 / 4, output: [900, 720], round: false, shrink: true }
  };

  const heroImages = s.hero_images || [];

  return (
    <div className="flex flex-col gap-5">
      <h1 className="h1">Pengaturan Cafe</h1>
      
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Logo cafe tetap satu gambar */}
        <div className="card flex items-center gap-4 p-5">
          <div className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-pri bg-bg">
            {s.logo
              ? <img src={mediaUrl(s.logo.url)} alt="Logo cafe" className="size-full object-contain" />
              : <span className="font-display text-3xl text-pink/60">N</span>}
          </div>
          <div className="flex flex-col gap-2">
            <strong className="text-sm">Logo cafe</strong>
            <span className="text-xs text-muted">{s.logo ? 'Logo sudah diunggah.' : 'Belum ada logo.'}</span>
            <div className="flex gap-2">
              <button className="btn-outline btn-sm" onClick={() => setSlot('logo')}>
                <Camera className="size-4" />{s.logo ? 'Ubah' : 'Unggah'}
              </button>
              {s.logo && (
                <button className="btn-ghost btn-sm text-danger" onClick={async () => {
                  if (window.confirm('Hapus logo cafe?')) {
                    await api.delete('/admin/settings/image/logo');
                    load();
                    loadCatalog();
                  }
                }}>
                  <Trash2 className="size-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Foto utama beranda maksimal 3 gambar */}
        <div className="card flex flex-col gap-3 p-5">
          <div>
            <strong className="text-sm">Foto utama beranda</strong>
            <p className="text-xs text-muted">{heroImages.length}/3 foto terunggah</p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {heroImages.map((photo, index) => (
              <div key={`${photo.url}-${index}`} className="flex flex-col gap-2">
                <img src={mediaUrl(photo.url)} alt={`Foto utama ${index + 1}`} className="h-24 w-full rounded-lg border border-line object-contain" />
                <button className="btn-ghost btn-sm text-danger" onClick={async () => {
                  if (window.confirm(`Hapus foto utama ${index + 1}?`)) {
                    await api.delete('/admin/settings/image/hero', { params: { index } });
                    load();
                    loadCatalog();
                  }
                }}>
                  <Trash2 className="size-4" /> Hapus
                </button>
              </div>
            ))}
          </div>

          {heroImages.length < 3 && (
            <button className="btn-outline btn-sm self-start" onClick={() => setSlot('hero')}>
              <Camera className="size-4" /> Unggah foto ({heroImages.length}/3)
            </button>
          )}
        </div>
      </section>
      <form onSubmit={save} noValidate className="card flex flex-col gap-4 p-5 md:p-6">
        {errors._ && <Notice tone="error">{errors._}</Notice>}
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Nama cafe" error={errors.cafe_name}><input className="input" value={f.cafe_name} onChange={set('cafe_name')} maxLength={60} /></Field>
          <Field label="Tagline"><input className="input" value={f.tagline} onChange={set('tagline')} maxLength={100} /></Field>
        </div>
        <Field label="Alamat" error={errors.address}><textarea className="input min-h-20" value={f.address} onChange={set('address')} maxLength={200} /></Field>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Nomor WhatsApp admin" error={errors.whatsapp} hint="Dipakai tombol WhatsApp di website (refund, ongkir, pertanyaan)."><input className="input" value={f.whatsapp} onChange={set('whatsapp')} inputMode="tel" maxLength={20} /></Field>
          <Field label="Instagram"><input className="input" value={f.instagram} onChange={set('instagram')} maxLength={40} /></Field>
        </div>
        <Field label="Info halal"><input className="input" value={f.halal} onChange={set('halal')} maxLength={80} /></Field>
        <fieldset className="flex flex-col gap-2"><legend className="label mb-1.5">Hari buka (untuk jadwal pickup/delivery)</legend>
          <div className="flex flex-wrap gap-2">{DAYS.map((d, i) => <button type="button" key={d} onClick={() => setF({ ...f, open_days: f.open_days.includes(i) ? f.open_days.filter((x) => x !== i) : [...f.open_days, i].sort() })} className={`chip ${f.open_days.includes(i) ? 'chip-active' : ''}`} aria-pressed={f.open_days.includes(i)}>{d}</button>)}</div>
          {errors.open_days && <small className="text-xs text-danger">Pilih minimal satu hari.</small>}</fieldset>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Jam buka"><input type="time" className="input" value={f.open_time} onChange={set('open_time')} /></Field>
          <Field label="Jam tutup" error={errors.close_time}><input type="time" className="input" value={f.close_time} onChange={set('close_time')} /></Field>
          <Field label="Teks jam buka di website" error={errors.hours_text}><input className="input" value={f.hours_text} onChange={set('hours_text')} maxLength={60} /></Field>
        </div>
        <Button className="btn-primary self-start" loading={busy}>Simpan pengaturan</Button>
      </form>
      <ImageEditor open={!!slot} onClose={() => setSlot(null)} title={slot ? IMG[slot].title : ''} aspect={slot ? IMG[slot].aspect : 1} output={slot ? IMG[slot].output : [400, 400]} allowShrink={slot ? IMG[slot].shrink : false} round={slot ? IMG[slot].round : true}
        initial={slot && s[slot] && s[slot].source_url ? { source_url: s[slot].source_url, crop: s[slot].crop } : null}
        onSave={async (fd) => { await api.post(`/admin/settings/image/${slot}`, fd); toast('Foto tersimpan.'); load(); loadCatalog(); }} />
    </div>
  );
}

export function AdminFeedback() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const load = useCallback(() => api.get('/admin/feedback').then(setD).catch((e) => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);
  if (err) return <ErrorState message={err} onRetry={load} />;
  if (!d) return <PageLoader />;
  return (
    <div className="flex flex-col gap-5">
      <div><h1 className="h1">Feedback Pelanggan</h1><p className="text-sm text-muted">{d.stat.n ? `${d.stat.n} ulasan · rata-rata ${Number(d.stat.avg).toFixed(1)} / 5` : 'Belum ada ulasan'}</p></div>
      {!d.list.length && <Empty>Ulasan muncul setelah pelanggan menilai pesanan yang selesai.</Empty>}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {d.list.map((f, i) => (
          <article key={i} className="card flex flex-col gap-2 p-5">
            <div className="flex justify-between gap-2"><strong className="text-sm">{f.customer_name}</strong><span className="text-xs text-muted">{fmtDateTime(f.created_at)}</span></div>
            <Stars value={f.rating} /><p className="text-sm">{f.comment || <span className="italic text-muted">(tanpa komentar)</span>}</p>
            <Link to={`/pengelola/pesanan/${f.code}`} className="text-xs text-pri">{f.code}</Link>
          </article>
        ))}
      </div>
    </div>
  );
}

function Bars({ rows, label, value, fmt = (v) => v }) {
  const max = Math.max(1, ...rows.map(value));
  return (
    <div className="flex flex-col gap-2">
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[minmax(0,140px)_1fr_auto] items-center gap-3 text-[12.5px]">
          <span className="truncate text-muted">{label(r)}</span>
          <span className="h-2.5 overflow-hidden rounded-full bg-sand"><span className="block h-full rounded-full bg-pri" style={{ width: `${(value(r) / max) * 100}%` }} /></span>
          <strong className="text-right">{fmt(value(r))}</strong>
        </div>
      ))}
      {!rows.length && <p className="text-sm text-muted">Belum ada data.</p>}
    </div>
  );
}

const INTENT = { tanya_produk: 'Tanya menu/harga', info_cafe: 'Info cafe', pemesanan: 'Cara pesan', keluhan: 'Keluhan', sapaan: 'Sapaan', di_luar_konteks: 'Di luar topik' };

export function AdminInsights() {
  const [days, setDays] = useState(30);
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const load = useCallback(() => api.get('/admin/insights', { params: { days } }).then(setD).catch((e) => setErr(e.message)), [days]);
  useEffect(() => { setD(null); load(); }, [load]);
  if (err) return <ErrorState message={err} onRetry={load} />;
  if (!d) return <PageLoader />;
  const k = d.kpi;
  const KPI = [['Pendapatan via website', rupiah(k.revenue)], ['Pesanan dibayar', k.orders], ['Rata-rata per pesanan', rupiah(k.aov)], ['Rating', k.rating_avg ? `${k.rating_avg} / 5 (${k.rating_count})` : '-']];
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="h1">Insight Bisnis</h1><p className="text-sm text-muted">Hasil analisis tim Data Science dari data pesanan & chatbot.</p></div>
        <select className="input w-auto" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Periode"><option value={7}>7 hari</option><option value={30}>30 hari</option><option value={90}>90 hari</option></select>
      </div>
      {d.data_label && <Notice tone="info" title="Label data">{d.data_label}</Notice>}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">{KPI.map(([a, b]) => <div key={a} className="card p-4"><span className="text-xs text-muted">{a}</span><strong className="mt-1 block text-2xl font-semibold text-pri-900">{b}</strong></div>)}</section>
      <section className="card flex flex-col gap-2 p-5">
        <h2 className="h3">Estimasi komisi yang tidak terpotong</h2>
        <strong className="text-3xl font-semibold text-pri-900">{rupiah(d.commission.saved_estimate)}</strong>
        <p className="flex items-start gap-1.5 text-xs text-muted"><Info className="mt-0.5 size-3.5 shrink-0" />Jika {k.orders} pesanan ini dijual lewat platform pihak ketiga (komisi {d.commission.assumption_pct}%), dikurangi biaya pembayaran website ±{d.commission.gateway_fee_pct}%. {d.commission.note}</p>
      </section>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card p-5"><h2 className="h3 mb-3">Menu terlaris</h2><Bars rows={d.top_products} label={(r) => r.name} value={(r) => r.qty} fmt={(v) => `${v} porsi`} /></section>
        <section className="card p-5"><h2 className="h3 mb-3">Pendapatan harian</h2><Bars rows={d.daily.slice(-10)} label={(r) => r.day.slice(5).split('-').reverse().join('/')} value={(r) => r.revenue} fmt={rupiah} /></section>
        <section className="card p-5"><h2 className="h3 mb-3">Pickup vs Delivery</h2><Bars rows={d.by_method} label={(r) => (r.method === 'delivery' ? 'Delivery' : 'Pickup')} value={(r) => r.n} fmt={(v) => `${v} pesanan`} /></section>
        <section className="card p-5"><h2 className="h3 mb-3">Jam ramai pemesanan</h2><Bars rows={d.by_hour} label={(r) => `${String(r.hour).padStart(2, '0')}.00`} value={(r) => r.n} fmt={(v) => `${v}`} /></section>
        <section className="card p-5"><h2 className="h3 mb-3">Yang ditanyakan ke chatbot</h2><Bars rows={d.chat.intents} label={(r) => INTENT[r.intent] || r.intent} value={(r) => r.n} />
          {d.chat.recent_questions.length > 0 && <ul className="mt-4 flex flex-col gap-1.5 border-t border-line pt-3 text-[12.5px]">{d.chat.recent_questions.slice(0, 6).map((q, i) => <li key={i} className="flex justify-between gap-3"><span className="truncate">“{q.content}”</span><span className="shrink-0 text-muted">{INTENT[q.intent] || '-'}</span></li>)}</ul>}</section>
        <section className="card p-5"><h2 className="h3 mb-1">Rekomendasi paket hemat</h2><p className="mb-3 text-xs text-muted">Kombinasi makanan berat + minuman termurah yang tersedia (analisis harga tim Data Science) — bisa dipromosikan untuk pelanggan yang sensitif harga.</p>
          {d.hemat_combos.map((c, i) => <div key={i} className="flex justify-between gap-3 border-t border-line py-2 text-[13px] first:border-t-0"><span>{c.makanan} + {c.minuman}</span><strong>{rupiah(c.total)}</strong></div>)}</section>
      </div>
    </div>
  );
}

export function AdminGuide() {
  const S = [
    ['Saat ada pesanan baru', ['Muncul notifikasi (bunyi + pop-up) dan angka merah di menu Pesanan. Biarkan halaman Pesanan tetap terbuka saat jam operasional.', 'Buka pesanan → periksa item, catatan, jadwal, dan metode (Pickup/Delivery).', 'Tekan "Mulai Proses Pesanan" saat mulai disiapkan.']],
    ['Pesanan pickup', ['Setelah siap, tekan "Tandai Siap Diambil" — pelanggan melihat statusnya otomatis.', 'Cocokkan ID pesanan (atau struk digital) pelanggan, serahkan, lalu tekan "Tandai Selesai".']],
    ['Pesanan delivery', ['Tekan "Konfirmasi ongkir via WhatsApp" dan sepakati ongkir dengan pelanggan.', 'Pesan kurir, lalu tekan "Serahkan ke Kurir". Ongkir dibayar pelanggan langsung ke kurir (COD).', 'Setelah diterima pelanggan, tekan "Tandai Selesai".']],
    ['Membatalkan pesanan yang sudah dibayar', ['Tekan "Batalkan Pesanan", pilih alasan. Centang "Tandai menu sebagai Habis" jika menu habis.', 'Tekan "Hubungi pelanggan untuk refund", kirim dana secara manual (di luar sistem).', 'Setelah dana terkirim, tekan "Tandai refund sudah dikirim".']],
    ['Buka / tutup toko', ['Gunakan tombol "Status toko" di bagian atas. Saat tutup, pelanggan hanya bisa melihat menu.']],
    ['Mengubah menu & foto', ['Menu Katalog Produk → Ubah untuk nama, harga, deskripsi, varian, panas/dingin.', 'Klik ikon kamera di foto produk → pilih foto → geser & zoom sampai pas → Simpan. Foto bisa diatur ulang kapan saja.', 'Menu habis hari ini? Tekan "Tandai Habis" — jangan dihapus.']],
  ];
  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <div><h1 className="h1">Panduan Pengelola</h1><p className="text-sm text-muted">Langkah singkat menjalankan website NANAKOE sehari-hari.</p></div>
      {S.map(([t, steps], i) => (
        <section key={t} className="card p-5"><h2 className="h3 mb-3">{i + 1}. {t}</h2>
          <ol className="flex flex-col gap-2 text-[13.5px]">{steps.map((s, j) => <li key={j} className="flex gap-3"><span className="grid size-6 shrink-0 place-items-center rounded-full bg-pri-50 text-xs font-bold text-pri">{j + 1}</span><span>{s}</span></li>)}</ol>
        </section>
      ))}
      <Notice tone="info" title="Butuh bantuan?">Hubungi tim pengembang (Tim A26-CS223) jika ada kendala teknis.</Notice>
    </div>
  );
}
