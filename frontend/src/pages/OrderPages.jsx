import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Calendar, Check, Copy, Info, MessageCircle, Printer, Receipt, RefreshCw, Store, Truck } from 'lucide-react';
import { api, fmtDateTime, fmtSchedule, fmtTime, rupiah, statusLabel, statusTone, waLink } from '../api/client';
import { useApp } from '../context/AppContext';
import { Button, Empty, ErrorState, Notice, PageLoader, Pill, Stars } from '../components/ui';
import { Steps } from './Checkout';

const FINAL = ['selesai', 'dibatalkan'];

function useOrder(code, poll) {
  const [o, setO] = useState(null);
  const [err, setErr] = useState('');
  const load = useCallback(() => api.get(`/orders/${code}`).then(setO).catch((e) => setErr(e.message)), [code]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!poll || !o || FINAL.includes(o.status)) return undefined;
    const iv = setInterval(load, 8000); // status diperbarui otomatis
    return () => clearInterval(iv);
  }, [poll, o, load]);
  return { o, setO, err, load };
}

const itemMeta = (i) => [i.variant, i.temperature, ...i.addons.map((a) => `+${a.name}`)].filter(Boolean).join(' · ');

export function OrderStatus() {
  const { code } = useParams();
  const { catalog, toast } = useApp();
  const { o, setO, err, load } = useOrder(code, true);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  if (err) return <ErrorState message={err} onRetry={load} />;
  if (!o || !catalog) return <PageLoader />;
  const s = catalog.settings;
  const del = o.method === 'delivery';
  const keys = ['pesanan_masuk', 'diproses', 'siap', 'selesai'];
  const steps = ['Pesanan Masuk', 'Diproses', del ? 'Diantar Kurir' : 'Siap Diambil', 'Selesai'];
  const idx = keys.indexOf(o.status);
  const at = (k) => { const e = o.events.find((x) => x.status === k); return e ? fmtTime(e.created_at) : ''; };
  const H = {
    menunggu_pembayaran: ['Menunggu pembayaran', 'Selesaikan pembayaran sebelum batas waktu agar pesanan diproses.'],
    pesanan_masuk: ['Pesananmu sudah diterima', 'Pembayaran berhasil. Cafe akan segera memproses pesananmu.'],
    diproses: ['Pesananmu sedang disiapkan', 'Sedang kami siapkan dengan sepenuh hati.'],
    siap: del ? ['Pesanan sedang diantar kurir', 'Siapkan uang tunai untuk ongkir (COD) saat kurir tiba.'] : ['Pesanan siap diambil!', 'Tunjukkan ID pesanan atau struk digital di kasir.'],
    selesai: ['Pesanan selesai', 'Terima kasih sudah memesan di NANAKOE!'],
    dibatalkan: ['Pesanan dibatalkan', o.cancel_reason || ''],
  }[o.status];

  async function review(e) {
    e.preventDefault();
    if (!rating) { toast('Pilih rating 1–5 dulu.', 'error'); return; }
    setBusy(true);
    try { setO(await api.post(`/orders/${code}/feedback`, { rating, comment })); toast('Terima kasih atas ulasannya!'); } catch (ex) { toast(ex.message, 'error'); } finally { setBusy(false); }
  }

  return (
    <div className="flex flex-col gap-5">
      <nav className="text-[12.5px] text-muted"><Link to="/pesanan">Pesanan Saya</Link> / <span className="text-ink">{o.code}</span></nav>
      <div className="flex flex-wrap items-end justify-between gap-3"><h1 className="h1">Status Pesanan</h1>
        {FINAL.includes(o.status) ? <Steps step={3} /> : <span className="flex items-center gap-1.5 text-xs text-muted"><RefreshCw className="size-3.5" />Status diperbarui otomatis</span>}</div>
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_420px]">
        <section className="card flex flex-col gap-4 p-5 md:p-6">
          <div className="flex items-center justify-between"><Pill tone={statusTone(o.status)}>{statusLabel(o.status, o.method)}</Pill><span className="text-xs text-muted">{fmtDateTime(o.created_at)}</span></div>
          <div><h2 className="h2">{H[0]}</h2><p className="text-muted">{H[1]}</p></div>
          <div className="flex items-center justify-between gap-3 rounded-xl bg-bg p-3.5">
            <div><span className="text-xs text-muted">ID Pesanan</span><strong className="block text-base">{o.code}</strong></div>
            <button className="btn-outline btn-sm" onClick={() => navigator.clipboard.writeText(o.code).then(() => toast('ID pesanan disalin'))}><Copy className="size-4" />Salin</button>
          </div>
          {o.status === 'menunggu_pembayaran' && <Link to={`/pesanan/${o.code}/bayar`} className="btn-primary">Lanjutkan pembayaran</Link>}
          {o.status === 'dibatalkan' && o.refund_status === 'perlu_refund' && <>
            <Notice tone="error" title="Refund diproses lewat WhatsApp">Admin NANAKOE akan menghubungimu untuk pengembalian dana {rupiah(o.total)}. Proses refund dilakukan di luar sistem.</Notice>
            <a className="btn-primary self-start" target="_blank" rel="noopener noreferrer" href={waLink(s.whatsapp, `Halo Admin NANAKOE, pesanan saya ${o.code} dibatalkan. Saya ingin menanyakan proses refund.`)}><MessageCircle className="size-4" />Hubungi Admin soal refund</a>
          </>}
          {o.status === 'dibatalkan' && o.refund_status === 'sudah_refund' && <Notice tone="success" title="Refund sudah dikirim">Cafe sudah mengirim pengembalian dana. Hubungi admin jika belum kamu terima.</Notice>}
          {!['menunggu_pembayaran', 'dibatalkan'].includes(o.status) && (
            <ol className="relative mt-2 grid grid-cols-4 text-center" aria-label="Progres pesanan">
              {steps.map((t, i) => {
                const done = i < idx || o.status === 'selesai'; const cur = i === idx && o.status !== 'selesai';
                return (
                  <li key={t} className="relative flex flex-col items-center gap-1 text-[11.5px]">
                    {i > 0 && <span className={`absolute right-1/2 top-3.5 h-[3px] w-full ${done || cur ? 'bg-pri-700' : 'bg-line'}`} />}
                    <span className={`relative z-10 grid size-8 place-items-center rounded-full text-xs ${done ? 'bg-pri-700 text-white' : cur ? 'border-[3px] border-pri-700 bg-white text-pri-700' : 'bg-sand text-muted'}`}>{done ? <Check className="size-4" /> : i + 1}</span>
                    <span className={done || cur ? 'text-ink' : 'text-muted'}>{t}</span><small className="text-[11px] text-muted">{at(keys[i])}</small>
                  </li>
                );
              })}
            </ol>
          )}
          {o.status === 'selesai' && (
            <div className="rounded-2xl bg-bg p-4">
              {o.feedback ? <><strong>Ulasanmu</strong><div className="my-1"><Stars value={o.feedback.rating} /></div>{o.feedback.comment && <p className="text-sm">{o.feedback.comment}</p>}</>
                : <form onSubmit={review} className="flex flex-col gap-3">
                  <strong>Bagaimana pesananmu?</strong>
                  <div className="flex gap-1" role="radiogroup" aria-label="Rating">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} type="button" onClick={() => setRating(n)} aria-label={`${n} bintang`} aria-pressed={rating === n}>
                        <svg viewBox="0 0 24 24" className={`size-8 ${n <= rating ? 'fill-[#E2A53B] text-[#E2A53B]' : 'fill-none text-[#D9D4CA]'}`} stroke="currentColor" strokeWidth="1.8"><path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.4 6.5 20.3l1-6.2L3 9.7l6.2-.9L12 3z" /></svg>
                      </button>
                    ))}
                  </div>
                  <textarea className="input min-h-20" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={300} placeholder="Ceritakan pengalamanmu (opsional)" />
                  <Button className="btn-primary self-start" loading={busy}>Kirim ulasan</Button>
                </form>}
            </div>
          )}
        </section>
        <div className="flex flex-col gap-4">
          <div className="card p-5">
            <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-full bg-bg text-pri">{del ? <Truck className="size-4" /> : <Store className="size-4" />}</span>
              <div><div className="text-xs text-muted">{del ? 'Diantar ke' : 'Ambil di'}</div><strong className="text-sm">{del ? o.address : s.cafe_name}</strong>{!del && <div className="text-xs text-muted">{s.address}</div>}</div></div>
            <p className="mt-3 flex items-center gap-2 text-[13px] text-muted"><Calendar className="size-4" />{fmtSchedule(o.scheduled_at)}</p>
            {del && <p className="mt-1 flex items-center gap-2 text-[13px] text-muted"><Info className="size-4" />Ongkir dibayar COD ke kurir</p>}
          </div>
          <div className="card flex flex-col gap-2 p-5">
            <div className="flex items-center justify-between"><h2 className="h3">Detail Pesanan</h2><span className="text-xs text-muted">{o.items.length} item</span></div>
            {o.items.map((i, k) => <div key={k} className="flex justify-between gap-3 text-[13.5px]"><span>{i.name}<small className="block text-xs text-muted">{itemMeta(i)}{itemMeta(i) ? ' · ' : ''}{i.qty} × {rupiah(i.unit_price)}</small></span><span>{rupiah(i.unit_price * i.qty)}</span></div>)}
            <div className="flex justify-between border-t border-line pt-3"><span>Total</span><strong className="text-lg text-pri-700">{rupiah(o.total)}</strong></div>
            <div className="flex items-center justify-between text-[13px] text-muted"><span>{o.payment_method ? `Dibayar via ${o.payment_method === 'va' ? 'Virtual Account' : 'QRIS'}` : 'Belum dibayar'}</span>
              {o.payment_status === 'lunas' && <Pill tone={o.refund_status === 'perlu_refund' ? 'red' : 'green'}>{o.refund_status === 'perlu_refund' ? 'Menunggu refund' : o.refund_status === 'sudah_refund' ? 'Sudah direfund' : 'Lunas'}</Pill>}</div>
          </div>
          {o.payment_status === 'lunas' && <Link to={`/pesanan/${o.code}/struk`} className="btn-outline"><Receipt className="size-4" />Lihat Struk Digital</Link>}
          <a className="flex items-center justify-center gap-2 text-sm font-semibold text-pri" target="_blank" rel="noopener noreferrer" href={waLink(s.whatsapp, `Halo NANAKOE, saya ingin bertanya tentang pesanan ${o.code}.`)}><MessageCircle className="size-4" />Hubungi cafe via WhatsApp</a>
        </div>
      </div>
    </div>
  );
}

export function ReceiptPage() {
  const { code } = useParams();
  const { catalog } = useApp();
  const { o, err, load } = useOrder(code, false);
  if (err) return <ErrorState message={err} onRetry={load} />;
  if (!o || !catalog) return <PageLoader />;
  if (o.payment_status !== 'lunas') return <ErrorState message="Struk tersedia setelah pembayaran berhasil." />;
  const s = catalog.settings;
  const Row = ({ a, b }) => <div className="flex justify-between gap-3 py-1 text-[13.5px]"><span className="text-muted">{a}</span><span className="text-right">{b}</span></div>;
  return (
    <div className="mx-auto flex max-w-md flex-col gap-4">
      <article className="card p-6">
        <header className="flex flex-col items-center gap-1 text-center"><span className="grid size-12 place-items-center rounded-full border-2 border-pri bg-blush-100 font-display text-xl text-pink">N</span>
          <h1 className="h2">{s.cafe_name}</h1><p className="text-xs text-muted">{s.address}</p></header>
        <div className="my-3 border-t-[1.5px] border-dashed border-input" />
        <Row a="ID Pesanan" b={<strong>{o.code}</strong>} /><Row a="Nama" b={o.customer_name} /><Row a="Dibayar" b={fmtDateTime(o.paid_at)} />
        <Row a="Metode" b={`${o.method === 'delivery' ? 'Delivery' : 'Pickup'} · ${fmtSchedule(o.scheduled_at)}`} />
        <div className="my-3 border-t-[1.5px] border-dashed border-input" />
        {o.items.map((i, k) => <div key={k} className="flex justify-between gap-3 py-1 text-[13.5px]"><span>{i.name}<small className="block text-xs text-muted">{itemMeta(i)}{itemMeta(i) ? ' · ' : ''}{i.qty} × {rupiah(i.unit_price)}</small></span><span>{rupiah(i.unit_price * i.qty)}</span></div>)}
        <div className="my-3 border-t-[1.5px] border-dashed border-input" />
        <div className="flex justify-between text-base"><span>Total</span><strong className="text-pri-700">{rupiah(o.total)}</strong></div>
        <Row a="Pembayaran" b={<>{o.payment_method === 'va' ? 'Virtual Account' : 'QRIS'} · <strong className="text-pri">LUNAS</strong></>} />
        {o.method === 'delivery' && <p className="text-xs text-muted">Ongkir tidak termasuk, dibayar COD ke kurir.</p>}
        {o.status === 'dibatalkan' && <p className="text-xs text-danger">Pesanan dibatalkan · {o.refund_status === 'sudah_refund' ? 'refund sudah dikirim' : 'refund diproses via WhatsApp'}.</p>}
        <p className="mt-4 text-center text-xs text-muted">Tunjukkan struk ini saat mengambil pesanan. Terima kasih!</p>
      </article>
      <div className="no-print flex flex-wrap gap-3"><button className="btn-primary" onClick={() => window.print()}><Printer className="size-4" />Unduh / Cetak Struk</button><Link className="btn-outline" to={`/pesanan/${o.code}`}>Kembali ke status</Link></div>
    </div>
  );
}

export function OrdersList() {
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  const load = useCallback(() => api.get('/orders').then(setList).catch((e) => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);
  if (err) return <ErrorState message={err} onRetry={load} />;
  if (!list) return <PageLoader />;
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <h1 className="h1">Pesanan Saya</h1>
      {!list.length && <Empty action={<Link to="/#menu" className="btn-primary">Mulai pesan</Link>}>Belum ada pesanan.</Empty>}
      {list.map((o) => (
        <Link key={o.code} to={o.status === 'menunggu_pembayaran' ? `/pesanan/${o.code}/bayar` : `/pesanan/${o.code}`} className="card flex flex-col gap-1.5 p-4 hover:border-pri">
          <div className="flex flex-wrap items-center justify-between gap-2"><strong>{o.code}</strong><Pill tone={statusTone(o.status)}>{statusLabel(o.status, o.method)}</Pill></div>
          <p className="text-sm text-muted">{o.items.map((i) => `${i.name} ×${i.qty}`).join(', ')}</p>
          <div className="flex justify-between"><span className="text-xs text-muted">{fmtDateTime(o.created_at)} · {o.method === 'delivery' ? 'Delivery' : 'Pickup'}</span><strong className="price">{rupiah(o.total)}</strong></div>
        </Link>
      ))}
    </div>
  );
}
