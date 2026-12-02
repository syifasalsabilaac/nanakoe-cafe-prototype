import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BarChart3, Bell, BookOpen, Home, LogOut, Package, Receipt, Settings, Star } from 'lucide-react';
import { api, rupiah } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { Logo } from '../../components/Layout';
import { PageLoader } from '../../components/ui';

const MENU = [
  ['/pengelola', 'Pesanan', Receipt, true],
  ['/pengelola/katalog', 'Katalog Produk', Package],
  ['/pengelola/insight', 'Insight Bisnis', BarChart3],
  ['/pengelola/feedback', 'Feedback', Star],
  ['/pengelola/pengaturan', 'Pengaturan', Settings],
  ['/pengelola/panduan', 'Panduan', BookOpen],
];

function beep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.25].forEach((t) => { const o = ctx.createOscillator(); const g = ctx.createGain(); o.frequency.value = 880; o.connect(g); g.connect(ctx.destination); g.gain.setValueAtTime(0.15, ctx.currentTime + t); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.2); o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.22); });
  } catch { /* browser memblokir suara sebelum ada interaksi */ }
}

export function StoreToggle({ open, onChange }) {
  const [busy, setBusy] = useState(false);
  const { toast } = useApp();
  async function toggle() {
    const msg = open ? 'Tutup toko sekarang?\n\n• Pelanggan tetap bisa melihat menu, tapi tombol pesan jadi abu-abu.\n• Pesanan yang sudah masuk tetap bisa diproses.' : 'Buka toko? Pelanggan bisa memesan kembali.';
    if (!window.confirm(msg)) return;
    setBusy(true);
    try { await api.put('/admin/store', { open: !open }); onChange(!open); toast(open ? 'Toko ditutup. Pelanggan tidak bisa memesan.' : 'Toko dibuka. Pelanggan bisa memesan kembali.'); }
    catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  }
  return (
    <button onClick={toggle} disabled={busy} aria-label={open ? 'Tutup toko' : 'Buka toko'} className={`flex items-center gap-2.5 rounded-full border py-1.5 pl-3 pr-1.5 text-left ${open ? 'border-[#CFE0D4] bg-pri-50' : 'border-input bg-sand'}`}>
      <span className={`size-2 rounded-full ${open ? 'bg-[#3FA066]' : 'bg-danger'}`} />
      <span className="flex flex-col leading-tight"><small className="text-[10px] text-muted">Status toko</small><strong className={`whitespace-nowrap text-xs ${open ? 'text-pri-700' : 'text-rose'}`}>{open ? 'Buka · menerima pesanan' : 'Tutup · pesanan nonaktif'}</strong></span>
      <span className={`relative h-6 w-10 rounded-full transition-colors ${open ? 'bg-pri' : 'bg-[#C9C4BB]'}`}><span className={`absolute top-[3px] size-[18px] rounded-full bg-white transition-all ${open ? 'left-[19px]' : 'left-[3px]'}`} /></span>
    </button>
  );
}

export default function AdminLayout() {
  const { user, logout, toast } = useApp();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [summary, setSummary] = useState(null);
  const [ring, setRing] = useState(false);
  const seen = useRef(null);

  const poll = useCallback(async () => {
    try {
      const s = await api.get('/admin/orders/summary');
      setSummary(s);
      const codes = new Set(s.latest.map((o) => o.code));
      if (seen.current) {
        const fresh = s.latest.filter((o) => !seen.current.has(o.code));
        if (fresh.length) {
          beep(); setRing(true); setTimeout(() => setRing(false), 2000);
          for (const o of fresh) {
            toast(`${o.code} · ${o.customer_name} · ${rupiah(o.total)} · ${o.method === 'delivery' ? 'Delivery' : 'Pickup'}`, 'success', {
              title: 'Pesanan baru masuk!', duration: 15000,
              action: <Link to={`/pengelola/pesanan/${o.code}`} className="btn-primary btn-sm mt-2">Lihat pesanan</Link>,
            });
          }
          window.dispatchEvent(new CustomEvent('nanakoe:new-order'));
        }
      }
      seen.current = codes;
    } catch { /* sesi habis ditangani halaman */ }
  }, [toast]);
  useEffect(() => { if (user && user.role === 'admin') { poll(); const iv = setInterval(poll, 10000); return () => clearInterval(iv); } return undefined; }, [user, poll]);
  useEffect(() => { document.title = summary && summary.new_count ? `(${summary.new_count}) Pesanan baru · NANAKOE` : 'Dashboard · NANAKOE'; }, [summary]);

  if (user === undefined) return <PageLoader />;
  if (!user || user.role !== 'admin') return <Navigate to="/pengelola/masuk" replace />;
  const count = summary ? summary.new_count : 0;
  const active = (to, end) => (end ? pathname === to || pathname.startsWith('/pengelola/pesanan') : pathname.startsWith(to));

  return (
    <div className="min-h-screen pb-16 lg:grid lg:grid-cols-[248px_minmax(0,1fr)] lg:bg-[linear-gradient(to_right,#fff_248px,var(--color-bg)_248px)] lg:pb-0">
      <aside className="sticky top-0 hidden h-screen flex-col gap-1.5 border-r border-line bg-white px-4 py-6 lg:flex">
        <Link to="/pengelola" className="mb-8"><Logo /></Link>
        <span className="px-2 text-[11px] uppercase tracking-wide text-muted">Menu</span>
        <nav className="flex flex-col gap-1" aria-label="Menu pengelola">
          {MENU.map(([to, label, Icon, end]) => (
            <NavLink key={to} to={to} end={end} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${active(to, end) ? 'bg-pri-50 font-medium text-pri-700' : 'hover:bg-bg'}`}>
              <Icon className="size-[18px]" />{label}
              {to === '/pengelola' && count > 0 && <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-[#D5627D] px-1.5 text-[11px] font-bold text-white">{count}</span>}
            </NavLink>
          ))}
          <a href="/" target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-bg"><Home className="size-[18px]" />Lihat website</a>
        </nav>
        <div className="mt-auto flex items-center gap-2.5 border-t border-line pt-4">
          <span className="grid size-10 place-items-center rounded-full bg-pri-50 font-semibold text-pri-700">{user.name.split(' ').map((w) => w[0]).slice(0, 2).join('')}</span>
          <div className="min-w-0 flex-1"><strong className="block truncate text-sm">{user.name}</strong><span className="text-xs text-muted">Pengelola</span></div>
          <button onClick={async () => { await logout(); nav('/pengelola/masuk'); }} className="grid size-10 place-items-center rounded-full border border-line" aria-label="Keluar"><LogOut className="size-4" /></button>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex flex-wrap items-center gap-3 border-b border-line bg-bg/95 px-4 py-3 backdrop-blur lg:flex-nowrap lg:px-10 lg:py-4">
          <Link to="/pengelola" className="lg:hidden"><Logo small /></Link>
          <div className="ml-auto flex items-center gap-2">
            {summary && <StoreToggle open={summary.store_open} onChange={(v) => setSummary((s) => ({ ...s, store_open: v }))} />}
            <Link to="/pengelola?status=pesanan_masuk" className={`relative grid size-11 place-items-center rounded-full border border-line bg-white ${ring ? 'ring-bell' : ''}`} aria-label={`${count} pesanan baru`}>
              <Bell className="size-5" />{count > 0 && <span className="absolute right-2 top-2 size-2.5 rounded-full border-2 border-white bg-[#D5627D]" />}
            </Link>
            <button onClick={async () => { await logout(); nav('/pengelola/masuk'); }} className="grid size-11 place-items-center rounded-full border border-line bg-white lg:hidden" aria-label="Keluar"><LogOut className="size-4" /></button>
          </div>
        </header>
        {summary && !summary.store_open && (
          <div className="mx-4 mt-4 flex gap-3 rounded-xl border border-input bg-sand p-3.5 text-[13px] lg:mx-10"><strong>Toko sedang tutup.</strong><span className="text-muted">Pelanggan tidak bisa memesan. Pesanan yang sudah masuk tetap bisa diproses.</span></div>
        )}
        <main className="px-4 py-5 lg:px-10 lg:py-6"><Outlet context={{ refreshSummary: poll }} /></main>
      </div>
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 grid h-16 grid-cols-5 border-t border-line bg-white lg:hidden" aria-label="Menu pengelola">
        {MENU.slice(0, 5).map(([to, label, Icon, end]) => (
          <NavLink key={to} to={to} end={end} className={`relative flex flex-col items-center justify-center gap-0.5 text-[10.5px] ${active(to, end) ? 'font-semibold text-pri-700' : 'text-muted'}`}>
            <Icon className="size-5" />{label.split(' ')[0]}
            {to === '/pengelola' && count > 0 && <span className="absolute right-[calc(50%-22px)] top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#D5627D] px-1 text-[10px] font-bold text-white">{count}</span>}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
