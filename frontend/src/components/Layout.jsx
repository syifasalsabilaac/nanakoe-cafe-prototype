import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Home, LogOut, Receipt, Search, ShoppingBag, Sparkles, UserRound, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { mediaUrl, waLink } from '../api/client';
import ChatWidget from './ChatWidget';

export function Logo({ light = false, small = false }) {
  const { catalog } = useApp();
  const s = catalog && catalog.settings;
  const logo = s && s.logo_url;
  if (logo) {
    return <img src={mediaUrl(logo)} alt={s.cafe_name || 'NANAKOE'} className={`${small ? 'size-10' : 'size-[45px]'} rounded-full object-contain ${light ? 'bg-white p-0.5' : ''}`} />;
  }
  // Belum ada logo di database: tampilkan nama dengan gaya judul hero (Berkshire Swash)
  return (
    <span className="flex flex-col leading-none">
      <strong className={`font-display font-normal ${small ? 'text-[22px]' : 'text-[26px]'} ${light ? 'text-white' : 'text-pink'}`}>NanaKoe</strong>
      <small className={`font-serif text-[13px] ${light ? 'text-[#C9D6CC]' : 'text-pri'}`}>Cafe &amp; Pastry</small>
    </span>
  );
}

function Navbar() {
  const { user, cartView, logout } = useApp();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [open, setOpen] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const searchRef = useRef(null);
  useEffect(() => { if (showSearch && searchRef.current) searchRef.current.focus(); }, [showSearch]);
  const link = ({ isActive }) => `relative py-2 text-sm text-ink after:absolute after:bottom-0 after:left-0 after:h-[3px] after:rounded-full after:bg-pri after:transition-all after:duration-300 ${isActive ? 'font-medium after:w-full' : 'after:w-0 hover:after:w-full'}`;
  const submit = (e) => { e.preventDefault(); setShowSearch(false); nav(q.trim() ? `/?q=${encodeURIComponent(q.trim())}#menu` : '/#menu'); };
  return (
    <header className="sticky top-0 z-30 border-b-[3px] border-pri bg-white">
      <div className="mx-auto grid h-16 max-w-7xl grid-cols-[auto_1fr_auto] items-center gap-3 px-4 md:h-[70px] md:px-8 lg:grid-cols-3">
        <Link to="/" aria-label="Beranda NANAKOE" className="justify-self-start"><Logo /></Link>
        <nav className="hidden items-center justify-center gap-9 lg:flex" aria-label="Navigasi utama">
          <NavLink to="/" end className={link}>Beranda</NavLink>
          <NavLink to="/pesanan" className={link}>Pesanan Saya</NavLink>
          <NavLink to="/asisten" className={link}>Asisten</NavLink>
        </nav>
        <div className="col-start-3 flex items-center justify-end gap-2 sm:gap-4">
          <button type="button" onClick={() => setShowSearch((v) => !v)} className="grid size-10 place-items-center rounded-full text-pri-900 hover:bg-pri-50" aria-label="Cari menu" aria-expanded={showSearch} aria-controls="nav-search">
            {showSearch ? <X className="size-5" /> : <Search className="size-5" />}
          </button>
          <Link to="/keranjang" className="relative grid size-10 place-items-center rounded-full border-[1.9px] border-pri text-pri-900 transition-colors hover:bg-pri-50" aria-label={`Keranjang, ${cartView.count} item`}>
            <ShoppingBag className="size-[19px]" />
            {cartView.count > 0 && <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-pink px-1 text-[11px] font-bold text-white">{cartView.count}</span>}
          </Link>
          {user && user.role === 'pelanggan' ? (
            <div className="relative">
              <button onClick={() => setOpen((o) => !o)} className="flex h-10 items-center gap-2 rounded-[15px] border-[1.9px] border-pri px-1.5 pr-3 text-[13px] hover:bg-pri-50" aria-expanded={open} aria-haspopup="menu">
                <span className="grid size-7 place-items-center rounded-full bg-blush-100 text-[11px] font-semibold text-rose">{user.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()}</span>
                <span className="hidden sm:inline">{user.name.split(' ')[0]}</span>
              </button>
              {open && (
                <div className="absolute right-0 top-12 z-40 w-52 rounded-2xl border border-line bg-white p-1.5 shadow-[var(--shadow-soft)]" role="menu" onMouseLeave={() => setOpen(false)}>
                  <Link to="/pesanan" onClick={() => setOpen(false)} className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm hover:bg-bg" role="menuitem"><Receipt className="size-4" />Riwayat pesanan</Link>
                  <button onClick={async () => { setOpen(false); await logout(); nav('/'); }} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-bg" role="menuitem"><LogOut className="size-4" />Keluar</button>
                </div>
              )}
            </div>
          ) : user && user.role === 'admin' ? (
            <Link to="/pengelola" className="flex h-10 items-center rounded-[15px] border-[1.9px] border-pri px-4 text-[13px] hover:bg-pri-50">Dashboard</Link>
          ) : (
            <Link to="/masuk" className="flex h-10 items-center justify-center gap-1.5 rounded-[15px] border-[1.9px] border-pri px-3 text-[13px] hover:bg-pri-50 sm:min-w-[90px] sm:px-4"><UserRound className="size-4" /><span className="hidden sm:inline">Masuk</span></Link>
          )}
        </div>
      </div>
      {showSearch && (
        <form id="nav-search" role="search" onSubmit={submit} className="absolute inset-x-4 top-[calc(100%+6px)] z-30 flex items-center gap-2 rounded-xl border border-line bg-white p-2.5 shadow-[var(--shadow-soft)] sm:left-auto sm:right-8 sm:w-80">
          <Search className="ml-1 size-4 shrink-0 text-muted" />
          <input ref={searchRef} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setShowSearch(false); }} placeholder="Cari rendang, kopi, mocktail…" aria-label="Kata kunci menu" maxLength={60} className="min-w-0 flex-1 bg-transparent py-1.5 text-sm outline-none" />
          <button className="btn-primary btn-sm">Cari</button>
        </form>
      )}
    </header>
  );
}

function BottomNav() {
  const { cartView } = useApp();
  const cls = ({ isActive }) => `relative flex flex-col items-center justify-center gap-0.5 text-[11px] ${isActive ? 'text-pri-700 font-semibold' : 'text-muted'}`;
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 grid h-16 grid-cols-4 border-t border-line bg-white lg:hidden" aria-label="Navigasi bawah">
      <NavLink to="/" end className={cls}><Home className="size-[22px]" />Beranda</NavLink>
      <NavLink to="/asisten" className={cls}><Sparkles className="size-[22px]" />Asisten</NavLink>
      <NavLink to="/keranjang" className={cls}><ShoppingBag className="size-[22px]" />Keranjang
        {cartView.count > 0 && <span className="absolute right-[calc(50%-24px)] top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-pink px-1 text-[10px] font-bold text-white">{cartView.count}</span>}
      </NavLink>
      <NavLink to="/pesanan" className={cls}><Receipt className="size-[22px]" />Pesanan</NavLink>
    </nav>
  );
}

function Footer() {
  const { catalog } = useApp();
  const s = catalog ? catalog.settings : null;
  if (!s) return null;
  return (
    <footer className="mt-10 bg-pri-900 pb-24 pt-10 text-[13px] text-[#E9EFE9] lg:pb-6">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.5fr)] md:px-8">
        <div><Logo light /><p className="mt-3 text-[#B9CBBE]">{s.tagline}</p>{s.halal && <p className="mt-1 text-xs text-[#B9CBBE]">{s.halal}</p>}</div>
        <div><h4 className="mb-1 text-xs text-[#B9CBBE]">Alamat</h4><p>{s.address}</p></div>
        <div><h4 className="mb-1 text-xs text-[#B9CBBE]">Jam Buka</h4><p>{s.hours_text}</p></div>
        <div><h4 className="mb-1 text-xs text-[#B9CBBE]">Kontak</h4>
          <a className="underline" href={waLink(s.whatsapp, 'Halo NANAKOE, saya ingin bertanya.')} target="_blank" rel="noopener noreferrer">WhatsApp NANAKOE</a>
          <p>Instagram {s.instagram}</p></div>
      </div>
      <div className="mx-auto mt-6 max-w-7xl border-t border-white/15 px-4 pt-4 text-xs text-[#B9CBBE] md:px-8">© {new Date().getFullYear()} {s.cafe_name}</div>
    </footer>
  );
}

export default function Layout() {
  const { pathname } = useLocation();
  return (
    <div className="min-h-screen pb-16 lg:pb-0">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-white focus:p-2">Lewati ke konten</a>
      <Navbar />
      <main id="main" className="mx-auto max-w-7xl px-4 py-5 md:px-8 md:py-7"><Outlet /></main>
      <Footer />
      <BottomNav />
      {pathname !== '/asisten' && <ChatWidget />}
    </div>
  );
}
