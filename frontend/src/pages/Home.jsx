import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, ChevronRight, Lock, MapPin, Minus, Plus, Sparkles, Store } from 'lucide-react';
import { lineKey, useApp } from '../context/AppContext';
import { mediaUrl, rupiah } from '../api/client';
import { ErrorState, PageLoader, ProductImage } from '../components/ui';
import ProductSheet from '../components/ProductSheet';

const SPECIAL = [['hemat', 'Hemat'], ['pedas', 'Pedas'], ['non_kopi', 'Non-kopi'], ['cocok_sharing', 'Untuk Sharing']];

/** Bar status ala desain tim: hijau = buka, kuning = tutup. Sumber data: server (jam WIB + tombol buka/tutup pengelola). */
function StatusBar({ s }) {
  const hours = s.open_time && s.close_time ? `${s.open_time.replace(':', '.')}–${s.close_time.replace(':', '.')} WIB` : s.hours_text;
  const state = !s.store_open ? 'closed' : s.open_now ? 'open' : 'later';
  const title = { open: 'BUKA', closed: 'SEDANG TUTUP', later: 'TUTUP SEKARANG' }[state];
  const note = {
    open: s.hours_text || hours,
    closed: 'Pemesanan online sementara dinonaktifkan. Menu tetap bisa dilihat.',
    later: `Buka ${hours}. Kamu tetap bisa pesan untuk jadwal berikutnya.`,
  }[state];
  const tone = state === 'open' ? 'border-open/40 bg-open-bg text-open' : 'border-closed/30 bg-closed-bg text-closed';
  return (
    <section className={`flex flex-col gap-3 rounded-[10px] border px-5 py-4 md:flex-row md:items-center md:justify-between md:gap-5 md:px-6 md:py-5 ${tone}`} aria-live="polite">
      <div className="flex flex-col">
        <strong className="text-2xl font-bold tracking-wide md:text-[30px]">{title}</strong>
        <span className="mt-0.5 text-sm font-medium md:text-base">{note}</span>
      </div>
      <p className="flex items-start gap-1.5 text-[13px] md:max-w-[320px] md:text-right md:text-sm"><MapPin className="mt-0.5 size-4 shrink-0 md:hidden" />{s.address}</p>
    </section>
  );
}

/** Menu tanpa pilihan wajib & tanpa add-on bisa langsung ditambah (tombol Beli → − jumlah +). Selain itu membuka lembar pilihan. */
function quickLine(p, addons) {
  if (p.variants.length || (p.serve_hot && p.serve_cold)) return null;
  const hasAddon = addons.some((a) => (a.applies_to === 'makanan' && p.kelompok === 'makanan') || (a.applies_to === 'kopi' && p.tags.includes('kopi')));
  if (hasAddon) return null;
  return { product_id: p.id, variant_id: null, temperature: p.serve_hot ? 'panas' : p.serve_cold ? 'dingin' : null, addon_ids: [] };
}

function MenuCard({ p, storeOpen, onOpen }) {
  const { catalog, cart, addToCart, setQty, toast } = useApp();

  const quick = quickLine(p, catalog.addons);

  // Ambil semua baris keranjang yang berasal dari produk ini.
  const productLines = cart.filter((l) => l.product_id === p.id);
  const totalQty = productLines.reduce((sum, l) => sum + l.qty, 0);
  const lastLine = productLines[productLines.length - 1];

  const disabled = !storeOpen || !p.is_available;

  return (
    <article className={`flex flex-col rounded-xl bg-white p-3 shadow-[0_1px_2px_rgba(30,51,40,0.06)] md:p-[15px] ${!p.is_available ? 'opacity-70' : ''}`}>
      <button onClick={onOpen} className="relative overflow-hidden rounded-[10px] text-left" aria-label={`Lihat ${p.name}`}>
        <ProductImage
          src={mediaUrl(p.image_url)}
          name={p.name}
          kelompok={p.kelompok}
          className={`h-[130px] w-full md:h-[180px] ${!p.is_available ? 'grayscale' : ''}`}
        />
        {!p.is_available
          ? <span className="absolute left-2 top-2 rounded-full bg-[#8F8A82] px-2.5 py-0.5 text-[11px] text-white">Habis</span>
          : p.badge
            ? <span className="absolute left-2 top-2 rounded-full bg-pri-700 px-2.5 py-0.5 text-[11px] text-white">{p.badge}</span>
            : null}
      </button>

      <h3 className="mt-3 text-[14px] font-semibold leading-snug text-pri-900 md:text-[15px]">
        {p.name}
      </h3>

      <p className="mt-1 line-clamp-2 text-xs text-muted">
        {p.description || (p.variants.length
          ? `Pilihan ${p.variant_label.toLowerCase()}: ${p.variants.map((v) => v.label).join(', ')}`
          : p.category_label)}
      </p>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
        <span className="text-[14px] font-semibold text-ink">
          {rupiah(p.price)}
        </span>

        {disabled ? (
          <button
            className="rounded-md bg-[#E4E0D8] px-3 py-[7px] text-[13px] text-[#8F8A82]"
            disabled
          >
            {!p.is_available ? 'Habis' : 'Tutup'}
          </button>
        ) : totalQty > 0 ? (
          <div className="flex items-center gap-2.5" aria-label={`Jumlah ${p.name}`}>
            <button
              onClick={() => setQty(lineKey(lastLine), lastLine.qty - 1)}
              className="grid size-[30px] place-items-center rounded-md bg-pri-700 text-white hover:bg-pri-900"
              aria-label={`Kurangi ${p.name}`}
            >
              <Minus className="size-4" />
            </button>

            <span className="min-w-4 text-center text-sm font-semibold">
              {totalQty}
            </span>

            <button
              onClick={() => addToCart({ ...lastLine, qty: 1 })}
              className="grid size-[30px] place-items-center rounded-md bg-pri-700 text-white hover:bg-pri-900"
              aria-label={`Tambah ${p.name}`}
            >
              <Plus className="size-4" />
            </button>
          </div>
        ) : (
          <button
            className="rounded-md bg-pri-700 px-3.5 py-[7px] text-[13px] font-medium text-white hover:bg-pri-900"
            onClick={() => {
              if (quick) {
                addToCart({ ...quick, qty: 1 });
                toast(`1× ${p.name} masuk keranjang`);
              } else {
                onOpen();
              }
            }}
          >
            Beli
          </button>
        )}
      </div>
    </article>
  );
}

function CartPanel() {
  const { cartView, setQty, catalog, user } = useApp();
  const open = catalog.settings.store_open;
  return (
    <div className="card flex flex-col gap-3 p-5">
      <div className="flex items-center justify-between"><h2 className="h3">Keranjang</h2><span className="text-xs text-muted">{cartView.count} item</span></div>
      {!cartView.lines.length && <p className="text-sm text-muted">Keranjang masih kosong. Tambahkan menu favoritmu.</p>}
      {cartView.lines.map((l) => (
        <div key={l.key} className="flex items-center gap-3">
          <ProductImage src={l.product && mediaUrl(l.product.image_url)} name={l.name || (l.product && l.product.name)} kelompok={l.product && l.product.kelompok} className="size-12 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1 text-[13px]">
            <div className="truncate">{l.product ? l.product.name : l.name}</div>
            <div className="truncate text-[11.5px] text-muted">{[l.variant && l.variant.label, l.temperature, ...(l.addons || []).map((a) => `+${a.name}`)].filter(Boolean).join(' · ')}</div>
            <div className="price text-[13px]">{rupiah(l.unit)}</div>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-line p-0.5">
            <button onClick={() => setQty(l.key, l.qty - 1)} className="grid size-7 place-items-center rounded-full" aria-label="Kurangi"><Minus className="size-3.5" /></button>
            <span className="w-4 text-center text-sm font-semibold">{l.qty}</span>
            <button onClick={() => setQty(l.key, l.qty + 1)} disabled={!open} className="grid size-7 place-items-center rounded-full bg-pri text-white disabled:bg-[#E4E0D8]" aria-label="Tambah"><Plus className="size-3.5" /></button>
          </div>
        </div>
      ))}
      {cartView.lines.length > 0 && <>
        <div className="flex items-center justify-between border-t border-line pt-3"><span>Total</span><strong className="text-lg text-pri-700">{rupiah(cartView.total)}</strong></div>
        {open ? <Link to="/keranjang" className="btn-primary">Lanjut ke Pemesanan<ChevronRight className="size-4" /></Link> : <button className="btn-disabled" disabled>Cafe sedang tutup</button>}
        {open && !user && <p className="text-center text-xs text-muted">Masuk atau daftar dulu untuk melanjutkan.</p>}
      </>}
    </div>
  );
}

export default function Home() {
  const { catalog, catalogError, loadCatalog, cartView } = useApp();
  const [params, setParams] = useSearchParams();
  const [sel, setSel] = useState(null);
  const [heroIndex, setHeroIndex] = useState(0);
  const heroImages = catalog?.settings?.hero_images || [];

  useEffect(() => {
    if (heroImages.length <= 1) {
      setHeroIndex(0);
      return;
    }

    const timer = setInterval(() => {
      setHeroIndex((current) => (current + 1) % heroImages.length);
    }, 3000);

    return () => clearInterval(timer);
  }, [heroImages.length]);

  const kat = params.get('kategori') || '';
  const q = (params.get('q') || '').trim().toLowerCase();

  const products = useMemo(() => {
    if (!catalog) return [];
    let list = catalog.products;
    if (kat === 'hemat') list = list.filter((p) => p.price_band === 'hemat');
    else if (SPECIAL.some(([k]) => k === kat)) list = list.filter((p) => p.tags.includes(kat));
    else if (kat) list = list.filter((p) => p.category === kat);
    if (q) list = list.filter((p) => `${p.name} ${p.description} ${p.variants.map((v) => v.label).join(' ')}`.toLowerCase().includes(q));
    return [...list].sort((a, b) => Number(b.is_available) - Number(a.is_available));
  }, [catalog, kat, q]);

  if (catalogError) return <ErrorState message={catalogError} onRetry={loadCatalog} />;
  if (!catalog) return <PageLoader label="Memuat menu…" />;
  const s = catalog.settings;
  const setKat = (k) => { const n = new URLSearchParams(params); if (k) n.set('kategori', k); else n.delete('kategori'); setParams(n, { replace: true }); };

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col items-center gap-5 py-1 md:flex-row md:justify-between md:gap-10 md:px-[4%] md:py-8">
        <div className="w-full max-w-[520px]">
          <h1 className="mb-3 flex flex-col leading-[1.15] md:mb-5">
            <span className="font-display text-[44px] font-normal text-pink md:text-[58px]">NanaKoe</span>
            <span className="mt-1 font-serif text-[34px] text-pri md:text-[45px]">Cafe &amp; Pastry</span>
          </h1>
          <p className="font-serif text-lg leading-relaxed text-pri md:text-xl">Lihat menu, pesan online, lalu ambil di cafe atau kami antar ke tempatmu.</p>
          {s.tagline && <p className="mt-2 text-[13px] text-muted">{s.tagline}</p>}
          <div className="mt-5 flex flex-wrap items-center gap-3 md:mt-7 md:gap-4">
            <a href="#menu" className="flex h-12 items-center gap-2.5 rounded-full border-[1.5px] border-pri bg-pri pl-5 pr-3 text-[13px] font-medium text-white transition-colors hover:border-pri-900 hover:bg-pri-900">
              Pesan Sekarang<ArrowUpRight className="size-[19px]" />
            </a>
            <Link to="/asisten" className="flex h-12 items-center gap-2.5 rounded-full border-[1.5px] border-pri bg-white px-4 text-[13px] font-medium text-pri transition-colors hover:bg-pri-50">
              <Sparkles className="size-[19px]" />Tanya Asisten
            </Link>
          </div>
        </div>
        <div className="flex w-full max-w-[450px] flex-col items-center gap-3">
          <div className="grid h-[190px] w-full place-items-center md:h-[360px]">
            {heroImages.length > 0 ? (
              <img
                key={heroImages[heroIndex]?.url}
                src={mediaUrl(heroImages[heroIndex]?.url)}
                alt={`Foto utama ${heroIndex + 1} NanaKoe`}
                className="size-full object-contain"
              />
            ) : s.hero_url ? (
              <img
                src={mediaUrl(s.hero_url)}
                alt={`Menu pilihan ${s.cafe_name}`}
                className="size-full object-contain"
              />
            ) : (
              <div className="grid aspect-square h-full max-h-[300px] place-items-center rounded-full bg-pri-50">
                <span className="font-display text-7xl text-pink/40">N</span>
              </div>
            )}
          </div>

          {heroImages.length > 1 && (
            <div className="flex items-center justify-center gap-2">
              {heroImages.map((photo, index) => (
                <button
                  key={photo.url}
                  type="button"
                  onClick={() => setHeroIndex(index)}
                  aria-label={`Tampilkan foto ${index + 1}`}
                  aria-current={heroIndex === index ? 'true' : undefined}
                  className={`h-2.5 rounded-full transition-all ${
                    heroIndex === index
                      ? 'w-6 bg-pri'
                      : 'w-2.5 bg-pri/25 hover:bg-pri/50'
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      <StatusBar s={s} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_352px]">
        <section id="menu" aria-labelledby="menu-title" className="scroll-mt-24">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 id="menu-title" className="h2">Menu</h2>
            {q && <p className="text-sm text-muted">Hasil "{q}" · <button className="text-pri underline" onClick={() => { const n = new URLSearchParams(params); n.delete('q'); setParams(n); }}>hapus</button></p>}
          </div>
          <nav className="scrollbar-none -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-wrap lg:px-0" aria-label="Kategori">
            <button className={`chip ${!kat ? 'chip-active' : ''}`} onClick={() => setKat('')}>Semua</button>
            {SPECIAL.map(([k, l]) => <button key={k} className={`chip ${kat === k ? 'chip-active' : 'border-amber2 bg-amber1'}`} onClick={() => setKat(k)}>{l}</button>)}
            {catalog.categories.map((c) => <button key={c.slug} className={`chip ${kat === c.slug ? 'chip-active' : ''}`} onClick={() => setKat(c.slug)}>{c.label}</button>)}
          </nav>
          {!products.length && <p className="card p-8 text-center text-muted">Menu tidak ditemukan.</p>}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-5">
            {products.map((p) => <MenuCard key={p.id} p={p} storeOpen={s.store_open} onOpen={() => setSel(p)} />)}
          </div>
        </section>
        <aside id="keranjang" className="hidden flex-col gap-4 lg:flex"><div className="sticky top-28 flex flex-col gap-4"><CartPanel />
          <div className="card p-5 text-sm"><div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-full bg-bg text-pri"><Store className="size-4" /></span><div><div className="text-xs text-muted">Pickup atau delivery</div><strong>{s.cafe_name}</strong></div></div>
            {!s.store_open && <p className="mt-3 flex items-center gap-2 text-xs text-muted"><Lock className="size-3.5" />Pemesanan nonaktif sementara</p>}</div>
        </div></aside>
      </div>

      {cartView.count > 0 && (
        <Link to="/keranjang" className="fixed inset-x-3 bottom-[76px] z-20 flex items-center justify-between rounded-2xl bg-pri-700 px-4 py-3.5 text-sm text-white shadow-[var(--shadow-soft)] lg:hidden">
          <span><strong>{cartView.count} item</strong> · {rupiah(cartView.total)}</span>
          <span className="flex items-center gap-1 font-semibold">{s.store_open ? 'Lihat Keranjang' : 'Cafe tutup'}<ChevronRight className="size-4" /></span>
        </Link>
      )}
      {sel && <ProductSheet product={sel} onClose={() => setSel(null)} />}
    </div>
  );
}
