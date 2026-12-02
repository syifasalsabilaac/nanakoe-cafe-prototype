import { useCallback, useEffect, useState } from 'react';
import { Camera, Pencil, Plus, Trash2, X } from 'lucide-react';
import { api, mediaUrl, rupiah } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { Button, ErrorState, Field, Modal, Notice, PageLoader, Pill, ProductImage } from '../../components/ui';
import ImageEditor from '../../components/ImageEditor';

const EMPTY = { name: '', description: '', price: '', category: '', badge: '', serve_hot: false, serve_cold: false, variant_label: '', variants: [], is_available: true };

function ProductForm({ product, categories, onClose, onSaved }) {
  const { toast } = useApp();
  const [f, setF] = useState(product ? { ...EMPTY, ...product, price: String(product.price), badge: product.badge || '', variant_label: product.variant_label || '', variants: product.variants.map((v) => v.label) } : EMPTY);
  const [newVar, setNewVar] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value; setF((x) => ({ ...x, [k]: v })); setErrors((x) => (x[k] ? { ...x, [k]: undefined } : x)); };
  const cat = categories.find((c) => c.slug === f.category);

  async function save(e) {
    e.preventDefault();
    const er = {};
    if (f.name.trim().length < 2) er.name = 'Nama produk minimal 2 karakter.';
    if (!/^\d+$/.test(f.price) || Number(f.price) < 1000) er.price = 'Harga minimal Rp 1.000 (angka saja, tanpa titik).';
    if (!f.category) er.category = 'Pilih kategori.';
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    const body = { name: f.name, description: f.description, price: Number(f.price), category: f.category, badge: f.badge || null, serve_hot: f.serve_hot, serve_cold: f.serve_cold, variant_label: f.variant_label || null, variants: f.variants, is_available: f.is_available };
    try {
      const p = product ? await api.put(`/admin/products/${product.id}`, body) : await api.post('/admin/products', body);
      toast(`Produk "${p.name}" tersimpan.`); onSaved(p); onClose();
    } catch (ex) { setErrors({ ...ex.details, _: ex.message }); } finally { setBusy(false); }
  }
  function addVar() {
    const v = newVar.trim();
    if (!v || f.variants.includes(v)) return;
    setF({ ...f, variants: [...f.variants, v] }); setNewVar('');
  }

  return (
    <Modal open onClose={onClose} title={product ? 'Ubah Produk' : 'Tambah Produk'} wide>
      <form onSubmit={save} noValidate className="flex flex-col gap-4">
        {errors._ && <Notice tone="error">{errors._}</Notice>}
        {!product && <Notice tone="info">Foto bisa diunggah setelah produk disimpan (tombol kamera di kartu produk).</Notice>}
        <Field label="Nama produk" error={errors.name}><input className="input" value={f.name} onChange={set('name')} maxLength={60} /></Field>
        <Field label="Deskripsi singkat" hint="Contoh: Rendang kaya rempah autentik khas Pariaman"><textarea className="input min-h-20" value={f.description} onChange={set('description')} maxLength={300} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Harga (Rp)" error={errors.price}><input className="input" inputMode="numeric" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value.replace(/\D/g, '') })} placeholder="44500" /></Field>
          <Field label="Kategori" error={errors.category}><select className="input" value={f.category} onChange={set('category')}><option value="">Pilih kategori</option>{categories.map((c) => <option key={c.slug} value={c.slug}>{c.label}</option>)}</select></Field>
        </div>
        <Field label="Label (opsional)" hint="Contoh: Andalan, Terlaris, Baru"><input className="input" value={f.badge} onChange={set('badge')} maxLength={20} /></Field>
        {cat && cat.kelompok === 'minuman' && (
          <fieldset className="flex flex-wrap gap-4"><legend className="label mb-1.5">Penyajian</legend>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[#3F6B4E]" checked={f.serve_cold} onChange={set('serve_cold')} />Dingin</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[#3F6B4E]" checked={f.serve_hot} onChange={set('serve_hot')} />Panas</label>
          </fieldset>
        )}
        <fieldset className="flex flex-col gap-2 rounded-2xl border border-line p-4">
          <legend className="label px-1">Pilihan varian (opsional) — pelanggan wajib memilih salah satu</legend>
          <input className="input" value={f.variant_label} onChange={set('variant_label')} maxLength={20} placeholder="Nama pilihan, contoh: Rasa / Saus" />
          <div className="flex flex-wrap gap-2">{f.variants.map((v) => <span key={v} className="chip">{v}<button type="button" onClick={() => setF({ ...f, variants: f.variants.filter((x) => x !== v) })} aria-label={`Hapus ${v}`}><X className="size-3.5" /></button></span>)}</div>
          <div className="flex gap-2"><input className="input" value={newVar} onChange={(e) => setNewVar(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addVar(); } }} maxLength={40} placeholder="Tambah pilihan, contoh: Lychee" /><button type="button" className="btn-outline" onClick={addVar}><Plus className="size-4" /></button></div>
        </fieldset>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[#3F6B4E]" checked={f.is_available} onChange={set('is_available')} />Tersedia untuk dipesan</label>
        <div className="flex justify-end gap-2 border-t border-line pt-4"><button type="button" className="btn-ghost" onClick={onClose}>Batal</button><Button className="btn-primary" loading={busy}>Simpan</Button></div>
      </form>
    </Modal>
  );
}

function AddonManager({ onClose }) {
  const { toast, loadCatalog } = useApp();
  const [list, setList] = useState(null);
  const [f, setF] = useState({ name: '', price: '', applies_to: 'makanan' });
  const load = useCallback(() => api.get('/admin/addons').then(setList).catch((e) => toast(e.message, 'error')), [toast]);
  useEffect(() => { load(); }, [load]);
  const upd = async (a, patch) => { try { await api.put(`/admin/addons/${a.id}`, { name: a.name, price: a.price, applies_to: a.applies_to, is_available: a.is_available, ...patch }); load(); loadCatalog(); } catch (e) { toast(e.message, 'error'); } };
  async function add(e) {
    e.preventDefault();
    try { await api.post('/admin/addons', { ...f, price: Number(f.price) }); setF({ name: '', price: '', applies_to: 'makanan' }); load(); loadCatalog(); toast('Add-on ditambahkan.'); } catch (ex) { toast(ex.message, 'error'); }
  }
  return (
    <Modal open onClose={onClose} title="Add-on (tambahan)">
      {!list ? <PageLoader /> : (
        <div className="flex flex-col gap-3">
          {list.map((a) => (
            <div key={a.id} className="flex items-center gap-3 rounded-xl border border-line p-3 text-sm">
              <div className="flex-1"><strong>{a.name}</strong><div className="text-xs text-muted">{rupiah(a.price)} · untuk {a.applies_to}</div></div>
              <button className="btn-outline btn-sm" onClick={() => upd(a, { is_available: !a.is_available })}>{a.is_available ? 'Tandai habis' : 'Tandai tersedia'}</button>
              <button className="grid size-9 place-items-center rounded-full border border-[#F1D3D9] text-danger" aria-label={`Hapus ${a.name}`} onClick={async () => { if (window.confirm(`Hapus add-on ${a.name}?`)) { await api.delete(`/admin/addons/${a.id}`); load(); loadCatalog(); } }}><Trash2 className="size-4" /></button>
            </div>
          ))}
          <form onSubmit={add} className="mt-2 grid gap-2 rounded-xl bg-bg p-3 sm:grid-cols-[1fr_110px_120px_auto]">
            <input className="input" placeholder="Nama add-on" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={40} required />
            <input className="input" placeholder="Harga" inputMode="numeric" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value.replace(/\D/g, '') })} required />
            <select className="input" value={f.applies_to} onChange={(e) => setF({ ...f, applies_to: e.target.value })}><option value="makanan">Makanan</option><option value="kopi">Kopi</option></select>
            <button className="btn-primary"><Plus className="size-4" />Tambah</button>
          </form>
        </div>
      )}
    </Modal>
  );
}

export default function AdminCatalog() {
  const { toast, loadCatalog } = useApp();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [edit, setEdit] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [addons, setAddons] = useState(false);
  const [filter, setFilter] = useState('');
  const load = useCallback(() => api.get('/admin/products').then(setData).catch((e) => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);
  const refresh = () => { load(); loadCatalog(); };

  if (err) return <ErrorState message={err} onRetry={load} />;
  if (!data) return <PageLoader />;
  const list = data.products.filter((p) => !filter || p.category === filter);
  const noPhoto = data.products.filter((p) => !p.image_url).length;

  async function toggle(p) {
    try { await api.patch(`/admin/products/${p.id}/availability`, { is_available: !p.is_available }); toast(`${p.name} ${p.is_available ? 'ditandai habis' : 'tersedia lagi'}.`); refresh(); } catch (e) { toast(e.message, 'error'); }
  }
  async function remove(p) {
    if (!window.confirm(`Hapus "${p.name}" dari katalog? Riwayat pesanan lama tetap tersimpan.`)) return;
    try { await api.delete(`/admin/products/${p.id}`); toast('Produk dihapus.'); refresh(); } catch (e) { toast(e.message, 'error'); }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="h1">Katalog Produk</h1><p className="text-sm text-muted">{data.products.length} produk · {noPhoto} belum ada foto</p></div>
        <div className="flex gap-2"><button className="btn-outline" onClick={() => setAddons(true)}>Kelola Add-on</button><button className="btn-primary" onClick={() => setEdit({})}><Plus className="size-4" />Tambah Produk</button></div>
      </div>
      <Notice tone="info">Produk bertanda <strong>Habis</strong> tetap tampil di website tetapi tidak bisa dipesan. Klik ikon kamera untuk mengunggah & mengatur foto (zoom dan geser).</Notice>
      <nav className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
        <button className={`chip ${!filter ? 'chip-active' : ''}`} onClick={() => setFilter('')}>Semua</button>
        {data.categories.map((c) => <button key={c.slug} className={`chip ${filter === c.slug ? 'chip-active' : ''}`} onClick={() => setFilter(c.slug)}>{c.label}</button>)}
      </nav>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {list.map((p) => (
          <article key={p.id} className={`card flex gap-3 p-3 ${!p.is_available ? 'bg-[#FCFBF9]' : ''}`}>
            <button onClick={() => setPhoto(p)} className="group relative shrink-0 overflow-hidden rounded-xl" aria-label={`Atur foto ${p.name}`}>
              <ProductImage src={mediaUrl(p.image_url)} name={p.name} kelompok={p.kelompok} className={`size-24 ${!p.is_available ? 'grayscale' : ''}`} />
              <span className="absolute inset-0 grid place-items-center bg-black/35 text-white opacity-0 transition group-hover:opacity-100 group-focus:opacity-100"><Camera className="size-6" /></span>
              {!p.image_url && <span className="absolute bottom-1 left-1 right-1 rounded-md bg-white/90 py-0.5 text-center text-[10px] text-ink">+ Foto</span>}
            </button>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex items-start justify-between gap-2"><strong className="text-sm leading-snug">{p.name}</strong><Pill tone={p.is_available ? 'green' : 'gray'}>{p.is_available ? 'Tersedia' : 'Habis'}</Pill></div>
              <span className="text-xs text-muted">{p.category_label}{p.variants.length ? ` · ${p.variants.length} ${p.variant_label.toLowerCase()}` : ''}{p.serve_hot || p.serve_cold ? ` · ${[p.serve_cold && 'dingin', p.serve_hot && 'panas'].filter(Boolean).join('/')}` : ''}</span>
              <p className={`line-clamp-2 text-xs ${p.description ? 'text-muted' : 'italic text-[#B0AAA0]'}`}>{p.description || 'Belum ada deskripsi'}</p>
              <strong className="price text-sm">{rupiah(p.price)}</strong>
              <div className="mt-1 flex flex-wrap gap-1.5">
                <button className="btn-outline btn-sm" onClick={() => toggle(p)}>{p.is_available ? 'Tandai Habis' : 'Tandai Tersedia'}</button>
                <button className="btn-outline btn-sm" onClick={() => setEdit(p)}><Pencil className="size-3.5" />Ubah</button>
                <button className="grid size-9 place-items-center rounded-full border border-[#F1D3D9] text-danger" onClick={() => remove(p)} aria-label={`Hapus ${p.name}`}><Trash2 className="size-4" /></button>
              </div>
            </div>
          </article>
        ))}
      </div>
      {edit && <ProductForm product={edit.id ? edit : null} categories={data.categories} onClose={() => setEdit(null)} onSaved={refresh} />}
      {addons && <AddonManager onClose={() => setAddons(false)} />}
      <ImageEditor open={!!photo} onClose={() => setPhoto(null)} title={photo ? `Foto: ${photo.name}` : ''} aspect={4 / 3} output={[960, 720]}
        initial={photo && photo.image_source_url ? { source_url: photo.image_source_url, crop: photo.image_crop } : null}
        onSave={async (fd) => { await api.post(`/admin/products/${photo.id}/image`, fd); toast('Foto tersimpan.'); refresh(); }} />
      {photo && photo.image_url && (
        <div className="fixed bottom-24 left-1/2 z-[55] -translate-x-1/2 lg:bottom-8">
          <button className="btn-danger-outline btn-sm shadow-[var(--shadow-soft)]" onClick={async () => { if (window.confirm('Hapus foto produk ini?')) { await api.delete(`/admin/products/${photo.id}/image`); setPhoto(null); toast('Foto dihapus.'); refresh(); } }}><Trash2 className="size-4" />Hapus foto ini</button>
        </div>
      )}
    </div>
  );
}
