import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Copy, CreditCard, ExternalLink, QrCode, RefreshCw } from 'lucide-react';
import QRCode from 'qrcode';
import { api, fmtSchedule, fmtTime, rupiah } from '../api/client';
import { useApp } from '../context/AppContext';
import { Button, ErrorState, Notice, PageLoader, Spinner } from '../components/ui';
import { Steps } from './Checkout';

function useCountdown(deadline) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.round((new Date(deadline).getTime() - Date.now()) / 1000)));
    tick(); const iv = setInterval(tick, 1000); return () => clearInterval(iv);
  }, [deadline]);
  return left;
}

export default function Pay() {
  const { code } = useParams();
  const nav = useNavigate();
  const { toast } = useApp();
  const [o, setO] = useState(null);
  const [err, setErr] = useState('');
  const [methods, setMethods] = useState(null);
  const [sel, setSel] = useState('');
  const [pay, setPay] = useState(null);
  const [qr, setQr] = useState('');
  const [busy, setBusy] = useState('');
  const [payErr, setPayErr] = useState('');
  const checking = useRef(false);
  const left = useCountdown(o ? o.payment_deadline : Date.now());

  const load = useCallback(() => api.get(`/orders/${code}`).then((d) => { setO(d); return d; }).catch((e) => setErr(e.message)), [code]);
  useEffect(() => { load(); api.get('/payments/methods').then(setMethods).catch((e) => setErr(e.message)); }, [load]);
  useEffect(() => { if (o && o.status !== 'menunggu_pembayaran') nav(`/pesanan/${code}`, { replace: true }); }, [o, code, nav]);

  async function choose(m) {
    setSel(m.code); setPay(null); setQr(''); setPayErr(''); setBusy('create');
    try {
      const p = await api.post(`/orders/${code}/payments`, { method_code: m.code });
      setPay(p);
      if (p.qr_string) setQr(await QRCode.toDataURL(p.qr_string, { margin: 1, width: 300, color: { dark: '#2B2A28', light: '#FFFFFF' } }));
    } catch (e) { setPayErr(e.message); } finally { setBusy(''); }
  }

  const check = useCallback(async (manual) => {
    if (checking.current) return;
    checking.current = true;
    try {
      const d = await api.post(`/orders/${code}/payments/check`);
      setO(d);
      if (d.payment_status === 'lunas') toast('Pembayaran berhasil! Pesananmu sudah masuk.');
      else if (manual) toast('Pembayaran belum diterima. Jika sudah membayar, tunggu sebentar lalu cek lagi.', 'error');
    } catch (e) { if (manual) toast(e.message, 'error'); } finally { checking.current = false; }
  }, [code, toast]);
  // Cek status otomatis tiap 7 detik setelah metode dipilih
  useEffect(() => { if (!pay) return undefined; const iv = setInterval(() => check(false), 7000); return () => clearInterval(iv); }, [pay, check]);
  useEffect(() => { if (o && left === 0 && o.status === 'menunggu_pembayaran') { const t = setTimeout(load, 2500); return () => clearTimeout(t); } return undefined; }, [left, o, load]);

  if (err) return <ErrorState message={err} onRetry={() => { setErr(''); load(); }} />;
  if (!o || !methods) return <PageLoader />;
  const qris = methods.methods.filter((m) => m.type === 'qris');
  const va = methods.methods.filter((m) => m.type === 'va');
  const mm = String(Math.floor(left / 60)).padStart(2, '0'), ss = String(left % 60).padStart(2, '0');

  async function simulate() {
    setBusy('sim');
    try { const d = await api.post(`/orders/${code}/payments/simulate`); setO(d); toast('Pembayaran (simulasi) berhasil.'); } catch (e) { toast(e.message, 'error'); } finally { setBusy(''); }
  }
  async function cancel() {
    if (!window.confirm('Batalkan pesanan ini? Pesanan yang belum dibayar akan dihapus dari antrean.')) return;
    setBusy('cancel');
    try { await api.post(`/orders/${code}/cancel`); nav(`/pesanan/${code}`); } catch (e) { toast(e.message, 'error'); } finally { setBusy(''); }
  }

  return (
    <div className="flex flex-col gap-5">
      <nav className="text-[12.5px] text-muted"><Link to="/">Menu</Link> / <span>Keranjang</span> / <span className="text-ink">Pembayaran</span></nav>
      <div className="flex flex-wrap items-end justify-between gap-3"><h1 className="h1">Pembayaran</h1><Steps step={2} /></div>
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[520px_minmax(0,1fr)]">
        <section className="card flex flex-col gap-4 p-5 md:p-6">
          <h2 className="h3">Pilih metode pembayaran</h2>
          <div className="flex flex-col gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-muted"><QrCode className="size-3.5" />QRIS (scan dari e-wallet / m-banking)</span>
            <div className="grid gap-2 sm:grid-cols-2">{qris.map((m) => <MethodBtn key={m.code} m={m} sel={sel} busy={busy} onClick={choose} />)}</div>
            <span className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-muted"><CreditCard className="size-3.5" />Virtual Account (transfer bank)</span>
            <div className="grid gap-2 sm:grid-cols-2">{va.map((m) => <MethodBtn key={m.code} m={m} sel={sel} busy={busy} onClick={choose} />)}</div>
          </div>

          {busy === 'create' && <div className="flex items-center gap-2 text-sm text-muted"><Spinner className="size-4" />Menyiapkan pembayaran…</div>}
          {payErr && <Notice tone="error" title="Pembayaran belum bisa dibuat">{payErr}</Notice>}
          {pay && (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-bg p-5 text-center">
              {qr && <img src={qr} alt={`Kode QRIS pesanan ${code}`} className="size-64 rounded-xl border border-line bg-white p-2" />}
              {pay.va_number && <>
                <span className="text-xs text-muted">Nomor {pay.method.label}</span>
                <div className="flex flex-wrap items-center justify-center gap-2"><strong className="text-2xl font-semibold tracking-wider text-pri-900 tabular-nums">{pay.va_number}</strong>
                  <button className="btn-outline btn-sm" onClick={() => navigator.clipboard.writeText(pay.va_number).then(() => toast('Nomor VA disalin'))}><Copy className="size-4" />Salin</button></div>
              </>}
              {!qr && !pay.va_number && pay.payment_url && <p className="text-sm text-muted">Lanjutkan pembayaran di halaman Duitku.</p>}
              {pay.payment_url && <a href={pay.payment_url} target="_blank" rel="noopener noreferrer" className="btn-outline btn-sm"><ExternalLink className="size-4" />Buka halaman pembayaran</a>}
              <div><div className="text-xs text-muted">Total pembayaran</div><div className="text-3xl font-bold text-pri-900">{rupiah(pay.amount)}</div></div>
              <Notice tone="info"><span className="inline-flex items-center gap-2"><RefreshCw className="size-3.5 animate-spin" />Menunggu pembayaran · status diperbarui otomatis</span></Notice>
              {pay.simulator && (
                <div className="w-full rounded-xl border border-dashed border-input p-3">
                  <p className="mb-2 text-[11.5px] text-muted">Mode simulasi (pengembangan/demo) — tidak ada uang sungguhan.</p>
                  <Button className="btn-outline w-full" loading={busy === 'sim'} onClick={simulate}>Simulasikan pembayaran berhasil</Button>
                </div>
              )}
            </div>
          )}
          <div className="flex items-center justify-center gap-2 self-center rounded-full bg-sand px-4 py-1.5 text-[12.5px]"><span className="text-muted">ID Pesanan</span><strong>{o.code}</strong></div>
        </section>

        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-4 rounded-2xl bg-blush-100 p-5 text-rose">
            <div><strong>Selesaikan pembayaran dalam</strong><p className="text-[13px]">Batas waktu pukul {fmtTime(o.payment_deadline)} WIB. Setelah itu pesanan otomatis dibatalkan.</p></div>
            <span className="text-4xl font-bold text-pri-900 tabular-nums" aria-live="off">{mm}:{ss}</span>
          </div>
          <div className="card flex flex-col gap-2 p-5">
            <div className="flex items-center justify-between"><h2 className="h3">Ringkasan Pesanan</h2><span className="text-xs text-muted">{o.items.length} item</span></div>
            {o.items.map((i, k) => (
              <div key={k} className="flex justify-between gap-3 text-[13.5px]"><span>{i.name}<small className="block text-xs text-muted">{[i.variant, i.temperature, ...i.addons.map((a) => `+${a.name}`)].filter(Boolean).join(' · ')}{' · '}{i.qty} × {rupiah(i.unit_price)}</small></span><span>{rupiah(i.unit_price * i.qty)}</span></div>
            ))}
            <div className="flex justify-between border-t border-line pt-3"><span>Total</span><strong className="text-lg text-pri-700">{rupiah(o.total)}</strong></div>
            <p className="text-[13px] text-muted">{o.method === 'delivery' ? 'Diantar' : 'Diambil'} {fmtSchedule(o.scheduled_at)}{o.method === 'delivery' ? ' · ongkir COD ke kurir' : ''}</p>
          </div>
          <div className="card p-5">
            <h2 className="h3 mb-2">Cara bayar</h2>
            <ol className="list-decimal space-y-1 pl-5 text-[13.5px]">
              <li>Pilih metode QRIS atau Virtual Account di samping.</li>
              <li>{pay && pay.va_number ? 'Buka m-banking/ATM, pilih transfer Virtual Account, masukkan nomornya.' : 'Scan kode QR dengan aplikasi e-wallet atau m-banking.'}</li>
              <li>Periksa nominal, lalu konfirmasi. Status berubah otomatis.</li>
            </ol>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button className="btn-outline" onClick={() => check(true)} disabled={!pay}><RefreshCw className="size-4" />Saya sudah bayar, cek status</Button>
            <Button className="btn-ghost" loading={busy === 'cancel'} onClick={cancel}>Batalkan pesanan</Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function MethodBtn({ m, sel, busy, onClick }) {
  const active = sel === m.code;
  return (
    <button type="button" disabled={!!busy} onClick={() => onClick(m)} aria-pressed={active}
      className={`flex items-center gap-3 rounded-xl border p-3 text-left text-sm ${active ? 'border-pri bg-pri-50 font-semibold text-pri-700 ring-1 ring-pri' : 'border-input bg-white hover:border-pri/50'}`}>
      <span className={`size-4 shrink-0 rounded-full border ${active ? 'border-[5px] border-pri' : 'border-[#C9C4BB]'}`} />{m.label}
    </button>
  );
}
