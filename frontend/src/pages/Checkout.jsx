import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Minus, Plus, Store, Trash2, Truck, User } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api, displayPhone, mediaUrl, rupiah, waLink } from '../api/client';
import { Button, Empty, Field, Notice, PageLoader, ProductImage } from '../components/ui';

export function Steps({ step }) {
  const items = ['Keranjang', 'Pembayaran', 'Status Pesanan'];
  return (
    <ol className="hidden items-center gap-3 text-[13px] text-muted md:flex" aria-label="Langkah pemesanan">
      {items.map((t, i) => (
        <li key={t} className={`flex items-center gap-2 ${i + 1 === step ? 'font-semibold text-ink' : ''}`}>
          {i > 0 && <span className={`h-0.5 w-10 ${i < step ? 'bg-pri-700' : 'bg-line'}`} />}
          <span className={`grid size-7 place-items-center rounded-full text-xs ${i + 1 <= step ? 'bg-pri-700 text-white' : 'bg-sand'}`}>{i + 1 < step ? '✓' : i + 1}</span>{t}
        </li>
      ))}
    </ol>
  );
}

export default function Checkout() {
  const { user, catalog, cart, cartView, setQty, clearCart, loadCatalog, toast } = useApp();
  const nav = useNavigate();
  const [slots, setSlots] = useState(null);
  const [f, setF] = useState({ name: '', phone: '', method: 'pickup', address: '', date: '', time: '', note: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => { if (user) setF((x) => ({ ...x, name: x.name || user.name, phone: x.phone || displayPhone(user.phone) })); }, [user]);
  useEffect(() => {
    api.get('/slots').then((s) => { setSlots(s); if (s[0]) setF((x) => ({ ...x, date: s[0].date, time: s[0].times[0] })); }).catch((e) => setFormError(e.message));
  }, []);
  const times = useMemo(() => (slots && slots.find((d) => d.date === f.date)) || { times: [] }, [slots, f.date]);

  if (user === undefined || !catalog) return <PageLoader />;
  if (!user) return <Navigate to="/masuk?next=/keranjang" replace />;
  if (user.role === 'admin') return <Navigate to="/pengelola" replace />;
  const s = catalog.settings;
  const del = f.method === 'delivery';
  const set = (k) => (e) => { const v = e.target.value; setF((x) => ({ ...x, [k]: v })); setErrors((x) => (x[k] ? { ...x, [k]: undefined } : x)); };
  const blocked = cartView.lines.some((l) => l.missing || l.unavailable);

  async function submit(e) {
    e.preventDefault();
    setErrors({}); setFormError('');
    const err = {};
    if (f.name.trim().length < 2) err.name = 'Nama pemesan wajib diisi.';
    if (!/^[0-9+\s-]{9,20}$/.test(f.phone.trim())) err.phone = 'Nomor WhatsApp tidak valid (contoh: 0812 3456 7890).';
    if (del && f.address.trim().length < 10) err.address = 'Alamat pengantaran minimal 10 karakter.';
    if (!f.date || !f.time) err.time = 'Pilih tanggal dan jam.';
    if (Object.keys(err).length) { setErrors(err); return; }
    setBusy(true);
    try {
      const r = await api.post('/orders', { ...f, items: cart.map(({ product_id, qty, variant_id, temperature, addon_ids }) => ({ product_id, qty, variant_id: variant_id || null, temperature: temperature || null, addon_ids: addon_ids || [] })) });
      clearCart();
      toast('Pesanan dibuat. Silakan selesaikan pembayaran.');
      nav(`/pesanan/${r.code}/bayar`);
    } catch (ex) {
      setErrors(ex.details || {}); setFormError(ex.message);
      if (ex.code === 'SOLD_OUT' || ex.code === 'STORE_CLOSED') loadCatalog();
    } finally { setBusy(false); }
  }

  if (!cartView.lines.length) {
    return <Empty action={<Link to="/#menu" className="btn-primary">Lihat Menu</Link>}><p>Keranjangmu masih kosong.</p></Empty>;
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <nav className="text-[12.5px] text-muted"><Link to="/" className="hover:text-pri">Menu</Link> / <span className="text-ink">Keranjang</span></nav>
      <div className="flex flex-wrap items-end justify-between gap-3"><h1 className="h1">Keranjang &amp; Pemesanan</h1><Steps step={1} /></div>
      {!s.store_open && <Notice tone="closed" title="Cafe sedang tutup">Pesanan belum bisa dibuat sampai cafe buka.</Notice>}
      {formError && <Notice tone="error">{formError}</Notice>}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="flex flex-col gap-5">
          <section className="card p-5 md:p-6">
            <div className="mb-2 flex items-center justify-between"><h2 className="h3">Pesananmu</h2><Link to="/#menu" className="flex items-center gap-1 text-[13px] font-semibold text-pri"><Plus className="size-4" />Tambah menu lain</Link></div>
            {cartView.lines.map((l) => (
              <div key={l.key} className="flex flex-wrap items-center gap-3 border-t border-line py-3">
                <ProductImage src={l.product && mediaUrl(l.product.image_url)} name={l.product ? l.product.name : ''} kelompok={l.product && l.product.kelompok} className="size-16 shrink-0 rounded-xl" />
                <div className="min-w-[140px] flex-1">
                  <strong className="text-sm">{l.product ? l.product.name : 'Menu tidak tersedia'}</strong>
                  <div className="text-xs text-muted">{[l.variant && l.variant.label, l.temperature, ...(l.addons || []).map((a) => `+ ${a.name}`)].filter(Boolean).join(' · ')}</div>
                  <div className="price text-sm">{rupiah(l.unit)}</div>
                  {(l.missing || l.unavailable) && <span className="text-xs text-danger">Sedang habis — hapus dari keranjang</span>}
                </div>
                <div className="flex items-center gap-2 rounded-full border border-line p-1">
                  <button type="button" onClick={() => setQty(l.key, l.qty - 1)} className="grid size-8 place-items-center rounded-full" aria-label="Kurangi"><Minus className="size-4" /></button>
                  <span className="w-5 text-center font-semibold">{l.qty}</span>
                  <button type="button" onClick={() => setQty(l.key, l.qty + 1)} className="grid size-8 place-items-center rounded-full bg-pri text-white" aria-label="Tambah"><Plus className="size-4" /></button>
                </div>
                <button type="button" onClick={() => setQty(l.key, 0)} className="grid size-10 place-items-center rounded-full border border-[#F1D3D9] text-danger" aria-label="Hapus"><Trash2 className="size-4" /></button>
              </div>
            ))}
          </section>

          <section className="card p-5 md:p-6">
            <div className="mb-3 flex items-center justify-between"><h2 className="h3">Data Pemesan</h2><span className="flex items-center gap-1 text-xs text-muted"><User className="size-3.5" />Data dari akun</span></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nama" error={errors.name}><input className="input" value={f.name} onChange={set('name')} maxLength={60} autoComplete="name" /></Field>
              <Field label="Nomor WhatsApp" error={errors.phone} hint="Dipakai cafe untuk menghubungi jika ada kendala."><input className="input" value={f.phone} onChange={set('phone')} inputMode="tel" maxLength={20} autoComplete="tel" /></Field>
            </div>
          </section>

          <section className="card flex flex-col gap-4 p-5 md:p-6">
            <h2 className="h3">Metode Pengambilan</h2>
            <div className="grid gap-3 sm:grid-cols-2" role="radiogroup">
              {[['pickup', 'Pickup di cafe', `Ambil sendiri di ${s.cafe_name}`, Store], ['delivery', 'Delivery', 'Diantar kurir yang dipesankan cafe · ongkir COD', Truck]].map(([k, t, d, Icon]) => (
                <label key={k} className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-4 ${f.method === k ? 'border-pri bg-pri-50 ring-1 ring-pri' : 'border-input bg-white'}`}>
                  <input type="radio" name="method" value={k} checked={f.method === k} onChange={set('method')} className="size-4 accent-[#3F6B4E]" />
                  <Icon className="size-5 text-pri" /><span><strong className="block text-sm">{t}</strong><small className="text-xs text-muted">{d}</small></span>
                </label>
              ))}
            </div>
            {del && <>
              <Field label="Alamat pengantaran" error={errors.address}>
                <textarea className="input min-h-24" rows={3} value={f.address} onChange={set('address')} maxLength={300} placeholder="Nama jalan, nomor rumah, patokan (contoh: pagar hitam sebelah minimarket)" />
              </Field>
              <Notice tone="info" title="Ongkir dibayar terpisah (COD)">Kurir dipesankan oleh cafe. Ongkir ditanggung pelanggan dan dibayar tunai ke kurir saat pesanan tiba. Besarannya dikonfirmasi admin lewat WhatsApp.</Notice>
              <a className="btn-primary self-start" target="_blank" rel="noopener noreferrer" href={waLink(s.whatsapp, 'Halo Admin NANAKOE, saya mau tanya ongkir delivery ke alamat saya.')}>Tanya ongkir ke Admin via WhatsApp</a>
            </>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={del ? 'Tanggal antar' : 'Tanggal pengambilan'}>
                <select className="input" value={f.date} onChange={(e) => { const d = slots.find((x) => x.date === e.target.value); setF((x) => ({ ...x, date: e.target.value, time: d ? d.times[0] : '' })); }} disabled={!slots}>
                  {(slots || []).map((d) => <option key={d.date} value={d.date}>{d.label}</option>)}
                </select>
              </Field>
              <Field label={del ? 'Jam antar' : 'Jam pengambilan'} error={errors.time}>
                <select className="input" value={f.time} onChange={set('time')} disabled={!slots}>
                  {times.times.map((t) => <option key={t} value={t}>{t.replace(':', '.')} WIB</option>)}
                </select>
              </Field>
            </div>
            <small className="-mt-2 text-xs text-muted">Jam yang sudah lewat tidak muncul. Jam buka {s.hours_text}.</small>
            {slots && !slots.length && <Notice tone="error">Belum ada jadwal tersedia dalam 7 hari ke depan.</Notice>}
            {!del && <div className="flex items-center gap-3 rounded-xl bg-bg p-3"><span className="grid size-9 place-items-center rounded-full bg-white text-pri"><Store className="size-4" /></span><div><strong className="text-[13px]">Ambil di {s.cafe_name}</strong><div className="text-xs text-muted">{s.address}</div></div></div>}
          </section>

          <section className="card p-5 md:p-6">
            <h2 className="h3 mb-3">Catatan <span className="text-sm font-normal text-muted">(opsional)</span></h2>
            <textarea className="input min-h-20" rows={3} value={f.note} onChange={set('note')} maxLength={200} placeholder="Contoh: sambal dipisah" aria-label="Catatan" />
            <small className="mt-1 block text-right text-xs text-muted">{f.note.length}/200</small>
          </section>
        </div>

        <aside className="card sticky top-28 flex flex-col gap-3 p-5 md:p-6">
          <h2 className="h3">Ringkasan Pesanan</h2>
          {cartView.lines.map((l) => (
            <div key={l.key} className="flex justify-between gap-3 text-[13.5px]"><span>{l.product ? l.product.name : '-'}<small className="block text-xs text-muted">{l.qty} × {rupiah(l.unit)}</small></span><span>{rupiah(l.subtotal || 0)}</span></div>
          ))}
          <div className="flex justify-between border-t border-line pt-3"><span>Total menu</span><strong className="text-lg text-pri-700">{rupiah(cartView.total)}</strong></div>
          {del && <div className="flex justify-between text-[13px] text-muted"><span>Ongkir</span><span>COD ke kurir · via WhatsApp</span></div>}
          <Notice tone="info">Bayar via QRIS atau Virtual Account. Jika cafe membatalkan pesanan, refund diproses lewat WhatsApp.</Notice>
          <Button type="submit" className="btn-primary min-h-13 text-[15px]" loading={busy} disabled={!s.store_open || blocked || !slots || !slots.length}>
            {busy ? 'Membuat pesanan…' : `Lanjut ke Pembayaran · ${rupiah(cartView.total)}`}
          </Button>
          {blocked && <small className="text-center text-xs text-danger">Hapus menu yang sedang habis dulu.</small>}
        </aside>
      </div>
    </form>
  );
}
