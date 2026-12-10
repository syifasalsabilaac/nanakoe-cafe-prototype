import { AlertCircle, CheckCircle2, Info, Loader2, Lock, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function Spinner({ className = 'size-5' }) {
  return <Loader2 className={`${className} animate-spin`} aria-hidden="true" />;
}

export function Button({ loading, children, className = 'btn-primary', ...props }) {
  return (
    <button className={className} disabled={loading || props.disabled} aria-busy={loading || undefined} {...props}>
      {loading && <Spinner className="size-4" />}
      {children}
    </button>
  );
}

const TONES = {
  info: ['bg-amber1 border-amber2 text-ochre', Info],
  error: ['bg-blush border-blush-200 text-rose', AlertCircle],
  success: ['bg-pri-50 border-[#CFE0D4] text-pri-700', CheckCircle2],
  closed: ['bg-sand border-input text-ink', Lock],
};
export function Notice({ tone = 'info', title, children, className = '' }) {
  const [cls, Icon] = TONES[tone];
  return (
    <div className={`flex gap-3 rounded-xl border p-3.5 ${cls} ${className}`} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon className="size-[18px] mt-0.5 shrink-0" aria-hidden="true" />
      <div className="text-[13px] leading-relaxed">{title && <strong className="block text-[13.5px]">{title}</strong>}{children}</div>
    </div>
  );
}

const PILL = {
  sky: 'bg-sky1 text-sky', rose: 'bg-blush text-rose', green: 'bg-pri-50 text-pri', gray: 'bg-sand text-muted',
  red: 'bg-[#FBEAEC] text-danger', amber: 'bg-amber1 text-ochre',
};
export function Pill({ tone = 'gray', children, dot = true }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${PILL[tone]}`}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}{children}
    </span>
  );
}

export function Field({ label, error, hint, children, className = '' }) {
  return (
    <label className={`flex flex-col gap-1.5 ${className}`}>
      {label && <span className="label">{label}</span>}
      {children}
      {hint && !error && <small className="text-xs text-muted">{hint}</small>}
      {error && <small className="text-xs text-danger" role="alert">{error}</small>}
    </label>
  );
}

export function PageLoader({ label = 'Memuat…' }) {
  return <div className="flex min-h-[40vh] items-center justify-center gap-2 text-muted" role="status"><Spinner />{label}</div>;
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="card mx-auto my-10 flex max-w-md flex-col items-center gap-3 p-6 text-center">
      <AlertCircle className="size-8 text-danger" />
      <p className="text-sm text-muted">{message}</p>
      {onRetry && <button className="btn-outline" onClick={onRetry}>Coba lagi</button>}
    </div>
  );
}

export function Empty({ children, action }) {
  return <div className="card flex flex-col items-center gap-3 p-8 text-center text-muted">{children}{action}</div>;
}

/** Gambar produk; jika belum ada foto → placeholder inisial (bukan gambar karangan). */
export function ProductImage({ src, name = '', kelompok = 'makanan', className = '' }) {
  const bg = kelompok === 'minuman' ? 'bg-[#F1E8DE]' : 'bg-blush-100';
  if (src) return <img src={src} alt={name} loading="lazy" className={`block max-w-full object-cover ${className}`} />;
  const ini = name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return (
    <div className={`${bg} flex items-center justify-center ${className}`} aria-label={`${name} (foto belum tersedia)`}>
      <span className="font-display text-2xl text-pink/50">{ini}</span>
    </div>
  );
}

export function Toasts() {
  const { toasts, dismiss } = useApp();
  return (
    <div className="pointer-events-none fixed inset-x-4 top-[76px] z-[60] flex flex-col items-end gap-2 md:top-auto md:bottom-6 lg:bottom-24 md:left-auto md:right-6" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`slideup pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border bg-white p-3.5 shadow-[var(--shadow-soft)] ${t.type === 'error' ? 'border-blush-200' : 'border-line'}`}>
          {t.type === 'error' ? <AlertCircle className="size-5 shrink-0 text-danger" /> : <CheckCircle2 className="size-5 shrink-0 text-pri" />}
          <div className="flex-1 text-[13px]">{t.title && <strong className="block text-pri-700">{t.title}</strong>}{t.message}{t.action}</div>
          <button onClick={() => dismiss(t.id)} aria-label="Tutup notifikasi" className="text-muted"><X className="size-4" /></button>
        </div>
      ))}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#1E2A22]/45 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()} role="dialog" aria-modal="true" aria-label={title}>
      <div className={`slideup max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white sm:rounded-3xl ${wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'}`}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-white px-5 py-3.5">
          <h2 className="h3">{title}</h2>
          <button onClick={onClose} className="rounded-full p-1.5 hover:bg-sand" aria-label="Tutup"><X className="size-5" /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function Stars({ value, size = 'size-4' }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`Rating ${value} dari 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} viewBox="0 0 24 24" className={`${size} ${i <= value ? 'fill-[#E2A53B] text-[#E2A53B]' : 'fill-none text-[#D9D4CA]'}`} stroke="currentColor" strokeWidth="1.8"><path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.4 6.5 20.3l1-6.2L3 9.7l6.2-.9L12 3z" /></svg>
      ))}
    </span>
  );
}
