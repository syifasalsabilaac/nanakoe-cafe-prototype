import { useCallback, useEffect, useRef, useState } from 'react';
import Cropper from 'react-easy-crop';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ImagePlus, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { API_BASE } from '../api/client';
import { Button, Modal, Notice } from './ui';

const MAX_FILE = 6 * 1024 * 1024;
const MAX_SOURCE_SIDE = 2000; // foto asli diperkecil dulu agar database tidak cepat penuh

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (API_BASE && !src.startsWith('blob:')) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gambar tidak bisa dibuka.'));
    img.src = src;
  });
}
function toBlob(canvas, quality = 0.86) {
  return new Promise((resolve) => canvas.toBlob((b) => {
    if (b && b.type === 'image/webp') return resolve(b); // WebP menyimpan transparansi (PNG logo/hero tetap bening)
    // Browser lama tanpa WebP: JPEG tidak punya transparansi, jadi ratakan di atas latar putih dulu.
    const flat = document.createElement('canvas');
    flat.width = canvas.width; flat.height = canvas.height;
    const fctx = flat.getContext('2d');
    fctx.fillStyle = '#ffffff'; fctx.fillRect(0, 0, flat.width, flat.height);
    fctx.drawImage(canvas, 0, 0);
    flat.toBlob(resolve, 'image/jpeg', quality);
  }, 'image/webp', quality));
}
async function downscale(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const scale = Math.min(1, MAX_SOURCE_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await toBlob(c, 0.9);
  } finally { URL.revokeObjectURL(url); }
}
async function renderCrop(src, area, outW, outH) {
  const img = await loadImage(src);
  const c = document.createElement('canvas');
  c.width = outW; c.height = outH;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  // Potong manual bagian yang berada di dalam foto. Area boleh lebih besar dari foto (zoom < 100%):
  // sisanya dibiarkan transparan, jadi logo/hero bisa tampil utuh tanpa terpotong.
  const sx = outW / area.width, sy = outH / area.height;
  const x0 = Math.max(0, area.x), y0 = Math.max(0, area.y);
  const x1 = Math.min(img.naturalWidth, area.x + area.width), y1 = Math.min(img.naturalHeight, area.y + area.height);
  if (x1 > x0 && y1 > y0) ctx.drawImage(img, x0, y0, x1 - x0, y1 - y0, (x0 - area.x) * sx, (y0 - area.y) * sy, (x1 - x0) * sx, (y1 - y0) * sy);
  return toBlob(c);
}

/**
 * Editor foto: pilih file → geser (drag / tombol panah) → zoom (slider / tombol / pinch) → simpan.
 * Yang disimpan ke database: foto hasil edit + foto asli + posisi & zoom (agar bisa diedit ulang).
 */
export default function ImageEditor({ open, onClose, title, aspect = 4 / 3, output = [800, 600], initial, onSave, round = false, allowShrink = false }) {
  const [src, setSrc] = useState(null);
  const [newSource, setNewSource] = useState(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState(null);
  const [areaPct, setAreaPct] = useState(null);
  const [initPct, setInitPct] = useState(undefined);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const fileRef = useRef(null);
  const minZ = allowShrink ? 0.5 : 1; // logo & hero boleh diperkecil agar gambar utuh muat

  useEffect(() => {
    if (!open) return undefined;
    setErr(''); setNewSource(null); setCrop({ x: 0, y: 0 });
    if (initial && initial.source_url) {
      setSrc(`${API_BASE}${initial.source_url}`);
      setZoom(initial.crop ? initial.crop.zoom : 1);
      setInitPct(initial.crop && initial.crop.area ? initial.crop.area : undefined);
    } else { setSrc(null); setZoom(1); setInitPct(undefined); }
    return undefined;
  }, [open, initial]);
  useEffect(() => () => { if (src && src.startsWith('blob:')) URL.revokeObjectURL(src); }, [src]);

  const onComplete = useCallback((pct, px) => { setAreaPct(pct); setArea(px); }, []);

  async function pick(e) {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) { setErr('Format foto harus JPG, PNG, atau WEBP.'); return; }
    if (f.size > MAX_FILE) { setErr('Ukuran foto maksimal 6 MB.'); return; }
    setErr(''); setBusy(true);
    try {
      const blob = await downscale(f);
      setNewSource(blob); setSrc(URL.createObjectURL(blob)); setCrop({ x: 0, y: 0 }); setZoom(1); setInitPct(undefined);
    } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  }

  const pan = (dx, dy) => setCrop((c) => ({ x: c.x + dx, y: c.y + dy }));
  async function save() {
    if (!src || !area) return;
    setBusy(true); setErr('');
    try {
      const img = await renderCrop(src, area, output[0], output[1]);
      const fd = new FormData();
      fd.append('image', img, img.type === 'image/webp' ? 'foto.webp' : 'foto.jpg');
      if (newSource) fd.append('source', newSource, newSource.type === 'image/webp' ? 'asli.webp' : 'asli.jpg');
      fd.append('crop', JSON.stringify({ x: crop.x, y: crop.y, zoom, aspect, area: areaPct }));
      fd.append('width', String(output[0])); fd.append('height', String(output[1]));
      await onSave(fd);
      onClose();
    } catch (ex) { setErr(ex.message || 'Gagal menyimpan foto.'); } finally { setBusy(false); }
  }

  const Ctrl = ({ onClick, label, children }) => <button type="button" onClick={onClick} disabled={!src} aria-label={label} title={label} className="grid size-10 place-items-center rounded-xl border border-input bg-white hover:bg-pri-50 disabled:opacity-40">{children}</button>;
  return (
    <Modal open={open} onClose={() => !busy && onClose()} title={title} wide>
      <div className="flex flex-col gap-4">
        <div className="relative h-[300px] overflow-hidden rounded-2xl bg-[#2B2A28] sm:h-[380px]">
          {src ? (
            <Cropper image={src} crop={crop} zoom={zoom} aspect={aspect} minZoom={minZ} maxZoom={4} restrictPosition={!allowShrink} zoomSpeed={0.15} cropShape={round ? 'round' : 'rect'} showGrid
              onCropChange={setCrop} onZoomChange={setZoom} onCropComplete={onComplete} initialCroppedAreaPercentages={initPct} objectFit="contain" />
          ) : (
            <button type="button" onClick={() => fileRef.current.click()} className="flex size-full flex-col items-center justify-center gap-2 text-white/80">
              <ImagePlus className="size-10" />Pilih foto (JPG/PNG/WEBP, maks 6 MB)
            </button>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={pick} />
        <div className="flex flex-wrap items-center gap-3">
          <Ctrl onClick={() => setZoom((z) => Math.max(minZ, +(z - 0.2).toFixed(2)))} label="Perkecil (zoom out)"><ZoomOut className="size-4" /></Ctrl>
          <input type="range" min={minZ} max={4} step={0.05} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} disabled={!src} aria-label="Zoom" className="h-2 min-w-32 flex-1 accent-[#3F6B4E]" />
          <Ctrl onClick={() => setZoom((z) => Math.min(4, +(z + 0.2).toFixed(2)))} label="Perbesar (zoom in)"><ZoomIn className="size-4" /></Ctrl>
          <span className="w-12 text-right text-xs text-muted">{Math.round(zoom * 100)}%</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted">Geser:</span>
          <Ctrl onClick={() => pan(-20, 0)} label="Geser kiri"><ArrowLeft className="size-4" /></Ctrl>
          <Ctrl onClick={() => pan(20, 0)} label="Geser kanan"><ArrowRight className="size-4" /></Ctrl>
          <Ctrl onClick={() => pan(0, -20)} label="Geser atas"><ArrowUp className="size-4" /></Ctrl>
          <Ctrl onClick={() => pan(0, 20)} label="Geser bawah"><ArrowDown className="size-4" /></Ctrl>
          <Ctrl onClick={() => { setCrop({ x: 0, y: 0 }); setZoom(1); setInitPct(undefined); }} label="Atur ulang posisi"><RotateCcw className="size-4" /></Ctrl>
          <button type="button" className="btn-outline btn-sm ml-auto" onClick={() => fileRef.current.click()} disabled={busy}><ImagePlus className="size-4" />{src ? 'Ganti foto' : 'Pilih foto'}</button>
        </div>
        <p className="text-xs text-muted">Tips: seret foto untuk menggeser, gunakan scroll / cubit (pinch) atau slider untuk zoom. Bagian di dalam bingkai yang akan tampil di website.{allowShrink && ' Perkecil di bawah 100% agar gambar utuh muat; sisi kosong dibuat transparan.'}</p>
        {err && <Notice tone="error">{err}</Notice>}
        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>Batal</button>
          <Button className="btn-primary" loading={busy} disabled={!src || !area} onClick={save}>Simpan foto</Button>
        </div>
      </div>
    </Modal>
  );
}
