import { useMemo, useState } from 'react';
import { Flame, Minus, Plus, Snowflake } from 'lucide-react';
import { mediaUrl, rupiah } from '../api/client';
import { useApp } from '../context/AppContext';
import { Modal, Notice, ProductImage } from './ui';

/** Pilih varian (rasa/saus), panas/dingin, add-on, dan jumlah sebelum masuk keranjang. */
export default function ProductSheet({ product: p, onClose }) {
  const { catalog, addToCart, toast } = useApp();
  const [variant, setVariant] = useState(null);
  const [temp, setTemp] = useState(p.serve_hot && p.serve_cold ? null : p.serve_hot ? 'panas' : p.serve_cold ? 'dingin' : null);
  const [addons, setAddons] = useState([]);
  const [qty, setQty] = useState(1);
  const [tried, setTried] = useState(false);
  const open = catalog.settings.store_open;

  const allowed = useMemo(() => catalog.addons.filter((a) => (a.applies_to === 'makanan' && p.kelompok === 'makanan') || (a.applies_to === 'kopi' && p.tags.includes('kopi'))), [catalog.addons, p]);
  const unit = p.price + addons.reduce((s, id) => s + (catalog.addons.find((a) => a.id === id) || { price: 0 }).price, 0);
  const needVariant = p.variants.length > 0 && !variant;
  const needTemp = p.serve_hot && p.serve_cold && !temp;

  function submit() {
    setTried(true);
    if (needVariant || needTemp) return;
    addToCart({ product_id: p.id, variant_id: variant, temperature: temp, addon_ids: addons, qty });
    toast(`${qty}× ${p.name} masuk keranjang`);
    onClose();
  }

  return (
    <Modal open onClose={onClose} title={p.name}>
      <div className="flex flex-col gap-5">
        <ProductImage src={mediaUrl(p.image_url)} name={p.name} kelompok={p.kelompok} className="aspect-[4/3] w-full rounded-2xl" />
        <div>
          <div className="flex items-start justify-between gap-3"><span className="text-xs text-muted">{p.category_label}</span><strong className="price text-lg">{rupiah(p.price)}</strong></div>
          {p.description ? <p className="mt-1 text-sm text-muted">{p.description}</p> : null}
        </div>

        {p.variants.length > 0 && (
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Pilih {p.variant_label || 'varian'} <span className="text-danger">*</span></legend>
            <div className="flex flex-wrap gap-2">
              {p.variants.map((v) => (
                <button type="button" key={v.id} onClick={() => setVariant(v.id)} aria-pressed={variant === v.id} className={`chip ${variant === v.id ? 'chip-active' : ''}`}>{v.label}</button>
              ))}
            </div>
            {tried && needVariant && <small className="mt-1 block text-xs text-danger">Pilih {(p.variant_label || 'varian').toLowerCase()} dulu.</small>}
          </fieldset>
        )}

        {p.serve_hot && p.serve_cold && (
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Penyajian <span className="text-danger">*</span></legend>
            <div className="grid grid-cols-2 gap-2">
              {[['dingin', 'Dingin', Snowflake], ['panas', 'Panas', Flame]].map(([k, l, Icon]) => (
                <button type="button" key={k} onClick={() => setTemp(k)} aria-pressed={temp === k} className={`flex items-center justify-center gap-2 rounded-xl border p-3 text-sm ${temp === k ? 'border-pri bg-pri-50 font-semibold text-pri-700' : 'border-input'}`}><Icon className="size-4" />{l}</button>
              ))}
            </div>
            {tried && needTemp && <small className="mt-1 block text-xs text-danger">Pilih panas atau dingin.</small>}
          </fieldset>
        )}
        {(p.serve_hot !== p.serve_cold) && <p className="text-xs text-muted">Tersedia {p.serve_hot ? 'panas' : 'dingin'} saja.</p>}

        {allowed.length > 0 && (
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Tambahan <span className="font-normal text-muted">(opsional)</span></legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {allowed.map((a) => (
                <label key={a.id} className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-sm ${a.is_available ? 'border-input' : 'border-line opacity-50'}`}>
                  <input type="checkbox" className="size-4 accent-[#3F6B4E]" disabled={!a.is_available} checked={addons.includes(a.id)}
                    onChange={(e) => setAddons((x) => (e.target.checked ? [...x, a.id] : x.filter((y) => y !== a.id)))} />
                  <span className="flex-1">{a.name}{!a.is_available && ' (habis)'}</span><span className="text-muted">+{rupiah(a.price)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {!open && <Notice tone="closed" title="Cafe sedang tutup">Pemesanan dibuka kembali saat cafe buka.</Notice>}
        <div className="flex items-center gap-3 border-t border-line pt-4">
          <div className="flex items-center gap-3 rounded-full border border-line p-1">
            <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} className="grid size-9 place-items-center rounded-full hover:bg-sand" aria-label="Kurangi jumlah"><Minus className="size-4" /></button>
            <span className="w-6 text-center font-semibold" aria-live="polite">{qty}</span>
            <button type="button" onClick={() => setQty((q) => Math.min(50, q + 1))} className="grid size-9 place-items-center rounded-full bg-pri text-white" aria-label="Tambah jumlah"><Plus className="size-4" /></button>
          </div>
          <button className={open && p.is_available ? 'btn-primary flex-1' : 'btn-disabled flex-1'} disabled={!open || !p.is_available} onClick={submit}>
            {!p.is_available ? 'Sedang habis' : !open ? 'Cafe sedang tutup' : `Tambah · ${rupiah(unit * qty)}`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
