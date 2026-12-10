import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router-dom';
import { Bag, Check, ChevronLeft, ChevronRight, Clock, MessageCircle, Receipt, Search, Store, Truck } from '../../lib/icons';
import { api, displayPhone, fmtDateTime, fmtSchedule, fmtTime, rupiah, statusLabel, statusTone, waLink } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { Button, ErrorState, Notice, PageLoader, Pill } from '../../components/ui';

const ACT = { pesanan_masuk: ['diproses', 'Proses'], diproses: ['siap', null], siap: ['selesai', 'Selesai'] };
const nextLabel = (o) => (ACT[o.status] ? ACT[o.status][1] || (o.method === 'delivery' ? 'Serahkan ke Kurir' : 'Siap Diambil') : null);
const MethodPill = ({ m }) => (
  <span className={`inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${m === 'delivery' ? 'bg-sky1 text-sky' : 'bg-cream text-ochre'}`}>
    {m === 'delivery' ? <Truck className="size-3" /> : <Store className="size-3" />}{m === 'delivery' ? 'Delivery' : 'Pickup'}
  </span>
);

export default function AdminOrders() {
  const [params, setParams] = useSearchParams();
  const { toast } = useApp();
  const { refreshSummary } = useOutletContext();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [q, setQ] = useState(params.get('q') || '');
  const status = params.get('status') || '';
  const period = params.get('period') || 'today';

  const load = useCallback(() => api.get('/admin/orders', { params: { status, q: params.get('q') || '', period } }).then(setData).catch((e) => setErr(e.message)), [status, period, params]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { const h = () => load(); window.addEventListener('nanakoe:new-order', h); return () => window.removeEventListener('nanakoe:new-order', h); }, [load]);
  const setP = (k, v) => { const n = new URLSearchParams(params); if (v) n.set(k, v); else n.delete(k); setParams(n); };

  async function advance(o) {
    setBusy(o.code);
    try { await api.post(`/admin/orders/${o.code}/status`, { next: ACT[o.status][0] }); toast(`${o.code} → ${statusLabel(ACT[o.status][0], o.method)}`); await load(); refreshSummary(); }
    catch (e) { toast(e.message, 'error'); } finally { setBusy(''); }
  }

  if (err) return <ErrorState message={err} onRetry={() => { setErr(''); load(); }} />;
  if (!data) return <PageLoader />;
  const c = data.counts;
  const total = Object.values(c).reduce((a, b) => a + b, 0);
  const stats = [['pesanan_masuk', 'Pesanan Masuk', 'menunggu diproses', 'bg-sky1 text-sky', Receipt], ['diproses', 'Diproses', 'sedang disiapkan', 'bg-blush text-rose', Clock],
    ['siap', 'Siap Diambil / Diantar', 'menunggu diambil / diantar', 'bg-pri-50 text-pri', Bag], ['selesai', 'Selesai', period === 'all' ? 'semua waktu' : 'hari ini', 'bg-sand text-muted', Check]];

  return (
    <div className="flex flex-col gap-5">
      <div><h1 className="h1">Pesanan Masuk</h1><p className="text-sm text-muted">{new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'full' }).format(new Date())} · daftar diperbarui otomatis</p></div>
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
        {stats.map(([k, l, sub, cls, Icon]) => (
          <button key={k} onClick={() => setP('status', k)} className="card flex flex-col items-start gap-1 p-4 text-left hover:border-pri">
            <span className="flex items-center gap-2 text-[13px] text-muted"><span className={`grid size-8 place-items-center rounded-full ${cls}`}><Icon className="size-4" /></span>{l}</span>
            <strong className="text-3xl font-semibold text-pri-900">{c[k]}</strong><small className="text-xs text-muted">{sub}</small>
          </button>
        ))}
      </section>
      <div className="flex flex-wrap items-center gap-3">
        <nav className="scrollbar-none -mx-4 flex w-[calc(100%+2rem)] min-w-0 gap-2 overflow-x-auto px-4 lg:mx-0 lg:w-auto lg:flex-1 lg:px-0" aria-label="Filter status">
          <button className={`chip ${!status ? 'chip-active' : ''}`} onClick={() => setP('status', '')}>Semua <small className="opacity-70">{total}</small></button>
          {[['pesanan_masuk', 'Pesanan Masuk'], ['diproses', 'Diproses'], ['siap', 'Siap'], ['selesai', 'Selesai'], ['dibatalkan', 'Dibatalkan']].map(([k, l]) => (
            <button key={k} className={`chip ${status === k ? 'chip-active' : ''}`} onClick={() => setP('status', k)}>{l} <small className="opacity-70">{c[k]}</small></button>
          ))}
        </nav>
        <form className="flex w-full gap-2 lg:w-auto lg:flex-none" onSubmit={(e) => { e.preventDefault(); setP('q', q.trim()); }}>
          <label className="flex flex-1 items-center gap-2 rounded-full border border-line bg-white px-4 min-w-0 lg:w-64"><Search className="size-4 text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari ID atau nama" maxLength={40} className="w-full bg-transparent py-2.5 text-sm outline-none" aria-label="Cari pesanan" /></label>
          <select value={period} onChange={(e) => setP('period', e.target.value === 'today' ? '' : e.target.value)} className="input min-h-11 w-auto py-2" aria-label="Periode"><option value="today">Hari ini</option><option value="all">Semua</option></select>
        </form>
      </div>

      <div className="card overflow-hidden">
        <div className="hidden grid-cols-[1.15fr_1.15fr_1.6fr_1fr_.8fr_1fr_1.3fr] gap-3 border-b border-line bg-[#FCFAF6] px-5 py-3 text-[11px] uppercase tracking-wide text-muted lg:grid">
          <span>ID Pesanan</span><span>Pelanggan</span><span>Item</span><span>Waktu · Metode</span><span>Total</span><span>Status</span><span>Aksi</span>
        </div>
        {!data.list.length && <p className="p-8 text-center text-muted">Belum ada pesanan{status ? ' dengan status ini' : ''}.</p>}
        {data.list.map((o) => (
          <div key={o.code} className={`grid grid-cols-[1fr_auto] gap-x-3 gap-y-2 border-t border-line px-4 py-3.5 text-[13px] first:border-t-0 lg:grid-cols-[1.15fr_1.15fr_1.6fr_1fr_.8fr_1fr_1.3fr] lg:items-center lg:px-5 ${o.status === 'pesanan_masuk' ? 'shadow-[inset_4px_0_0_var(--color-pri)]' : ''}`}>
            <Link to={`/pengelola/pesanan/${o.code}`} className="flex flex-col"><strong>{o.code}</strong><small className="text-muted">Dipesan {fmtTime(o.created_at)}</small></Link>
            <div className="col-start-2 row-start-1 flex flex-col items-end gap-1 lg:col-auto lg:row-auto lg:hidden"><Pill tone={statusTone(o.status)}>{statusLabel(o.status, o.method)}</Pill></div>
            <div className="flex flex-col"><span>{o.customer_name}</span><small className="text-muted">{displayPhone(o.customer_phone)}</small></div>
            <div className="col-span-2 text-[12.5px] lg:col-span-1">{o.items.map((i, k) => <div key={k}>{i.name}{i.variant ? ` (${i.variant})` : ''} ×{i.qty}</div>)}</div>
            <div className="flex flex-col gap-1"><span>{o.scheduled_at.split(' ')[1].replace(':', '.')} <small className="text-muted">· {o.scheduled_at.slice(5, 10).split('-').reverse().join('/')}</small></span><MethodPill m={o.method} /></div>
            <strong className="self-center">{rupiah(o.total)}</strong>
            <div className="hidden flex-col gap-1 lg:flex"><Pill tone={statusTone(o.status)}>{statusLabel(o.status, o.method)}</Pill>{o.refund_status === 'perlu_refund' && <Pill tone="red">Perlu refund</Pill>}</div>
            <div className="col-span-2 flex items-center justify-end gap-2 lg:col-span-1">
              {nextLabel(o) && <Button className={`btn-sm ${o.status === 'siap' ? 'btn-dark' : 'btn-primary'}`} loading={busy === o.code} onClick={() => advance(o)}>{nextLabel(o)}</Button>}
              <Link to={`/pengelola/pesanan/${o.code}`} className="grid size-9 place-items-center rounded-full border border-line" aria-label={`Detail ${o.code}`}><ChevronRight className="size-4" /></Link>
            </div>
          </div>
        ))}
        <div className="border-t border-line px-5 py-3 text-xs text-muted">Menampilkan {data.list.length} pesanan · notifikasi muncul otomatis saat ada pesanan baru</div>
      </div>
    </div>
  );
}

export function AdminOrderDetail() {
  const { code } = useParams();
  const nav = useNavigate();
  const { toast } = useApp();
  const { refreshSummary } = useOutletContext();
  const [o, setO] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [cancel, setCancel] = useState(false);
  const [reason, setReason] = useState('Menu habis');
  const [reasonText, setReasonText] = useState('');
  const [soldOut, setSoldOut] = useState(false);
  const load = useCallback(() => api.get(`/admin/orders/${code}`).then(setO).catch((e) => setErr(e.message)), [code]);
  useEffect(() => { load(); }, [load]);
  if (err) return <ErrorState message={err} onRetry={load} />;
  if (!o) return <PageLoader />;
  const del = o.method === 'delivery';
  const NEXT = { pesanan_masuk: ['diproses', 'Mulai Proses Pesanan', 'Pesanan sudah dibayar. Ubah status saat pesanan mulai disiapkan.'],
    diproses: ['siap', del ? 'Serahkan ke Kurir' : 'Tandai Siap Diambil', del ? 'Pastikan ongkir sudah disepakati via WhatsApp sebelum kurir dipesan.' : 'Tandai saat pesanan sudah siap di kasir.'],
    siap: ['selesai', 'Tandai Selesai', del ? 'Tandai selesai setelah pesanan diterima pelanggan.' : 'Cocokkan ID pesanan sebelum menyerahkan ke pelanggan.'] }[o.status];
  const wa = (t) => waLink(o.customer_phone, t);
  const flow = [['lunas', `Pembayaran ${o.payment_method === 'va' ? 'Virtual Account' : 'QRIS'} berhasil`], ['pesanan_masuk', 'Pesanan Masuk'], ['diproses', 'Diproses'], ['siap', del ? 'Diserahkan ke Kurir' : 'Siap Diambil'], ['selesai', 'Selesai']];

  async function act(body, msg) {
    setBusy(body.next || 'refund');
    try {
      setO(body.next ? await api.post(`/admin/orders/${code}/status`, body) : await api.post(`/admin/orders/${code}/refund`));
      toast(msg); setCancel(false); refreshSummary();
    } catch (e) { toast(e.message, 'error'); } finally { setBusy(''); }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <button onClick={() => nav(-1)} className="grid size-11 place-items-center rounded-full border border-line bg-white" aria-label="Kembali"><ChevronLeft className="size-5" /></button>
        <div><h1 className="h2">Detail Pesanan</h1><p className="text-xs text-muted">Pesanan / {o.code}</p></div>
      </div>
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_392px]">
        <div className="order-2 flex flex-col gap-5 lg:order-1">
          <section className="card p-5">
            <div className="mb-2 flex justify-between"><h2 className="h3">Item Pesanan</h2><span className="text-xs text-muted">{o.items.length} item</span></div>
            {o.items.map((i, k) => (
              <div key={k} className="grid grid-cols-[1fr_auto_auto] gap-3 border-t border-line py-2.5 text-[13.5px] first:border-t-0">
                <span>{i.name}<small className="block text-xs text-muted">{[i.variant, i.temperature, ...i.addons.map((a) => `+${a.name}`)].filter(Boolean).join(' · ') || rupiah(i.unit_price)}</small></span>
                <span className="text-muted">× {i.qty}</span><span className="w-24 text-right">{rupiah(i.unit_price * i.qty)}</span>
              </div>
            ))}
            <div className="flex justify-between border-t border-line pt-3"><span>Total</span><strong className="text-lg text-pri-700">{rupiah(o.total)}</strong></div>
          </section>
          {o.note && <section className="card p-5"><h2 className="h3 mb-2">Catatan Pelanggan</h2><div className="rounded-xl border border-blush-200 bg-blush p-3 text-rose">{o.note}</div></section>}
          <section className="card p-5">
            <h2 className="h3 mb-3">Riwayat Status</h2>
            <ol className="flex flex-col">
              {flow.map(([k, label]) => { const e = o.events.find((x) => x.status === k); return (
                <li key={k} className={`relative flex justify-between gap-3 pb-4 pl-7 text-[13px] ${e ? 'text-ink' : 'text-muted'}`}>
                  <span className={`absolute left-0 top-1 size-3.5 rounded-full border-2 ${e ? 'border-pri bg-pri' : 'border-[#E4E0D8] bg-sand'}`} />{label}<small className="text-muted">{e ? fmtDateTime(e.created_at) : 'Menunggu'}</small>
                </li>); })}
              {o.events.filter((e) => ['dibatalkan', 'perlu_refund', 'sudah_refund'].includes(e.status)).map((e, i) => (
                <li key={`c${i}`} className="relative flex justify-between gap-3 pb-4 pl-7 text-[13px] text-danger"><span className="absolute left-0 top-1 size-3.5 rounded-full bg-danger" />{e.note}<small className="text-muted">{fmtDateTime(e.created_at)}</small></li>
              ))}
            </ol>
          </section>
          {del && (
            <section className="card flex flex-col gap-3 p-5">
              <div className="flex justify-between"><h2 className="h3">Pengiriman</h2><MethodPill m="delivery" /></div>
              {[['Alamat antar', o.address], ['Kurir', 'Dipesankan oleh cafe'], ['Ongkir', 'Ditanggung pelanggan · COD ke kurir']].map(([a, b]) => <div key={a} className="flex justify-between gap-4 text-[13px]"><span className="text-muted">{a}</span><strong className="text-right font-medium">{b}</strong></div>)}
              <Notice tone="info" title="Ongkir belum termasuk total pembayaran">Pesan kurir setelah ongkir disepakati dengan pelanggan lewat WhatsApp.</Notice>
              <a className="btn-outline self-start" target="_blank" rel="noopener noreferrer" href={wa(`Halo ${o.customer_name}, ini NANAKOE Cafe. Untuk pesanan ${o.code}, ongkir ke alamat kamu sebesar Rp ... (dibayar COD ke kurir). Apakah setuju?`)}><MessageCircle className="size-4" />Konfirmasi ongkir via WhatsApp</a>
            </section>
          )}
        </div>

        <div className="order-1 flex flex-col gap-5 lg:order-2">
          <section className="card flex flex-col gap-3 p-5">
            <h2 className="h3">Status Pesanan</h2>
            <div><Pill tone={statusTone(o.status)}>{statusLabel(o.status, o.method)}</Pill></div>
            {NEXT && <><p className="text-[13px] text-muted">{NEXT[2]}</p>
              <Button className="btn-primary min-h-12" loading={busy === NEXT[0]} onClick={() => act({ next: NEXT[0] }, `Status diubah: ${statusLabel(NEXT[0], o.method)}`)}><Check className="size-4" />{NEXT[1]}</Button></>}
            {NEXT && !cancel && <button className="btn-danger-outline" onClick={() => setCancel(true)}>Batalkan Pesanan</button>}
            {cancel && (
              <div className="flex flex-col gap-3 rounded-2xl border border-[#F1D3D9] bg-[#FFFBFC] p-4">
                <strong className="text-sm">Alasan pembatalan</strong>
                <div className="flex flex-wrap gap-2">{['Menu habis', 'Cafe tutup mendadak', 'Lainnya'].map((r) => <button key={r} type="button" onClick={() => setReason(r)} className={`chip ${reason === r ? 'chip-active' : ''}`}>{r}</button>)}</div>
                {reason === 'Lainnya' && <input className="input" value={reasonText} onChange={(e) => setReasonText(e.target.value)} maxLength={150} placeholder="Tulis alasan" />}
                <label className="flex items-start gap-2 text-[13px]"><input type="checkbox" checked={soldOut} onChange={(e) => setSoldOut(e.target.checked)} className="mt-0.5 size-4 accent-[#3F6B4E]" />Tandai menu di pesanan ini sebagai <strong>Habis</strong> di katalog</label>
                {o.payment_status === 'lunas' && <Notice tone="error" title="Refund dilakukan di luar sistem">Sistem hanya mengubah status menjadi Dibatalkan. Hubungi pelanggan via WhatsApp untuk pengembalian dana {rupiah(o.total)}.</Notice>}
                <div className="flex gap-2"><button className="btn-ghost flex-1" onClick={() => setCancel(false)}>Kembali</button>
                  <Button className="btn-danger flex-1" loading={busy === 'dibatalkan'} onClick={() => act({ next: 'dibatalkan', reason, reason_text: reasonText, mark_sold_out: soldOut }, 'Pesanan dibatalkan. Lanjutkan refund via WhatsApp.')}>Ya, batalkan</Button></div>
              </div>
            )}
            {o.refund_status === 'perlu_refund' && <>
              <Notice tone="error" title={`Perlu refund ${rupiah(o.total)}`}>Hubungi pelanggan, kirim dana secara manual, lalu tandai sudah direfund.</Notice>
              <a className="btn-primary" target="_blank" rel="noopener noreferrer" href={wa(`Halo ${o.customer_name}, mohon maaf pesanan ${o.code} di NANAKOE kami batalkan (${o.cancel_reason}). Dana ${rupiah(o.total)} akan kami kembalikan. Mohon kirim nomor rekening/e-wallet untuk refund.`)}><MessageCircle className="size-4" />Hubungi pelanggan untuk refund</a>
              <Button className="btn-outline" loading={busy === 'refund'} onClick={() => window.confirm('Tandai refund sudah dikirim ke pelanggan?') && act({}, 'Refund ditandai sudah dikirim.')}>Tandai refund sudah dikirim</Button>
            </>}
            {o.refund_status === 'sudah_refund' && <Notice tone="success">Refund sudah dikirim.</Notice>}
          </section>
          <section className="card flex flex-col gap-3 p-5">
            <h2 className="h3">Pelanggan</h2>
            <div><strong className="text-sm">{o.customer_name}</strong><div className="text-xs text-muted">{displayPhone(o.customer_phone)}</div></div>
            <a className="btn-outline" target="_blank" rel="noopener noreferrer" href={wa(`Halo ${o.customer_name}, ini NANAKOE Cafe terkait pesanan ${o.code}.`)}><MessageCircle className="size-4" />Hubungi via WhatsApp</a>
          </section>
          <section className="card p-5 text-[13px]">
            <h2 className="h3 mb-2">{del ? 'Pengiriman' : 'Pengambilan'} &amp; Pembayaran</h2>
            {[[`Waktu ${del ? 'antar' : 'ambil'}`, fmtSchedule(o.scheduled_at)], ['Jenis pesanan', del ? 'Delivery' : 'Pickup'], ['Pembayaran', o.payment_method === 'va' ? 'Virtual Account' : 'QRIS'], ['Total', rupiah(o.total)]].map(([a, b]) => <div key={a} className="flex justify-between gap-3 py-1.5"><span className="text-muted">{a}</span><strong className="text-right font-medium">{b}</strong></div>)}
            <div className="flex justify-between py-1.5"><span className="text-muted">Status bayar</span><Pill tone="green">Lunas</Pill></div>
          </section>
        </div>
      </div>
    </div>
  );
}
